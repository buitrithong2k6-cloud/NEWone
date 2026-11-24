import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import type {
  GeneratedWritingLessonResponse,
  GeneratedWritingSegmentDraft,
  WritingCefrLevel,
  WritingDiffPart,
  WritingHintItem,
  WritingMistakeCategory,
  WritingMistakeItem,
  WritingSegmentEvaluation,
  WritingSegmentIndex,
} from '../src/types/writing.ts';
import { classifyPronunciationEvalError, sanitizeEvaluationApiKey } from './pronunciationEvaluator.ts';

const WRITING_MODELS: readonly string[] = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];
const GENERATE_TIMEOUT_MS = 25_000;
const EVALUATE_TIMEOUT_MS = 20_000;
const TUTOR_TIMEOUT_MS = 20_000;
const VALID_LEVELS: readonly WritingCefrLevel[] = ['A2', 'B1', 'B2', 'C1'];
const DEFAULT_LABELS: readonly [string, string, string] = ['Đoạn 1 · Mở đầu', 'Đoạn 2 · Diễn biến', 'Đoạn 3 · Kết nối'];
const CATEGORY_LABELS: Record<WritingMistakeCategory, string> = {
  grammar: 'Ngữ pháp',
  word_choice: 'Dùng từ',
  naturalness: 'Diễn đạt tự nhiên',
};

export class WritingServerError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'WritingServerError';
    this.status = status;
    this.code = code;
  }
}

export interface EvaluateWritingInput {
  segmentIndex: unknown;
  vietnamese: unknown;
  userTranslation: unknown;
  previousVietnamese?: unknown;
  previousEnglish?: unknown;
  level?: unknown;
  targetHints?: unknown;
}

export interface AskWritingTutorInput {
  segmentIndex: unknown;
  vietnamese: unknown;
  userTranslation?: unknown;
  previousVietnamese?: unknown;
  previousEnglish?: unknown;
  level?: unknown;
  lastEvaluation?: unknown;
  history?: unknown;
  question: unknown;
}

export interface AskWritingTutorResponse {
  reply: string;
}

export interface WritingEngineResult<T> {
  result: T;
  model: string;
  latencyMs: number;
}

export function classifyWritingEngineError(err: unknown): { status: number; code: string; error: string } {
  if (err instanceof WritingServerError) return { status: err.status, code: err.code, error: err.message };
  const base = classifyPronunciationEvalError(err);
  if (base.code === 'TIMEOUT') {
    return { status: 504, code: 'TIMEOUT', error: '[HTTP 504] AI xử lý bài viết quá thời gian chờ. Vui lòng bấm Thử lại.' };
  }
  return base.code === 'INVALID_AUDIO' ? { status: 400, code: 'INVALID_INPUT', error: base.error } : base;
}

const cleanStr = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const toLevel = (v: unknown): WritingCefrLevel => {
  const up = cleanStr(v, 8).toUpperCase();
  return VALID_LEVELS.includes(up as WritingCefrLevel) ? (up as WritingCefrLevel) : 'B1';
};
const toSegIdx = (v: unknown): WritingSegmentIndex => (v === 0 || v === 1 || v === 2 ? v : 0);

function countMeaningfulWords(text: string): number {
  return text
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^['-]+|['-]+$/g, ''))
    .filter((token) => token.length > 0).length;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`MODEL_TIMEOUT: ${label} exceeded ${ms}ms`)), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

