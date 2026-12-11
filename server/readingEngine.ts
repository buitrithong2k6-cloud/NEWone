import crypto from 'crypto';
import { Type, type Schema } from '@google/genai';
import type {
  ReadingCefrLevel,
  ReadingChatResponse,
  ReadingGenre,
  ReadingInputMode,
  ReadingPassage,
  ReadingQuestion,
  ReadingQuestionType,
} from '../src/types/reading.ts';
import {
  buildTierGenerationConfig,
  callGeminiWithFallback,
  normalizeAiTier,
  type AiTier,
  type GeminiAuthOptions,
} from './geminiModels.ts';
import { classifyPronunciationEvalError } from './pronunciationEvaluator.ts';

const PROCESS_TIMEOUT_MS = 35_000;
const PROCESS_PER_ATTEMPT_TIMEOUT_MS = 15_000;
const CHAT_TIMEOUT_MS = 25_000;
const CHAT_PER_ATTEMPT_TIMEOUT_MS = 12_000;
const MIN_PASSAGE_CHARS = 40;
const MIN_PASSAGE_WORDS = 8;
const MAX_PASSAGE_CHARS = 15_000;
const MIN_QUESTIONS_CHARS = 10;
const MAX_QUESTIONS_CHARS = 10_000;
const MIN_TOPIC_CHARS = 2;
const MAX_TOPIC_CHARS = 200;
const MAX_TITLE_CHARS = 160;
const MAX_TOPIC_TAG_CHARS = 60;
const MAX_FOLDER_ID_CHARS = 80;
const MAX_CHAT_MESSAGE_CHARS = 1_500;
const MAX_CHAT_HISTORY_TURNS = 12;
const DEFAULT_QUESTION_COUNT = 5;
const MAX_GENERATED_QUESTIONS = 10;
const MAX_DIGITIZED_QUESTIONS = 25;

const VALID_MODES: readonly ReadingInputMode[] = ['digitize-exam', 'raw-passage', 'topic-generate'];
const VALID_CEFR_LEVELS: readonly ReadingCefrLevel[] = ['A2', 'B1', 'B2', 'C1'];
const VALID_GENRES: readonly ReadingGenre[] = ['clinical', 'textbook', 'exam', 'article'];
const TFNG_OPTIONS: readonly [string, string, string] = ['True', 'False', 'Not Given'];

export class ReadingServerError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ReadingServerError';
    this.status = status;
    this.code = code;
  }
}

export interface ProcessReadingInput {
  mode: unknown;
  title?: unknown;
  rawText?: unknown;
  rawQuestions?: unknown;
  topic?: unknown;
  cefrLevel?: unknown;
  topicTag?: unknown;
  folderId?: unknown;
  genre?: unknown;
  questionCount?: unknown;
  tier?: unknown;
}

export interface ReadingCoachChatInput {
  passageTitle?: unknown;
  paragraphs?: unknown;
  questions?: unknown;
  userAnswers?: unknown;
  isSubmitted?: unknown;
  history?: unknown;
  message?: unknown;
  tier?: unknown;
}

export interface ReadingEngineResult<T> {
  result: T;
  model: string;
  latencyMs: number;
}

interface RawGeminiQuestion {
  type?: unknown;
  prompt?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  evidenceQuote?: unknown;
  keywords?: unknown;
  explanationVi?: unknown;
}

interface RawGeminiPassagePayload {
  title?: unknown;
  topicTag?: unknown;
  cefrLevel?: unknown;
  genre?: unknown;
  paragraphs?: unknown;
  questions?: unknown;
}

const QUESTION_ITEM_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    type: { type: Type.STRING },
    prompt: { type: Type.STRING },
    options: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    correctIndex: { type: Type.INTEGER },
    evidenceQuote: { type: Type.STRING },
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    explanationVi: { type: Type.STRING },
  },
  required: ['type', 'prompt', 'options', 'correctIndex', 'evidenceQuote', 'keywords', 'explanationVi'],
};

const QUESTIONS_ONLY_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    topicTag: { type: Type.STRING },
    cefrLevel: { type: Type.STRING },
    genre: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: QUESTION_ITEM_SCHEMA,
    },
  },
  required: ['title', 'topicTag', 'cefrLevel', 'genre', 'questions'],
};

const TOPIC_GENERATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    topicTag: { type: Type.STRING },
    cefrLevel: { type: Type.STRING },
    genre: { type: Type.STRING },
    paragraphs: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    questions: {
      type: Type.ARRAY,
      items: QUESTION_ITEM_SCHEMA,
    },
  },
  required: ['title', 'topicTag', 'cefrLevel', 'genre', 'paragraphs', 'questions'],
};

export function classifyReadingEngineError(err: unknown): { status: number; code: string; error: string } {
  if (err instanceof ReadingServerError) {
    return { status: err.status, code: err.code, error: err.message };
  }
  const base = classifyPronunciationEvalError(err);
  if (base.code === 'TIMEOUT') {
    return {
      status: 504,
      code: 'TIMEOUT',
      error: '[HTTP 504] AI xử lý bài đọc quá thời gian chờ. Vui lòng bấm Thử lại.',
    };
  }
  return base.code === 'INVALID_AUDIO'
    ? { status: 400, code: 'INVALID_INPUT', error: base.error }
    : base;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanStr(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function countWords(text: string): number {
  return text
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^['-]+|['-]+$/g, ''))
    .filter((token) => token.length > 0).length;
}

