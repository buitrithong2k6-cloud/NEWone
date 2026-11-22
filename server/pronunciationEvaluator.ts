import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  FEEDBACK_CRITERIA_META,
  type FeedbackCriterionKey,
  type FeedbackItem,
  type PronunciationResult,
  type WordScoreChip,
  type WordScoreStatus,
} from '../src/types/pronunciation.ts';

const PRONUNCIATION_MODELS: readonly string[] = [
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
];

const EVAL_TIMEOUT_MS = 25_000;
const MAX_AUDIO_BASE64_LENGTH = 4_800_000;
const MIN_AUDIO_BASE64_LENGTH = 200;

interface RawWordChip {
  word?: unknown;
  status?: unknown;
  note?: unknown;
}

interface RawFeedbackItem {
  key?: unknown;
  label?: unknown;
  comment?: unknown;
}

interface RawPronunciationPayload {
  accuracyPercent?: unknown;
  isSpeechValid?: unknown;
  warningMessage?: unknown;
  wordChips?: unknown;
  feedbackItems?: unknown;
}

export interface EvaluatePronunciationInput {
  audioBase64: unknown;
  mimeType: unknown;
  targetText: unknown;
  apiKey?: unknown;
}

export interface EvaluatePronunciationOutput {
  result: PronunciationResult;
  model: string;
  latencyMs: number;
}

export class PronunciationServerError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'PronunciationServerError';
    this.status = status;
    this.code = code;
  }
}

export function sanitizeEvaluationApiKey(rawKey: unknown): {
  key: string;
  source: 'user' | 'env' | 'none';
} {
  const cleanedUserKey =
    typeof rawKey === 'string'
      ? rawKey.trim().replace(/[^\x21-\x7E]/g, '')
      : '';

  if (
    cleanedUserKey.length > 0 &&
    cleanedUserKey !== 'MY_GEMINI_API_KEY' &&
    cleanedUserKey.startsWith('AIza')
  ) {
    return { key: cleanedUserKey, source: 'user' };
  }

  const cleanedEnvKey = (process.env.GEMINI_API_KEY ?? '')
    .trim()
    .replace(/[^\x21-\x7E]/g, '');

  if (cleanedEnvKey.length > 0 && cleanedEnvKey !== 'MY_GEMINI_API_KEY') {
    return { key: cleanedEnvKey, source: 'env' };
  }

  return { key: '', source: 'none' };
}

export function normalizeAudioMimeType(rawMime: unknown): string {
  if (typeof rawMime !== 'string') return 'audio/webm';
  // Strip any ";codecs=..." or parameters (e.g. "audio/webm;codecs=opus" -> "audio/webm", "audio/mp4;codecs=mp4a.40.2" -> "audio/mp4")
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!base) return 'audio/webm';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  if (base === 'audio/x-wav') return 'audio/wav';
  if (!base.startsWith('audio/')) return 'audio/webm';
  return base;
}

export function stripAudioDataUrlPrefix(raw: string): string {
  const trimmed = raw.trim();
  const dataUrlMatch = /^data:[^;,]+(?:;[^;,]+)*;base64,/i;
  const withoutPrefix = dataUrlMatch.test(trimmed)
    ? trimmed.replace(dataUrlMatch, '')
    : trimmed.startsWith('data:') && trimmed.includes(',')
      ? trimmed.slice(trimmed.indexOf(',') + 1)
      : trimmed;
  return withoutPrefix.replace(/\s+/g, '');
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`MODEL_TIMEOUT: ${label} exceeded ${timeoutMs}ms`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

interface ParsedGoogleError {
  httpStatus: number | null;
  apiStatus: string;
  message: string;
}

function extractGoogleErrorDetails(err: unknown): ParsedGoogleError {
  const obj = err as { status?: unknown; statusCode?: unknown; code?: unknown; message?: unknown } | null;
  let httpStatus: number | null =
    typeof obj?.status === 'number' && obj.status >= 400 && obj.status < 600
      ? obj.status
      : typeof obj?.statusCode === 'number' && obj.statusCode >= 400 && obj.statusCode < 600
        ? obj.statusCode
        : typeof obj?.code === 'number' && obj.code >= 400 && obj.code < 600
          ? obj.code
          : null;

  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof obj?.message === 'string'
        ? obj.message
        : String(err);

  let apiStatus = '';
  let cleanMessage = rawMessage.trim();

  // Attempt to unwrap JSON error payload embedded in SDK Error.message
  const jsonStart = cleanMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(cleanMessage.slice(jsonStart)) as {
        error?: { code?: unknown; message?: unknown; status?: unknown };
      };
      if (parsed?.error && typeof parsed.error === 'object') {
        if (
          httpStatus === null &&
          typeof parsed.error.code === 'number' &&
          parsed.error.code >= 400 &&
          parsed.error.code < 600
        ) {
          httpStatus = parsed.error.code;
        }
        if (typeof parsed.error.status === 'string') {
          apiStatus = parsed.error.status;
        }
        if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
          cleanMessage = parsed.error.message.trim();
        }
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }

  if (httpStatus === null) {
    const statusMatch = rawMessage.match(/\b(400|401|403|404|413|429|500|502|503|504)\b/);
    if (statusMatch) {
      httpStatus = Number(statusMatch[1]);
    }
  }

  return {
    httpStatus,
    apiStatus,
    message: cleanMessage || 'Lỗi không xác định từ Gemini API.',
  };
}

