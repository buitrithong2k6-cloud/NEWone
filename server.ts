import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { ThinkingLevel, Type, type Schema } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import {
  askSpeakingCoach,
  classifyPronunciationEvalError,
  evaluatePronunciationAudio,
  sanitizeEvaluationApiKey,
} from './server/pronunciationEvaluator.ts';
import {
  askWritingTutor,
  classifyWritingEngineError,
  evaluateWritingSegment,
  generateWritingLesson,
} from './server/writingEngine.ts';
import {
  chatWithReadingCoach,
  classifyReadingEngineError,
  processReadingPassage,
} from './server/readingEngine.ts';
import {
  askGrammarFollowUp,
  classifyGrammarEngineError,
  diagnoseGrammarMistake,
  summarizeGrammarTopic,
  translateGrammarText,
} from './server/grammarEngine.ts';
import {
  callGeminiWithFallback,
  FAST_LOOKUP_TIMEOUT_MS,
  getInteractiveTimeoutMs,
  HEAVY_JSON_TIMEOUT_MS,
  isThinkingConfigParamError,
  normalizeAiTier,
  runWithGeminiExecutionContext,
  shouldUseMinimalThinking,
  withTimeout,
  type AiTier,
} from './server/geminiModels.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

interface RawMedicalBreakdown {
  prefix?: unknown;
  root?: unknown;
  suffix?: unknown;
  explanation?: unknown;
}

interface RawDictionaryPayload {
  word?: unknown;
  ipa?: unknown;
  partOfSpeech?: unknown;
  contextualMeaning?: unknown;
  example?: unknown;
  isMedicalTerm?: unknown;
  category?: unknown;
  domainLabel?: unknown;
  medicalBreakdown?: RawMedicalBreakdown;
}



async function runStructuredGeminiJson<T>(options: {
  apiKey: string;
  tier?: AiTier;
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  maxOutputTokens: number;
  timeoutMs: number;
  emptyError: string;
  parseError: string;
  res: Response;
  startedAt: number;
}): Promise<T | null> {
  const tier: AiTier = options.tier ?? 'fast';

  const { data: rawText, usedModel } = await callGeminiWithFallback<string>({
    apiKey: options.apiKey.trim(),
    tier,
    timeoutMs: options.timeoutMs,
    execute: async (ai, modelId, signal) => {
      const invoke = async (useMinimalThinking: boolean): Promise<string> => {
        const response = await ai.models.generateContent({
          model: modelId,
          contents: options.prompt,
          config: {
            systemInstruction: options.systemInstruction,
            maxOutputTokens: options.maxOutputTokens,
            abortSignal: signal,
            ...(useMinimalThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: options.responseSchema,
          },
        });
        return (response.text ?? '').trim();
      };

      const useMinimal = shouldUseMinimalThinking(tier, modelId);
      let output: string;
      try {
        output = await invoke(useMinimal);
      } catch (thinkingErr) {
        if (useMinimal && isThinkingConfigParamError(thinkingErr)) {
          output = await invoke(false);
        } else {
          throw thinkingErr;
        }
      }

      if (!output) {
        throw new Error(`EMPTY_RESPONSE: ${modelId} returned empty JSON (502)`);
      }

      return output;
    },
  });

  if (usedModel) {
    options.res.setHeader('x-gemini-model', usedModel);
    options.res.setHeader('x-gemini-latency-ms', String(Date.now() - options.startedAt));
  }

  if (!rawText) {
    options.res.status(502).json({
      code: 'NETWORK_ERROR',
      error: options.emptyError,
    });
    return null;
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    options.res.status(502).json({
      code: 'NETWORK_ERROR',
      error: options.parseError,
    });
    return null;
  }
}

function classifyGeminiError(err: unknown, modelName?: string): { status: number; code: string; error: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  let status = 502;
  let code = 'NETWORK_ERROR';
  let message = rawMessage;

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    /\b(401|403)\b/.test(lower)
  ) {
    status = 401;
    code = 'INVALID_KEY';
    message = 'API Key Gemini không hợp lệ hoặc không có quyền truy cập.';
  } else if (lower.includes('503') || lower.includes('unavailable') || lower.includes('overloaded') || lower.includes('high demand')) {
    status = 503;
    code = 'OVERLOADED';
    message = 'Gemini AI đang quá tải (503 ServiceUnavailable).';
  } else if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    status = 429;
    code = 'RATE_LIMIT';
    message = 'Gemini API vượt quá giới hạn lượt gọi (429 RateLimit).';
  } else if (lower.includes('404') || lower.includes('not_found')) {
    status = 404;
    code = 'NOT_FOUND';
    message = 'Model Gemini không tồn tại hoặc không khả dụng (404 NotFound).';
  } else if (lower.includes('400') || lower.includes('invalid_argument')) {
    status = 400;
    code = 'BAD_REQUEST';
    message = 'Yêu cầu không hợp lệ hoặc model không hỗ trợ tham số (400 BadRequest).';
  } else if (lower.includes('model_timeout') || lower.includes('timeout')) {
    status = 504;
    code = 'TIMEOUT';
    message = 'AI phản hồi quá lâu (hết thời gian chờ).';
  }

  const modelTag = modelName ? `[Model: ${modelName} | HTTP ${status}]` : `[HTTP ${status}]`;
  return {
    status,
    code,
    error: `${modelTag}: ${message}`,
  };
}

function resolveApiKey(req: Request, bodyApiKey?: unknown): string {
  const headerKey = req.header('x-gemini-api-key');
  const candidate =
    typeof headerKey === 'string' && headerKey.trim().length > 0
      ? headerKey.trim()
      : typeof bodyApiKey === 'string'
        ? bodyApiKey.trim()
        : bodyApiKey;
  return sanitizeEvaluationApiKey(candidate).key.trim();
}

function resolveBodyFirstApiKey(req: Request, bodyApiKey?: unknown): {
  rawKey: string | undefined;
  effectiveKey: string;
} {
  const trimmedBody = typeof bodyApiKey === 'string' ? bodyApiKey.trim() : '';
  const trimmedHeader = (req.header('x-gemini-api-key') ?? '').trim();
  const rawKey = trimmedBody || trimmedHeader || undefined;
  return {
    rawKey,
    effectiveKey: sanitizeEvaluationApiKey(rawKey).key.trim(),
  };
}

