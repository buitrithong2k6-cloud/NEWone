import {
  DictionaryErrorCode,
  DictionaryLookupError,
  MedicalBreakdown,
  WordLookupResult,
} from '../types/dictionary';
import {
  buildDictionaryCacheKey,
  dictionaryCache,
  normalizeLookupWord,
} from './dictionaryCache';

export const GEMINI_API_KEY_STORAGE_KEY = 'english_studio_gemini_key';

// In-flight deduplication map: rapid repeated clicks share a single Promise
const inFlightLookups = new Map<string, Promise<WordLookupResult>>();

export function getStoredGeminiApiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveStoredGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearStoredGeminiApiKey(): void {
  try {
    window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function hasCustomGeminiApiKey(): boolean {
  return getStoredGeminiApiKey().length > 0;
}

function resolveClientProvidedKey(): string {
  const fromLocalStorage = getStoredGeminiApiKey();
  if (fromLocalStorage) return fromLocalStorage;

  const viteKey =
    typeof import.meta.env.VITE_GEMINI_API_KEY === 'string'
      ? import.meta.env.VITE_GEMINI_API_KEY.trim()
      : '';
  return viteKey;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isErrorCode(value: unknown): value is DictionaryErrorCode {
  return (
    value === 'MISSING_KEY' ||
    value === 'INVALID_KEY' ||
    value === 'RATE_LIMIT' ||
    value === 'NETWORK_ERROR'
  );
}

function parseApiResult(raw: unknown, fallbackWord: string): WordLookupResult {
  if (!isRecord(raw)) {
    throw new DictionaryLookupError('NETWORK_ERROR', 'Phản hồi từ máy chủ không hợp lệ.');
  }

  const isMedicalTerm = raw.isMedicalTerm === true;
  let medicalBreakdown: MedicalBreakdown | undefined;

  if (isMedicalTerm && isRecord(raw.medicalBreakdown)) {
    medicalBreakdown = {
      prefix:
        typeof raw.medicalBreakdown.prefix === 'string' && raw.medicalBreakdown.prefix.trim()
          ? raw.medicalBreakdown.prefix.trim()
          : undefined,
      root:
        typeof raw.medicalBreakdown.root === 'string' && raw.medicalBreakdown.root.trim()
          ? raw.medicalBreakdown.root.trim()
          : undefined,
      suffix:
        typeof raw.medicalBreakdown.suffix === 'string' && raw.medicalBreakdown.suffix.trim()
          ? raw.medicalBreakdown.suffix.trim()
          : undefined,
      explanation:
        typeof raw.medicalBreakdown.explanation === 'string' &&
        raw.medicalBreakdown.explanation.trim()
          ? raw.medicalBreakdown.explanation.trim()
          : 'Thuật ngữ chuyên ngành y khoa.',
    };
  }

  const resolvedWord =
    typeof raw.word === 'string' && raw.word.trim() ? raw.word.trim() : fallbackWord;
  const rawCategory =
    typeof raw.category === 'string' ? raw.category.trim().toLowerCase() : '';
  const category = isMedicalTerm
    ? 'medical'
    : rawCategory === 'phrase' ||
        rawCategory === 'specialty' ||
        rawCategory === 'general' ||
        rawCategory === 'medical'
      ? rawCategory
      : resolvedWord.includes(' ')
        ? 'phrase'
        : 'general';

  const domainLabel =
    typeof raw.domainLabel === 'string' && raw.domainLabel.trim()
      ? raw.domainLabel.trim()
      : category === 'medical'
        ? 'Y khoa'
        : category === 'phrase'
          ? 'Cụm từ & Giới từ'
          : category === 'specialty'
            ? 'Chuyên ngành'
            : 'Thông dụng';

  return {
    word: resolvedWord,
    ipa: typeof raw.ipa === 'string' ? raw.ipa.trim() : '',
    partOfSpeech:
      typeof raw.partOfSpeech === 'string' && raw.partOfSpeech.trim()
        ? raw.partOfSpeech.trim()
        : 'word',
    contextualMeaning:
      typeof raw.contextualMeaning === 'string' && raw.contextualMeaning.trim()
        ? raw.contextualMeaning.trim()
        : 'Không tìm thấy nghĩa phù hợp trong ngữ cảnh.',
    example: typeof raw.example === 'string' ? raw.example.trim() : '',
    isMedicalTerm,
    category,
    domainLabel,
    medicalBreakdown,
  };
}

/**
 * Looks up a word or phrase in context using 2-tier cache (RAM -> IndexedDB),
 * in-flight Promise deduplication, Gemini structured JSON, and real US/UK audio URLs.
 */
export async function lookupWordInContext(
  word: string,
  contextSentence: string,
  options?: { bypassCache?: boolean },
): Promise<WordLookupResult> {
  const cleanedPhrase = word
    .trim()
    .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '')
    .replace(/\s+/g, ' ');
  const normalizedWord = cleanedPhrase.includes(' ')
    ? cleanedPhrase.toLowerCase()
    : normalizeLookupWord(word) || cleanedPhrase.toLowerCase();
  const cacheKey = buildDictionaryCacheKey(normalizedWord, contextSentence);

  if (!options?.bypassCache) {
    const cached = await dictionaryCache.get(normalizedWord, contextSentence);
    if (cached) {
      return cached;
    }
  }

  const existingInFlight = inFlightLookups.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async (): Promise<WordLookupResult> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    const clientKey = resolveClientProvidedKey();
    if (clientKey) {
      headers['x-gemini-api-key'] = clientKey;
    }

    let response: Response;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);

    try {
      response = await fetch('/api/dictionary/lookup', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          word: normalizedWord,
          contextSentence,
        }),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new DictionaryLookupError(
          'NETWORK_ERROR',
          'Yêu cầu tra từ quá thời gian chờ (20 giây). Vui lòng thử lại.',
        );
      }
      throw new DictionaryLookupError(
        'NETWORK_ERROR',
        'Không có kết nối mạng hoặc không thể kết nối tới máy chủ tra từ.',
      );
    } finally {
      window.clearTimeout(timeoutId);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const code: DictionaryErrorCode =
        isRecord(payload) && isErrorCode(payload.code)
          ? payload.code
          : response.status === 401 || response.status === 403
            ? 'INVALID_KEY'
            : response.status === 429
              ? 'RATE_LIMIT'
              : 'NETWORK_ERROR';

      const message =
        isRecord(payload) && typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : 'Không thể tra từ bằng AI lúc này. Vui lòng thử lại.';

      throw new DictionaryLookupError(code, message);
    }

    const parsedResult = parseApiResult(payload, normalizedWord);

    const fullResult: WordLookupResult = {
      ...parsedResult,
      cachedAt: Date.now(),
    };

    await dictionaryCache.set(normalizedWord, contextSentence, fullResult);
    return fullResult;
  })();

  inFlightLookups.set(cacheKey, requestPromise);

  try {
    return await requestPromise;
  } finally {
    inFlightLookups.delete(cacheKey);
  }
}
