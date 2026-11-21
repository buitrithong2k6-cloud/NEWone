import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const DICTIONARY_MODEL_CANDIDATES: readonly string[] = [
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
];

// Cache the first working model per API key fingerprint so subsequent lookups hit it immediately
const workingModelCache = new Map<string, string>();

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
  medicalBreakdown?: RawMedicalBreakdown;
}

function getApiKeyFingerprint(apiKey: string): string {
  let hash = 2166136261;
  for (let i = 0; i < apiKey.length; i += 1) {
    hash ^= apiKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `k_${(hash >>> 0).toString(16)}`;
}

const PER_MODEL_TIMEOUT_MS = 4_500;

function isRetryableModelFallbackError(err: unknown): boolean {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  return (
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('not supported') ||
    lower.includes('invalid model') ||
    lower.includes('model_not_found') ||
    lower.includes('model_timeout')
  );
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

function getOrderedModelsForKey(keyId: string): string[] {
  const cached = workingModelCache.get(keyId);
  if (!cached) {
    return [...DICTIONARY_MODEL_CANDIDATES];
  }
  return Array.from(new Set([cached, ...DICTIONARY_MODEL_CANDIDATES]));
}

function classifyGeminiError(err: unknown): { status: number; code: string; error: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return {
      status: 401,
      code: 'INVALID_KEY',
      error: 'API Key Gemini không hợp lệ hoặc không có quyền truy cập. Vui lòng kiểm tra lại.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      error: 'Gemini API đang vượt quá giới hạn lượt gọi (429). Vui lòng thử lại sau ít phút.',
    };
  }

  return {
    status: 502,
    code: 'NETWORK_ERROR',
    error: 'Không thể kết nối tới Gemini lúc này. Kiểm tra mạng hoặc thử lại.',
  };
}

function resolveApiKey(req: Request, bodyApiKey?: unknown): string {
  const headerKey = req.header('x-gemini-api-key')?.trim() ?? '';
  if (headerKey.length > 0 && headerKey !== 'MY_GEMINI_API_KEY') {
    return headerKey;
  }

  const fromBody = typeof bodyApiKey === 'string' ? bodyApiKey.trim() : '';
  if (fromBody.length > 0 && fromBody !== 'MY_GEMINI_API_KEY') {
    return fromBody;
  }

  const envKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (envKey.length > 0 && envKey !== 'MY_GEMINI_API_KEY') {
    return envKey;
  }

  return '';
}

const app = express();
app.use(express.json({ limit: '5mb' }));

app.post('/api/dictionary/lookup', async (req: Request, res: Response) => {
  try {
    const startedAt = Date.now();
    const body = req.body as { word?: unknown; contextSentence?: unknown; apiKey?: unknown };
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

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are an expert English-Vietnamese dictionary and medical etymology tutor for Vietnamese learners.',
      'Given an English word and its exact context sentence, return a concise, accurate JSON object:',
      '- word: clean base/display English word',
      '- ipa: accurate IPA enclosed in slashes, e.g. "/ruːˈtiːn/"',
      '- partOfSpeech: concise English + Vietnamese part of speech, e.g. "noun (danh từ)" or "verb (động từ)"',
      '- contextualMeaning: accurate, natural Vietnamese meaning specifically matching how the word is used in the given context sentence (1-2 concise sentences).',
      '- example: 1 short natural English example sentence followed by its Vietnamese translation in parentheses.',
      '- isMedicalTerm: true ONLY if the word is genuinely a medical, anatomical, clinical, or biomedical term (e.g. "bradycardia", "hepatitis", "subcutaneous", "arteriosclerosis", "pathology"). For everyday words (e.g. "routine", "coffee", "swimming", "daily"), MUST be false.',
      '- medicalBreakdown: ONLY populate when isMedicalTerm is true. Break down prefix (Tiền tố + nghĩa Việt), root (Gốc từ + nghĩa Việt), suffix (Hậu tố + nghĩa Việt), and a concise Vietnamese explanation of how those morphemes form the medical meaning. Omit or leave empty when isMedicalTerm is false.',
    ].join('\n');

    const prompt = [
      `Target word: "${word}"`,
      contextSentence ? `Context sentence: "${contextSentence}"` : 'Context sentence: (none provided)',
    ].join('\n');

    const keyId = getApiKeyFingerprint(apiKey);
    const candidateModels = getOrderedModelsForKey(keyId);
    let responseText = '';
    let selectedModel = '';
    let lastLookupError: unknown = null;

    for (const modelName of candidateModels) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              systemInstruction,
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  word: { type: Type.STRING },
                  ipa: { type: Type.STRING },
                  partOfSpeech: { type: Type.STRING },
                  contextualMeaning: { type: Type.STRING },
                  example: { type: Type.STRING },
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
                  'word',
                  'ipa',
                  'partOfSpeech',
                  'contextualMeaning',
                  'example',
                  'isMedicalTerm',
                ],
              },
            },
          }),
          PER_MODEL_TIMEOUT_MS,
          modelName,
        );

        responseText = (response.text ?? '').trim();
        selectedModel = modelName;
        if (workingModelCache.get(keyId) !== modelName) {
          workingModelCache.set(keyId, modelName);
          console.log(`[Gemini Dictionary] Active model selected: ${modelName}`);
        }
        lastLookupError = null;
        break;
      } catch (err) {
        lastLookupError = err;
        if (isRetryableModelFallbackError(err)) {
          console.warn(
            `[Gemini Dictionary] Model "${modelName}" failed (${err instanceof Error ? err.message.slice(0, 90) : String(err)}), trying fallback...`,
          );
          continue;
        }
        throw err;
      }
    }

    if (lastLookupError) {
      throw lastLookupError;
    }

    if (selectedModel) {
      res.setHeader('x-gemini-model', selectedModel);
      res.setHeader('x-gemini-latency-ms', String(Date.now() - startedAt));
    }

    const rawText = responseText;
    if (!rawText) {
      res.status(502).json({
        code: 'NETWORK_ERROR',
        error: 'AI không trả về dữ liệu tra từ. Vui lòng thử lại.',
      });
      return;
    }

    let parsed: RawDictionaryPayload;
    try {
      parsed = JSON.parse(rawText) as RawDictionaryPayload;
    } catch {
      res.status(502).json({
        code: 'NETWORK_ERROR',
        error: 'Dữ liệu JSON từ AI không hợp lệ. Vui lòng thử lại.',
      });
      return;
    }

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

    res.json({
      word: typeof parsed.word === 'string' && parsed.word.trim() ? parsed.word.trim() : word,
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