const app = express();
app.use(express.json({ limit: '5mb' }));

app.post('/api/dictionary/lookup', async (req: Request, res: Response) => {
  try {
    const startedAt = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      word?: unknown;
      contextSentence?: unknown;
      apiKey?: unknown;
    };
    const word = typeof body.word === 'string' ? body.word.trim().slice(0, 80) : '';
    const contextSentence =
      typeof body.contextSentence === 'string' ? body.contextSentence.trim().slice(0, 1000) : '';

    if (!word) {
      res.status(400).json({
        code: 'NETWORK_ERROR',
        error: 'Thiếu từ cần tra cứu.',
      });
      return;
    }

    const apiKey = resolveApiKey(req, body.apiKey);
    if (!apiKey) {
      res.status(401).json({
        code: 'MISSING_KEY',
        error:
          'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).',
      });
      return;
    }

    const systemInstruction = [
      'English-Vietnamese dictionary & medical etymology tutor. Input may be a single word, phrasal verb/prepositional phrase, or specialized term. Return concise JSON:',
      'word: clean base word or phrase; ipa: "/.../"; partOfSpeech: e.g. "noun (danh từ)", "phrasal verb (cụm động từ)";',
      'contextualMeaning: 1 concise Vietnamese meaning matching the context sentence (or primary meaning if no context);',
      'example: 1 short natural English sentence using the exact word/phrase + (Vietnamese translation);',
      'isMedicalTerm: true ONLY for clinical/anatomical/biomedical terms, false otherwise;',
      'category: one of "medical" (if isMedicalTerm=true), "phrase" (phrasal verbs, idioms, multi-word expressions with prepositions like "look into", "go through"), "specialty" (non-medical technical/finance/IT/legal/academic terms), or "general";',
      'domainLabel: short Vietnamese label matching category (e.g. "Y khoa", "Cụm từ & Giới từ", "Công nghệ", "Tài chính", "Học thuật", "Thông dụng");',
      'medicalBreakdown: ONLY when isMedicalTerm=true: prefix, root, suffix (each with Vietnamese meaning), and 1 short Vietnamese explanation.',
    ].join(' ');

    const prompt = contextSentence
      ? `Term: "${word}" | Context: "${contextSentence}"`
      : `Term: "${word}"`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        word: { type: Type.STRING },
        ipa: { type: Type.STRING },
        partOfSpeech: { type: Type.STRING },
        contextualMeaning: { type: Type.STRING },
        example: { type: Type.STRING },
        isMedicalTerm: { type: Type.BOOLEAN },
        category: { type: Type.STRING },
        domainLabel: { type: Type.STRING },
        medicalBreakdown: {
          type: Type.OBJECT,
          properties: {
            prefix: { type: Type.STRING },
            root: { type: Type.STRING },
            suffix: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ['explanation'],
        },
      },
      required: [
        'word',
        'ipa',
        'partOfSpeech',
        'contextualMeaning',
        'example',
        'isMedicalTerm',
        'category',
        'domainLabel',
      ],
    };

    const parsed = await runStructuredGeminiJson<RawDictionaryPayload>({
      apiKey,
      tier: 'fast',
      systemInstruction,
      prompt,
      responseSchema,
      maxOutputTokens: 480,
      timeoutMs: FAST_LOOKUP_TIMEOUT_MS,
      emptyError: 'AI không trả về dữ liệu tra từ. Vui lòng thử lại.',
      parseError: 'Dữ liệu JSON từ AI không hợp lệ. Vui lòng thử lại.',
      res,
      startedAt,
    });
    if (!parsed) return;

    const isMedicalTerm = parsed.isMedicalTerm === true;
    const rawMedical = parsed.medicalBreakdown;
    const medicalBreakdown =
      isMedicalTerm && rawMedical && typeof rawMedical === 'object'
        ? {
            prefix:
              typeof rawMedical.prefix === 'string' && rawMedical.prefix.trim()
                ? rawMedical.prefix.trim()
                : undefined,
            root:
              typeof rawMedical.root === 'string' && rawMedical.root.trim()
                ? rawMedical.root.trim()
                : undefined,
            suffix:
              typeof rawMedical.suffix === 'string' && rawMedical.suffix.trim()
                ? rawMedical.suffix.trim()
                : undefined,
            explanation:
              typeof rawMedical.explanation === 'string' && rawMedical.explanation.trim()
                ? rawMedical.explanation.trim()
                : 'Thuật ngữ chuyên ngành y khoa.',
          }
        : undefined;

    const resolvedWord =
      typeof parsed.word === 'string' && parsed.word.trim() ? parsed.word.trim() : word;
    const rawCategory = typeof parsed.category === 'string' ? parsed.category.trim().toLowerCase() : '';
    const category = isMedicalTerm
      ? 'medical'
      : rawCategory === 'phrase' ||
          rawCategory === 'specialty' ||
          rawCategory === 'general' ||
          rawCategory === 'medical'
        ? rawCategory
        : resolvedWord.includes(' ')
          ? 'phrase'
          : 'general';

    const defaultDomainLabel =
      category === 'medical'
        ? 'Y khoa'
        : category === 'phrase'
          ? 'Cụm từ & Giới từ'
          : category === 'specialty'
            ? 'Chuyên ngành'
            : 'Thông dụng';

    const domainLabel =
      typeof parsed.domainLabel === 'string' && parsed.domainLabel.trim()
        ? parsed.domainLabel.trim()
        : defaultDomainLabel;

    res.json({
      word: resolvedWord,
      ipa: typeof parsed.ipa === 'string' ? parsed.ipa.trim() : '',
      partOfSpeech:
        typeof parsed.partOfSpeech === 'string' && parsed.partOfSpeech.trim()
          ? parsed.partOfSpeech.trim()
          : 'word',
      contextualMeaning:
        typeof parsed.contextualMeaning === 'string' && parsed.contextualMeaning.trim()
          ? parsed.contextualMeaning.trim()
          : 'Không tìm thấy nghĩa phù hợp trong ngữ cảnh.',
      example: typeof parsed.example === 'string' ? parsed.example.trim() : '',
      isMedicalTerm,
      category,
      domainLabel,
      medicalBreakdown,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    const reason = err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180);
    console.error('[POST /api/dictionary/lookup] Error:', classified.code, reason);
    res.status(classified.status).json({
      code: classified.code,
      error: classified.error,
    });
  }
});