function isBadRequest400Error(err: unknown): boolean {
  const details = extractGoogleErrorDetails(err);
  const lower = details.message.toLowerCase();
  return (
    details.httpStatus === 400 ||
    details.apiStatus === 'INVALID_ARGUMENT' ||
    lower.includes('invalid_argument')
  );
}

function isRetryableModelFallbackError(err: unknown): boolean {
  const details = extractGoogleErrorDetails(err);
  const lower = details.message.toLowerCase();
  return (
    details.httpStatus === 404 ||
    details.apiStatus === 'NOT_FOUND' ||
    lower.includes('model_not_found') ||
    lower.includes('not found for api version') ||
    lower.includes('is not supported for generatecontent') ||
    lower.includes('model_timeout')
  );
}

function normalizeWordStatus(raw: unknown): WordScoreStatus {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'good' || value === 'fair' || value === 'poor') {
    return value;
  }
  if (value === 'correct' || value === 'pass' || value === 'ok') return 'good';
  if (value === 'incorrect' || value === 'wrong' || value === 'missing') return 'poor';
  return 'fair';
}

function sanitizeWordChips(
  rawChips: unknown,
  targetText: string,
  isSpeechValid: boolean,
): WordScoreChip[] {
  if (!isSpeechValid) return [];

  const parsed: WordScoreChip[] = [];
  if (Array.isArray(rawChips)) {
    for (const entry of rawChips) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as RawWordChip;
      const word = typeof item.word === 'string' ? item.word.trim() : '';
      if (!word) continue;

      const status = normalizeWordStatus(item.status);
      const rawNote = typeof item.note === 'string' ? item.note.trim() : '';
      parsed.push({
        word: word.slice(0, 48),
        status,
        ...(rawNote ? { note: rawNote.slice(0, 140) } : {}),
      });
    }
  }

  if (parsed.length > 0) {
    return parsed.slice(0, 80);
  }

  return targetText
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 80)
    .map((word) => ({ word, status: 'fair' as const }));
}

function sanitizeFeedbackItems(rawItems: unknown, isSpeechValid: boolean): FeedbackItem[] {
  const byKey = new Map<FeedbackCriterionKey, string>();

  if (Array.isArray(rawItems)) {
    for (const entry of rawItems) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as RawFeedbackItem;
      const key = typeof item.key === 'string' ? item.key.trim() : '';
      const comment = typeof item.comment === 'string' ? item.comment.trim() : '';
      if (!comment) continue;

      const matchedMeta = FEEDBACK_CRITERIA_META.find((meta) => meta.key === key);
      if (matchedMeta && !byKey.has(matchedMeta.key)) {
        byKey.set(matchedMeta.key, comment.slice(0, 320));
      }
    }
  }

  return FEEDBACK_CRITERIA_META.map((meta) => {
    const existing = byKey.get(meta.key);
    if (existing) {
      return {
        key: meta.key,
        label: meta.label,
        comment: existing,
      };
    }

    const fallbackComment = !isSpeechValid
      ? 'Chưa đủ dữ liệu giọng đọc tiếng Anh rõ ràng để nhận xét tiêu chí này.'
      : meta.key === 'top_priority_fix'
        ? 'Hãy đọc chậm lại một nhịp, nhấn rõ trọng âm chính và giữ trọn âm cuối của từng từ.'
        : 'Đạt mức ổn định, tiếp tục duy trì phát âm rõ ràng ở lần luyện tới.';

    return {
      key: meta.key,
      label: meta.label,
      comment: fallbackComment,
    };
  });
}

