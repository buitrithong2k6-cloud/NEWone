import { GoogleGenAI } from '@google/genai';

export const FIXED_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash-lite-preview',
] as const;

interface ApiErrorLike {
  status?: number;
  code?: number;
  message?: string;
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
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

export function isThinkingConfigParamError(err: unknown): boolean {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  return (
    (lower.includes('400') || lower.includes('invalid_argument')) &&
    (lower.includes('thinking') || lower.includes('budget') || lower.includes('level'))
  );
}

function extractHttpStatus(error: unknown): number | null {
  if (typeof error === 'object' && error !== null) {
    const errObj = error as ApiErrorLike;
    if (typeof errObj.status === 'number') return errObj.status;
    if (typeof errObj.code === 'number') return errObj.code;
  }
  const msg = error instanceof Error ? error.message : String(error);
  const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

function isRetryableModelError(status: number | null, message: string): boolean {
  if (status === 503 || status === 429 || status === 404 || status === 500) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('not found') ||
    lower.includes('not_found') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  );
}

/**
 * Chạy tác vụ Gemini lần lượt qua chuỗi model cố định (3.1 -> 3.5).
 * Tự động chuyển model dự phòng khi dính 503 / 429 / 404 / 500.
 */
export async function runWithFixedGeminiModels<T>(
  task: (model: string) => Promise<T>,
): Promise<{ data: T; usedModel: string }> {
  const errors: string[] = [];

  for (let i = 0; i < FIXED_GEMINI_MODELS.length; i++) {
    const model = FIXED_GEMINI_MODELS[i];
    try {
      const data = await task(model);
      return { data, usedModel: model };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const status = extractHttpStatus(error);
      errors.push(`[Model: ${model} | HTTP ${status ?? 'ERR'}]: ${message}`);

      const hasNextModel = i < FIXED_GEMINI_MODELS.length - 1;
      if (hasNextModel && isRetryableModelError(status, message)) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      throw new Error(errors.join(' -> '));
    }
  }

  throw new Error(errors.join(' -> ') || 'Tất cả model Gemini dự phòng đều đang bận.');
}