function parseCefrLevel(value: unknown): ReadingCefrLevel | undefined {
  if (typeof value !== 'string') return undefined;
  const upper = value.trim().toUpperCase();
  return VALID_CEFR_LEVELS.includes(upper as ReadingCefrLevel)
    ? (upper as ReadingCefrLevel)
    : undefined;
}

function parseGenre(value: unknown): ReadingGenre | undefined {
  if (typeof value !== 'string') return undefined;
  const lower = value.trim().toLowerCase();
  return VALID_GENRES.includes(lower as ReadingGenre)
    ? (lower as ReadingGenre)
    : undefined;
}

function parseQuestionCount(value: unknown, fallback: number, maxCount: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(maxCount, Math.round(value)));
}

function splitCleanParagraphs(rawText: string): string[] {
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

function deriveFallbackTitle(paragraphs: string[], fallback: string): string {
  const first = paragraphs[0] ?? '';
  if (!first) return fallback;
  const sentence = first.split(/[.!?]/)[0]?.trim() ?? first;
  const words = sentence.split(/\s+/).filter(Boolean).slice(0, 10).join(' ');
  return words ? words.slice(0, MAX_TITLE_CHARS) : fallback;
}

function stripOptionPrefix(option: string): string {
  return option.replace(/^\s*(?:[A-Da-d][.):\-]\s+|\([A-Da-d]\)\s+)/, '').trim();
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitIntoSentences(paragraphs: string[]): string[] {
  const sentences: string[] = [];
  for (const paragraph of paragraphs) {
    const matches = paragraph.match(/[^.!?]+(?:[.!?]+["'”’)]*|$)/g);
    if (!matches) {
      if (paragraph.trim()) sentences.push(paragraph.trim());
      continue;
    }
    for (const part of matches) {
      const cleaned = part.trim();
      if (cleaned.length >= 12) {
        sentences.push(cleaned);
      }
    }
  }
  return sentences;
}

function tokenizeNormalized(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((token) => token.length >= 3),
  );
}

/**
 * Ensures evidenceQuote matches an exact verbatim substring inside `paragraphs`
 * so the frontend can reliably highlight the evidence span in the passage.
 */
function resolveVerbatimEvidenceQuote(rawQuote: string, paragraphs: string[]): string {
  const cleaned = rawQuote.trim().replace(/^[“"']+|[”"']+$/g, '').trim();
  if (!cleaned) return '';

  for (const p of paragraphs) {
    if (p.includes(cleaned)) return cleaned;
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 3 && words.length <= 80) {
    const flexiblePattern = new RegExp(words.map(escapeRegExp).join('\\s+'), 'i');
    for (const p of paragraphs) {
      const match = p.match(flexiblePattern);
      if (match?.[0]) return match[0];
    }
  }

  const quoteTokens = tokenizeNormalized(cleaned);
  if (quoteTokens.size >= 3) {
    const sentences = splitIntoSentences(paragraphs);
    let bestSentence = '';
    let bestScore = 0;

    for (const sentence of sentences) {
      const sentTokens = tokenizeNormalized(sentence);
      if (sentTokens.size === 0) continue;
      let overlap = 0;
      for (const token of quoteTokens) {
        if (sentTokens.has(token)) overlap += 1;
      }
      const score = overlap / quoteTokens.size;
      if (score > bestScore) {
        bestScore = score;
        bestSentence = sentence;
      }
    }

    if (bestSentence && bestScore >= 0.45) {
      return bestSentence;
    }
  }

  return cleaned.slice(0, 500);
}

function sanitizeQuestions(
  rawQuestions: unknown,
  paragraphs: string[],
  maxQuestions: number,
): ReadingQuestion[] {
  if (!Array.isArray(rawQuestions)) return [];

  const sanitized: ReadingQuestion[] = [];
  for (const entry of rawQuestions) {
    if (sanitized.length >= maxQuestions) break;
    if (!isPlainObject(entry)) continue;

    const raw = entry as RawGeminiQuestion;
    const prompt = cleanStr(raw.prompt, 600);
    if (!prompt) continue;

    const rawType = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
    const rawOptions = Array.isArray(raw.options)
      ? raw.options
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      : [];

    const looksLikeTfng =
      rawType === 'tfng' ||
      rawType === 'true_false_not_given' ||
      rawType === 'true/false/not given' ||
      (rawOptions.length === 3 &&
        rawOptions[0]?.toLowerCase() === 'true' &&
        rawOptions[1]?.toLowerCase() === 'false' &&
        rawOptions[2]?.toLowerCase().includes('not given'));

    const type: ReadingQuestionType = looksLikeTfng ? 'tfng' : 'mcq';

    let options: string[];
    if (type === 'tfng') {
      options = [...TFNG_OPTIONS];
    } else {
      options = rawOptions
        .map(stripOptionPrefix)
        .filter((opt) => opt.length > 0)
        .slice(0, 4);
      if (options.length < 2) continue;
    }

    const rawIndex =
      typeof raw.correctIndex === 'number' && Number.isFinite(raw.correctIndex)
        ? Math.round(raw.correctIndex)
        : 0;
    const correctIndex = Math.max(0, Math.min(options.length - 1, rawIndex));

    const evidenceQuote = resolveVerbatimEvidenceQuote(cleanStr(raw.evidenceQuote, 600), paragraphs);

    const keywordSet = new Set<string>();
    const keywords: string[] = [];
    if (Array.isArray(raw.keywords)) {
      for (const kw of raw.keywords) {
        if (typeof kw !== 'string') continue;
        const cleanedKw = kw.trim().slice(0, 80);
        const key = cleanedKw.toLowerCase();
        if (!cleanedKw || keywordSet.has(key)) continue;
        keywordSet.add(key);
        keywords.push(cleanedKw);
        if (keywords.length >= 6) break;
      }
    }

    const explanationVi =
      cleanStr(raw.explanationVi, 700) ||
      'Đối chiếu trực tiếp thông tin với câu dẫn chứng được tô sáng trong bài đọc.';

    sanitized.push({
      id: `rq_${sanitized.length + 1}`,
      type,
      prompt,
      options,
      correctIndex,
      evidenceQuote,
      keywords,
      explanationVi,
    });
  }

  return sanitized;
}

function parseJsonSafely<T>(rawText: string): T {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed: unknown = JSON.parse(stripped);
    if (!isPlainObject(parsed)) {
      throw new Error('Root JSON value is not an object');
    }
    return parsed as T;
  } catch {
    throw new ReadingServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] Dữ liệu JSON bài đọc từ AI không hợp lệ hoặc bị cắt. Vui lòng thử lại.',
    );
  }
}

async function runStructuredReadingGemini<T>(
  auth: GeminiAuthOptions,
  tier: AiTier,
  systemInstruction: string,
  prompt: string,
  responseSchema: Schema,
  maxOutputTokens: number,
): Promise<{ data: T; model: string; latencyMs: number }> {
  const trimmedKey = auth.apiKey.trim();
  if (!trimmedKey) {
    throw new ReadingServerError(
      401,
      'MISSING_KEY',
      'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).',
    );
  }

  const { data: text, usedModel, latencyMs } = await callGeminiWithFallback<string>({
    apiKey: trimmedKey,
    serverFallbackKey: auth.serverFallbackKey,
    tier,
    timeoutMs: PROCESS_TIMEOUT_MS,
    perAttemptTimeoutMs: PROCESS_PER_ATTEMPT_TIMEOUT_MS,
    maxMatchesPerKeyword: 1,
    operationLabel: 'reading.process',
    execute: async (ai, modelId, signal) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: buildTierGenerationConfig(tier, modelId, {
          systemInstruction,
          maxOutputTokens,
          abortSignal: signal,
          responseMimeType: 'application/json',
          responseSchema,
        }),
      });
      const output = (response.text ?? '').trim();
      if (!output) {
        throw new Error(`EMPTY_RESPONSE: ${modelId} returned empty reading JSON (502)`);
      }
      return output;
    },
  });

  if (!text) {
    throw new ReadingServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] AI không trả về dữ liệu xử lý bài đọc. Vui lòng thử lại.',
    );
  }

  const parsed = parseJsonSafely<T>(text);
  return {
    data: parsed,
    model: usedModel,
    latencyMs,
  };
}

