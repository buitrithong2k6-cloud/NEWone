import {
  PASS_SCORE_THRESHOLD,
  PronunciationEvalError,
  type PronunciationErrorCode,
  type PronunciationResult,
  type SentencePracticeMap,
  type SentencePracticeRecord,
} from '../types/pronunciation';
import { blobToBase64 } from './audioRecorderService';
import {
  createIdbConnection,
  idbGet,
  idbGetAll,
  idbPut,
  idbPutBatch,
  isRecord,
} from './idbUtils';
import { resolveClientGeminiApiKey } from './storageService';

const PRACTICE_DB_NAME = 'english_studio_practice_db';
const PRACTICE_DB_VERSION = 1;
const PRACTICE_STORE_NAME = 'sentence_records';
const EVAL_CLIENT_TIMEOUT_MS = 30_000;

const getPracticeDb = createIdbConnection(
  PRACTICE_DB_NAME,
  PRACTICE_DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(PRACTICE_STORE_NAME)) {
      const store = db.createObjectStore(PRACTICE_STORE_NAME, { keyPath: 'key' });
      store.createIndex('lessonId', 'lessonId', { unique: false });
    }
  },
  'Không thể mở cơ sở dữ liệu luyện phát âm.',
);

export function buildPracticeRecordKey(lessonId: string, sentenceId: string | number): string {
  return `${lessonId}::${String(sentenceId)}`;
}

export async function getLessonPracticeRecords(lessonId: string): Promise<SentencePracticeMap> {
  if (!lessonId) return {};

  try {
    const db = await getPracticeDb();
    const records = await new Promise<SentencePracticeRecord[]>((resolve, reject) => {
      const tx = db.transaction(PRACTICE_STORE_NAME, 'readonly');
      const index = tx.objectStore(PRACTICE_STORE_NAME).index('lessonId');
      const req = index.getAll(IDBKeyRange.only(lessonId));
      req.onsuccess = () => resolve((req.result as SentencePracticeRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const map: SentencePracticeMap = {};
    for (const record of records) {
      if (isRecord(record) && isRecord(record.lastResult)) {
        map[String(record.sentenceId)] = record;
      }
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
    existing = await idbGet<SentencePracticeRecord>(getPracticeDb, PRACTICE_STORE_NAME, key);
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
    await idbPut(getPracticeDb, PRACTICE_STORE_NAME, nextRecord);
  } catch {
    // Gracefully return in-memory record if IndexedDB quota/private mode blocks writes
  }

  return nextRecord;
}

export async function getAllPracticeRecords(): Promise<SentencePracticeRecord[]> {
  try {
    const records = await idbGetAll<SentencePracticeRecord>(getPracticeDb, PRACTICE_STORE_NAME);
    return records
      .filter(
        (rec): rec is SentencePracticeRecord =>
          isRecord(rec) &&
          typeof rec.lessonId === 'string' &&
          (typeof rec.sentenceId === 'string' || typeof rec.sentenceId === 'number') &&
          isRecord(rec.lastResult),
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function normalizeSyncedResult(raw: unknown): PronunciationResult | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.accuracyPercent !== 'number' ||
    !Number.isFinite(raw.accuracyPercent) ||
    !Array.isArray(raw.wordChips) ||
    !Array.isArray(raw.feedbackItems)
  ) {
    return null;
  }
  return raw as unknown as PronunciationResult;
}

/**
 * Smart Merge incoming practice records into IndexedDB by key (`${lessonId}::${sentenceId}`):
 * - Preserves bestScore = Math.max(local.bestScore, remote.bestScore)
 * - Recomputes completed = bestScore >= PASS_SCORE_THRESHOLD (75)
 * - Uses lastResult from whichever copy has the newer updatedAt
 */
export async function mergePracticeRecordsFromSync(
  incoming: SentencePracticeRecord[],
): Promise<{ added: number; updated: number }> {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingList = await getAllPracticeRecords();
  const existingByKey = new Map<string, SentencePracticeRecord>();
  for (const rec of existingList) {
    existingByKey.set(rec.key, rec);
  }

  const toWrite: SentencePracticeRecord[] = [];
  let added = 0;
  let updated = 0;

  for (const raw of incoming) {
    if (
      !raw ||
      typeof raw.lessonId !== 'string' ||
      !raw.lessonId.trim() ||
      (typeof raw.sentenceId !== 'string' && typeof raw.sentenceId !== 'number')
    ) {
      continue;
    }

    const validatedResult = normalizeSyncedResult(raw.lastResult);
    if (!validatedResult) continue;

    const key =
      typeof raw.key === 'string' && raw.key.trim()
        ? raw.key.trim()
        : buildPracticeRecordKey(raw.lessonId.trim(), raw.sentenceId);
    const remoteBest =
      typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore)
        ? Math.max(0, Math.min(100, Math.round(raw.bestScore)))
        : 0;
    const remoteUpdatedAt =
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
        ? raw.updatedAt
        : Date.now();

    const normalizedRemote: SentencePracticeRecord = {
      key,
      lessonId: raw.lessonId.trim(),
      sentenceId: raw.sentenceId,
      bestScore: remoteBest,
      completed: remoteBest >= PASS_SCORE_THRESHOLD,
      lastResult: validatedResult,
      updatedAt: remoteUpdatedAt,
    };

    const local = existingByKey.get(key);
    if (!local) {
      existingByKey.set(key, normalizedRemote);
      toWrite.push(normalizedRemote);
      added += 1;
      continue;
    }

    const bestScore = Math.max(local.bestScore, normalizedRemote.bestScore);
    const completed = bestScore >= PASS_SCORE_THRESHOLD;
    const remoteIsNewer = normalizedRemote.updatedAt > local.updatedAt;
    const merged: SentencePracticeRecord = {
      key,
      lessonId: local.lessonId,
      sentenceId: local.sentenceId,
      bestScore,
      completed,
      lastResult: remoteIsNewer ? normalizedRemote.lastResult : local.lastResult,
      updatedAt: Math.max(local.updatedAt, normalizedRemote.updatedAt),
    };

    const changed =
      merged.bestScore !== local.bestScore ||
      merged.completed !== local.completed ||
      remoteIsNewer;

    if (changed) {
      existingByKey.set(key, merged);
      toWrite.push(merged);
      updated += 1;
    }
  }

  await idbPutBatch(
    getPracticeDb,
    PRACTICE_STORE_NAME,
    toWrite,
    'Không thể gộp dữ liệu luyện nói vào IndexedDB.',
  );

  return { added, updated };
}

interface ErrorResponsePayload {
  code?: unknown;
  error?: unknown;
}

export function mapPronunciationErrorCode(rawCode: unknown, status: number): PronunciationErrorCode {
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
      const code = mapPronunciationErrorCode(payload.code, response.status);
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
