import {
  cleanTranslationOutput,
  sanitizeLatexContent,
} from '../src/modules/grammar/aiTextSanitizer.ts';
import type {
  GrammarDiagnoseResponse,
  GrammarQuestionType,
  GrammarSummarizeResponse,
  GrammarTranslateResponse,
} from '../src/modules/grammar/grammarTypes.ts';
import {
  buildTierGenerationConfig,
  callGeminiWithFallback,
  extractGeminiHttpStatus,
  FAST_LOOKUP_TIMEOUT_MS,
  getInteractiveTimeoutMs,
  isGeminiAuthError,
  normalizeAiTier,
  type AiTier,
  type GeminiAuthOptions,
} from './geminiModels.ts';

const TRANSLATE_MAX_OUTPUT_TOKENS = 160;
const DIAGNOSE_MAX_OUTPUT_TOKENS = 512;
const SUMMARIZE_MAX_OUTPUT_TOKENS = 700;
const ASK_MAX_OUTPUT_TOKENS = 450;

const MAX_TRANSLATE_TEXT_CHARS = 1_000;
const MAX_TRANSLATE_CONTEXT_CHARS = 500;
const MAX_PROMPT_CHARS = 1_200;
const MAX_ANSWER_CHARS = 500;
const MAX_TOPIC_TITLE_CHARS = 160;
const MAX_EXPLANATION_CHARS = 600;
const MAX_DIAGNOSIS_CHARS = 2_000;
const MAX_USER_MESSAGE_CHARS = 600;
const MAX_HISTORY_TURNS = 10;
const MAX_HISTORY_TEXT_CHARS = 600;
const MAX_WRONG_ITEMS = 30;

export class GrammarServerError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'GrammarServerError';
    this.status = status;
    this.code = code;
  }
}

export interface GrammarEngineResult<T> {
  result: T;
  model: string;
  latencyMs: number;
}

export interface GrammarTranslateInput {
  text?: unknown;
  context?: unknown;
}

export interface GrammarDiagnoseInput {
  questionPrompt?: unknown;
  questionType?: unknown;
  options?: unknown;
  userAnswer?: unknown;
  correctAnswer?: unknown;
  topicTitle?: unknown;
  existingExplanation?: unknown;
  tier?: unknown;
}

export interface GrammarSummarizeInput {
  topicTitle?: unknown;
  totalQuestions?: unknown;
  correctCount?: unknown;
  wrongItems?: unknown;
  tier?: unknown;
}

export interface GrammarFollowUpTurn {
  role: 'user' | 'ai';
  text: string;
}

export interface GrammarFollowUpInput {
  questionPrompt?: unknown;
  userAnswer?: unknown;
  correctAnswer?: unknown;
  initialDiagnosis?: unknown;
  history?: unknown;
  userMessage?: unknown;
  tier?: unknown;
}

