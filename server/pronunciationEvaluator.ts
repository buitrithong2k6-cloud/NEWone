import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  FEEDBACK_CRITERIA_META,
  type FeedbackCriterionKey,
  type FeedbackItem,
  type PronunciationResult,
  type PronunciationWordIssue,
  type WordScoreChip,
  type WordScoreStatus,
} from '../src/types/pronunciation.ts';

const AUDIO_EVAL_MODELS: readonly string[] = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
];

const COACH_TEXT_MODELS: readonly string[] = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

const EVAL_TIMEOUT_MS = 25_000;
const MAX_AUDIO_BASE64_LENGTH = 4_800_000;
const MIN_AUDIO_BASE64_LENGTH = 200;

interface RawWordChip {
  word?: unknown;
  status?: unknown;
  note?: unknown;
  heardAs?: unknown;
  ipa?: unknown;
}

interface RawWordIssue {
  word?: unknown;
  heardAs?: unknown;
  ipa?: unknown;
  l1Trap?: unknown;
  articulationTip?: unknown;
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
  heardTranscript?: unknown;
  coverageRatio?: unknown;
  isInsufficientAudio?: unknown;
  wordIssues?: unknown;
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

  if (cleanedUserKey.length > 0 && cleanedUserKey !== 'MY_GEMINI_API_KEY') {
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
    details.httpStatus === 503 ||
    details.httpStatus === 429 ||
    details.httpStatus === 404 ||
    details.apiStatus === 'UNAVAILABLE' ||
    details.apiStatus === 'RESOURCE_EXHAUSTED' ||
    details.apiStatus === 'NOT_FOUND' ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('model_not_found') ||
    lower.includes('not found') ||
    lower.includes('model_timeout')
  );
}

function normalizeWordStatus(raw: unknown): WordScoreStatus {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    [
      'correct',
      'close',
      'incorrect',
      'omitted',
      'good',
      'fair',
      'poor',
      'accurate',
      'near',
      'partial',
    ].includes(value)
  ) {
    return value as WordScoreStatus;
  }
  if (value === 'pass' || value === 'ok' || value === 'good' || value === 'accurate' || value === 'correct') {
    return 'correct';
  }
  if (value === 'fair' || value === 'near' || value === 'partial' || value === 'close') {
    return 'close';
  }
  if (value === 'wrong' || value === 'missing' || value === 'poor' || value === 'incorrect') {
    return 'incorrect';
  }
  if (value === 'omitted') {
    return 'omitted';
  }
  return 'close';
}

