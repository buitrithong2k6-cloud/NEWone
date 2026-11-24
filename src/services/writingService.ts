import type {
  AskWritingTutorRequest, EvaluateWritingSegmentRequest, GeneratedWritingLessonResponse, WritingCefrLevel,
  WritingHintItem, WritingLesson, WritingSegment, WritingSegmentEvaluation, WritingSegmentIndex,
} from '../types/writing';
import { resolveClientGeminiApiKey } from './storageService';

const GENERATE_TIMEOUT_MS = 30_000;
const EVALUATE_TIMEOUT_MS = 25_000;
const TUTOR_TIMEOUT_MS = 25_000;

export type WritingErrorCode =
  | 'MISSING_KEY' | 'INVALID_KEY' | 'RATE_LIMIT' | 'TIMEOUT' | 'INVALID_INPUT' | 'ABORTED' | 'NETWORK_ERROR';

export class WritingApiError extends Error {
  readonly code: WritingErrorCode;
  constructor(code: WritingErrorCode, message: string) {
    super(message);
    this.name = 'WritingApiError';
    this.code = code;
  }
}

interface ErrorPayload {
  code?: unknown;
  error?: unknown;
}

const KNOWN_CODES: readonly WritingErrorCode[] = [
  'MISSING_KEY', 'INVALID_KEY', 'RATE_LIMIT', 'TIMEOUT', 'INVALID_INPUT', 'NETWORK_ERROR',
];

function mapErrorCode(rawCode: unknown, status: number): WritingErrorCode {
  if (typeof rawCode === 'string' && KNOWN_CODES.includes(rawCode as WritingErrorCode)) {
    return rawCode as WritingErrorCode;
  }
  if (status === 401) return 'INVALID_KEY';
  if (status === 429) return 'RATE_LIMIT';
  if (status === 504) return 'TIMEOUT';
  if (status === 400) return 'INVALID_INPUT';
  return 'NETWORK_ERROR';
}

function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function toSegIdx(idx: number): WritingSegmentIndex {
  return idx === 1 ? 1 : idx === 2 ? 2 : 0;
}

async function postWritingApi<T>(
  endpoint: string,
  payload: Record<string, unknown>,
  timeoutMs: number,
  timeoutMsg: string,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) throw new WritingApiError('ABORTED', 'Đã hủy yêu cầu luyện viết.');

  const apiKey = resolveClientGeminiApiKey();
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, apiKey }),
      signal: controller.signal,
    });

    if (!res.ok) {
      let errBody: ErrorPayload = {};
      try {
        errBody = (await res.json()) as ErrorPayload;
      } catch {
        errBody = {};
      }
      const code = mapErrorCode(errBody.code, res.status);
      const msg =
        typeof errBody.error === 'string' && errBody.error.trim()
          ? errBody.error.trim()
          : `[HTTP ${res.status}] Không thể xử lý yêu cầu luyện viết lúc này.`;
      throw new WritingApiError(code, msg);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof WritingApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new WritingApiError(timedOut ? 'TIMEOUT' : 'ABORTED', timedOut ? timeoutMsg : 'Đã hủy yêu cầu luyện viết.');
    }
    throw new WritingApiError('NETWORK_ERROR', 'Lỗi kết nối mạng khi gọi AI luyện viết. Vui lòng thử lại.');
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function requestGenerateWritingLesson(
  topic: string,
  level: WritingCefrLevel,
  signal?: AbortSignal,
): Promise<WritingLesson> {
  const trimmedTopic = topic.trim();
  if (!trimmedTopic) throw new WritingApiError('INVALID_INPUT', 'Vui lòng nhập chủ đề cần luyện viết.');

  const generated = await postWritingApi<GeneratedWritingLessonResponse>(
    '/api/writing/generate',
    { topic: trimmedTopic, level },
    GENERATE_TIMEOUT_MS,
    'AI tạo bài viết quá thời gian chờ (30 giây). Vui lòng thử lại.',
    signal,
  );

  const now = Date.now();
  const lessonId = createUniqueId('wl');
  const segments = ([0, 1, 2] as const).map((idx): WritingSegment => {
    const src = generated.segments[idx];
    return {
      index: idx,
      label: src?.label?.trim() || `Đoạn ${idx + 1}`,
      vietnamese: src?.vietnamese?.trim() || '',
      userDraft: '',
      mistakeLog: [],
    };
  }) as [WritingSegment, WritingSegment, WritingSegment];

  const hints: WritingHintItem[] = (Array.isArray(generated.hints) ? generated.hints : []).map((h, i) => ({
    id: `${lessonId}_h${i + 1}`,
    vi: h.vi.trim(),
    en: h.en.trim(),
    segmentIndex: toSegIdx(h.segmentIndex),
  }));

  return {
    id: lessonId,
    topic: generated.topic?.trim() || trimmedTopic,
    title: generated.title?.trim() || trimmedTopic,
    level: generated.level || level,
    status: 'in_progress',
    currentSegmentIndex: 0,
    segments,
    hints,
    readAloudCount: 0,
    overallScore: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function requestEvaluateWritingSegment(
  params: EvaluateWritingSegmentRequest,
  signal?: AbortSignal,
): Promise<WritingSegmentEvaluation> {
  return postWritingApi<WritingSegmentEvaluation>(
    '/api/writing/evaluate',
    { ...params },
    EVALUATE_TIMEOUT_MS,
    'AI chấm bài viết quá thời gian chờ (25 giây). Bản nháp vẫn được giữ — hãy thử lại.',
    signal,
  );
}

export async function requestAskWritingTutor(
  payload: AskWritingTutorRequest,
  signal?: AbortSignal,
): Promise<string> {
  const res = await postWritingApi<{ reply?: unknown }>(
    '/api/writing/tutor',
    { ...payload },
    TUTOR_TIMEOUT_MS,
    'AI Tutor phản hồi quá thời gian chờ (25 giây). Vui lòng thử lại.',
    signal,
  );
  const reply = typeof res?.reply === 'string' ? res.reply.trim() : '';
  if (!reply) {
    throw new WritingApiError('NETWORK_ERROR', 'AI Tutor không trả về nội dung. Vui lòng thử lại.');
  }
  return reply;
}
