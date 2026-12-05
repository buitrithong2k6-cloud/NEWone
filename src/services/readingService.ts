import type {
  ReadingChatRequest,
  ReadingChatResponse,
  ReadingGenre,
  ReadingPassage,
  ReadingProcessRequest,
} from '../types/reading';
import { resolveClientGeminiApiKey } from './storageService';

const PROCESS_TIMEOUT_MS = 45_000;
const CHAT_TIMEOUT_MS = 30_000;
const MAX_TITLE_CHARS = 160;
const MAX_TOPIC_TAG_CHARS = 60;
const MAX_FOLDER_ID_CHARS = 80;
const MAX_FREE_PASSAGE_CHARS = 30_000;

const VALID_GENRES: readonly ReadingGenre[] = ['clinical', 'textbook', 'exam', 'article'];

export type ReadingErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'INVALID_INPUT'
  | 'ABORTED'
  | 'NETWORK_ERROR';

export class ReadingApiError extends Error {
  readonly code: ReadingErrorCode;

  constructor(code: ReadingErrorCode, message: string) {
    super(message);
    this.name = 'ReadingApiError';
    this.code = code;
  }
}

interface ErrorPayload {
  code?: unknown;
  error?: unknown;
}

const KNOWN_CODES: readonly ReadingErrorCode[] = [
  'MISSING_KEY',
  'INVALID_KEY',
  'RATE_LIMIT',
  'TIMEOUT',
  'INVALID_INPUT',
  'NETWORK_ERROR',
];

function mapErrorCode(rawCode: unknown, status: number): ReadingErrorCode {
  if (typeof rawCode === 'string' && KNOWN_CODES.includes(rawCode as ReadingErrorCode)) {
    return rawCode as ReadingErrorCode;
  }
  if (status === 401 || status === 403) return 'INVALID_KEY';
  if (status === 429) return 'RATE_LIMIT';
  if (status === 504) return 'TIMEOUT';
  if (status === 400) return 'INVALID_INPUT';
  return 'NETWORK_ERROR';
}