const VOCAB_GENERATE_MAX_ITEMS = 8;
const VALID_CEFR_LEVELS = new Set(['A2', 'B1', 'B2', 'C1', 'C2']);

interface RawGeneratedVocabItem {
  term?: unknown;
  ipa?: unknown;
  partOfSpeech?: unknown;
  cefrLevel?: unknown;
  category?: unknown;
  domainLabel?: unknown;
  contextualMeaning?: unknown;
  nuance?: unknown;
  contextSentence?: unknown;
  example?: unknown;
  collocations?: unknown;
  isMedicalTerm?: unknown;
  medicalBreakdown?: RawMedicalBreakdown;
}

interface RawVocabGeneratePayload {
  items?: unknown;
}

app.post('/api/vocab/generate', async (req: Request, res: Response) => {
  try {
    const startedAt = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      rawInput?: unknown;
      exampleLevel?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };
    const rawInput =
      typeof body.rawInput === 'string' ? body.rawInput.trim().slice(0, 4500) : '';
    const exampleLevel =
      body.exampleLevel === 'basic' || body.exampleLevel === 'advanced'
        ? body.exampleLevel
        : 'auto';
    const tier = normalizeAiTier(body.tier, 'fast');

    if (!rawInput) {
      res.status(400).json({
        code: 'NETWORK_ERROR',
        error: 'Vui lòng nhập ít nhất 1 từ, danh sách từ hoặc đoạn văn bản tiếng Anh.',
      });
      return;
    }

    const apiKey = resolveApiKey(req, body.apiKey);
    if (!apiKey) {
      res.status(401).json({
        code: 'MISSING_KEY',
        error:
          'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).',
      });
      return;
    }

    const exampleLevelInstruction =
      exampleLevel === 'basic'
        ? 'exampleLevel="basic": Write clear, everyday B1 English example sentences that are easy to shadow, followed by (Vietnamese translation).'
        : exampleLevel === 'advanced'
          ? 'exampleLevel="advanced": Write natural C1–C2 professional/academic/clinical English example sentences, followed by (Vietnamese translation).'
          : 'exampleLevel="auto": Match the example sentence sophistication naturally to each term CEFR level and domain, followed by (Vietnamese translation).';

    const systemInstruction = [
      'You are an English-Vietnamese vocabulary & medical terminology flashcard generator for English Studio.',
      'Handle 3 input shapes intelligently and return STRICT JSON { "items": [...] } with at most 8 items total:',
      '1) Single word or phrase -> analyze that 1 item accurately.',
      '2) Comma-separated or newline-separated list of terms -> analyze each item cleanly (cap at 8 items, deduplicated).',
      '3) Full English passage/paragraph -> extract at most 8 highest-value terms prioritized strictly in this order: (a) Medical / Specialized clinical or technical terms, (b) Phrasal verbs & prepositional collocations, (c) B2–C2 academic/advanced vocabulary. For every term extracted from a passage, set contextSentence to the EXACT original sentence from the passage containing that term. If input is just standalone word(s)/list with no passage context, set contextSentence to "".',
      exampleLevelInstruction,
      'Field rules for every item:',
      '- term: clean English word or phrase (canonical/base form unless phrase needs exact preposition).',
      '- ipa: accurate IPA string like "/ˌper.ɪ.kɑːrˈdaɪ.tɪs/".',
      '- partOfSpeech: e.g. "noun (danh từ)", "phrasal verb (cụm động từ)", "adjective (tính từ)".',
      '- cefrLevel: strictly one of "A2", "B1", "B2", "C1", "C2".',
      '- isMedicalTerm: true ONLY for clinical, anatomical, pathological, or biomedical terms; false otherwise.',
      '- category: strictly one of "medical" (when isMedicalTerm=true), "phrase" (phrasal verbs, idioms, multi-word prepositional expressions like "look into"), "specialty" (non-medical technical/finance/IT/legal/academic terms), or "general".',
      '- domainLabel: concise Vietnamese domain tag matching category (e.g. "Y khoa", "Cụm từ & Giới từ", "Kinh tế", "Công nghệ", "Học thuật", "Thông dụng").',
      '- contextualMeaning: concise Vietnamese meaning (accurate to contextSentence if provided).',
      '- nuance: 1 concise Vietnamese sentence explaining tone, register, or usage nuance.',
      '- example: 1 natural English sentence using the exact term + " (Vietnamese translation)".',
      '- collocations: array of 2 to 3 natural English collocations/phrases using the term.',
      '- medicalBreakdown: ONLY include when isMedicalTerm=true; provide prefix, root, suffix (each formatted like "peri- (xung quanh)" when applicable) and 1 short Vietnamese explanation.',
    ].join(' ');

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              ipa: { type: Type.STRING },
              partOfSpeech: { type: Type.STRING },
              cefrLevel: { type: Type.STRING },
              category: { type: Type.STRING },
              domainLabel: { type: Type.STRING },
              contextualMeaning: { type: Type.STRING },
              nuance: { type: Type.STRING },
              contextSentence: { type: Type.STRING },
              example: { type: Type.STRING },
              collocations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              isMedicalTerm: { type: Type.BOOLEAN },
              medicalBreakdown: {
                type: Type.OBJECT,
                properties: {
                  prefix: { type: Type.STRING },
                  root: { type: Type.STRING },
                  suffix: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['explanation'],
              },
            },
            required: [
              'term',
              'ipa',
              'partOfSpeech',
              'cefrLevel',
              'category',
              'domainLabel',
              'contextualMeaning',
              'nuance',
              'contextSentence',
              'example',
              'collocations',
              'isMedicalTerm',
            ],
          },
        },
      },
      required: ['items'],
    };

    const isLongPassageInput = rawInput.length > 160 || rawInput.includes('\n');
    const parsed = await runStructuredGeminiJson<RawVocabGeneratePayload>({
      apiKey,
      tier,
      systemInstruction,
      prompt: `Input (${exampleLevel}):\n${rawInput}`,
      responseSchema,
      maxOutputTokens: 2500,
      timeoutMs: isLongPassageInput ? HEAVY_JSON_TIMEOUT_MS : getInteractiveTimeoutMs(tier),
      emptyError: 'AI không trả về danh sách từ vựng. Vui lòng thử lại.',
      parseError: 'Dữ liệu JSON từ AI bị cắt hoặc không hợp lệ. Hãy rút gọn văn bản và thử lại.',
      res,
      startedAt,
    });
    if (!parsed) return;

    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const sanitizedItems = rawItems
      .slice(0, VOCAB_GENERATE_MAX_ITEMS)
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        const raw = entry as RawGeneratedVocabItem;
        const term = typeof raw.term === 'string' ? raw.term.trim() : '';
        if (!term) return null;

        const isMedicalTerm = raw.isMedicalTerm === true;
        const rawCategory =
          typeof raw.category === 'string' ? raw.category.trim().toLowerCase() : '';
        const category = isMedicalTerm
          ? 'medical'
          : rawCategory === 'phrase' ||
              rawCategory === 'specialty' ||
              rawCategory === 'general' ||
              rawCategory === 'medical'
            ? rawCategory
            : term.includes(' ')
              ? 'phrase'
              : 'general';

        const defaultDomainLabel =
          category === 'medical'
            ? 'Y khoa'
            : category === 'phrase'
              ? 'Cụm từ & Giới từ'
              : category === 'specialty'
                ? 'Chuyên ngành khác'
                : 'Thông dụng';

        const domainLabel =
          typeof raw.domainLabel === 'string' && raw.domainLabel.trim()
            ? raw.domainLabel.trim()
            : defaultDomainLabel;

        const rawCefr =
          typeof raw.cefrLevel === 'string' ? raw.cefrLevel.trim().toUpperCase() : '';
        const cefrLevel = VALID_CEFR_LEVELS.has(rawCefr) ? rawCefr : 'B2';

        const collocations = Array.isArray(raw.collocations)
          ? raw.collocations
              .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c) => c.trim())
              .slice(0, 3)
          : [];

        const rawMedical = raw.medicalBreakdown;
        const medicalBreakdown =
          isMedicalTerm && rawMedical && typeof rawMedical === 'object'
            ? {
                prefix:
                  typeof rawMedical.prefix === 'string' && rawMedical.prefix.trim()
                    ? rawMedical.prefix.trim()
                    : undefined,
                root:
                  typeof rawMedical.root === 'string' && rawMedical.root.trim()
                    ? rawMedical.root.trim()
                    : undefined,
                suffix:
                  typeof rawMedical.suffix === 'string' && rawMedical.suffix.trim()
                    ? rawMedical.suffix.trim()
                    : undefined,
                explanation:
                  typeof rawMedical.explanation === 'string' && rawMedical.explanation.trim()
                    ? rawMedical.explanation.trim()
                    : 'Thuật ngữ chuyên ngành y khoa.',
              }
            : undefined;

        return {
          term,
          ipa: typeof raw.ipa === 'string' ? raw.ipa.trim() : '',
          partOfSpeech:
            typeof raw.partOfSpeech === 'string' && raw.partOfSpeech.trim()
              ? raw.partOfSpeech.trim()
              : 'word',
          cefrLevel,
          category,
          domainLabel,
          contextualMeaning:
            typeof raw.contextualMeaning === 'string' && raw.contextualMeaning.trim()
              ? raw.contextualMeaning.trim()
              : 'Chưa có định nghĩa.',
          nuance: typeof raw.nuance === 'string' ? raw.nuance.trim() : '',
          contextSentence:
            typeof raw.contextSentence === 'string' ? raw.contextSentence.trim() : '',
          example: typeof raw.example === 'string' ? raw.example.trim() : '',
          collocations,
          isMedicalTerm,
          medicalBreakdown,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    res.json({ items: sanitizedItems });
  } catch (err) {
    const classified = classifyGeminiError(err);
    const reason = err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180);
    console.error('[POST /api/vocab/generate] Error:', classified.code, reason);
    res.status(classified.status).json({
      code: classified.code,
      error: classified.error,
    });
  }
});