async function runGeminiText(
  apiKey: unknown,
  systemInstruction: string,
  prompt: string,
  maxOutputTokens: number,
  timeoutMs: number,
  tag: string,
  responseSchema?: Schema,
): Promise<{ text: string; model: string; latencyMs: number }> {
  const startedAt = Date.now();
  const resolved = sanitizeEvaluationApiKey(apiKey);
  if (!resolved.key) {
    throw new WritingServerError(401, 'MISSING_KEY', 'Chưa có Gemini API Key. Hãy nhập API Key cá nhân trong phần Cài đặt (biểu tượng bánh răng).');
  }
  const ai = new GoogleGenAI({ apiKey: resolved.key, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
  const call = (model: string, minimal: boolean) =>
    withTimeout(
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          maxOutputTokens,
          ...(minimal ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
          ...(responseSchema ? { responseMimeType: 'application/json', responseSchema } : {}),
        },
      }),
      timeoutMs,
      `${tag}:${model}`,
    );

  let text = '';
  let selectedModel = '';
  let lastErr: unknown = null;
  for (const model of WRITING_MODELS) {
    try {
      let res;
      try {
        res = await call(model, true);
      } catch (err) {
        const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
        if (lower.includes('400') || lower.includes('invalid_argument')) res = await call(model, false);
        else throw err;
      }
      text = (res.text ?? '').trim();
      selectedModel = model;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
      if (
        lower.includes('503') ||
        lower.includes('unavailable') ||
        lower.includes('overloaded') ||
        lower.includes('high demand') ||
        lower.includes('429') ||
        lower.includes('resource_exhausted') ||
        lower.includes('404') ||
        lower.includes('not_found') ||
        lower.includes('not found') ||
        lower.includes('not supported') ||
        lower.includes('model_timeout')
      ) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw err;
    }
  }
  if (lastErr) throw lastErr;
  if (!text) throw new WritingServerError(502, 'NETWORK_ERROR', '[HTTP 502] AI không trả về dữ liệu.');
  return { text, model: selectedModel, latencyMs: Date.now() - startedAt };
}

async function runStructuredModel<T>(
  apiKey: unknown,
  systemInstruction: string,
  prompt: string,
  responseSchema: Schema,
  maxOutputTokens: number,
  timeoutMs: number,
  tag: string,
): Promise<{ data: T; model: string; latencyMs: number }> {
  const { text, model, latencyMs } = await runGeminiText(
    apiKey,
    systemInstruction,
    prompt,
    maxOutputTokens,
    timeoutMs,
    tag,
    responseSchema,
  );
  try {
    return { data: JSON.parse(text) as T, model, latencyMs };
  } catch {
    throw new WritingServerError(502, 'NETWORK_ERROR', '[HTTP 502] Dữ liệu JSON từ AI không hợp lệ.');
  }
}

const GENERATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    segments: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { index: { type: Type.INTEGER }, label: { type: Type.STRING }, vietnamese: { type: Type.STRING } }, required: ['index', 'label', 'vietnamese'] } },
    hints: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { vi: { type: Type.STRING }, en: { type: Type.STRING }, segmentIndex: { type: Type.INTEGER } }, required: ['vi', 'en', 'segmentIndex'] } },
  },
  required: ['title', 'segments', 'hints'],
};

const EVALUATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    score: { type: Type.INTEGER },
    verdict: { type: Type.STRING },
    tenseAnalysis: { type: Type.STRING },
    diffParts: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { type: { type: Type.STRING }, text: { type: Type.STRING } }, required: ['type', 'text'] } },
    naturalVersion: { type: Type.STRING },
    mistakes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          categoryLabel: { type: Type.STRING },
          wrong: { type: Type.STRING },
          fix: { type: Type.STRING },
          note: { type: Type.STRING },
          grammarRule: { type: Type.STRING },
          l1Trap: { type: Type.STRING },
          pattern: { type: Type.STRING },
        },
        required: ['category', 'categoryLabel', 'wrong', 'fix', 'note', 'grammarRule', 'l1Trap', 'pattern'],
      },
    },
  },
  required: ['score', 'verdict', 'tenseAnalysis', 'diffParts', 'naturalVersion', 'mistakes'],
};

interface RawGen { title?: unknown; segments?: Array<{ index?: unknown; label?: unknown; vietnamese?: unknown }>; hints?: Array<{ vi?: unknown; en?: unknown; segmentIndex?: unknown }>; }
interface RawEval {
  score?: unknown;
  verdict?: unknown;
  tenseAnalysis?: unknown;
  diffParts?: Array<{ type?: unknown; text?: unknown }>;
  naturalVersion?: unknown;
  mistakes?: Array<{
    category?: unknown;
    categoryLabel?: unknown;
    wrong?: unknown;
    fix?: unknown;
    note?: unknown;
    grammarRule?: unknown;
    l1Trap?: unknown;
    pattern?: unknown;
  }>;
}

