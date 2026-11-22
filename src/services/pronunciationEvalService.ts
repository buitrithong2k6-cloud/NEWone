import {
  PASS_SCORE_THRESHOLD,
  PronunciationEvalError,
  type PronunciationErrorCode,
  type PronunciationResult,
  type SentencePracticeMap,
  type SentencePracticeRecord,
} from '../types/pronunciation';
import { blobToBase64 } from './audioRecorderService';
import { resolveClientGeminiApiKey } from './storageService';

const PRACTICE_DB_NAME = 'english_studio_practice_db';
const PRACTICE_DB_VERSION = 1;
const PRACTICE_STORE_NAME = 'sentence_records';
const EVAL_CLIENT_TIMEOUT_MS = 30_000;

let practiceDbPromise: Promise<IDBDatabase> | null = null;

export function buildPracticeRecordKey(lessonId: string, sentenceId: string | number): string {
  return `${lessonId}::${String(sentenceId)}`;
}

function openPracticeDb(): Promise<IDBDatabase> {
  if (practiceDbPromise) return practiceDbPromise;

  practiceDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
      return;
    }

    const request = window.indexedDB.open(PRACTICE_DB_NAME, PRACTICE_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PRACTICE_STORE_NAME)) {
        const store = db.createObjectStore(PRACTICE_STORE_NAME, { keyPath: 'key' });
        store.createIndex('lessonId', 'lessonId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      practiceDbPromise = null;
      reject(request.error ?? new Error('Không thể mở cơ sở dữ liệu luyện phát âm.'));
    };
  });

  return practiceDbPromise;
}

export async function getLessonPracticeRecords(lessonId: string): Promise<SentencePracticeMap> {
  if (!lessonId) return {};

  try {
    const db = await openPracticeDb();
    const records = await new Promise<SentencePracticeRecord[]>((resolve, reject) => {
      const tx = db.transaction(PRACTICE_STORE_NAME, 'readonly');
      const index = tx.objectStore(PRACTICE_STORE_NAME).index('lessonId');
      const req = index.getAll(IDBKeyRange.only(lessonId));
      req.onsuccess = () => resolve((req.result as SentencePracticeRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const map: SentencePracticeMap = {};
    for (const record of records) {
      map[String(record.sentenceId)] = record;
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Persists SentencePracticeRecord in IndexedDB without ever storing raw audio Blobs.
 * Best Score rule: preserves Math.max(prev.bestScore, newScore), always updates lastResult.
 */
export async function savePracticeEvaluation(
  lessonId: string,
  sentenceId: string | number,
  result: PronunciationResult,
): Promise<SentencePracticeRecord> {
  const key = buildPracticeRecordKey(lessonId, sentenceId);
  const scoredValue = result.isSpeechValid ? Math.max(0, Math.min(100, Math.round(result.accuracyPercent))) : 0;

  let existing: SentencePracticeRecord | undefined;
  try {
    const db = await openPracticeDb();
    existing = await new Promise<SentencePracticeRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(PRACTICE_STORE_NAME, 'readonly');
      const req = tx.objectStore(PRACTICE_STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as SentencePracticeRecord | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    existing = undefined;
  }

  const bestScore = Math.max(existing?.bestScore ?? 0, scoredValue);
  const nextRecord: SentencePracticeRecord = {
    key,
    lessonId,
    sentenceId,
    bestScore,
    completed: bestScore >= PASS_SCORE_THRESHOLD,
    lastResult: result,
    updatedAt: Date.now(),
  };

  try {
    const db = await openPracticeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PRACTICE_STORE_NAME, 'readwrite');
      tx.objectStore(PRACTICE_STORE_NAME).put(nextRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully return in-memory record if IndexedDB quota/private mode blocks writes
  }

  return nextRecord;
}

interface ErrorResponsePayload {
  code?: unknown;
  error?: unknown;
}

function mapServerErrorCode(rawCode: unknown, status: number): PronunciationErrorCode {
  if (
    rawCode === 'MISSING_KEY' ||
    rawCode === 'INVALID_KEY' ||
    rawCode === 'RATE_LIMIT' ||
    rawCode === 'TIMEOUT' ||
    rawCode === 'NETWORK_ERROR' ||
    rawCode === 'INVALID_AUDIO'
  ) {
    return rawCode;
  }
  if (status === 401) return 'INVALID_KEY';
  if (status === 429) return 'RATE_LIMIT';
  if (status === 504) return 'TIMEOUT';
  if (status === 400 || status === 413) return 'INVALID_AUDIO';
  return 'NETWORK_ERROR';
}

export interface EvaluatePronunciationParams {
  audioBlob: Blob;
  mimeType: string;
  targetText: string;
  signal?: AbortSignal;
}

export async function evaluatePronunciation({
  audioBlob,
  mimeType,
  targetText,
  signal,
}: EvaluatePronunciationParams): Promise<PronunciationResult> {
  if (signal?.aborted) {
    throw new PronunciationEvalError('ABORTED', 'Đã hủy yêu cầu chấm phát âm.');
  }

  let audioBase64: string;
  try {
    audioBase64 = await blobToBase64(audioBlob);
  } catch {
    throw new PronunciationEvalError(
      'INVALID_AUDIO',
      'Không thể đọc dữ liệu bản thu âm. Vui lòng thử thu lại.',
    );
  }

  if (signal?.aborted) {
    throw new PronunciationEvalError('ABORTED', 'Đã hủy yêu cầu chấm phát âm.');
  }

  const storedApiKey = resolveClientGeminiApiKey();

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, EVAL_CLIENT_TIMEOUT_MS);

  try {
    const response = await fetch('/api/pronunciation/evaluate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      // Pass apiKey inside JSON body (no custom header) per spec
      body: JSON.stringify({
        audioBase64,
        mimeType,
        targetText,
        apiKey: storedApiKey,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let payload: ErrorResponsePayload = {};
      try {
        payload = (await response.json()) as ErrorResponsePayload;
      } catch {
        payload = {};
      }
      const code = mapServerErrorCode(payload.code, response.status);
      const message =
        typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : `[HTTP ${response.status}] Không thể chấm phát âm lúc này. Vui lòng bấm Thử lại.`;
      throw new PronunciationEvalError(code, message);
    }

    const data = (await response.json()) as PronunciationResult;
    return data;
  } catch (err) {
    if (err instanceof PronunciationEvalError) {
      throw err;
    }

    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new PronunciationEvalError(
          'TIMEOUT',
          'AI phản hồi quá lâu (hết 30 giây). Bản thu của bạn vẫn được giữ — hãy bấm Thử lại.',
        );
      }
      throw new PronunciationEvalError('ABORTED', 'Đã hủy yêu cầu chấm phát âm.');
    }

    throw new PronunciationEvalError(
      'NETWORK_ERROR',
      'Lỗi kết nối mạng khi gửi bản thu lên AI. Bản thu vẫn được giữ — hãy bấm Thử lại.',
    );
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