function sanitizeWordChips(
  rawChips: unknown,
  targetText: string,
  isSpeechValid: boolean,
): WordScoreChip[] {
  if (!isSpeechValid) {
    return targetText
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean)
      .slice(0, 80)
      .map((word) => ({ word, status: 'omitted' as const, note: 'Từ chưa được đọc trong bản ghi âm.' }));
  }

  const parsed: WordScoreChip[] = [];
  if (Array.isArray(rawChips)) {
    for (const entry of rawChips) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as RawWordChip;
      const word = typeof item.word === 'string' ? item.word.trim() : '';
      if (!word) continue;

      const status = normalizeWordStatus(item.status);
      const rawNote = typeof item.note === 'string' ? item.note.trim() : '';
      const heardAs = typeof item.heardAs === 'string' ? item.heardAs.trim() : '';
      const ipa = typeof item.ipa === 'string' ? item.ipa.trim() : '';
      parsed.push({
        word: word.slice(0, 48),
        status,
        ...(rawNote ? { note: rawNote.slice(0, 140) } : {}),
        ...(heardAs ? { heardAs: heardAs.slice(0, 48) } : {}),
        ...(ipa ? { ipa: ipa.slice(0, 60) } : {}),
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
    .map((word) => ({ word, status: 'close' as const }));
}

function sanitizeWordIssues(rawIssues: unknown): PronunciationWordIssue[] {
  if (!Array.isArray(rawIssues)) return [];
  const issues: PronunciationWordIssue[] = [];
  for (const entry of rawIssues) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as RawWordIssue;
    const word = typeof item.word === 'string' ? item.word.trim() : '';
    const heardAs = typeof item.heardAs === 'string' ? item.heardAs.trim() : '';
    const ipa = typeof item.ipa === 'string' ? item.ipa.trim() : '';
    const l1Trap = typeof item.l1Trap === 'string' ? item.l1Trap.trim() : '';
    const articulationTip = typeof item.articulationTip === 'string' ? item.articulationTip.trim() : '';
    if (!word) continue;
    issues.push({
      word: word.slice(0, 48),
      heardAs: heardAs.slice(0, 48),
      ipa: ipa.slice(0, 60),
      l1Trap: l1Trap.slice(0, 200),
      articulationTip: articulationTip.slice(0, 200),
    });
    if (issues.length >= 4) break;
  }
  return issues;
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
  const isInsufficientAudio = raw.isInsufficientAudio === true;
  const rawCoverage =
    typeof raw.coverageRatio === 'number' && Number.isFinite(raw.coverageRatio)
      ? Math.max(0, Math.min(1, raw.coverageRatio))
      : 1;
  const coverageRatio = isInsufficientAudio ? 0 : rawCoverage;

  const isSpeechValid = raw.isSpeechValid === true && !isInsufficientAudio && coverageRatio >= 0.3;
  const rawScore =
    typeof raw.accuracyPercent === 'number' && Number.isFinite(raw.accuracyPercent)
      ? Math.round(raw.accuracyPercent)
      : 0;

  // Hard Guard & Strict Scoring: if insufficient audio or coverage ratio < 0.3, score = 0
  const accuracyPercent = isSpeechValid ? Math.max(0, Math.min(100, rawScore)) : 0;

  const rawWarning = typeof raw.warningMessage === 'string' ? raw.warningMessage.trim() : '';
  const warningMessage =
    !isSpeechValid || isInsufficientAudio || coverageRatio < 0.3
      ? rawWarning || 'Chưa nghe rõ đủ câu — vui lòng đọc trọn câu và thử lại.'
      : rawWarning || undefined;

  const heardTranscript = typeof raw.heardTranscript === 'string' ? raw.heardTranscript.trim().slice(0, 500) : '';
  const wordIssues = sanitizeWordIssues(raw.wordIssues);

  return {
    accuracyPercent,
    isSpeechValid: isSpeechValid && accuracyPercent > 0,
    ...(warningMessage ? { warningMessage: warningMessage.slice(0, 260) } : {}),
    wordChips: sanitizeWordChips(raw.wordChips, targetText, isSpeechValid),
    feedbackItems: sanitizeFeedbackItems(raw.feedbackItems, isSpeechValid),
    ...(heardTranscript ? { heardTranscript } : {}),
    coverageRatio,
    isInsufficientAudio: !isSpeechValid || isInsufficientAudio || coverageRatio < 0.3,
    ...(wordIssues.length > 0 ? { wordIssues } : {}),
  };
}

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

  if (
    details.httpStatus === 503 ||
    combinedLower.includes('503') ||
    combinedLower.includes('unavailable') ||
    combinedLower.includes('overloaded') ||
    combinedLower.includes('high demand')
  ) {
    return {
      status: 503,
      code: 'OVERLOADED',
      error: '[HTTP 503] Hệ thống AI đang quá tải (High demand / 503). Vui lòng bấm Thử lại.',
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
    'You are a strict, objective American English (US) pronunciation evaluator and expert coach evaluating a learner audio recording against a target English sentence.',
    'You must follow a strict 2-step evaluation process:',
    'Step 1 (Heard Transcript): Listen honestly and transcribe verbatim what you ACTUALLY hear in the audio recording into `heardTranscript` (including slurred words, wrong pronunciations, or mumbling. If silent or background noise only, output empty string "").',
    'Step 2 (Word-by-word Alignment & Omitted Check): Compare each word in targetText against `heardTranscript`. ANY word from targetText NOT actually spoken by the learner in the audio recording MUST be marked with status="omitted" — ABSOLUTELY DO NOT hallucinate or auto-fill words from targetText as "correct" or "close" if the user did not say them, and DO NOT evaluate ending sounds or articulation for unread words.',
    'Hard Guard & Scoring Rules:',
    '- Calculate `coverageRatio`: the ratio of words actually spoken by the learner vs total words in targetText (0.0 to 1.0).',
    '- If the audio is silent, background noise only, or `coverageRatio < 0.3` (learner spoke fewer than 30% of the words), you MUST set `isInsufficientAudio=true`, `accuracyPercent=0`, `coverageRatio` (actual ratio), `warningMessage="Chưa nghe rõ đủ câu — vui lòng đọc trọn câu và thử lại."`, `wordChips` (all marked as "omitted"), and empty `wordIssues` [].',
    '- For valid recordings where coverageRatio >= 0.3: `score = Math.round(coverageRatio * average_accuracy_of_spoken_words)`. `isSpeechValid=true`. `isInsufficientAudio=false`. `accuracyPercent` (0-100).',
    '- wordChips: array for EVERY word in targetText in exact sequential order. status must be "correct" (clear & accurate), "close" (minor accent/vowel/stress imperfection), "incorrect" (wrong pronunciation/distorted), or "omitted" (not spoken). Include a short Vietnamese "note" for non-correct words.',
    '- wordIssues: pick the top 3-4 worst mispronounced or swallowed words. Provide word, heardAs, ipa (standard US IPA), l1Trap (Vietnamese-English transfer habit causing the error), and articulationTip (short tongue/lips/airflow tip to fix instantly).',
    '- feedbackItems: EXACTLY 5 items with keys: ending_sounds, vowels_stress, intonation, fluency, top_priority_fix.',
    'Return strictly valid JSON matching the schema.',
  ].join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      accuracyPercent: { type: Type.INTEGER },
      isSpeechValid: { type: Type.BOOLEAN },
      warningMessage: { type: Type.STRING },
      heardTranscript: { type: Type.STRING },
      coverageRatio: { type: Type.NUMBER },
      isInsufficientAudio: { type: Type.BOOLEAN },
      wordChips: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            status: { type: Type.STRING },
            note: { type: Type.STRING },
            heardAs: { type: Type.STRING },
            ipa: { type: Type.STRING },
          },
          required: ['word', 'status'],
        },
      },
      wordIssues: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            heardAs: { type: Type.STRING },
            ipa: { type: Type.STRING },
            l1Trap: { type: Type.STRING },
            articulationTip: { type: Type.STRING },
          },
          required: ['word', 'heardAs', 'ipa', 'l1Trap', 'articulationTip'],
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
    required: [
      'accuracyPercent',
      'isSpeechValid',
      'coverageRatio',
      'isInsufficientAudio',
      'wordChips',
      'wordIssues',
      'feedbackItems',
    ],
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
          maxOutputTokens: 1200,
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

  for (const modelName of AUDIO_EVAL_MODELS) {
    try {
      let response;
      try {
        response = await callModel(modelName, true);
      } catch (thinkingErr) {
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
        await new Promise((resolve) => setTimeout(resolve, 300));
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

export interface AskSpeakingCoachInput {
  targetText: unknown;
  heardTranscript?: unknown;
  score?: unknown;
  wordIssues?: unknown;
  history?: unknown;
  question: unknown;
  apiKey?: unknown;
}

export interface AskSpeakingCoachOutput {
  result: {
    answer: string;
  };
  model: string;
  latencyMs: number;
}

export async function askSpeakingCoach(
  input: AskSpeakingCoachInput,
): Promise<AskSpeakingCoachOutput> {
  const startedAt = Date.now();
  const targetText = typeof input.targetText === 'string' ? input.targetText.trim().slice(0, 500) : '';
  const heardTranscript = typeof input.heardTranscript === 'string' ? input.heardTranscript.trim().slice(0, 500) : '';
  const score = typeof input.score === 'number' ? input.score : 0;
  const question = typeof input.question === 'string' ? input.question.trim().slice(0, 600) : '';

  if (!question) {
    throw new PronunciationServerError(400, 'INVALID_REQUEST', 'Thiếu câu hỏi cho AI Coach.');
  }

  const rawKey = sanitizeEvaluationApiKey(input.apiKey);
  if (!rawKey.key) {
    throw new PronunciationServerError(401, 'MISSING_KEY', 'Chưa có Gemini API Key.');
  }

  const ai = new GoogleGenAI({
    apiKey: rawKey.key,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });

  const history = Array.isArray(input.history)
    ? input.history
        .slice(-8)
        .map((h) => {
          if (!h || typeof h !== 'object') return null;
          const item = h as Record<string, unknown>;
          const role = item.role === 'user' ? 'user' : 'assistant';
          const text = typeof item.text === 'string' ? item.text.trim().slice(0, 400) : '';
          return text ? { role, text } : null;
        })
        .filter(Boolean)
    : [];

  const wordIssues = Array.isArray(input.wordIssues) ? input.wordIssues.slice(0, 4) : [];

  const systemInstruction = [
    'You are an expert American English pronunciation coach (AI Coach).',
    'Answer the learner in modern, concise Vietnamese.',
    'Rules:',
    '- Maximum 3 short bullet points using `- ` (NEVER use `* `).',
    '- Focus strictly on mouth shape (khẩu hình), linking sounds (nối âm), word stress (trọng âm), and intonation (ngữ điệu).',
    '- Keep explanations practical, encouraging, and easy to apply immediately.',
  ].join('\n');

  const contextPrompt = [
    `Target Sentence: "${targetText}"`,
    `Heard Transcript: "${heardTranscript || '(không rõ)'}"`,
    `Score: ${score}%`,
    wordIssues.length > 0 ? `Word Issues: ${JSON.stringify(wordIssues)}` : '',
    `User Question: "${question}"`,
  ].filter(Boolean).join('\n');

  const contents = [
    ...history.map((h) => ({
      role: h?.role === 'user' ? 'user' : 'model',
      parts: [{ text: h?.text ?? '' }],
    })),
    {
      role: 'user',
      parts: [{ text: contextPrompt }],
    },
  ];

  let responseText = '';
  let selectedModel = '';
  let lastErr: unknown = null;

  for (const modelName of COACH_TEXT_MODELS) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            maxOutputTokens: 800,
          },
        }),
        20_000,
        `coach:${modelName}`,
      );
      responseText = (response.text ?? '').trim();
      selectedModel = modelName;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (isRetryableModelFallbackError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw err;
    }
  }

  if (lastErr) throw lastErr;
  if (!responseText) {
    throw new PronunciationServerError(502, 'NETWORK_ERROR', 'AI Coach không phản hồi.');
  }

  return {
    result: { answer: responseText },
    model: selectedModel,
    latencyMs: Date.now() - startedAt,
  };
}