function createPassageId(): string {
  return `rd_${crypto.randomUUID()}`;
}

export async function processReadingPassage(
  payload: ProcessReadingInput,
  auth: GeminiAuthOptions,
): Promise<ReadingEngineResult<ReadingPassage>> {
  const tier = normalizeAiTier(payload.tier, 'fast');
  const rawMode = typeof payload.mode === 'string' ? payload.mode.trim() : '';
  if (!VALID_MODES.includes(rawMode as ReadingInputMode)) {
    throw new ReadingServerError(
      400,
      'INVALID_INPUT',
      'Chế độ xử lý bài đọc không hợp lệ (hỗ trợ digitize-exam, raw-passage, topic-generate).',
    );
  }
  const mode = rawMode as ReadingInputMode;

  const requestedTitle = cleanStr(payload.title, MAX_TITLE_CHARS);
  const requestedTopicTag = cleanStr(payload.topicTag, MAX_TOPIC_TAG_CHARS);
  const requestedFolderId = cleanStr(payload.folderId, MAX_FOLDER_ID_CHARS) || undefined;

  if (payload.cefrLevel !== undefined && payload.cefrLevel !== null && payload.cefrLevel !== '') {
    if (!parseCefrLevel(payload.cefrLevel)) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        'Trình độ CEFR không hợp lệ (chỉ hỗ trợ A2, B1, B2 hoặc C1).',
      );
    }
  }
  const requestedLevel = parseCefrLevel(payload.cefrLevel);

  if (payload.genre !== undefined && payload.genre !== null && payload.genre !== '') {
    if (!parseGenre(payload.genre)) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        'Dạng văn bản không hợp lệ (chỉ hỗ trợ clinical, textbook, exam hoặc article).',
      );
    }
  }
  const requestedGenre = parseGenre(payload.genre);

  const now = Date.now();

  if (mode === 'digitize-exam') {
    const rawText = typeof payload.rawText === 'string' ? payload.rawText.trim() : '';
    const rawQuestions = typeof payload.rawQuestions === 'string' ? payload.rawQuestions.trim() : '';

    if (!rawText || rawText.length < MIN_PASSAGE_CHARS || countWords(rawText) < MIN_PASSAGE_WORDS) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        'Nội dung bài đọc quá ngắn hoặc đang trống. Vui lòng dán đoạn văn tiếng Anh đầy đủ (tối thiểu 40 ký tự).',
      );
    }
    if (rawText.length > MAX_PASSAGE_CHARS) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        `Bài đọc vượt quá giới hạn ${MAX_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự. Vui lòng chia nhỏ văn bản và thử lại.`,
      );
    }
    if (!rawQuestions || rawQuestions.length < MIN_QUESTIONS_CHARS) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        'Vui lòng nhập bộ câu hỏi gốc của đề thi cho chế độ số hóa đề.',
      );
    }
    if (rawQuestions.length > MAX_QUESTIONS_CHARS) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        `Bộ câu hỏi gốc vượt quá giới hạn ${MAX_QUESTIONS_CHARS.toLocaleString('vi-VN')} ký tự. Vui lòng rút gọn và thử lại.`,
      );
    }

    const paragraphs = splitCleanParagraphs(rawText);
    if (paragraphs.length === 0) {
      throw new ReadingServerError(400, 'INVALID_INPUT', 'Không thể tách đoạn văn hợp lệ từ văn bản đã nhập.');
    }

    const systemInstruction = [
      'You are an IELTS/TOEFL & medical English reading exam digitizer for English Studio.',
      'Your task is to digitize the author\'s original reading questions accurately into strict JSON.',
      'MANDATORY RULES:',
      '1) Preserve the author\'s ORIGINAL question wording VERBATIM in "prompt" (remove only leading question numbers like "1." or "Q1:"). Do NOT invent new questions or paraphrase the author\'s questions.',
      '2) Classify each question strictly as "mcq" (4 options, stripped of leading "A."/"B."/"C."/"D." labels, preserving original choice text verbatim) or "tfng" (options MUST be exactly ["True", "False", "Not Given"]).',
      '3) Set "correctIndex" accurately (0-based). If an answer key is included in the input, verify and use it; otherwise solve strictly from the passage.',
      '4) "evidenceQuote" MUST be 1 EXACT verbatim sentence copied character-for-character from the passage paragraphs containing the proof (for Not Given, pick the single closest related verbatim sentence from the passage).',
      '5) "keywords": 2 to 5 high-value anchor words or paraphrase pairs (e.g., "adverse effects ↔ side effects").',
      '6) "explanationVi": 1–3 concise Vietnamese sentences explaining clearly why the answer is correct and exposing any trap/distractor.',
      '7) Return a concise "title" (if none provided), a short Vietnamese "topicTag" (e.g. "Y khoa", "IELTS", "Khoa học"), accurately assessed "cefrLevel" (strictly one of "A2" | "B1" | "B2" | "C1" based on lexical/syntactic complexity), and "genre" (strictly one of "clinical" for medical case/clinical note/patient history, "textbook" for educational/medical textbook chapter, "exam" for IELTS/TOEFL/certificate exam passage, or "article" for science/news/journalism article).',
    ].join(' ');

    const numberedPassage = paragraphs.map((p, idx) => `[P${idx + 1}] ${p}`).join('\n\n');
    const prompt = [
      requestedTitle ? `Preferred Title: ${requestedTitle}` : '',
      requestedTopicTag ? `Preferred Topic Tag: ${requestedTopicTag}` : '',
      requestedLevel ? `Preferred CEFR Level: ${requestedLevel}` : '',
      requestedGenre ? `Preferred Genre: ${requestedGenre}` : '',
      `=== PASSAGE ===\n${numberedPassage}`,
      `=== AUTHOR QUESTIONS ===\n${rawQuestions}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const { data, model, latencyMs } = await runStructuredReadingGemini<RawGeminiPassagePayload>(
      auth,
      tier,
      systemInstruction,
      prompt,
      QUESTIONS_ONLY_SCHEMA,
      4096,
    );

    const questions = sanitizeQuestions(data.questions, paragraphs, MAX_DIGITIZED_QUESTIONS);
    if (questions.length === 0) {
      throw new ReadingServerError(
        502,
        'NETWORK_ERROR',
        '[HTTP 502] AI không thể trích xuất câu hỏi hợp lệ từ đề thi gốc. Hãy kiểm tra định dạng câu hỏi và thử lại.',
      );
    }

    const resolvedCefr: ReadingCefrLevel = requestedLevel ?? parseCefrLevel(data.cefrLevel) ?? 'B1';
    const resolvedGenre: ReadingGenre = requestedGenre ?? parseGenre(data.genre) ?? 'exam';
    const resolvedTopicTag = requestedTopicTag || cleanStr(data.topicTag, MAX_TOPIC_TAG_CHARS) || undefined;

    const passage: ReadingPassage = {
      id: createPassageId(),
      title: requestedTitle || cleanStr(data.title, MAX_TITLE_CHARS) || deriveFallbackTitle(paragraphs, 'Đề đọc hiểu đã số hóa'),
      mode,
      cefrLevel: resolvedCefr,
      genre: resolvedGenre,
      ...(requestedFolderId ? { folderId: requestedFolderId } : {}),
      ...(resolvedTopicTag ? { topicTag: resolvedTopicTag } : {}),
      paragraphs,
      questions,
      createdAt: now,
      updatedAt: now,
    };

    return { result: passage, model, latencyMs };
  }

  if (mode === 'raw-passage') {
    const rawText = typeof payload.rawText === 'string' ? payload.rawText.trim() : '';

    if (!rawText || rawText.length < MIN_PASSAGE_CHARS || countWords(rawText) < MIN_PASSAGE_WORDS) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        'Nội dung bài đọc quá ngắn hoặc đang trống. Vui lòng dán đoạn văn tiếng Anh đầy đủ (tối thiểu 40 ký tự).',
      );
    }
    if (rawText.length > MAX_PASSAGE_CHARS) {
      throw new ReadingServerError(
        400,
        'INVALID_INPUT',
        `Bài đọc vượt quá giới hạn ${MAX_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự. Vui lòng chia nhỏ văn bản và thử lại.`,
      );
    }

    const paragraphs = splitCleanParagraphs(rawText);
    if (paragraphs.length === 0) {
      throw new ReadingServerError(400, 'INVALID_INPUT', 'Không thể tách đoạn văn hợp lệ từ văn bản đã nhập.');
    }

    const questionCount = parseQuestionCount(
      payload.questionCount,
      DEFAULT_QUESTION_COUNT,
      MAX_GENERATED_QUESTIONS,
    );

    const systemInstruction = [
      'You are an IELTS Academic & specialized English reading comprehension exam author for English Studio.',
      `Generate EXACTLY ${questionCount} high-quality English reading comprehension questions strictly based on the given passage.`,
      'MANDATORY RULES:',
      '1) Mix both "mcq" (main idea, detail, inference, vocabulary-in-context; strictly 4 plausible options without A/B/C/D prefixes) and "tfng" (True / False / Not Given with realistic exam traps/paraphrases; options MUST be exactly ["True", "False", "Not Given"]). For 5 questions, prefer 3 "mcq" + 2 "tfng".',
      '2) Every question MUST have an accurate 0-based "correctIndex" verifiable solely from the passage.',
      '3) "evidenceQuote" MUST be 1 EXACT verbatim sentence copied character-for-character from the passage paragraphs containing the proof (or the closest verbatim sentence for Not Given).',
      '4) "keywords": 2 to 5 key anchor words or paraphrase pairs linking the question to the passage.',
      '5) "explanationVi": 1–3 concise Vietnamese sentences explaining why the correct answer is right and clearly calling out any trap/distractor.',
      '6) Provide a concise "title" (if none provided), a short Vietnamese "topicTag" (e.g. "Y khoa", "IELTS", "Công nghệ"), accurately assessed "cefrLevel" (strictly one of "A2" | "B1" | "B2" | "C1"), and "genre" (strictly one of "clinical" for medical case/clinical note/patient history, "textbook" for educational/medical textbook chapter, "exam" for certificate reading exam, or "article" for science/news/journalism article).',
    ].join(' ');

    const numberedPassage = paragraphs.map((p, idx) => `[P${idx + 1}] ${p}`).join('\n\n');
    const prompt = [
      requestedTitle ? `Preferred Title: ${requestedTitle}` : '',
      requestedTopicTag ? `Preferred Topic Tag: ${requestedTopicTag}` : '',
      requestedLevel ? `Target CEFR Level: ${requestedLevel}` : '',
      requestedGenre ? `Preferred Genre: ${requestedGenre}` : '',
      `Question Count: ${questionCount}`,
      `=== PASSAGE ===\n${numberedPassage}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const { data, model, latencyMs } = await runStructuredReadingGemini<RawGeminiPassagePayload>(
      auth,
      tier,
      systemInstruction,
      prompt,
      QUESTIONS_ONLY_SCHEMA,
      4096,
    );

    const questions = sanitizeQuestions(data.questions, paragraphs, questionCount);
    if (questions.length === 0) {
      throw new ReadingServerError(
        502,
        'NETWORK_ERROR',
        '[HTTP 502] AI không tạo được câu hỏi đọc hiểu hợp lệ. Vui lòng thử lại.',
      );
    }

    const resolvedCefr: ReadingCefrLevel = requestedLevel ?? parseCefrLevel(data.cefrLevel) ?? 'B1';
    const resolvedGenre: ReadingGenre = requestedGenre ?? parseGenre(data.genre) ?? 'article';
    const resolvedTopicTag = requestedTopicTag || cleanStr(data.topicTag, MAX_TOPIC_TAG_CHARS) || undefined;

    const passage: ReadingPassage = {
      id: createPassageId(),
      title: requestedTitle || cleanStr(data.title, MAX_TITLE_CHARS) || deriveFallbackTitle(paragraphs, 'Bài đọc hiểu'),
      mode,
      cefrLevel: resolvedCefr,
      genre: resolvedGenre,
      ...(requestedFolderId ? { folderId: requestedFolderId } : {}),
      ...(resolvedTopicTag ? { topicTag: resolvedTopicTag } : {}),
      paragraphs,
      questions,
      createdAt: now,
      updatedAt: now,
    };

    return { result: passage, model, latencyMs };
  }

  // mode === 'topic-generate'
  const topic = cleanStr(payload.topic, MAX_TOPIC_CHARS);
  if (!topic || topic.length < MIN_TOPIC_CHARS) {
    throw new ReadingServerError(
      400,
      'INVALID_INPUT',
      `Vui lòng nhập chủ đề bài đọc (từ ${MIN_TOPIC_CHARS} đến ${MAX_TOPIC_CHARS} ký tự).`,
    );
  }

  const targetCefrLevel: ReadingCefrLevel = requestedLevel ?? 'B2';
  const questionCount = parseQuestionCount(
    payload.questionCount,
    DEFAULT_QUESTION_COUNT,
    MAX_GENERATED_QUESTIONS,
  );

  const systemInstruction = [
    'You are an IELTS Academic & professional English reading exam author for English Studio.',
    `Write an authentic, cohesive English academic/certificate-style reading passage of 350–450 words split cleanly into 3 or 4 well-structured paragraphs strictly matching CEFR level ${targetCefrLevel}.`,
    `Then create EXACTLY ${questionCount} exam-standard reading comprehension questions for that passage.`,
    'MANDATORY RULES:',
    '1) "title": concise, engaging English academic title.',
    '2) "topicTag": concise Vietnamese category tag (e.g. "Y khoa", "IELTS", "Khoa học", "Kinh tế").',
    `3) "cefrLevel": strictly one of "A2" | "B1" | "B2" | "C1" matching the written passage (target: "${targetCefrLevel}").`,
    '4) "genre": strictly one of "clinical" (medical case/clinical scenario/diagnosis), "textbook" (educational/medical textbook material), "exam" (IELTS/TOEFL/certificate exam passage), or "article" (science/news article).',
    '5) "paragraphs": array of 3 to 4 clean English paragraphs (no bullet lists or paragraph numbering prefixes inside the text). Total word count MUST be 350–450 words.',
    '6) "questions": mix both "mcq" (4 plausible options without A/B/C/D prefixes) and "tfng" (options MUST be exactly ["True", "False", "Not Given"] with realistic traps/paraphrases). For 5 questions, prefer 3 "mcq" + 2 "tfng".',
    '7) "evidenceQuote" MUST be 1 EXACT verbatim sentence copied character-for-character from one of the generated "paragraphs".',
    '8) "keywords": 2 to 5 important anchor words or paraphrase pairs.',
    '9) "explanationVi": 1–3 concise Vietnamese sentences explaining clearly why the answer is right and pointing out any trap/distractor.',
  ].join(' ');

  const prompt = [
    `Topic: "${topic}"`,
    `CEFR Level: ${targetCefrLevel}`,
    requestedTitle ? `Preferred Title: ${requestedTitle}` : '',
    requestedTopicTag ? `Preferred Topic Tag: ${requestedTopicTag}` : '',
    requestedGenre ? `Preferred Genre: ${requestedGenre}` : '',
    `Question Count: ${questionCount}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { data, model, latencyMs } = await runStructuredReadingGemini<RawGeminiPassagePayload>(
    auth,
    tier,
    systemInstruction,
    prompt,
    TOPIC_GENERATE_SCHEMA,
    4096,
  );

  const rawParagraphs = Array.isArray(data.paragraphs)
    ? data.paragraphs
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter((p) => p.length > 0)
    : [];

  if (rawParagraphs.length === 0) {
    throw new ReadingServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] AI không tạo được nội dung bài đọc hợp lệ. Vui lòng thử lại.',
    );
  }

  const questions = sanitizeQuestions(data.questions, rawParagraphs, questionCount);
  if (questions.length === 0) {
    throw new ReadingServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] AI không tạo được câu hỏi đọc hiểu hợp lệ. Vui lòng thử lại.',
    );
  }

  const resolvedCefr: ReadingCefrLevel = requestedLevel ?? parseCefrLevel(data.cefrLevel) ?? targetCefrLevel;
  const resolvedGenre: ReadingGenre = requestedGenre ?? parseGenre(data.genre) ?? 'exam';
  const resolvedTopicTag = requestedTopicTag || cleanStr(data.topicTag, MAX_TOPIC_TAG_CHARS) || undefined;

  const passage: ReadingPassage = {
    id: createPassageId(),
    title: requestedTitle || cleanStr(data.title, MAX_TITLE_CHARS) || topic,
    mode,
    cefrLevel: resolvedCefr,
    genre: resolvedGenre,
    ...(requestedFolderId ? { folderId: requestedFolderId } : {}),
    ...(resolvedTopicTag ? { topicTag: resolvedTopicTag } : {}),
    paragraphs: rawParagraphs,
    questions,
    createdAt: now,
    updatedAt: now,
  };

  return { result: passage, model, latencyMs };
}

function sanitizeChatParagraphs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const paragraphs: string[] = [];
  let totalChars = 0;

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim();
    if (!cleaned) continue;
    const remaining = MAX_PASSAGE_CHARS - totalChars;
    if (remaining <= 0) break;
    const slice = cleaned.slice(0, remaining);
    paragraphs.push(slice);
    totalChars += slice.length;
    if (paragraphs.length >= 40) break;
  }

  return paragraphs;
}

function sanitizeChatUserAnswers(raw: unknown): Record<string, number> {
  const answers: Record<string, number> = {};
  if (!isPlainObject(raw)) return answers;
  for (const [key, value] of Object.entries(raw)) {
    const cleanKey = key.trim();
    if (cleanKey && typeof value === 'number' && Number.isFinite(value)) {
      answers[cleanKey] = Math.max(0, Math.round(value));
    }
  }
  return answers;
}

function formatOptionLabel(type: ReadingQuestionType, options: string[], idx: number): string {
  const text = options[idx] ?? '';
  if (type === 'tfng') {
    return text || TFNG_OPTIONS[idx] || String(idx);
  }
  const letter = String.fromCharCode(65 + idx);
  return `${letter}. ${text}`;
}

function formatQuestionsForCoach(
  rawQuestions: unknown,
  userAnswers: Record<string, number>,
  isSubmitted: boolean,
): string {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    return 'Bài đọc này là chế độ Đọc tự do (không có bộ câu hỏi trắc nghiệm).';
  }

  const lines: string[] = [];
  const wrongLabels: string[] = [];
  let questionIndex = 0;

  for (const entry of rawQuestions) {
    if (questionIndex >= MAX_DIGITIZED_QUESTIONS) break;
    if (!isPlainObject(entry)) continue;

    const prompt = cleanStr(entry.prompt, 600);
    if (!prompt) continue;

    const type: ReadingQuestionType = entry.type === 'tfng' ? 'tfng' : 'mcq';
    const options = Array.isArray(entry.options)
      ? entry.options
          .filter((opt): opt is string => typeof opt === 'string' && opt.trim().length > 0)
          .map((opt) => opt.trim().slice(0, 300))
          .slice(0, 6)
      : type === 'tfng'
        ? [...TFNG_OPTIONS]
        : [];
    if (options.length === 0) continue;

    questionIndex += 1;
    const qId = cleanStr(entry.id, 60) || `rq_${questionIndex}`;
    const qLabel = `Q${questionIndex}`;
    const rawCorrect =
      typeof entry.correctIndex === 'number' && Number.isFinite(entry.correctIndex)
        ? Math.max(0, Math.min(options.length - 1, Math.round(entry.correctIndex)))
        : 0;
    const selectedIdx = typeof userAnswers[qId] === 'number' ? userAnswers[qId] : undefined;

    const formattedOptions = options
      .map((_, optIdx) => formatOptionLabel(type, options, optIdx))
      .join(' | ');

    const qLines: string[] = [
      `${qLabel} (${type === 'tfng' ? 'True/False/Not Given' : 'MCQ'}): ${prompt}`,
      `  Lựa chọn: ${formattedOptions}`,
    ];

    if (selectedIdx !== undefined && selectedIdx >= 0 && selectedIdx < options.length) {
      qLines.push(`  Học viên chọn: ${formatOptionLabel(type, options, selectedIdx)}`);
    } else {
      qLines.push('  Học viên chọn: (Chưa chọn)');
    }

    if (isSubmitted) {
      const isCorrect = selectedIdx === rawCorrect;
      const statusLabel = selectedIdx === undefined ? 'Bỏ trống' : isCorrect ? 'ĐÚNG' : 'SAI';
      if (!isCorrect && selectedIdx !== undefined) {
        wrongLabels.push(qLabel);
      }
      qLines.push(`  Kết quả: ${statusLabel} | Đáp án chuẩn: ${formatOptionLabel(type, options, rawCorrect)}`);

      const evidenceQuote = cleanStr(entry.evidenceQuote, 500);
      if (evidenceQuote) {
        qLines.push(`  Dẫn chứng gốc: "${evidenceQuote}"`);
      }
      const explanationVi = cleanStr(entry.explanationVi, 500);
      if (explanationVi) {
        qLines.push(`  Giải thích nhanh: ${explanationVi}`);
      }
    }

    lines.push(qLines.join('\n'));
  }

  if (lines.length === 0) {
    return 'Bài đọc này không có câu hỏi hợp lệ.';
  }

  const header = isSubmitted
    ? `=== BỘ CÂU HỎI & KẾT QUẢ LÀM BÀI (ĐÃ NỘP BÀI${wrongLabels.length > 0 ? ` · CÂU LÀM SAI: ${wrongLabels.join(', ')}` : ' · LÀM ĐÚNG HẾT'}) ===`
    : '=== BỘ CÂU HỎI (HỌC VIÊN CHƯA NỘP BÀI — ưu tiên gợi ý tư duy, chỉ giải thích sâu khi học viên hỏi trực tiếp) ===';

  return `${header}\n${lines.join('\n\n')}`;
}

function formatCoachHistory(rawHistory: unknown): string {
  if (!Array.isArray(rawHistory) || rawHistory.length === 0) return '';

  const turns = rawHistory
    .filter((item): item is Record<string, unknown> => isPlainObject(item))
    .map((item) => {
      const role =
        item.role === 'assistant'
          ? 'AI Reading Coach'
          : item.role === 'user'
            ? 'Học viên'
            : '';
      const content = cleanStr(item.content, 1_200);
      return role && content ? `${role}: ${content}` : '';
    })
    .filter(Boolean)
    .slice(-MAX_CHAT_HISTORY_TURNS);

  return turns.length > 0 ? `=== LỊCH SỬ HỎI ĐÁP GẦN NHẤT ===\n${turns.join('\n')}` : '';
}

export async function chatWithReadingCoach(
  payload: ReadingCoachChatInput,
  auth: GeminiAuthOptions,
): Promise<ReadingEngineResult<ReadingChatResponse>> {
  const tier = normalizeAiTier(payload.tier, 'fast');
  const message = cleanStr(payload.message, MAX_CHAT_MESSAGE_CHARS);
  if (!message) {
    throw new ReadingServerError(400, 'INVALID_INPUT', 'Vui lòng nhập câu hỏi cho AI Reading Coach.');
  }

  const paragraphs = sanitizeChatParagraphs(payload.paragraphs);
  if (paragraphs.length === 0) {
    throw new ReadingServerError(
      400,
      'INVALID_INPUT',
      'Thiếu nội dung bài đọc để AI Reading Coach phân tích.',
    );
  }

  const trimmedKey = auth.apiKey.trim();
  if (!trimmedKey) {
    throw new ReadingServerError(
      401,
      'MISSING_KEY',
      'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).',
    );
  }

  const passageTitle = cleanStr(payload.passageTitle, MAX_TITLE_CHARS) || 'Bài đọc hiểu';
  const isSubmitted = payload.isSubmitted === true;
  const userAnswers = sanitizeChatUserAnswers(payload.userAnswers);
  const questionsBlock = formatQuestionsForCoach(payload.questions, userAnswers, isSubmitted);
  const historyBlock = formatCoachHistory(payload.history);
  const numberedPassage = paragraphs.map((p, idx) => `[P${idx + 1}] ${p}`).join('\n\n');

  const systemInstruction = [
    'Bạn là AI Reading Coach — gia sư Đọc hiểu & Tiếng Anh Y khoa sắc sảo của English Studio.',
    'NGUYÊN TẮC CỐT LÕI (BẮT BUỘC):',
    '1) Bám sát 100% nội dung bài đọc được cung cấp. TUYỆT ĐỐI KHÔNG bịa thêm dữ kiện, số liệu hay chi tiết ngoài bài. Nếu câu hỏi nhắc tới thông tin không xuất hiện trong bài, hãy nói rõ bài đọc không đề cập chi tiết đó.',
    '2) Trả lời bằng tiếng Việt hiện đại, ngắn gọn, sắc bén, đi thẳng vào trọng tâm (không chào hỏi rào đón dài dòng).',
    '3) Định dạng trình bày thoáng, dễ đọc trên iPad/Mobile: chia tối đa 3–4 mục ngắn gọn, dùng gạch đầu dòng `- ` (không dùng `* `), có thể in đậm từ khóa quan trọng bằng `**...**`. KHÔNG trả về JSON hay code block JSON.',
    '4) Hỗ trợ chuyên sâu đúng yêu cầu của học viên:',
    '   - Giải thích câu/đoạn khó hiểu: chỉ rõ đoạn `[P1]`, `[P2]`..., dịch thoáng sát nghĩa ngữ cảnh.',
    '   - Phân tích cấu trúc ngữ pháp phức tạp (mệnh đề quan hệ rút gọn, bị động học thuật, đảo ngữ, liên từ logic...).',
    '   - Mổ xẻ bẫy đề thi ở các câu học viên làm sai: chỉ rõ cặp paraphrase (từ câu hỏi ↔ từ trong bài), bẫy từ phủ định/bán phủ định (`hardly`, `rarely`, `not only`, `fail to`), bẫy từ tuyệt đối (`only`, `always`, `solely`), và lý do phân biệt False vs Not Given.',
    '   - Chiết tự thuật ngữ y khoa có trong bài (Prefix · Root · Suffix kèm nghĩa ngắn gọn & sắc thái lâm sàng trong ngữ cảnh bài đọc) khi được hỏi.',
  ].join('\n');

  const prompt = [
    `Tiêu đề bài đọc: ${passageTitle}`,
    `=== NỘI DUNG BÀI ĐỌC ===\n${numberedPassage}`,
    questionsBlock,
    historyBlock,
    `=== CÂU HỎI HIỆN TẠI CỦA HỌC VIÊN ===\n${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const { data: reply, usedModel, latencyMs } = await callGeminiWithFallback<string>({
    apiKey: trimmedKey,
    serverFallbackKey: auth.serverFallbackKey,
    tier,
    timeoutMs: CHAT_TIMEOUT_MS,
    perAttemptTimeoutMs: CHAT_PER_ATTEMPT_TIMEOUT_MS,
    maxMatchesPerKeyword: 1,
    operationLabel: 'reading.coach',
    execute: async (ai, modelId, signal) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: buildTierGenerationConfig(tier, modelId, {
          systemInstruction,
          maxOutputTokens: 1024,
          abortSignal: signal,
        }),
      });
      const output = (response.text ?? '').trim();
      if (!output) {
        throw new Error(`EMPTY_RESPONSE: ${modelId} returned empty reading coach reply (502)`);
      }
      return output;
    },
  });

  if (!reply) {
    throw new ReadingServerError(
      502,
      'NETWORK_ERROR',
      '[HTTP 502] AI Reading Coach không trả về nội dung phản hồi. Vui lòng thử lại.',
    );
  }

  return {
    result: { reply },
    model: usedModel,
    latencyMs,
  };
}