function sanitizePronunciationPayload(
  raw: RawPronunciationPayload,
  targetText: string,
): PronunciationResult {
  const isSpeechValid = raw.isSpeechValid === true;
  const rawScore =
    typeof raw.accuracyPercent === 'number' && Number.isFinite(raw.accuracyPercent)
      ? Math.round(raw.accuracyPercent)
      : 0;
  const accuracyPercent = isSpeechValid ? Math.max(0, Math.min(100, rawScore)) : 0;

  const rawWarning = typeof raw.warningMessage === 'string' ? raw.warningMessage.trim() : '';
  const warningMessage = !isSpeechValid
    ? rawWarning ||
      'Không phát hiện giọng đọc tiếng Anh khớp với câu mẫu. Hãy đọc gần micro và thử lại.'
    : rawWarning || undefined;

  return {
    accuracyPercent,
    isSpeechValid,
    ...(warningMessage ? { warningMessage: warningMessage.slice(0, 260) } : {}),
    wordChips: sanitizeWordChips(raw.wordChips, targetText, isSpeechValid),
    feedbackItems: sanitizeFeedbackItems(raw.feedbackItems, isSpeechValid),
  };
}

/**
 * Transparent error classifier:
 * - ONLY reports INVALID_KEY when Google genuinely returns API_KEY_INVALID, "API key not valid", or HTTP 401.
 * - All other errors (400, 403, 404, 429, 500, etc.) preserve the exact [HTTP status] + original Google error message.
 */
export function classifyPronunciationEvalError(err: unknown): {
  status: number;
  code: string;
  error: string;
} {
  if (err instanceof PronunciationServerError) {
    return {
      status: err.status,
      code: err.code,
      error: err.message,
    };
  }

  const rawFull = err instanceof Error ? err.message : String(err);
  const details = extractGoogleErrorDetails(err);
  const combinedLower = `${rawFull} ${details.message} ${details.apiStatus}`.toLowerCase();

  // Strictly check genuine API key invalidity
  const isGenuineInvalidKey =
    details.httpStatus === 401 ||
    combinedLower.includes('api_key_invalid') ||
    combinedLower.includes('api key not valid');

  if (isGenuineInvalidKey) {
    return {
      status: 401,
      code: 'INVALID_KEY',
      error: 'API Key Gemini không hợp lệ. Vui lòng kiểm tra lại trong Cài đặt API Key.',
    };
  }

  if (combinedLower.includes('model_timeout')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      error: '[HTTP 504] AI chấm phát âm quá thời gian chờ (25 giây). Bản thu vẫn được giữ — hãy bấm Thử lại.',
    };
  }

  if (
    details.httpStatus === 429 ||
    details.apiStatus === 'RESOURCE_EXHAUSTED' ||
    combinedLower.includes('resource_exhausted')
  ) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      error: `[HTTP 429] ${details.message}`,
    };
  }

  if (details.httpStatus === 400 || details.apiStatus === 'INVALID_ARGUMENT') {
    return {
      status: 400,
      code: 'INVALID_AUDIO',
      error: `[HTTP 400] ${details.message}`,
    };
  }

  const resolvedStatus = details.httpStatus ?? 502;
  const statusTag = details.apiStatus ? `[HTTP ${resolvedStatus} ${details.apiStatus}]` : `[HTTP ${resolvedStatus}]`;
  return {
    status: resolvedStatus,
    code: 'NETWORK_ERROR',
    error: `${statusTag} ${details.message}`,
  };
}