export async function generateWritingLesson(
  rawTopic: unknown,
  rawLevel: unknown,
  apiKey?: unknown,
): Promise<WritingEngineResult<GeneratedWritingLessonResponse>> {
  const topic = cleanStr(rawTopic, 200);
  if (!topic) throw new WritingServerError(400, 'INVALID_INPUT', 'Vui lòng nhập chủ đề cần luyện viết.');
  const level = toLevel(rawLevel);
  const sys =
    'You design Vietnamese-to-English translation passages for English Studio. Write 3 cohesive, connected Vietnamese paragraphs (~35-45 Vietnamese words each, ~120 words total) matching the CEFR level and naturally adapting register to the topic (medical/clinical, workplace, academic, or daily life). Return STRICT JSON: "title" (concise Vietnamese <=10 words), "segments" (EXACTLY 3 items with index 0,1,2, short Vietnamese label, vietnamese text), and "hints" (EXACTLY 15 useful phrases split evenly: 5 for segmentIndex 0, 5 for 1, 5 for 2; each has exact Vietnamese phrase "vi" from that paragraph and natural English "en").';

  const { data, model, latencyMs } = await runStructuredModel<RawGen>(
    apiKey, sys, `Topic: "${topic}" | CEFR Level: ${level}`, GENERATE_SCHEMA, 2000, GENERATE_TIMEOUT_MS, 'writing-generate',
  );

  const rawSegs = Array.isArray(data.segments) ? data.segments : [];
  const segs: GeneratedWritingSegmentDraft[] = ([0, 1, 2] as const).map((idx) => {
    const item = rawSegs.find((s) => s && s.index === idx) ?? rawSegs[idx];
    return { index: idx, label: cleanStr(item?.label, 48) || DEFAULT_LABELS[idx], vietnamese: cleanStr(item?.vietnamese, 1200) };
  });
  if (segs.some((s) => !s.vietnamese)) throw new WritingServerError(502, 'NETWORK_ERROR', '[HTTP 502] AI sinh thiếu đoạn văn. Hãy thử lại.');

  const perSeg = [0, 0, 0];
  const hints: WritingHintItem[] = [];
  for (const item of Array.isArray(data.hints) ? data.hints : []) {
    if (!item || typeof item !== 'object') continue;
    const vi = cleanStr(item.vi, 90);
    const en = cleanStr(item.en, 90);
    const segIdx = toSegIdx(item.segmentIndex);
    if (!vi || !en || perSeg[segIdx] >= 5) continue;
    perSeg[segIdx] += 1;
    hints.push({ id: `hint-${segIdx}-${perSeg[segIdx]}`, vi, en, segmentIndex: segIdx });
  }
  return { result: { title: cleanStr(data.title, 120) || topic, topic, level, segments: [segs[0], segs[1], segs[2]], hints: hints.slice(0, 15) }, model, latencyMs };
}