interface RawPhraseLookupPayload {
  phrase?: unknown;
  category?: unknown;
  meaningVi?: unknown;
  explanationVi?: unknown;
  exampleEn?: unknown;
  exampleVi?: unknown;
}

app.post('/api/vocab/lookup-phrase', async (req: Request, res: Response) => {
  try {
    const startedAt = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      phrase?: unknown;
      contextSentence?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };
    const phrase = typeof body.phrase === 'string' ? body.phrase.trim() : '';
    const contextSentence =
      typeof body.contextSentence === 'string' ? body.contextSentence.trim().slice(0, 1000) : '';
    const tier = normalizeAiTier(body.tier, 'fast');

    if (!phrase || phrase.length < 1 || phrase.length > 60 || !/[a-zA-Z]/.test(phrase)) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        error: 'Cụm từ không hợp lệ (phải từ 1–60 ký tự và chứa chữ cái tiếng Anh).',
      });
      return;
    }

    const apiKey = resolveApiKey(req, body.apiKey);
    if (!apiKey) {
      res.status(401).json({
        code: 'MISSING_KEY',
        error: 'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).',
      });
      return;
    }

    const systemInstruction = [
      'You are an expert English phrase and collocation lexicographer for English learners.',
      'Analyze the given English phrase or idiom in its context sentence (if provided) and return STRICT JSON with exactly these 6 fields:',
      '1. "phrase": canonical normalized form of the phrase',
      '2. "category": concise English category type (e.g. "Phrasal Verb", "Idiom", "Collocation", "Expression")',
      '3. "meaningVi": precise Vietnamese meaning matching the context sentence',
      '4. "explanationVi": 1-2 short Vietnamese sentences explaining usage nuance or register',
      '5. "exampleEn": 1 natural English example sentence using the phrase',
      '6. "exampleVi": Vietnamese translation of the example sentence',
    ].join(' ');

    const prompt = contextSentence
      ? `Phrase: "${phrase}" | Context: "${contextSentence}"`
      : `Phrase: "${phrase}"`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        phrase: { type: Type.STRING },
        category: { type: Type.STRING },
        meaningVi: { type: Type.STRING },
        explanationVi: { type: Type.STRING },
        exampleEn: { type: Type.STRING },
        exampleVi: { type: Type.STRING },
      },
      required: ['phrase', 'category', 'meaningVi', 'explanationVi', 'exampleEn', 'exampleVi'],
    };

    const parsed = await runStructuredGeminiJson<RawPhraseLookupPayload>({
      apiKey,
      tier,
      systemInstruction,
      prompt,
      responseSchema,
      maxOutputTokens: 500,
      timeoutMs: getInteractiveTimeoutMs(tier),
      emptyError: 'AI không trả về dữ liệu tra cụm từ. Vui lòng thử lại.',
      parseError: 'Dữ liệu JSON từ AI không hợp lệ. Vui lòng thử lại.',
      res,
      startedAt,
    });
    if (!parsed) return;

    const resolvedPhrase =
      typeof parsed.phrase === 'string' && parsed.phrase.trim() ? parsed.phrase.trim() : phrase;
    const category =
      typeof parsed.category === 'string' && parsed.category.trim() ? parsed.category.trim() : 'Expression';
    const meaningVi =
      typeof parsed.meaningVi === 'string' && parsed.meaningVi.trim()
        ? parsed.meaningVi.trim()
        : 'Không tìm thấy nghĩa phù hợp.';
    const explanationVi =
      typeof parsed.explanationVi === 'string' && parsed.explanationVi.trim()
        ? parsed.explanationVi.trim()
        : '';
    const exampleEn =
      typeof parsed.exampleEn === 'string' && parsed.exampleEn.trim() ? parsed.exampleEn.trim() : '';
    const exampleVi =
      typeof parsed.exampleVi === 'string' && parsed.exampleVi.trim() ? parsed.exampleVi.trim() : '';

    res.json({
      phrase: resolvedPhrase,
      category,
      meaningVi,
      explanationVi,
      exampleEn,
      exampleVi,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    const reason = err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180);
    console.error('[POST /api/vocab/lookup-phrase] Error:', classified.code, reason);
    res.status(classified.status).json({
      code: classified.code,
      error: classified.error,
    });
  }
});