export async function evaluatePronunciationAudio(
  input: EvaluatePronunciationInput,
): Promise<EvaluatePronunciationOutput> {
  const startedAt = Date.now();
  const targetText =
    typeof input.targetText === 'string' ? input.targetText.trim().slice(0, 600) : '';
  const rawBase64 =
    typeof input.audioBase64 === 'string' ? stripAudioDataUrlPrefix(input.audioBase64) : '';
  const mimeType = normalizeAudioMimeType(input.mimeType);

  if (!targetText) {
    throw new PronunciationServerError(
      400,
      'INVALID_AUDIO',
      '[HTTP 400] Thiếu câu mẫu tiếng Anh để đối chiếu chấm phát âm.',
    );
  }

  if (rawBase64.length < MIN_AUDIO_BASE64_LENGTH) {
    throw new PronunciationServerError(
      400,
      'INVALID_AUDIO',
      '[HTTP 400] Dữ liệu bản thu quá ngắn hoặc bị trống. Hãy thu âm lại.',
    );
  }

  if (rawBase64.length > MAX_AUDIO_BASE64_LENGTH) {
    throw new PronunciationServerError(
      413,
      'INVALID_AUDIO',
      '[HTTP 413] Dung lượng bản thu vượt giới hạn cho phép. Hãy đọc gọn trong tối đa 30 giây.',
    );
  }

  const resolvedKey = sanitizeEvaluationApiKey(input.apiKey);
  if (!resolvedKey.key) {
    throw new PronunciationServerError(
      401,
      'MISSING_KEY',
      'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong Cài đặt (biểu tượng bánh răng).',
    );
  }

  const ai = new GoogleGenAI({
    apiKey: resolvedKey.key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const systemInstruction = [
    'You are a strict, encouraging American English (US) pronunciation coach evaluating a learner audio recording against a target English sentence.',
    'Listen carefully to the ACTUAL audio provided.',
    '1) VALIDITY CHECK: If the audio contains only silence, background noise, unintelligible mumbling, non-English speech, or words completely unrelated to the target sentence, you MUST set isSpeechValid=false, accuracyPercent=0, provide a concise Vietnamese warningMessage explaining why, return empty wordChips [], and still return the 5 feedbackItems.',
    '2) SCORING (when isSpeechValid=true):',
    '- accuracyPercent: integer 0-100 reflecting overall US pronunciation accuracy, intelligibility, word stress, ending sounds, and natural rhythm.',
    '- wordChips: evaluate EVERY word in targetText in exact sequential order. status must be "good" (clear & accurate), "fair" (understandable but slight vowel/stress/ending inaccuracy), or "poor" (mispronounced, omitted, or strongly distorted). For "fair" or "poor" words, add a short Vietnamese "note" (max 12 words) explaining the exact phoneme/stress issue.',
    '- feedbackItems: MUST contain EXACTLY 5 items with these EXACT keys and labels in Vietnamese (each comment concise, practical, 1-2 short sentences in Vietnamese):',
    '  1. key="ending_sounds", label="Phụ âm & Âm cuối (Ending sounds)"',
    '  2. key="vowels_stress", label="Nguyên âm & Trọng âm từ"',
    '  3. key="intonation", label="Ngữ điệu & Nhấn câu"',
    '  4. key="fluency", label="Tốc độ & Độ trôi chảy"',
    '  5. key="top_priority_fix", label="1 lỗi ưu tiên sửa ngay lần đọc tới"',
    'Return strictly valid JSON matching the schema.',
  ].join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      accuracyPercent: { type: Type.INTEGER },
      isSpeechValid: { type: Type.BOOLEAN },
      warningMessage: { type: Type.STRING },
      wordChips: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            status: { type: Type.STRING },
            note: { type: Type.STRING },
          },
          required: ['word', 'status'],
        },
      },
      feedbackItems: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            key: { type: Type.STRING },
            label: { type: Type.STRING },
            comment: { type: Type.STRING },
          },
          required: ['key', 'label', 'comment'],
        },
      },
    },
    required: ['accuracyPercent', 'isSpeechValid', 'wordChips', 'feedbackItems'],
  };

  const userPrompt = `Target US English sentence to evaluate against:\n"${targetText}"`;

  const callModel = async (modelName: string, useMinimalThinking: boolean) =>
    withTimeout(
      ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: rawBase64,
              },
            },
            {
              text: userPrompt,
            },
          ],
        },
        config: {
          systemInstruction,
          maxOutputTokens: 1000,
          ...(useMinimalThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema,
        },
      }),
      EVAL_TIMEOUT_MS,
      `pronunciation:${modelName}`,
    );

  let responseText = '';
  let selectedModel = '';
  let lastError: unknown = null;

  for (const modelName of PRONUNCIATION_MODELS) {
    try {
      let response;
      try {
        response = await callModel(modelName, true);
      } catch (thinkingErr) {
        // On ANY 400 error with thinkingConfig + audio, retry cleanly without thinkingConfig
        if (isBadRequest400Error(thinkingErr)) {
          console.warn(
            `[Gemini Pronunciation] Model "${modelName}" returned 400 with thinkingConfig (mime=${mimeType}), retrying cleanly without thinkingConfig...`,
          );
          response = await callModel(modelName, false);
        } else {
          throw thinkingErr;
        }
      }

      responseText = (response.text ?? '').trim();
      selectedModel = modelName;
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      const errDetails = extractGoogleErrorDetails(err);
      console.error(
        `[Gemini Pronunciation] Model "${modelName}" error (keySource=${resolvedKey.source}, mime=${mimeType}, b64Len=${rawBase64.length}, status=${errDetails.httpStatus ?? 'unknown'}):`,
        errDetails.message,
      );
      if (isRetryableModelFallbackError(err)) {
        continue;
      }
      throw err;
    }
  }

  if (lastError) {
    throw lastError;
  }

  if (!responseText) {
    throw new PronunciationServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] AI không trả về kết quả chấm phát âm. Vui lòng bấm Thử lại.',
    );
  }

  let parsed: RawPronunciationPayload;
  try {
    parsed = JSON.parse(responseText) as RawPronunciationPayload;
  } catch {
    throw new PronunciationServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] Dữ liệu chấm điểm từ AI không đúng định dạng JSON. Vui lòng bấm Thử lại.',
    );
  }

  return {
    result: sanitizePronunciationPayload(parsed, targetText),
    model: selectedModel,
    latencyMs: Date.now() - startedAt,
  };
}