export async function evaluateWritingSegment(
  payload: EvaluateWritingInput,
  apiKey?: unknown,
): Promise<WritingEngineResult<WritingSegmentEvaluation>> {
  const segmentIndex = toSegIdx(payload.segmentIndex);
  const vietnamese = cleanStr(payload.vietnamese, 1200);
  const userTranslation = cleanStr(payload.userTranslation, 1500);
  if (!vietnamese || !userTranslation) throw new WritingServerError(400, 'INVALID_INPUT', 'Thiếu đoạn tiếng Việt gốc hoặc bản dịch của bạn.');

  if (countMeaningfulWords(userTranslation) < 4) {
    throw new WritingServerError(
      400,
      'INVALID_INPUT',
      'Bản dịch quá ngắn, vui lòng viết ít nhất 4 từ để AI chấm chính xác.',
    );
  }

  const level = toLevel(payload.level);
  const prevVi = cleanStr(payload.previousVietnamese, 1200);
  const prevEn = cleanStr(payload.previousEnglish, 1200);
  const hintsText = Array.isArray(payload.targetHints)
    ? payload.targetHints
        .filter((h): h is { vi: string; en: string } => Boolean(h && typeof h === 'object' && typeof (h as { vi?: unknown }).vi === 'string' && typeof (h as { en?: unknown }).en === 'string'))
        .slice(0, 8)
        .map((h) => `${h.vi} => ${h.en}`)
        .join('; ')
    : '';
  const sys = [
    'You are a strict, accurate Vietnamese-to-English writing examiner and grammar coach.',
    'SCORING RUBRIC (MANDATORY - NO INFLATED SCORES):',
    '- Compute score strictly by formula: Điểm = round((Tỷ lệ ý tiếng Việt đã dịch được, từ 0.0 đến 1.0) × (Độ chuẩn ngữ pháp & từ vựng, từ 0 đến 100)).',
    '- If the learner misses 1/3 or more of the Vietnamese ideas/clauses, score MUST NOT exceed 65 (score <= 65).',
    '- If the learner writes gibberish, greetings, filler, or off-topic text unrelated to the Vietnamese passage (e.g. "Hi", "Hello how are you", ".", random words), score MUST be 0–5.',
    '- NEVER hallucinate or invent mistakes for phrases the learner NEVER wrote in "Learner English". Every mistake "wrong" field MUST quote an exact phrase present in "Learner English".',
    'RETURN STRICT JSON WITH ALL REQUIRED FIELDS:',
    '- "score": integer 0-100 following the exact rubric above.',
    '- "verdict": Vietnamese strictly <4 words.',
    '- "tenseAnalysis": 1–2 concise Vietnamese sentences stating which verb tense(s) MUST be used in this segment and WHY based on the story flow / previous context.',
    '- "diffParts": inline diff directly on Learner English with type "same"|"removed"|"added".',
    '- "naturalVersion": polished idiomatic English translation matching CEFR level and consistent with previous context.',
    '- "mistakes": max 4 highest-impact mistakes actually present in Learner English; each item MUST include:',
    '  * "category": "grammar"|"word_choice"|"naturalness"',
    '  * "categoryLabel": Vietnamese label',
    '  * "wrong": exact flawed span copied verbatim from Learner English',
    '  * "fix": corrected natural English replacement',
    '  * "note": concise Vietnamese summary (<15 words)',
    '  * "grammarRule": concise Vietnamese explanation of the core grammar/tense rule',
    '  * "l1Trap": concise Vietnamese explanation of the Vietnamese word-for-word translation trap (bẫy dịch từng chữ từ tiếng Việt)',
    '  * "pattern": short reusable English sentence frame/pattern for quick application.',
  ].join(' ');
  const prompt = [
    `CEFR Level: ${level} | Segment #${segmentIndex + 1}`,
    prevVi ? `Previous Vietnamese: ${prevVi}` : '',
    prevEn ? `Previous English: ${prevEn}` : '',
    hintsText ? `Target hints: ${hintsText}` : '',
    `Current Vietnamese: ${vietnamese}`,
    `Learner English: ${userTranslation}`,
  ].filter(Boolean).join('\n');

  const { data, model, latencyMs } = await runStructuredModel<RawEval>(
    apiKey, sys, prompt, EVALUATE_SCHEMA, 1800, EVALUATE_TIMEOUT_MS, 'writing-evaluate',
  );

  const score = typeof data.score === 'number' && Number.isFinite(data.score) ? Math.max(0, Math.min(100, Math.round(data.score))) : 0;
  const verdict = cleanStr(data.verdict, 48) || (score >= 85 ? 'Rất tự nhiên' : score >= 70 ? 'Khá tốt' : 'Cần cải thiện');
  const tenseAnalysis = cleanStr(data.tenseAnalysis, 420) || undefined;
  const diffParts: WritingDiffPart[] = (Array.isArray(data.diffParts) ? data.diffParts : [])
    .filter((p): p is { type: unknown; text: string } => Boolean(p && typeof p === 'object' && typeof p.text === 'string' && p.text.length > 0))
    .slice(0, 120)
    .map((p) => ({ type: p.type === 'removed' || p.type === 'added' ? p.type : 'same', text: p.text }));

  const now = Date.now();
  const mistakes: WritingMistakeItem[] = (Array.isArray(data.mistakes) ? data.mistakes : [])
    .filter((m): m is NonNullable<typeof m> => Boolean(m && typeof m === 'object'))
    .slice(0, 4)
    .map((m, idx) => {
      const category: WritingMistakeCategory =
        m.category === 'grammar' || m.category === 'word_choice' || m.category === 'naturalness' ? m.category : 'grammar';
      const grammarRule = cleanStr(m.grammarRule, 260) || undefined;
      const l1Trap = cleanStr(m.l1Trap, 260) || undefined;
      const pattern = cleanStr(m.pattern, 220) || undefined;
      return {
        id: `wm-${segmentIndex}-${now}-${idx}`,
        segmentIndex,
        category,
        categoryLabel: cleanStr(m.categoryLabel, 40) || CATEGORY_LABELS[category],
        wrong: cleanStr(m.wrong, 160),
        fix: cleanStr(m.fix, 160),
        note: cleanStr(m.note, 180),
        ...(grammarRule ? { grammarRule } : {}),
        ...(l1Trap ? { l1Trap } : {}),
        ...(pattern ? { pattern } : {}),
      };
    })
    .filter((m) => m.wrong || m.fix || m.note);

  return {
    result: {
      score,
      verdict,
      ...(tenseAnalysis ? { tenseAnalysis } : {}),
      diffParts: diffParts.length > 0 ? diffParts : [{ type: 'same', text: userTranslation }],
      naturalVersion: cleanStr(data.naturalVersion, 1600) || userTranslation,
      mistakes,
      evaluatedAt: now,
    },
    model,
    latencyMs,
  };
}