export interface GrammarFollowUpResponse {
  reply: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanStr(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function classifyGrammarEngineError(err: unknown): {
  status: number;
  code: string;
  error: string;
} {
  if (err instanceof GrammarServerError) {
    return { status: err.status, code: err.code, error: err.message };
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const status = extractGeminiHttpStatus(err);
  const lower = rawMessage.toLowerCase();

  if (isGeminiAuthError(status, rawMessage)) {
    return {
      status: 401,
      code: 'INVALID_KEY',
      error: 'API Key Gemini cá nhân không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại trong Cài đặt.',
    };
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      error: 'Gemini API vượt quá giới hạn lượt gọi (429). Vui lòng thử lại sau giây lát.',
    };
  }
  if (status === 503 || lower.includes('unavailable') || lower.includes('overloaded') || lower.includes('high demand')) {
    return {
      status: 503,
      code: 'OVERLOADED',
      error: 'Gemini AI hiện đang quá tải (503). Vui lòng thử lại.',
    };
  }
  if (
    status === 504 ||
    lower.includes('model_timeout') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return {
      status: 504,
      code: 'TIMEOUT',
      error: 'AI phản hồi quá thời gian chờ. Vui lòng bấm Thử lại.',
    };
  }
  if (status === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      error: 'Model Gemini tạm thời không khả dụng (404). Vui lòng thử lại.',
    };
  }
  if (status === 400 || lower.includes('invalid_argument')) {
    return {
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Yêu cầu gửi đến AI không hợp lệ (400).',
    };
  }

  return {
    status: 502,
    code: 'NETWORK_ERROR',
    error: 'Không thể kết nối tới Gemini AI. Vui lòng kiểm tra mạng và thử lại.',
  };
}

/**
 * Executes a grammar AI call via AI Core v2.1 (`callGeminiWithFallback`):
 * - Uses dynamic ListModels model chain for the requested tier (fast / advanced / deep)
 * - Uses `buildTierGenerationConfig` with built-in 400 thinkingConfig auto-retry
 * - Stops immediately on 401/403 API key errors and fails over on timeout/404/429/5xx/empty
 * - Supports automatic 429 fallback to `serverFallbackKey` on `fast` tier
 */
async function runGrammarGemini(options: {
  apiKey: string;
  serverFallbackKey?: string;
  tier: AiTier;
  systemInstruction: string;
  prompt: string;
  maxOutputTokens: number;
  timeoutMs: number;
  perAttemptTimeoutMs: number;
  operationLabel: string;
  emptyErrorMessage: string;
}): Promise<{ text: string; model: string; latencyMs: number }> {
  const trimmedKey = options.apiKey.trim();
  if (!trimmedKey) {
    throw new GrammarServerError(
      401,
      'MISSING_KEY',
      'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).',
    );
  }

  try {
    const { data: text, usedModel, latencyMs } = await callGeminiWithFallback<string>({
      apiKey: trimmedKey,
      serverFallbackKey: options.serverFallbackKey,
      tier: options.tier,
      timeoutMs: options.timeoutMs,
      perAttemptTimeoutMs: options.perAttemptTimeoutMs,
      maxMatchesPerKeyword: 1,
      operationLabel: options.operationLabel,
      execute: async (ai, modelId, signal) => {
        const response = await ai.models.generateContent({
          model: modelId,
          contents: options.prompt,
          config: buildTierGenerationConfig(options.tier, modelId, {
            systemInstruction: options.systemInstruction,
            maxOutputTokens: options.maxOutputTokens,
            abortSignal: signal,
          }),
        });
        const output = (response.text ?? '').trim();
        if (!output) {
          throw new Error(`EMPTY_RESPONSE: ${modelId} returned empty text (502)`);
        }
        return output;
      },
    });

    return {
      text,
      model: usedModel,
      latencyMs,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status = extractGeminiHttpStatus(err);

    if (isGeminiAuthError(status, message)) {
      throw new GrammarServerError(
        401,
        'INVALID_KEY',
        'API Key Gemini cá nhân không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại trong Cài đặt.',
      );
    }

    if (message.includes('EMPTY_RESPONSE:')) {
      throw new GrammarServerError(502, 'NETWORK_ERROR', options.emptyErrorMessage);
    }

    throw err;
  }
}

/**
 * POST /api/grammar/translate
 * Ultra-fast Vietnamese translation (10s timeout, 160 output tokens, ThinkingLevel.MINIMAL).
 */
export async function translateGrammarText(
  input: GrammarTranslateInput,
  auth: GeminiAuthOptions,
): Promise<GrammarEngineResult<GrammarTranslateResponse>> {
  const text = cleanStr(input.text, MAX_TRANSLATE_TEXT_CHARS);
  if (!text) {
    throw new GrammarServerError(400, 'INVALID_INPUT', 'Thiếu câu hoặc đoạn tiếng Anh cần dịch.');
  }

  const context = cleanStr(input.context, MAX_TRANSLATE_CONTEXT_CHARS);

  const systemInstruction = [
    'Bạn là dịch giả Anh–Việt siêu ngắn gọn cho ứng dụng học Ngữ pháp tiếng Anh.',
    'Chỉ trả về DUY NHẤT câu dịch tiếng Việt tự nhiên, sát nghĩa.',
    'KHÔNG thêm nhãn "Bản dịch:", "Dịch nghĩa:", KHÔNG giải thích, KHÔNG dùng Markdown (*, **, #, `), KHÔNG dùng dấu ngoặc kép bao quanh.',
  ].join(' ');

  const prompt = context
    ? `Ngữ cảnh: ${context}\nDịch sang tiếng Việt: ${text}`
    : `Dịch sang tiếng Việt: ${text}`;

  const { text: rawOutput, model, latencyMs } = await runGrammarGemini({
    apiKey: auth.apiKey,
    serverFallbackKey: auth.serverFallbackKey,
    tier: 'fast',
    systemInstruction,
    prompt,
    maxOutputTokens: TRANSLATE_MAX_OUTPUT_TOKENS,
    timeoutMs: FAST_LOOKUP_TIMEOUT_MS,
    perAttemptTimeoutMs: 6_500,
    operationLabel: 'grammar.translate',
    emptyErrorMessage: 'AI không trả về bản dịch. Vui lòng thử lại.',
  });

  const translation = cleanTranslationOutput(rawOutput);
  if (!translation) {
    throw new GrammarServerError(502, 'NETWORK_ERROR', 'AI không trả về bản dịch hợp lệ.');
  }

  return {
    result: { translation },
    model,
    latencyMs,
  };
}

function normalizeQuestionTypeLabel(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const map: Record<GrammarQuestionType, string> = {
    mcq: 'Trắc nghiệm (MCQ)',
    fill_blank: 'Điền vào chỗ trống',
    rewrite: 'Viết lại câu',
  };
  return value in map ? map[value as GrammarQuestionType] : 'Bài tập ngữ pháp';
}

/**
 * POST /api/grammar/diagnose
 * Concise Vietnamese mistake diagnosis (12s timeout, 512 output tokens, ThinkingLevel.MINIMAL).
 */
export async function diagnoseGrammarMistake(
  input: GrammarDiagnoseInput,
  auth: GeminiAuthOptions,
): Promise<GrammarEngineResult<GrammarDiagnoseResponse>> {
  const questionPrompt = cleanStr(input.questionPrompt, MAX_PROMPT_CHARS);
  if (!questionPrompt) {
    throw new GrammarServerError(400, 'INVALID_INPUT', 'Thiếu nội dung câu hỏi ngữ pháp cần phân tích.');
  }

  const userAnswer = cleanStr(input.userAnswer, MAX_ANSWER_CHARS) || '(Bỏ trống)';
  const correctAnswer = cleanStr(input.correctAnswer, MAX_ANSWER_CHARS);
  if (!correctAnswer) {
    throw new GrammarServerError(400, 'INVALID_INPUT', 'Thiếu đáp án đúng để đối chiếu phân tích.');
  }

  const topicTitle = cleanStr(input.topicTitle, MAX_TOPIC_TITLE_CHARS);
  const existingExplanation = cleanStr(input.existingExplanation, MAX_EXPLANATION_CHARS);
  const typeLabel = normalizeQuestionTypeLabel(input.questionType);

  const options = Array.isArray(input.options)
    ? input.options
        .filter((opt): opt is string => typeof opt === 'string' && opt.trim().length > 0)
        .map((opt) => opt.trim().slice(0, 200))
        .slice(0, 6)
    : [];

  const systemInstruction = [
    'Bạn là gia sư Ngữ pháp tiếng Anh súc tích của English Studio.',
    'Giải thích lỗi sai thật ngắn gọn, rõ ràng bằng tiếng Việt (tối đa 5–6 dòng).',
    'TUYỆT ĐỐI KHÔNG dùng Markdown (**, ###, ---, ```) và KHÔNG dùng LaTeX ($, \\rightarrow, V_{ing}); hãy viết ký hiệu sạch như →, ⇒, V-ing, V-ed, V1, V2, V3.',
    'Trình bày đúng 3 mục ngắn:',
    'Công thức: <1 dòng công thức ngữ pháp cốt lõi>',
    'Lý do sai: <1–2 câu chỉ thẳng chỗ sai của học viên so với dấu hiệu trong câu>',
    'Đáp án đúng: <đáp án chuẩn và 1 mẹo nhớ ngắn>',
  ].join('\n');

  const promptLines = [
    topicTitle ? `Chuyên đề: ${topicTitle}` : '',
    `Dạng bài: ${typeLabel}`,
    `Câu hỏi: ${questionPrompt}`,
    options.length > 0
      ? `Các lựa chọn: ${options.map((opt, idx) => `${String.fromCharCode(65 + idx)}. ${opt}`).join(' | ')}`
      : '',
    `Học viên trả lời: ${userAnswer}`,
    `Đáp án đúng: ${correctAnswer}`,
    existingExplanation ? `Ghi chú sẵn có: ${existingExplanation}` : '',
  ].filter(Boolean);

  const tier = normalizeAiTier(input.tier, 'fast');
  const { text: rawOutput, model, latencyMs } = await runGrammarGemini({
    apiKey: auth.apiKey,
    serverFallbackKey: auth.serverFallbackKey,
    tier,
    systemInstruction,
    prompt: promptLines.join('\n'),
    maxOutputTokens: DIAGNOSE_MAX_OUTPUT_TOKENS,
    timeoutMs: getInteractiveTimeoutMs(tier),
    perAttemptTimeoutMs: 8_500,
    operationLabel: 'grammar.diagnose',
    emptyErrorMessage: 'AI không trả về phân tích lỗi sai. Vui lòng thử lại.',
  });

  const diagnosis = sanitizeLatexContent(rawOutput);
  if (!diagnosis) {
    throw new GrammarServerError(502, 'NETWORK_ERROR', 'AI không trả về nội dung giải thích hợp lệ.');
  }

  return {
    result: { diagnosis },
    model,
    latencyMs,
  };
}

/**
 * POST /api/grammar/summarize
 * Summarizes recurring mistakes in a grammar topic + 3 key rules (12s timeout, 700 tokens, ThinkingLevel.MINIMAL).
 */
export async function summarizeGrammarTopic(
  input: GrammarSummarizeInput,
  auth: GeminiAuthOptions,
): Promise<GrammarEngineResult<GrammarSummarizeResponse>> {
  const topicTitle = cleanStr(input.topicTitle, MAX_TOPIC_TITLE_CHARS) || 'Chuyên đề Ngữ pháp';

  const rawWrongItems = Array.isArray(input.wrongItems) ? input.wrongItems : [];
  const wrongItems = rawWrongItems
    .filter((entry): entry is Record<string, unknown> => isPlainObject(entry))
    .slice(0, MAX_WRONG_ITEMS)
    .map((entry) => ({
      prompt: cleanStr(entry.prompt, 400),
      userAnswer: cleanStr(entry.userAnswer, 200) || '(Bỏ trống)',
      correctAnswer: cleanStr(entry.correctAnswer, 200),
    }))
    .filter((item) => item.prompt.length > 0 && item.correctAnswer.length > 0);

  if (wrongItems.length === 0) {
    throw new GrammarServerError(
      400,
      'INVALID_INPUT',
      'Cần ít nhất 1 câu làm sai để AI tổng kết chuyên đề.',
    );
  }

  const totalQuestions =
    typeof input.totalQuestions === 'number' && Number.isFinite(input.totalQuestions)
      ? Math.max(wrongItems.length, Math.round(input.totalQuestions))
      : undefined;
  const correctCount =
    typeof input.correctCount === 'number' && Number.isFinite(input.correctCount)
      ? Math.max(0, Math.round(input.correctCount))
      : undefined;

  const systemInstruction = [
    'Bạn là huấn luyện viên Ngữ pháp tiếng Anh sắc bén của English Studio.',
    'Tổng kết ngắn gọn, thực chiến bằng tiếng Việt dựa trên danh sách các câu học viên làm sai trong chuyên đề.',
    'TUYỆT ĐỐI KHÔNG dùng Markdown (**, ###, ---, ```) và KHÔNG dùng LaTeX ($, \\rightarrow, V_{ing}); hãy dùng ký hiệu sạch →, ⇒, V-ing, V-ed, V1, V2, V3.',
    'Trình bày đúng 2 phần ngắn gọn:',
    'Nhóm lỗi sai nổi bật:',
    '- <2 đến 4 gạch đầu dòng gom nhóm các lỗi lặp lại nhiều nhất, nêu rõ học viên hay nhầm gì>',
    '3 quy tắc cần nhớ:',
    '1. <Quy tắc 1 kèm công thức ngắn + ví dụ cực ngắn>',
    '2. <Quy tắc 2 kèm công thức ngắn + ví dụ cực ngắn>',
    '3. <Quy tắc 3 kèm công thức ngắn + ví dụ cực ngắn>',
  ].join('\n');

  const statsLine =
    totalQuestions !== undefined && correctCount !== undefined
      ? `Kết quả: Đúng ${correctCount}/${totalQuestions} câu (sai ${wrongItems.length} câu)`
      : `Số câu sai: ${wrongItems.length}`;

  const mistakesBlock = wrongItems
    .map(
      (item, idx) =>
        `${idx + 1}. Câu: ${item.prompt}\n   Học viên: ${item.userAnswer} | Đúng: ${item.correctAnswer}`,
    )
    .join('\n');

  const prompt = `Chuyên đề: ${topicTitle}\n${statsLine}\n\nDanh sách câu làm sai:\n${mistakesBlock}`;

  const tier = normalizeAiTier(input.tier, 'fast');
  const { text: rawOutput, model, latencyMs } = await runGrammarGemini({
    apiKey: auth.apiKey,
    serverFallbackKey: auth.serverFallbackKey,
    tier,
    systemInstruction,
    prompt,
    maxOutputTokens: SUMMARIZE_MAX_OUTPUT_TOKENS,
    timeoutMs: getInteractiveTimeoutMs(tier),
    perAttemptTimeoutMs: 8_500,
    operationLabel: 'grammar.summarize',
    emptyErrorMessage: 'AI không trả về bản tổng kết chuyên đề. Vui lòng thử lại.',
  });

  const summary = sanitizeLatexContent(rawOutput);
  if (!summary) {
    throw new GrammarServerError(502, 'NETWORK_ERROR', 'AI không trả về nội dung tổng kết hợp lệ.');
  }

  return {
    result: { summary },
    model,
    latencyMs,
  };
}

/**
 * POST /api/grammar/ask
 * Concise Vietnamese follow-up Q&A focused on the current grammar question (12s timeout, 450 tokens, ThinkingLevel.MINIMAL).
 */
export async function askGrammarFollowUp(
  input: GrammarFollowUpInput,
  auth: GeminiAuthOptions,
): Promise<GrammarEngineResult<GrammarFollowUpResponse>> {
  const questionPrompt = cleanStr(input.questionPrompt, MAX_PROMPT_CHARS);
  if (!questionPrompt) {
    throw new GrammarServerError(400, 'INVALID_INPUT', 'Thiếu nội dung câu hỏi ngữ pháp đang làm.');
  }

  const userMessage = cleanStr(input.userMessage, MAX_USER_MESSAGE_CHARS);
  if (!userMessage) {
    throw new GrammarServerError(400, 'INVALID_INPUT', 'Vui lòng nhập câu hỏi cần giải đáp.');
  }

  const userAnswer = cleanStr(input.userAnswer, MAX_ANSWER_CHARS) || '(Bỏ trống)';
  const correctAnswer = cleanStr(input.correctAnswer, MAX_ANSWER_CHARS);
  const initialDiagnosis = cleanStr(input.initialDiagnosis, MAX_DIAGNOSIS_CHARS);

  const rawHistory = Array.isArray(input.history) ? input.history : [];
  const history: GrammarFollowUpTurn[] = rawHistory
    .filter((entry): entry is Record<string, unknown> => isPlainObject(entry))
    .map((entry) => {
      const role: 'user' | 'ai' = entry.role === 'ai' ? 'ai' : 'user';
      const text = cleanStr(entry.text, MAX_HISTORY_TEXT_CHARS);
      return { role, text };
    })
    .filter((turn) => turn.text.length > 0)
    .slice(-MAX_HISTORY_TURNS);

  const systemInstruction = [
    'Bạn là gia sư Ngữ pháp tiếng Anh súc tích của English Studio.',
    'Trả lời câu hỏi tiếp nối của học viên thật ngắn gọn, trực diện bằng tiếng Việt (tối đa 4–5 dòng), bám sát đúng điểm ngữ pháp của câu đang làm.',
    'TUYỆT ĐỐI KHÔNG dùng Markdown (**, ###, ---, ```) và KHÔNG dùng LaTeX ($, \\rightarrow, V_{ing}); hãy dùng ký hiệu sạch →, ⇒, V-ing, V-ed, V1, V2, V3.',
    'Đi thẳng vào trọng tâm câu hỏi, không chào hỏi dài dòng; chỉ nêu thêm 1 ví dụ ngắn nếu thật sự giúp phân biệt rõ.',
  ].join('\n');

  const promptParts = [
    `Câu hỏi đang làm: ${questionPrompt}`,
    `Học viên trả lời: ${userAnswer}`,
    correctAnswer ? `Đáp án đúng: ${correctAnswer}` : '',
    initialDiagnosis ? `Phân tích AI ban đầu:\n${initialDiagnosis}` : '',
    history.length > 0
      ? `Lịch sử hỏi đáp trước đó:\n${history
          .map((turn) => `${turn.role === 'user' ? 'Học viên' : 'Gia sư'}: ${turn.text}`)
          .join('\n')}`
      : '',
    `Câu hỏi mới của học viên: ${userMessage}`,
  ].filter(Boolean);

  const tier = normalizeAiTier(input.tier, 'fast');
  const { text: rawOutput, model, latencyMs } = await runGrammarGemini({
    apiKey: auth.apiKey,
    serverFallbackKey: auth.serverFallbackKey,
    tier,
    systemInstruction,
    prompt: promptParts.join('\n\n'),
    maxOutputTokens: ASK_MAX_OUTPUT_TOKENS,
    timeoutMs: getInteractiveTimeoutMs(tier),
    perAttemptTimeoutMs: 8_500,
    operationLabel: 'grammar.ask',
    emptyErrorMessage: 'AI không trả về câu trả lời. Vui lòng thử lại.',
  });

  const reply = sanitizeLatexContent(rawOutput);
  if (!reply) {
    throw new GrammarServerError(
      502,
      'NETWORK_ERROR',
      'AI không trả về câu trả lời hợp lệ. Vui lòng thử lại.',
    );
  }

  return {
    result: { reply },
    model,
    latencyMs,
  };
}
