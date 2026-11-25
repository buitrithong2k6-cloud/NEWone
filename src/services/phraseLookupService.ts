import { resolveClientGeminiApiKey } from './storageService';

export interface PhraseLookupResult {
  phrase: string;
  category: string;
  meaningVi: string;
  explanationVi: string;
  exampleEn: string;
  exampleVi: string;
  cachedAt?: number;
}

export type PhraseLookupErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'RATE_LIMIT'
  | 'NETWORK_ERROR'
  | 'BAD_REQUEST';

export class PhraseLookupError extends Error {
  readonly code: PhraseLookupErrorCode;

  constructor(code: PhraseLookupErrorCode, message: string) {
    super(message);
    this.name = 'PhraseLookupError';
    this.code = code;
  }
}

const phraseSessionCache = new Map<string, PhraseLookupResult>();
const inFlightPhraseLookups = new Map<string, Promise<PhraseLookupResult>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isErrorCode(value: unknown): value is PhraseLookupErrorCode {
  return (
    value === 'MISSING_KEY' ||
    value === 'INVALID_KEY' ||
    value === 'RATE_LIMIT' ||
    value === 'NETWORK_ERROR' ||
    value === 'BAD_REQUEST'
  );
}

export async function lookupPhraseWithCache(
  phrase: string,
  contextSentence?: string,
): Promise<PhraseLookupResult> {
  const trimmedPhrase = phrase.trim();
  const trimmedContext = contextSentence?.trim() ?? '';
  const cacheKey = trimmedPhrase.toLowerCase() + '::' + trimmedContext.slice(0, 80);

  const cached = phraseSessionCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const existingInFlight = inFlightPhraseLookups.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async (): Promise<PhraseLookupResult> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    const clientKey = resolveClientGeminiApiKey();
    if (clientKey) {
      headers['x-gemini-api-key'] = clientKey;
    }

    let response: Response;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);

    try {
      response = await fetch('/api/vocab/lookup-phrase', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          phrase: trimmedPhrase,
          contextSentence: trimmedContext,
        }),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new PhraseLookupError(
          'NETWORK_ERROR',
          'Yêu cầu tra cụm từ quá thời gian chờ (20 giây). Vui lòng thử lại.',
        );
      }
      throw new PhraseLookupError(
        'NETWORK_ERROR',
        'Không có kết nối mạng hoặc không thể kết nối tới máy chủ tra cụm từ.',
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
      const code: PhraseLookupErrorCode =
        isRecord(payload) && isErrorCode(payload.code)
          ? payload.code
          : response.status === 401 || response.status === 403
            ? 'INVALID_KEY'
            : response.status === 429
              ? 'RATE_LIMIT'
              : response.status === 400
                ? 'BAD_REQUEST'
                : 'NETWORK_ERROR';

      const message =
        isRecord(payload) && typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : 'Không thể tra cụm từ bằng AI lúc này. Vui lòng thử lại.';

      throw new PhraseLookupError(code, message);
    }

    if (!isRecord(payload)) {
      throw new PhraseLookupError('NETWORK_ERROR', 'Phản hồi từ máy chủ không hợp lệ.');
    }

    const result: PhraseLookupResult = {
      phrase: typeof payload.phrase === 'string' && payload.phrase.trim() ? payload.phrase.trim() : trimmedPhrase,
      category: typeof payload.category === 'string' && payload.category.trim() ? payload.category.trim() : 'Expression',
      meaningVi: typeof payload.meaningVi === 'string' && payload.meaningVi.trim() ? payload.meaningVi.trim() : '',
      explanationVi: typeof payload.explanationVi === 'string' && payload.explanationVi.trim() ? payload.explanationVi.trim() : '',
      exampleEn: typeof payload.exampleEn === 'string' && payload.exampleEn.trim() ? payload.exampleEn.trim() : '',
      exampleVi: typeof payload.exampleVi === 'string' && payload.exampleVi.trim() ? payload.exampleVi.trim() : '',
      cachedAt: Date.now(),
    };

    phraseSessionCache.set(cacheKey, result);
    return result;
  })();

  inFlightPhraseLookups.set(cacheKey, requestPromise);

  try {
    return await requestPromise;
  } finally {
    inFlightPhraseLookups.delete(cacheKey);
  }
}