function formatLastEvaluationForTutor(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '';
  const ev = raw as Record<string, unknown>;
  const lines: string[] = [];
  if (typeof ev.score === 'number' && Number.isFinite(ev.score)) {
    const verdict = cleanStr(ev.verdict, 60);
    lines.push(`- Điểm vừa chấm: ${Math.round(ev.score)}/100${verdict ? ` (${verdict})` : ''}`);
  }
  const tense = cleanStr(ev.tenseAnalysis, 420);
  if (tense) lines.push(`- Phân tích thì: ${tense}`);
  const naturalVersion = cleanStr(ev.naturalVersion, 1200);
  if (naturalVersion) lines.push(`- Bản dịch tự nhiên gợi ý: ${naturalVersion}`);
  if (Array.isArray(ev.mistakes) && ev.mistakes.length > 0) {
    const formattedMistakes = ev.mistakes
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .slice(0, 4)
      .map((m, i) => {
        const wrong = cleanStr(m.wrong, 160);
        const fix = cleanStr(m.fix, 160);
        const note = cleanStr(m.note, 180);
        const grammarRule = cleanStr(m.grammarRule, 260);
        const l1Trap = cleanStr(m.l1Trap, 260);
        const pattern = cleanStr(m.pattern, 220);
        const details = [
          note ? `Tóm tắt: ${note}` : '',
          grammarRule ? `Ngữ pháp: ${grammarRule}` : '',
          l1Trap ? `Bẫy tiếng Việt: ${l1Trap}` : '',
          pattern ? `Mẫu câu: ${pattern}` : '',
        ].filter(Boolean).join(' | ');
        return `  ${i + 1}. "${wrong}" -> "${fix}"${details ? ` (${details})` : ''}`;
      })
      .filter(Boolean);
    if (formattedMistakes.length > 0) {
      lines.push('- Các lỗi vừa chỉ ra:\n' + formattedMistakes.join('\n'));
    }
  }
  return lines.length > 0 ? `Kết quả chấm gần nhất:\n${lines.join('\n')}` : '';
}