function createUniqueReadingId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `rd_${crypto.randomUUID()}`;
  }
  return `rd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function splitReadingParagraphs(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const byBlankLines = normalized
    .split(/\n\s*\n+/)
    .map((block) => block.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/\s{2,}/g, ' ').trim())
    .filter((block) => block.length > 0);

  if (byBlankLines.length > 1) {
    return byBlankLines;
  }

  const bySingleLines = normalized
    .split('\n')
    .map((line) => line.replace(/\s{2,}/g, ' ').trim())
    .filter((line) => line.length > 0);

  return bySingleLines.length > 1 ? bySingleLines : byBlankLines;
}

function deriveTitleFromParagraphs(paragraphs: string[]): string {
  const first = paragraphs[0] ?? '';
  if (!first) return 'Bài đọc tự do';
  const firstSentence = first.split(/[.!?]/)[0]?.trim() ?? first;
  const words = firstSentence.split(/\s+/).filter(Boolean).slice(0, 10).join(' ');
  return words ? words.slice(0, MAX_TITLE_CHARS) : 'Bài đọc tự do';
}

function buildReadingAuthHeaders(): Record<string, string> {
  const apiKey = resolveClientGeminiApiKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['x-gemini-api-key'] = apiKey;
  }
  return headers;
}

async function postReadingApi<T>(
  endpoint: string,
  payload: unknown,
  timeoutMs: number,
  messages: {
    aborted: string;
    timeout: string;
    fallbackHttp: (status: number) => string;
    network: string;
  },
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    throw new ReadingApiError('ABORTED', messages.aborted);
  }

  const headers = buildReadingAuthHeaders();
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
      headers,
      body: JSON.stringify(payload),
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
          : messages.fallbackHttp(res.status);
      throw new ReadingApiError(code, msg);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ReadingApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ReadingApiError(
        timedOut ? 'TIMEOUT' : 'ABORTED',
        timedOut ? messages.timeout : messages.aborted,
      );
    }
    throw new ReadingApiError('NETWORK_ERROR', messages.network);
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Tạo ngay bài Đọc tự do (không gọi Gemini API) bằng cách tách đoạn theo dòng trống
 * và đặt `questions: []` để tiết kiệm 100% quota khi chỉ cần đọc & bôi đen nhặt từ.
 */
export function createFreeReadingPassage(
  title: string,
  rawText: string,
  topicTag?: string,
  folderId?: string,
  genre?: ReadingGenre,
): ReadingPassage {
  const trimmedText = rawText.trim();
  if (!trimmedText) {
    throw new ReadingApiError('INVALID_INPUT', 'Vui lòng dán nội dung văn bản tiếng Anh để tạo bài đọc tự do.');
  }
  if (trimmedText.length > MAX_FREE_PASSAGE_CHARS) {
    throw new ReadingApiError(
      'INVALID_INPUT',
      `Văn bản vượt quá giới hạn ${MAX_FREE_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự cho một bài đọc.`,
    );
  }

  const paragraphs = splitReadingParagraphs(trimmedText);
  if (paragraphs.length === 0) {
    throw new ReadingApiError('INVALID_INPUT', 'Không tìm thấy đoạn văn hợp lệ trong văn bản đã nhập.');
  }

  const cleanedTitle = title.trim().slice(0, MAX_TITLE_CHARS) || deriveTitleFromParagraphs(paragraphs);
  const cleanedTag = topicTag?.trim().slice(0, MAX_TOPIC_TAG_CHARS) || undefined;
  const cleanedFolderId = folderId?.trim().slice(0, MAX_FOLDER_ID_CHARS) || undefined;
  const cleanedGenre =
    genre && VALID_GENRES.includes(genre) ? genre : undefined;
  const now = Date.now();

  return {
    id: createUniqueReadingId(),
    title: cleanedTitle,
    mode: 'raw-passage',
    ...(cleanedTag ? { topicTag: cleanedTag } : {}),
    ...(cleanedFolderId ? { folderId: cleanedFolderId } : {}),
    ...(cleanedGenre ? { genre: cleanedGenre } : {}),
    paragraphs,
    questions: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function processReadingWithAi(
  request: ReadingProcessRequest,
  signal?: AbortSignal,
): Promise<ReadingPassage> {
  const passage = await postReadingApi<ReadingPassage>(
    '/api/reading/process',
    request,
    PROCESS_TIMEOUT_MS,
    {
      aborted: 'Đã hủy yêu cầu xử lý bài đọc.',
      timeout: 'AI xử lý bài đọc quá thời gian chờ (45 giây). Vui lòng thử lại.',
      fallbackHttp: (status) => `[HTTP ${status}] Không thể xử lý bài đọc bằng AI lúc này.`,
      network: 'Lỗi kết nối mạng khi gọi AI xử lý bài đọc. Vui lòng thử lại.',
    },
    signal,
  );

  if (!passage || typeof passage.id !== 'string' || !Array.isArray(passage.paragraphs)) {
    throw new ReadingApiError('NETWORK_ERROR', 'Phản hồi bài đọc từ máy chủ không hợp lệ.');
  }

  return passage;
}

export async function sendReadingChatMessage(
  request: ReadingChatRequest,
  signal?: AbortSignal,
): Promise<string> {
  const trimmedMessage = request.message.trim();
  if (!trimmedMessage) {
    throw new ReadingApiError('INVALID_INPUT', 'Vui lòng nhập câu hỏi cho AI Reading Coach.');
  }
  if (!Array.isArray(request.paragraphs) || request.paragraphs.length === 0) {
    throw new ReadingApiError('INVALID_INPUT', 'Thiếu nội dung bài đọc để hỏi đáp với AI.');
  }

  const response = await postReadingApi<ReadingChatResponse>(
    '/api/reading/chat',
    {
      ...request,
      message: trimmedMessage,
    },
    CHAT_TIMEOUT_MS,
    {
      aborted: 'Đã hủy câu hỏi gửi tới AI Reading Coach.',
      timeout: 'AI Reading Coach phản hồi quá thời gian chờ (30 giây). Vui lòng thử lại.',
      fallbackHttp: (status) => `[HTTP ${status}] Không thể kết nối tới AI Reading Coach lúc này.`,
      network: 'Lỗi kết nối mạng khi hỏi đáp với AI Reading Coach. Vui lòng thử lại.',
    },
    signal,
  );

  const reply = typeof response?.reply === 'string' ? response.reply.trim() : '';
  if (!reply) {
    throw new ReadingApiError('NETWORK_ERROR', 'AI Reading Coach không trả về nội dung. Vui lòng thử lại.');
  }

  return reply;
}