// ==================== US AUDIO PROXY & EDGE NEURAL TTS ====================

const EDGE_TTS_VOICES: readonly string[] = ['en-US-AndrewNeural', 'en-US-AvaNeural'];
const EDGE_TTS_TIMEOUT_MS = 8_000;
const DICT_AUDIO_FETCH_TIMEOUT_MS = 5_000;
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function escapeXmlForSsml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function isSafeHttpsAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return parsed.pathname.toLowerCase().endsWith('.mp3');
  } catch {
    return false;
  }
}

async function synthesizeEdgeTtsWithVoice(text: string, voice: string): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: EDGE_TTS_TIMEOUT_MS,
    synthesisTimeoutMs: EDGE_TTS_TIMEOUT_MS,
  });

  try {
    const safeText = escapeXmlForSsml(text);
    const audioBuffer = await withTimeout(
      (async () => {
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
        const { audioStream } = tts.toStream(safeText);
        const chunks: Buffer[] = [];
        return await new Promise<Buffer>((resolve, reject) => {
          audioStream.on('data', (chunk: Buffer | Uint8Array) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          });
          audioStream.on('end', () => {
            const combined = Buffer.concat(chunks);
            if (combined.length < 256) {
              reject(new Error('Edge TTS returned empty audio stream'));
              return;
            }
            resolve(combined);
          });
          audioStream.on('error', (err: Error) => reject(err));
        });
      })(),
      EDGE_TTS_TIMEOUT_MS,
      `edge-tts:${voice}`,
    );
    return audioBuffer;
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore close cleanup errors
    }
  }
}

async function synthesizeEdgeTts(text: string): Promise<Buffer> {
  let lastErr: unknown = null;
  for (const voice of EDGE_TTS_VOICES) {
    try {
      return await synthesizeEdgeTtsWithVoice(text, voice);
    } catch (err) {
      lastErr = err;
      const reason = err instanceof Error ? err.message.slice(0, 120) : String(err).slice(0, 120);
      console.warn(`[Edge TTS] Voice "${voice}" failed (${reason}), trying fallback...`);
    }
  }
  throw lastErr ?? new Error('Edge TTS synthesis failed');
}

async function fetchCambridgeUsAudio(term: string): Promise<Buffer | null> {
  const cleaned = term
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/\s+/g, '-');
  if (!cleaned || cleaned.length > 80 || /[^a-z0-9'-]/.test(cleaned)) {
    return null;
  }

  try {
    const pageUrl = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(cleaned)}`;
    const pageRes = await fetchWithTimeout(
      pageUrl,
      {
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
      },
      DICT_AUDIO_FETCH_TIMEOUT_MS,
    );
    if (!pageRes.ok) return null;

    const html = await pageRes.text();
    // Strictly match US pronunciation MP3 path inside Cambridge Dictionary page
    const usBlockMatch = html.match(
      /class="[^"]*\bus\b[^"]*dpron-i[^"]*"[\s\S]{0,1800}?(\/media\/english\/us_pron\/[^"'\s<>]+\.mp3)/i,
    );
    const directUsMatch =
      usBlockMatch?.[1] ??
      html.match(/(?:https:\/\/dictionary\.cambridge\.org)?(\/media\/english\/us_pron\/[^"'\s<>]+\.mp3)/i)?.[1];

    if (!directUsMatch) return null;

    const audioUrl = directUsMatch.startsWith('http')
      ? directUsMatch
      : `https://dictionary.cambridge.org${directUsMatch}`;

    const parsedUrl = new URL(audioUrl);
    if (parsedUrl.hostname !== 'dictionary.cambridge.org') return null;

    const audioRes = await fetchWithTimeout(
      audioUrl,
      {
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
          Referer: 'https://dictionary.cambridge.org/',
        },
      },
      DICT_AUDIO_FETCH_TIMEOUT_MS,
    );
    if (!audioRes.ok) return null;

    const contentType = audioRes.headers.get('content-type')?.toLowerCase() ?? '';
    if (contentType.includes('text/html')) return null;

    const arrayBuf = await audioRes.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    return buf.length >= 512 ? buf : null;
  } catch {
    return null;
  }
}