function formatTutorHistory(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return '';
  const turns = raw
    .filter((item): item is { role: unknown; text: unknown } => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const role = item.role === 'assistant' ? 'Gia sư' : item.role === 'user' ? 'Học viên' : '';
      const text = cleanStr(item.text, 1000);
      return role && text ? `${role}: ${text}` : '';
    })
    .filter(Boolean)
    .slice(-10);
  return turns.length > 0 ? `Lịch sử trao đổi gần nhất:\n${turns.join('\n')}` : '';
}

export async function askWritingTutor(
  payload: AskWritingTutorInput,
  apiKey?: unknown,
): Promise<WritingEngineResult<AskWritingTutorResponse>> {
  const segmentIndex = toSegIdx(payload.segmentIndex);
  const vietnamese = cleanStr(payload.vietnamese, 1200);
  const question = cleanStr(payload.question, 1000);
  if (!vietnamese) throw new WritingServerError(400, 'INVALID_INPUT', 'Thiếu đoạn tiếng Việt gốc để AI Tutor phân tích.');
  if (!question) throw new WritingServerError(400, 'INVALID_INPUT', 'Vui lòng nhập câu hỏi cho AI Tutor.');

  const level = toLevel(payload.level);
  const userTranslation = cleanStr(payload.userTranslation, 1500);
  const prevVi = cleanStr(payload.previousVietnamese, 1200);
  const prevEn = cleanStr(payload.previousEnglish, 1200);
  const evalSummary = formatLastEvaluationForTutor(payload.lastEvaluation);
  const historyBlock = formatTutorHistory(payload.history);

  const sys = [
    'Bạn là gia sư tiếng Anh sắc sảo, chuyên sửa bài dịch Việt → Anh theo trình độ CEFR cho người Việt.',
    'Trả lời bằng tiếng Việt hiện đại, trực diện, dễ hiểu, không rào đón dài dòng.',
    'Quy tắc trình bày & định dạng:',
    '- Trình bày súc tích, chia tối đa 3 mục ngắn gọn (mỗi ý không quá 2 câu), đi thẳng vào trọng tâm câu hỏi.',
    '- Dùng gạch đầu dòng `- ` thay vì `* ` để tránh nhầm lẫn với ký tự in nghiêng.',
    '- Hạn chế đặt câu hỏi gợi mở dài dòng ở cuối trừ khi thật sự cần thiết.',
    'Luôn bám sát ngữ cảnh đoạn văn, mạch thì từ đoạn trước, bản dịch của học viên và các lỗi vừa chấm (nếu có); không bịa thêm lỗi học viên chưa viết.',
    'Luôn kèm ví dụ tiếng Anh minh họa ngắn gọn, thực tế và phù hợp trình độ mục tiêu.',
    'KHÔNG trả về JSON hay code block JSON; chỉ trả văn bản sạch, trình bày thoáng, dễ đọc.',
  ].join(' ');

  const prompt = [
    `Trình độ CEFR: ${level} | Đoạn #${segmentIndex + 1}`,
    prevVi ? `Đoạn tiếng Việt trước đó: ${prevVi}` : '',
    prevEn ? `Bản dịch tiếng Anh đoạn trước: ${prevEn}` : '',
    `Đoạn tiếng Việt hiện tại: ${vietnamese}`,
    `Bản dịch của học viên: ${userTranslation || '(Học viên chưa nhập bản dịch)'}`,
    evalSummary,
    historyBlock,
    `Câu hỏi của học viên: ${question}`,
  ].filter(Boolean).join('\n\n');

  const { text, model, latencyMs } = await runGeminiText(
    apiKey,
    sys,
    prompt,
    900,
    TUTOR_TIMEOUT_MS,
    'writing-tutor',
  );

  return {
    result: { reply: text },
    model,
    latencyMs,
  };
}
