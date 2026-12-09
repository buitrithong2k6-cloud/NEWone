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
import { isRecord } from './idbUtils';

import {
  clearStoredGeminiApiKey,
  GEMINI_API_KEY_STORAGE_KEY,
  getStoredGeminiApiKey,
  hasCustomGeminiApiKey,
  resolveClientGeminiApiKey,
  saveStoredGeminiApiKey,
} from './storageService';

export {
  clearStoredGeminiApiKey,
  GEMINI_API_KEY_STORAGE_KEY,
  getStoredGeminiApiKey,
  hasCustomGeminiApiKey,
  resolveClientGeminiApiKey,
  saveStoredGeminiApiKey,
};

// In-flight deduplication map: rapid repeated clicks share a single Promise
const inFlightLookups = new Map<string, Promise<WordLookupResult>>();

const DICT_LOOKUP_LOCAL_CACHE_KEY = 'es_dict_lookup_cache';
const DICT_LOOKUP_LOCAL_CACHE_MAX_ITEMS = 200;

function buildLocalDictLookupKey(term: string, contextSentence?: string): string {
  const normalizedTerm = term.trim().toLowerCase();
  const trimmedContext = typeof contextSentence === 'string' ? contextSentence.trim() : '';
  const normalizedContext = trimmedContext
    ? trimmedContext.toLowerCase().slice(0, 140)
    : 'no-context';
  return `${normalizedTerm}::${normalizedContext}`;
}

function isCachedWordLookupResult(value: unknown): value is WordLookupResult {
  if (!isRecord(value)) return false;
  return (
    typeof value.word === 'string' &&
    typeof value.ipa === 'string' &&
    typeof value.partOfSpeech === 'string' &&
    typeof value.contextualMeaning === 'string' &&
    typeof value.example === 'string' &&
    typeof value.isMedicalTerm === 'boolean'
  );
}

function readLocalLookupCacheMap(): Record<string, WordLookupResult> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(DICT_LOOKUP_LOCAL_CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};

    const cleanMap: Record<string, WordLookupResult> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (isCachedWordLookupResult(entry)) {
        cleanMap[key] = entry;
      }
    }
    return cleanMap;
  } catch {
    return {};
  }
}

function readLocalLookupCache(cacheKey: string): WordLookupResult | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(DICT_LOOKUP_LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const hit = parsed[cacheKey];
    return isCachedWordLookupResult(hit) ? hit : null;
  } catch {
    return null;
  }
}

function writeLocalLookupCache(cacheKey: string, result: WordLookupResult): void {
  try {
    if (typeof window === 'undefined') return;
    const map = readLocalLookupCacheMap();

    if (Object.prototype.hasOwnProperty.call(map, cacheKey)) {
      delete map[cacheKey];
    }
    map[cacheKey] = result;

    const keys = Object.keys(map);
    if (keys.length > DICT_LOOKUP_LOCAL_CACHE_MAX_ITEMS) {
      const overflow = keys.length - DICT_LOOKUP_LOCAL_CACHE_MAX_ITEMS;
      for (let i = 0; i < overflow; i++) {
        delete map[keys[i]];
      }
    }

    try {
      window.localStorage.setItem(DICT_LOOKUP_LOCAL_CACHE_KEY, JSON.stringify(map));
    } catch {
      // Fallback on QuotaExceededError: keep the 50 most recent items
      const trimmedKeys = Object.keys(map).slice(-50);
      const compactMap: Record<string, WordLookupResult> = {};
      for (const k of trimmedKeys) {
        compactMap[k] = map[k];
      }
      try {
        window.localStorage.setItem(DICT_LOOKUP_LOCAL_CACHE_KEY, JSON.stringify(compactMap));
      } catch {
        // Ignore Safari Private Mode or full storage gracefully
      }
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * AI Prompt Instruction for Medical Term Lookup:
 * For all medical terms (category: "medical"), medicalBreakdown fields (prefix, root, suffix)
 * MUST always be written in bilingual Chabner standard format:
 * "<token>: <English meaning> (<Nghĩa tiếng Việt ngắn gọn>)"
 * e.g. prefix: "dia-: complete, through (xuyên suốt, hoàn toàn)", root: "gnos/o: knowledge (kiến thức, nhận biết)".
 */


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
  const localCacheKey = buildLocalDictLookupKey(normalizedWord, contextSentence);

  if (!options?.bypassCache) {
    const localCached = readLocalLookupCache(localCacheKey);
    if (localCached) {
      return localCached;
    }

    const cached = await dictionaryCache.get(normalizedWord, contextSentence);
    if (cached) {
      writeLocalLookupCache(localCacheKey, cached);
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

    const clientKey = resolveClientGeminiApiKey().trim();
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

    writeLocalLookupCache(localCacheKey, fullResult);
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