async function fetchFreeDictionaryUsAudio(term: string): Promise<Buffer | null> {
  const normalized = term
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9'-]+|[^a-z0-9'-]+$/g, '');
  if (!normalized || normalized.includes(' ') || normalized.length > 64) {
    return null;
  }

  try {
    const apiRes = await fetchWithTimeout(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`,
      {
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'application/json',
        },
      },
      DICT_AUDIO_FETCH_TIMEOUT_MS,
    );
    if (!apiRes.ok) return null;

    const payload: unknown = await apiRes.json();
    if (!Array.isArray(payload)) return null;

    let usAudioUrl: string | null = null;
    for (const rawEntry of payload) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const phonetics = (rawEntry as { phonetics?: unknown }).phonetics;
      if (!Array.isArray(phonetics)) continue;

      for (const rawPhonetic of phonetics) {
        if (!rawPhonetic || typeof rawPhonetic !== 'object') continue;
        const audio = (rawPhonetic as { audio?: unknown }).audio;
        if (typeof audio !== 'string') continue;

        const trimmed = audio.trim();
        if (!trimmed) continue;
        const fullUrl = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
        const lower = fullUrl.toLowerCase();

        // Strictly reject UK / AU audio files and require explicit US marker
        if (
          lower.includes('-uk.mp3') ||
          lower.includes('_uk.mp3') ||
          lower.includes('/uk/') ||
          lower.includes('-au.mp3') ||
          lower.includes('_au.mp3') ||
          lower.includes('/au/')
        ) {
          continue;
        }

        if (
          (lower.includes('-us.mp3') || lower.includes('_us.mp3') || lower.includes('/us/')) &&
          isSafeHttpsAudioUrl(fullUrl)
        ) {
          usAudioUrl = fullUrl;
          break;
        }
      }
      if (usAudioUrl) break;
    }

    if (!usAudioUrl) return null;

    const audioRes = await fetchWithTimeout(
      usAudioUrl,
      {
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
        },
      },
      DICT_AUDIO_FETCH_TIMEOUT_MS,
    );
    if (!audioRes.ok) return null;

    const contentType = audioRes.headers.get('content-type')?.toLowerCase() ?? '';
    if (contentType.includes('text/html')) return null;

    const buf = Buffer.from(await audioRes.arrayBuffer());
    return buf.length >= 512 ? buf : null;
  } catch {
    return null;
  }
}

app.get('/api/audio/us-word', async (req: Request, res: Response) => {
  const rawTerm = typeof req.query.term === 'string' ? req.query.term.trim().slice(0, 120) : '';
  if (!rawTerm) {
    res.status(400).json({
      code: 'INVALID_TERM',
      error: 'Thiếu từ hoặc cụm từ cần phát âm.',
    });
    return;
  }

  try {
    // Priority 1: Cambridge Dictionary US (real human voice)
    const cambridgeBuf = await fetchCambridgeUsAudio(rawTerm);
    if (cambridgeBuf) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Audio-Source', 'cambridge-us');
      res.send(cambridgeBuf);
      return;
    }

    // Priority 2: Free Dictionary API US (strictly -us.mp3 only)
    const freeDictBuf = await fetchFreeDictionaryUsAudio(rawTerm);
    if (freeDictBuf) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Audio-Source', 'dictionaryapi-us');
      res.send(freeDictBuf);
      return;
    }

    // Priority 3: Microsoft Edge Neural TTS US (en-US-AndrewNeural / en-US-AvaNeural)
    const edgeBuf = await synthesizeEdgeTts(rawTerm);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Audio-Source', 'edge-tts-us');
    res.send(edgeBuf);
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 140) : String(err).slice(0, 140);
    console.error('[GET /api/audio/us-word] Audio unavailable:', reason);
    res.status(503).json({
      code: 'AUDIO_UNAVAILABLE',
      error: 'Không thể tải phát âm US lúc này.',
    });
  }
});

app.post('/api/audio/tts', async (req: Request, res: Response) => {
  const body = req.body as { text?: unknown };
  const rawText =
    typeof body?.text === 'string'
      ? body.text
          .trim()
          .replace(/^[“"']|[”"']$/g, '')
          .slice(0, 500)
      : '';

  if (!rawText) {
    res.status(400).json({
      code: 'INVALID_TEXT',
      error: 'Thiếu nội dung câu tiếng Anh cần đọc.',
    });
    return;
  }

  try {
    const audioBuf = await synthesizeEdgeTts(rawText);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Audio-Source', 'edge-tts-us');
    res.send(audioBuf);
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 140) : String(err).slice(0, 140);
    console.error('[POST /api/audio/tts] Edge TTS error:', reason);
    res.status(503).json({
      code: 'TTS_UNAVAILABLE',
      error: 'Edge Neural TTS tạm thời không khả dụng.',
    });
  }
});

// ==================== GEMINI AUDIO PRONUNCIATION EVALUATION ====================

app.post('/api/pronunciation/evaluate', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      audioBase64?: unknown;
      mimeType?: unknown;
      targetText?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };

    const { rawKey, effectiveKey } = resolveBodyFirstApiKey(req, body?.apiKey);
    const tier = normalizeAiTier(body?.tier, 'fast');

    const evaluated = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: HEAVY_JSON_TIMEOUT_MS },
      () =>
        evaluatePronunciationAudio({
          audioBase64: body?.audioBase64,
          mimeType: body?.mimeType,
          targetText: body?.targetText,
          apiKey: rawKey,
        }),
    );

    if (evaluated.model) {
      res.setHeader('x-gemini-model', evaluated.model);
      res.setHeader('x-gemini-latency-ms', String(evaluated.latencyMs));
    }

    res.json(evaluated.result);
  } catch (err) {
    const classified = classifyPronunciationEvalError(err);
    const reason = err instanceof Error ? err.message : String(err);
    console.error(
      `[POST /api/pronunciation/evaluate] Failed (status=${classified.status}, code=${classified.code}):`,
      reason,
    );
    res.status(classified.status).json({
      code: classified.code,
      error: classified.error,
    });
  }
});

app.post('/api/pronunciation/coach', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      targetText?: unknown;
      heardTranscript?: unknown;
      score?: unknown;
      wordIssues?: unknown;
      history?: unknown;
      question?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };
    const { rawKey, effectiveKey } = resolveBodyFirstApiKey(req, body?.apiKey);
    const tier = normalizeAiTier(body?.tier, 'fast');

    const coached = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: getInteractiveTimeoutMs(tier) },
      () =>
        askSpeakingCoach({
          targetText: body?.targetText,
          heardTranscript: body?.heardTranscript,
          score: body?.score,
          wordIssues: body?.wordIssues,
          history: body?.history,
          question: body?.question,
          apiKey: rawKey,
        }),
    );

    if (coached.model) {
      res.setHeader('x-gemini-model', coached.model);
      res.setHeader('x-gemini-latency-ms', String(coached.latencyMs));
    }

    res.json(coached.result);
  } catch (err) {
    const classified = classifyPronunciationEvalError(err);
    const reason = err instanceof Error ? err.message : String(err);
    console.error(
      `[POST /api/pronunciation/coach] Failed (status=${classified.status}, code=${classified.code}):`,
      reason,
    );
    res.status(classified.status).json({
      code: classified.code,
      error: classified.error,
    });
  }
});

// ==================== WRITING PRACTICE ENGINE (GENERATE & EVALUATE) ====================

app.post('/api/writing/generate', async (req: Request, res: Response) => {
  try {
    const body = req.body as { topic?: unknown; level?: unknown; tier?: unknown; apiKey?: unknown };
    const { rawKey, effectiveKey } = resolveBodyFirstApiKey(req, body?.apiKey);
    const tier = normalizeAiTier(body?.tier, 'fast');

    const generated = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: HEAVY_JSON_TIMEOUT_MS },
      () => generateWritingLesson(body?.topic, body?.level, rawKey),
    );
    if (generated.model) {
      res.setHeader('x-gemini-model', generated.model);
      res.setHeader('x-gemini-latency-ms', String(generated.latencyMs));
    }
    res.json(generated.result);
  } catch (err) {
    const classified = classifyWritingEngineError(err);
    console.error(`[POST /api/writing/generate] Failed (${classified.status} ${classified.code}):`, err instanceof Error ? err.message : String(err));
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.post('/api/writing/evaluate', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      segmentIndex?: unknown;
      vietnamese?: unknown;
      userTranslation?: unknown;
      previousVietnamese?: unknown;
      previousEnglish?: unknown;
      level?: unknown;
      targetHints?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };
    const { rawKey, effectiveKey } = resolveBodyFirstApiKey(req, body?.apiKey);
    const tier = normalizeAiTier(body?.tier, 'fast');

    const evaluated = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: HEAVY_JSON_TIMEOUT_MS },
      () =>
        evaluateWritingSegment(
          {
            segmentIndex: body?.segmentIndex,
            vietnamese: body?.vietnamese,
            userTranslation: body?.userTranslation,
            previousVietnamese: body?.previousVietnamese,
            previousEnglish: body?.previousEnglish,
            level: body?.level,
            targetHints: body?.targetHints,
          },
          rawKey,
        ),
    );
    if (evaluated.model) {
      res.setHeader('x-gemini-model', evaluated.model);
      res.setHeader('x-gemini-latency-ms', String(evaluated.latencyMs));
    }
    res.json(evaluated.result);
  } catch (err) {
    const classified = classifyWritingEngineError(err);
    console.error(`[POST /api/writing/evaluate] Failed (${classified.status} ${classified.code}):`, err instanceof Error ? err.message : String(err));
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.post('/api/writing/tutor', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      segmentIndex?: unknown;
      vietnamese?: unknown;
      userTranslation?: unknown;
      previousVietnamese?: unknown;
      previousEnglish?: unknown;
      level?: unknown;
      lastEvaluation?: unknown;
      history?: unknown;
      question?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };
    const { rawKey, effectiveKey } = resolveBodyFirstApiKey(req, body?.apiKey);
    const tier = normalizeAiTier(body?.tier, 'fast');

    const answered = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: getInteractiveTimeoutMs(tier) },
      () =>
        askWritingTutor(
          {
            segmentIndex: body?.segmentIndex,
            vietnamese: body?.vietnamese,
            userTranslation: body?.userTranslation,
            previousVietnamese: body?.previousVietnamese,
            previousEnglish: body?.previousEnglish,
            level: body?.level,
            lastEvaluation: body?.lastEvaluation,
            history: body?.history,
            question: body?.question,
          },
          rawKey,
        ),
    );
    if (answered.model) {
      res.setHeader('x-gemini-model', answered.model);
      res.setHeader('x-gemini-latency-ms', String(answered.latencyMs));
    }
    res.json(answered.result);
  } catch (err) {
    const classified = classifyWritingEngineError(err);
    console.error(`[POST /api/writing/tutor] Failed (${classified.status} ${classified.code}):`, err instanceof Error ? err.message : String(err));
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

// ==================== READING COMPREHENSION ENGINE ====================

app.post('/api/reading/process', async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      mode?: unknown;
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
      apiKey?: unknown;
    };

    const headerKey = (req.header('x-gemini-api-key') ?? '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const rawKey = headerKey || bodyKey || undefined;
    const effectiveKey = sanitizeEvaluationApiKey(rawKey).key.trim();
    const tier = normalizeAiTier(body.tier, 'fast');

    const processed = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: HEAVY_JSON_TIMEOUT_MS },
      () =>
        processReadingPassage(
          {
            mode: body.mode,
            title: body.title,
            rawText: body.rawText,
            rawQuestions: body.rawQuestions,
            topic: body.topic,
            cefrLevel: body.cefrLevel,
            topicTag: body.topicTag,
            folderId: body.folderId,
            genre: body.genre,
            questionCount: body.questionCount,
          },
          rawKey,
        ),
    );

    if (processed.model) {
      res.setHeader('x-gemini-model', processed.model);
      res.setHeader('x-gemini-latency-ms', String(processed.latencyMs));
    }
    res.json(processed.result);
  } catch (err) {
    const classified = classifyReadingEngineError(err);
    console.error(
      `[POST /api/reading/process] Failed (${classified.status} ${classified.code}):`,
      err instanceof Error ? err.message : String(err),
    );
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.post('/api/reading/chat', async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      passageTitle?: unknown;
      paragraphs?: unknown;
      questions?: unknown;
      userAnswers?: unknown;
      isSubmitted?: unknown;
      history?: unknown;
      message?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };

    const headerKey = (req.header('x-gemini-api-key') ?? '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const rawKey = headerKey || bodyKey || undefined;
    const effectiveKey = sanitizeEvaluationApiKey(rawKey).key.trim();
    const tier = normalizeAiTier(body.tier, 'fast');

    const chatted = await runWithGeminiExecutionContext(
      { apiKey: effectiveKey, tier, timeoutMs: getInteractiveTimeoutMs(tier) },
      () =>
        chatWithReadingCoach(
          {
            passageTitle: body.passageTitle,
            paragraphs: body.paragraphs,
            questions: body.questions,
            userAnswers: body.userAnswers,
            isSubmitted: body.isSubmitted,
            history: body.history,
            message: body.message,
          },
          rawKey,
        ),
    );

    if (chatted.model) {
      res.setHeader('x-gemini-model', chatted.model);
      res.setHeader('x-gemini-latency-ms', String(chatted.latencyMs));
    }
    res.json(chatted.result);
  } catch (err) {
    const classified = classifyReadingEngineError(err);
    console.error(
      `[POST /api/reading/chat] Failed (${classified.status} ${classified.code}):`,
      err instanceof Error ? err.message : String(err),
    );
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

// ==================== GRAMMAR PRACTICE ENGINE (FAST LITE) ====================

app.post('/api/grammar/translate', async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      text?: unknown;
      context?: unknown;
      apiKey?: unknown;
    };

    const headerKey = (req.header('x-gemini-api-key') ?? '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const rawKey = headerKey || bodyKey || undefined;

    const translated = await translateGrammarText(
      {
        text: body.text,
        context: body.context,
      },
      rawKey,
    );

    if (translated.model) {
      res.setHeader('x-gemini-model', translated.model);
      res.setHeader('x-gemini-latency-ms', String(translated.latencyMs));
    }
    res.json(translated.result);
  } catch (err) {
    const classified = classifyGrammarEngineError(err);
    console.error(
      `[POST /api/grammar/translate] Failed (${classified.status} ${classified.code}):`,
      err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    );
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.post('/api/grammar/diagnose', async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      questionPrompt?: unknown;
      questionType?: unknown;
      options?: unknown;
      userAnswer?: unknown;
      correctAnswer?: unknown;
      topicTitle?: unknown;
      existingExplanation?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };

    const headerKey = (req.header('x-gemini-api-key') ?? '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const rawKey = headerKey || bodyKey || undefined;

    const diagnosed = await diagnoseGrammarMistake(
      {
        questionPrompt: body.questionPrompt,
        questionType: body.questionType,
        options: body.options,
        userAnswer: body.userAnswer,
        correctAnswer: body.correctAnswer,
        topicTitle: body.topicTitle,
        existingExplanation: body.existingExplanation,
        tier: body.tier,
      },
      rawKey,
    );

    if (diagnosed.model) {
      res.setHeader('x-gemini-model', diagnosed.model);
      res.setHeader('x-gemini-latency-ms', String(diagnosed.latencyMs));
    }
    res.json(diagnosed.result);
  } catch (err) {
    const classified = classifyGrammarEngineError(err);
    console.error(
      `[POST /api/grammar/diagnose] Failed (${classified.status} ${classified.code}):`,
      err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    );
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.post('/api/grammar/summarize', async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      topicTitle?: unknown;
      totalQuestions?: unknown;
      correctCount?: unknown;
      wrongItems?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };

    const headerKey = (req.header('x-gemini-api-key') ?? '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const rawKey = headerKey || bodyKey || undefined;

    const summarized = await summarizeGrammarTopic(
      {
        topicTitle: body.topicTitle,
        totalQuestions: body.totalQuestions,
        correctCount: body.correctCount,
        wrongItems: body.wrongItems,
        tier: body.tier,
      },
      rawKey,
    );

    if (summarized.model) {
      res.setHeader('x-gemini-model', summarized.model);
      res.setHeader('x-gemini-latency-ms', String(summarized.latencyMs));
    }
    res.json(summarized.result);
  } catch (err) {
    const classified = classifyGrammarEngineError(err);
    console.error(
      `[POST /api/grammar/summarize] Failed (${classified.status} ${classified.code}):`,
      err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    );
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.post('/api/grammar/ask', async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      questionPrompt?: unknown;
      userAnswer?: unknown;
      correctAnswer?: unknown;
      initialDiagnosis?: unknown;
      history?: unknown;
      userMessage?: unknown;
      tier?: unknown;
      apiKey?: unknown;
    };

    const headerKey = (req.header('x-gemini-api-key') ?? '').trim();
    const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const rawKey = headerKey || bodyKey || undefined;

    const answered = await askGrammarFollowUp(
      {
        questionPrompt: body.questionPrompt,
        userAnswer: body.userAnswer,
        correctAnswer: body.correctAnswer,
        initialDiagnosis: body.initialDiagnosis,
        history: body.history,
        userMessage: body.userMessage,
        tier: body.tier,
      },
      rawKey,
    );

    if (answered.model) {
      res.setHeader('x-gemini-model', answered.model);
      res.setHeader('x-gemini-latency-ms', String(answered.latencyMs));
    }
    res.json(answered.result);
  } catch (err) {
    const classified = classifyGrammarEngineError(err);
    console.error(
      `[POST /api/grammar/ask] Failed (${classified.status} ${classified.code}):`,
      err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    );
    res.status(classified.status).json({ code: classified.code, error: classified.error });
  }
});

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({
    code: 'NOT_FOUND',
    error: 'API endpoint không tồn tại.',
  });
});

interface ExpressBodyError {
  type?: string;
  status?: number;
  statusCode?: number;
  message?: string;
}

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const errObj = (err && typeof err === 'object' ? err : {}) as ExpressBodyError;
  if (errObj.type === 'entity.too.large' || errObj.status === 413 || errObj.statusCode === 413) {
    res.status(413).json({
      code: 'PAYLOAD_TOO_LARGE',
      error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép (5 MB).',
    });
    return;
  }

  if (
    errObj.type === 'entity.parse.failed' ||
    (err instanceof SyntaxError && (errObj.status === 400 || errObj.statusCode === 400))
  ) {
    res.status(400).json({
      code: 'BAD_REQUEST',
      error: 'Dữ liệu JSON gửi lên không đúng định dạng.',
    });
    return;
  }

  if (req.path.startsWith('/api')) {
    const reason = err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180);
    console.error(`[API Error] ${req.method} ${req.path}:`, reason);
    res.status(500).json({
      code: 'INTERNAL_ERROR',
      error: 'Lỗi máy chủ nội bộ. Vui lòng thử lại.',
    });
    return;
  }

  next(err);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`English Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
