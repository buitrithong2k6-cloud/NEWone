import { getStoredGeminiApiKey } from '../../services/storageService';
import { cleanTranslationOutput, sanitizeLatexContent } from './aiTextSanitizer';
import {
  getCachedGrammarAiResponse,
  getCachedGrammarTranslation,
  setCachedGrammarAiResponse,
  setCachedGrammarTranslation,
} from './grammarStorage';
import type {
  GrammarDiagnoseRequest,
  GrammarDiagnoseResponse,
  GrammarSummarizeRequest,
  GrammarSummarizeResponse,
  GrammarTranslateRequest,
  GrammarTranslateResponse,
} from './grammarTypes';

const CLIENT_TRANSLATE_TIMEOUT_MS = 10_000;
const CLIENT_AI_ANALYSIS_TIMEOUT_MS = 15_000;

const inFlightRequests = new Map<string, Promise<string>>();

export class GrammarServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'GrammarServiceError';
    this.status = status;
    this.code = code;
  }
}

export interface GrammarAiCallOptions {
  bypassCache?: boolean;
  signal?: AbortSignal;
}

/**
 * Compact deterministic FNV-1a hash so localStorage FIFO cache keys stay tiny and collision-resistant.
 */
function hashCacheKey(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function normalizeForKey(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildTranslateCacheKey(req: GrammarTranslateRequest): string {
  const signature = `${normalizeForKey(req.text)}||${normalizeForKey(req.context)}`;
  return `tr_${hashCacheKey(signature)}`;
}

function buildDiagnoseCacheKey(req: GrammarDiagnoseRequest): string {
  const signature = [
    req.questionType,
    normalizeForKey(req.questionPrompt),
    normalizeForKey(req.userAnswer),
    normalizeForKey(req.correctAnswer),
  ].join('||');
  return `dg_${hashCacheKey(signature)}`;
}

function buildSummarizeCacheKey(req: GrammarSummarizeRequest): string {
  const itemsSig = req.wrongItems
    .map(
      (item) =>
        `${normalizeForKey(item.prompt)}>${normalizeForKey(item.userAnswer)}!${normalizeForKey(item.correctAnswer)}`,
    )
    .sort()
    .join('|');
  const signature = `${normalizeForKey(req.topicTitle)}||${itemsSig}`;
  return `sm_${hashCacheKey(signature)}`;
}

async function postGrammarJson<TResponse>(
  endpoint: string,
  payload: unknown,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<TResponse> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new GrammarServiceError(0, 'ABORTED', 'Yêu cầu đã bị hủy.');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const storedApiKey = getStoredGeminiApiKey();
    if (storedApiKey) {
      headers['x-gemini-api-key'] = storedApiKey;
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const errObj =
        data && typeof data === 'object'
          ? (data as { code?: unknown; error?: unknown })
          : {};
      const code = typeof errObj.code === 'string' ? errObj.code : 'NETWORK_ERROR';
      const message =
        typeof errObj.error === 'string' && errObj.error.trim()
          ? errObj.error.trim()
          : `Yêu cầu AI thất bại (HTTP ${response.status}).`;
      throw new GrammarServiceError(response.status, code, message);
    }

    return data as TResponse;
  } catch (err: unknown) {
    if (err instanceof GrammarServiceError) {
      throw err;
    }
    if (timedOut) {
      throw new GrammarServiceError(
        504,
        'TIMEOUT',
        'AI phản hồi quá thời gian chờ. Vui lòng thử lại.',
      );
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GrammarServiceError(0, 'ABORTED', 'Yêu cầu đã bị hủy.');
    }
    throw new GrammarServiceError(
      0,
      'NETWORK_ERROR',
      'Không thể kết nối tới máy chủ AI. Vui lòng kiểm tra kết nối mạng.',
    );
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Translates an English grammar sentence/phrase to Vietnamese.
 * Checks local FIFO cache (`es_gm_translations`) first for 0ms instant hits.
 */
export async function translateGrammarSentence(
  request: GrammarTranslateRequest,
  options: GrammarAiCallOptions = {},
): Promise<GrammarTranslateResponse> {
  const text = request.text.trim();
  if (!text) {
    throw new GrammarServiceError(400, 'INVALID_INPUT', 'Thiếu câu tiếng Anh cần dịch.');
  }

  const cacheKey = buildTranslateCacheKey({ text, context: request.context });
  if (!options.bypassCache) {
    const cached = getCachedGrammarTranslation(cacheKey);
    if (cached) {
      return { translation: cached };
    }
  }

  const flightKey = `translate:${cacheKey}`;
  if (!options.bypassCache && !options.signal) {
    const pending = inFlightRequests.get(flightKey);
    if (pending) {
      return { translation: await pending };
    }
  }

  const run = async (): Promise<string> => {
    const res = await postGrammarJson<GrammarTranslateResponse>(
      '/api/grammar/translate',
      {
        text,
        ...(request.context?.trim() ? { context: request.context.trim() } : {}),
      },
      CLIENT_TRANSLATE_TIMEOUT_MS,
      options.signal,
    );

    const cleaned = cleanTranslationOutput(res?.translation ?? '');
    if (!cleaned) {
      throw new GrammarServiceError(502, 'NETWORK_ERROR', 'AI không trả về bản dịch hợp lệ.');
    }

    setCachedGrammarTranslation(cacheKey, cleaned);
    return cleaned;
  };

  const promise = run();
  if (!options.signal) {
    inFlightRequests.set(flightKey, promise);
  }

  try {
    const translation = await promise;
    return { translation };
  } finally {
    if (inFlightRequests.get(flightKey) === promise) {
      inFlightRequests.delete(flightKey);
    }
  }
}

/**
 * Diagnoses a specific wrong grammar question in concise Vietnamese.
 * Checks local FIFO cache (`es_gm_ai_cache`) first for 0ms instant hits.
 */
export async function diagnoseGrammarAnswer(
  request: GrammarDiagnoseRequest,
  options: GrammarAiCallOptions = {},
): Promise<GrammarDiagnoseResponse> {
  const questionPrompt = request.questionPrompt.trim();
  const correctAnswer = request.correctAnswer.trim();
  if (!questionPrompt || !correctAnswer) {
    throw new GrammarServiceError(
      400,
      'INVALID_INPUT',
      'Thiếu nội dung câu hỏi hoặc đáp án chuẩn để phân tích.',
    );
  }

  const cacheKey = buildDiagnoseCacheKey(request);
  if (!options.bypassCache) {
    const cached = getCachedGrammarAiResponse(cacheKey);
    if (cached) {
      return { diagnosis: cached };
    }
  }

  const flightKey = `diagnose:${cacheKey}`;
  if (!options.bypassCache && !options.signal) {
    const pending = inFlightRequests.get(flightKey);
    if (pending) {
      return { diagnosis: await pending };
    }
  }

  const run = async (): Promise<string> => {
    const res = await postGrammarJson<GrammarDiagnoseResponse>(
      '/api/grammar/diagnose',
      {
        questionPrompt,
        questionType: request.questionType,
        ...(request.options && request.options.length > 0 ? { options: request.options } : {}),
        userAnswer: request.userAnswer,
        correctAnswer,
        ...(request.topicTitle?.trim() ? { topicTitle: request.topicTitle.trim() } : {}),
        ...(request.existingExplanation?.trim()
          ? { existingExplanation: request.existingExplanation.trim() }
          : {}),
      },
      CLIENT_AI_ANALYSIS_TIMEOUT_MS,
      options.signal,
    );

    const cleaned = sanitizeLatexContent(res?.diagnosis ?? '');
    if (!cleaned) {
      throw new GrammarServiceError(502, 'NETWORK_ERROR', 'AI không trả về phân tích lỗi sai hợp lệ.');
    }

    setCachedGrammarAiResponse(cacheKey, cleaned);
    return cleaned;
  };

  const promise = run();
  if (!options.signal) {
    inFlightRequests.set(flightKey, promise);
  }

  try {
    const diagnosis = await promise;
    return { diagnosis };
  } finally {
    if (inFlightRequests.get(flightKey) === promise) {
      inFlightRequests.delete(flightKey);
    }
  }
}

/**
 * Summarizes recurring grammar mistakes in a topic + 3 memorable rules.
 * Checks local FIFO cache (`es_gm_ai_cache`) first for 0ms instant hits.
 */
export async function summarizeGrammarMistakes(
  request: GrammarSummarizeRequest,
  options: GrammarAiCallOptions = {},
): Promise<GrammarSummarizeResponse> {
  if (!Array.isArray(request.wrongItems) || request.wrongItems.length === 0) {
    throw new GrammarServiceError(
      400,
      'INVALID_INPUT',
      'Chưa có câu làm sai nào trong chuyên đề để tổng kết.',
    );
  }

  const cacheKey = buildSummarizeCacheKey(request);
  if (!options.bypassCache) {
    const cached = getCachedGrammarAiResponse(cacheKey);
    if (cached) {
      return { summary: cached };
    }
  }

  const flightKey = `summarize:${cacheKey}`;
  if (!options.bypassCache && !options.signal) {
    const pending = inFlightRequests.get(flightKey);
    if (pending) {
      return { summary: await pending };
    }
  }

  const run = async (): Promise<string> => {
    const res = await postGrammarJson<GrammarSummarizeResponse>(
      '/api/grammar/summarize',
      {
        topicTitle: request.topicTitle.trim(),
        ...(typeof request.totalQuestions === 'number'
          ? { totalQuestions: request.totalQuestions }
          : {}),
        ...(typeof request.correctCount === 'number'
          ? { correctCount: request.correctCount }
          : {}),
        wrongItems: request.wrongItems,
      },
      CLIENT_AI_ANALYSIS_TIMEOUT_MS,
      options.signal,
    );

    const cleaned = sanitizeLatexContent(res?.summary ?? '');
    if (!cleaned) {
      throw new GrammarServiceError(502, 'NETWORK_ERROR', 'AI không trả về bản tổng kết hợp lệ.');
    }

    setCachedGrammarAiResponse(cacheKey, cleaned);
    return cleaned;
  };

  const promise = run();
  if (!options.signal) {
    inFlightRequests.set(flightKey, promise);
  }

  try {
    const summary = await promise;
    return { summary };
  } finally {
    if (inFlightRequests.get(flightKey) === promise) {
      inFlightRequests.delete(flightKey);
    }
  }
}

export interface GrammarFollowUpTurn {
  role: 'user' | 'ai';
  text: string;
}

export interface GrammarFollowUpRequest {
  questionPrompt: string;
  userAnswer: string;
  correctAnswer: string;
  initialDiagnosis?: string;
  history?: GrammarFollowUpTurn[];
  userMessage: string;
}

export interface GrammarFollowUpResponse {
  reply: string;
}

/**
 * Asks a concise follow-up question about the current grammar item via POST /api/grammar/ask.
 */
export async function askGrammarFollowUp(
  request: GrammarFollowUpRequest,
  options: GrammarAiCallOptions = {},
): Promise<GrammarFollowUpResponse> {
  const questionPrompt = request.questionPrompt.trim();
  const userMessage = request.userMessage.trim();
  if (!questionPrompt || !userMessage) {
    throw new GrammarServiceError(
      400,
      'INVALID_INPUT',
      'Vui lòng nhập câu hỏi cần giải đáp về điểm ngữ pháp này.',
    );
  }

  const res = await postGrammarJson<GrammarFollowUpResponse>(
    '/api/grammar/ask',
    {
      questionPrompt,
      userAnswer: request.userAnswer,
      correctAnswer: request.correctAnswer,
      ...(request.initialDiagnosis?.trim()
        ? { initialDiagnosis: request.initialDiagnosis.trim() }
        : {}),
      ...(Array.isArray(request.history) && request.history.length > 0
        ? { history: request.history }
        : {}),
      userMessage,
    },
    CLIENT_AI_ANALYSIS_TIMEOUT_MS,
    options.signal,
  );

  const cleaned = sanitizeLatexContent(res?.reply ?? '');
  if (!cleaned) {
    throw new GrammarServiceError(
      502,
      'NETWORK_ERROR',
      'AI không trả về câu trả lời hợp lệ. Vui lòng thử lại.',
    );
  }

  return { reply: cleaned };
}
