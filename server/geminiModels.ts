import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export type AiTier = 'fast' | 'advanced' | 'deep';

export const TIER_MODEL_KEYWORDS: Record<AiTier, readonly string[]> = {
  fast: [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
  ],
  advanced: [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
  ],
  deep: [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
  ],
};

export const FIXED_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash-lite-preview',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash-lite-preview',
] as const;

export const FAST_LOOKUP_TIMEOUT_MS = 8_000;
export const HEAVY_JSON_TIMEOUT_MS = 28_000;

const INTERACTIVE_TIMEOUT_BY_TIER: Record<AiTier, number> = {
  fast: 12_000,
  advanced: 16_000,
  deep: 18_000,
};

const LIST_MODELS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const LIST_MODELS_MAX_PAGES = 5;
const LIST_MODELS_PAGE_TIMEOUT_MS = 8_000;
const LIST_MODELS_CACHE_TTL_MS = 30 * 60 * 1000;
const LIST_MODELS_CACHE_MAX_KEYS = 20;
const MAX_MATCHES_PER_KEYWORD = 2;

const EXCLUDED_MODEL_PATTERNS: readonly string[] = [
  // Non-text specialized models
  '-image',
  '-tts',
  '-live',
  '-audio',
  '-transcribe',
  'embedding',
  'imagen',
  'veo',
  'lyria',
  'robotics',
  'computer-use',
  'aqa',
  // Legacy / deprecated Gemini families
  'gemini-1.5',
  'gemini-2.0',
  'gemini-1.0',
  'gemini-pro',
  // Strictly excluded 0/0 locked models
  'neon',
  'carbon',
  'argon',
];

interface ApiErrorLike {
  status?: number;
  code?: number;
  name?: string;
  message?: string;
}

interface RawListModelItem {
  name?: unknown;
  supportedGenerationMethods?: unknown;
}

interface RawListModelsResponse {
  models?: unknown;
  nextPageToken?: unknown;
}

interface CachedModelsEntry {
  models: string[];
  expiresAt: number;
}

interface GeminiExecutionContext {
  apiKey: string;
  tier: AiTier;
  timeoutMs: number;
}

export interface CallGeminiWithFallbackOptions<T> {
  apiKey: string;
  tier?: AiTier;
  timeoutMs: number;
  execute: (ai: GoogleGenAI, modelId: string, signal: AbortSignal) => Promise<T>;
}

export interface CallGeminiWithFallbackResult<T> {
  data: T;
  usedModel: string;
  tier: AiTier;
  latencyMs: number;
}

const listModelsCache = new Map<string, CachedModelsEntry>();
const inFlightListModels = new Map<string, Promise<string[]>>();
const geminiExecutionStorage = new AsyncLocalStorage<GeminiExecutionContext>();

function hashApiKeyForCache(trimmedKey: string): string {
  return createHash('sha256').update(trimmedKey).digest('hex');
}

function getCachedSupportedModels(cacheKey: string): string[] | null {
  const cached = listModelsCache.get(cacheKey);
  if (!cached) return null;

  if (Date.now() >= cached.expiresAt) {
    listModelsCache.delete(cacheKey);
    return null;
  }

  // Refresh recency for LRU-like 20-key cap
  listModelsCache.delete(cacheKey);
  listModelsCache.set(cacheKey, cached);
  return cached.models;
}

function setCachedSupportedModels(cacheKey: string, models: string[]): void {
  if (listModelsCache.has(cacheKey)) {
    listModelsCache.delete(cacheKey);
  } else if (listModelsCache.size >= LIST_MODELS_CACHE_MAX_KEYS) {
    const oldestKey = listModelsCache.keys().next().value;
    if (typeof oldestKey === 'string') {
      listModelsCache.delete(oldestKey);
    }
  }

  listModelsCache.set(cacheKey, {
    models,
    expiresAt: Date.now() + LIST_MODELS_CACHE_TTL_MS,
  });
}

function isAllowedTextGenerateModel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  if (!lower) return false;
  return !EXCLUDED_MODEL_PATTERNS.some((pattern) => lower.includes(pattern));
}

function buildStaticFallbackChain(tier: AiTier): string[] {
  const seen = new Set<string>();
  const chain: string[] = [];

  for (const keyword of TIER_MODEL_KEYWORDS[tier]) {
    const variants = [keyword, `${keyword}-preview`];
    for (const candidate of variants) {
      if (!seen.has(candidate)) {
        seen.add(candidate);
        chain.push(candidate);
      }
    }
  }

  return chain;
}

function rankModelForKeyword(modelId: string, keyword: string): number {
  const lowerId = modelId.toLowerCase();
  const lowerKw = keyword.toLowerCase();

  if (lowerId === lowerKw) return 0;
  if (lowerId === `${lowerKw}-preview`) return 1;
  if (lowerId.startsWith(`${lowerKw}-preview-`)) return 2;
  if (lowerId === `${lowerKw}-latest`) return 3;
  if (lowerId.startsWith(`${lowerKw}-`)) return 4;
  if (lowerId.startsWith(lowerKw)) return 5;
  if (lowerId.includes(lowerKw)) return 6;
  return Number.POSITIVE_INFINITY;
}

export function normalizeAiTier(value: unknown, fallback: AiTier = 'fast'): AiTier {
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'fast' || normalized === 'advanced' || normalized === 'deep') {
    return normalized;
  }
  return fallback;
}

export function getInteractiveTimeoutMs(tier: AiTier): number {
  return INTERACTIVE_TIMEOUT_BY_TIER[tier];
}

export function shouldUseMinimalThinking(tier: AiTier, modelId: string): boolean {
  if (tier !== 'fast') return false;
  const lower = modelId.toLowerCase();
  // Gemini 2.5 and Gemini 4 series do not support ThinkingLevel.MINIMAL
  if (lower.startsWith('gemini-2.5') || lower.startsWith('gemini-4')) {
    return false;
  }
  return true;
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  const trimmedKey = apiKey.trim();
  return new GoogleGenAI({
    apiKey: trimmedKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  const ctx = geminiExecutionStorage.getStore();
  const effectiveTimeoutMs = ctx ? ctx.timeoutMs : timeoutMs;

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`MODEL_TIMEOUT: ${label} exceeded ${effectiveTimeoutMs}ms (504)`));
    }, effectiveTimeoutMs);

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

export function extractGeminiHttpStatus(error: unknown): number | null {
  if (typeof error === 'object' && error !== null) {
    const errObj = error as ApiErrorLike;
    if (typeof errObj.status === 'number') return errObj.status;
    if (typeof errObj.code === 'number') return errObj.code;
  }
  const msg = error instanceof Error ? error.message : String(error);
  const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

export function isGeminiAuthError(status: number | null, message: string): boolean {
  if (status === 401 || status === 403) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  );
}

export function isGeminiFailoverError(
  status: number | null,
  error: unknown,
  message: string,
): boolean {
  if (
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes('model_timeout') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
    lower.includes('empty_response') ||
    lower.includes('empty response') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('bad gateway') ||
    lower.includes('gateway timeout') ||
    lower.includes('fetch failed') ||
    lower.includes('network') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('enotfound') ||
    lower.includes('eai_again') ||
    lower.includes('socket hang up')
  );
}

/**
 * Fetches text-capable generateContent models from Gemini v1beta ListModels API.
 * Paginates up to 5 pages (8000ms timeout per page), strips `models/`, deduplicates,
 * filters out non-text / legacy / 0/0 locked models, and caches up to 20 keys (30m TTL)
 * with concurrent in-flight deduplication.
 */
export async function fetchSupportedGenerateModels(apiKey: string): Promise<string[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) return [];

  const cacheKey = hashApiKeyForCache(trimmedKey);
  const cached = getCachedSupportedModels(cacheKey);
  if (cached) {
    return cached;
  }

  const existingInFlight = inFlightListModels.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async (): Promise<string[]> => {
    const discovered = new Set<string>();
    let pageToken = '';

    for (let page = 0; page < LIST_MODELS_MAX_PAGES; page++) {
      const url = new URL(LIST_MODELS_ENDPOINT);
      url.searchParams.set('key', trimmedKey);
      if (pageToken) {
        url.searchParams.set('pageToken', pageToken);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), LIST_MODELS_PAGE_TIMEOUT_MS);

      let response: globalThis.Response;
      try {
        response = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'aistudio-build',
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        throw new Error(`LIST_MODELS_HTTP_${response.status}`);
      }

      const payload = (await response.json()) as RawListModelsResponse;
      const rawModels = Array.isArray(payload.models) ? payload.models : [];

      for (const entry of rawModels) {
        if (!entry || typeof entry !== 'object') continue;
        const item = entry as RawListModelItem;
        const methods = Array.isArray(item.supportedGenerationMethods)
          ? item.supportedGenerationMethods
          : [];

        if (!methods.includes('generateContent')) continue;
        if (typeof item.name !== 'string') continue;

        const cleanId = item.name.replace(/^models\//i, '').trim();
        if (!cleanId) continue;
        if (!isAllowedTextGenerateModel(cleanId)) continue;

        discovered.add(cleanId);
      }

      const nextToken =
        typeof payload.nextPageToken === 'string' ? payload.nextPageToken.trim() : '';
      if (!nextToken) break;
      pageToken = nextToken;
    }

    const result = Array.from(discovered);
    if (result.length > 0) {
      setCachedSupportedModels(cacheKey, result);
    }
    return result;
  })();

  inFlightListModels.set(cacheKey, fetchPromise);

  try {
    return await fetchPromise;
  } finally {
    inFlightListModels.delete(cacheKey);
  }
}

/**
 * Resolves an ordered Gemini model chain for the requested tier using dynamic ListModels discovery.
 * Priority per keyword: exact -> -preview -> -latest -> prefix -> substring.
 * Automatically falls back to static `[keyword, "${keyword}-preview"]` expansion on network failure.
 */
export async function resolveDynamicModelChain(
  tier: AiTier,
  apiKey: string,
): Promise<string[]> {
  const trimmedKey = apiKey.trim();
  const staticFallback = buildStaticFallbackChain(tier);

  if (!trimmedKey) {
    return staticFallback;
  }

  let discoveredModels: string[] = [];
  try {
    discoveredModels = await fetchSupportedGenerateModels(trimmedKey);
  } catch {
    return staticFallback;
  }

  if (discoveredModels.length === 0) {
    return staticFallback;
  }

  const resolved: string[] = [];
  const seen = new Set<string>();

  for (const keyword of TIER_MODEL_KEYWORDS[tier]) {
    const rankedMatches = discoveredModels
      .map((modelId) => ({
        modelId,
        rank: rankModelForKeyword(modelId, keyword),
      }))
      .filter((entry) => Number.isFinite(entry.rank))
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        if (a.modelId.length !== b.modelId.length) return a.modelId.length - b.modelId.length;
        return b.modelId.localeCompare(a.modelId);
      });

    let addedForKeyword = 0;
    for (const match of rankedMatches) {
      if (seen.has(match.modelId)) continue;
      seen.add(match.modelId);
      resolved.push(match.modelId);
      addedForKeyword++;
      if (addedForKeyword >= MAX_MATCHES_PER_KEYWORD) break;
    }
  }

  return resolved.length > 0 ? resolved : staticFallback;
}

/**
 * Unified Gemini execution wrapper v2:
 * - Always trims API key before initializing GoogleGenAI
 * - Resolves dynamic model chain via ListModels (fast / advanced / deep)
 * - Wraps each model attempt with AbortController + Promise.race timeout (with rejection guard)
 * - Fast-fails immediately on 401/403/API_KEY_INVALID/PERMISSION_DENIED
 * - Fails over immediately on timeout/404/429/500/502/503/504/empty response/network error
 */
export async function callGeminiWithFallback<T>(
  options: CallGeminiWithFallbackOptions<T>,
): Promise<CallGeminiWithFallbackResult<T>> {
  const startedAt = Date.now();
  const trimmedKey = options.apiKey.trim();
  const tier: AiTier = options.tier ?? 'fast';

  if (!trimmedKey) {
    throw new Error('API_KEY_INVALID: Missing Gemini API Key (401)');
  }

  const modelChain = await resolveDynamicModelChain(tier, trimmedKey);
  const ai = createGeminiClient(trimmedKey);
  const errors: string[] = [];

  for (let i = 0; i < modelChain.length; i++) {
    const modelId = modelChain[i];
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`MODEL_TIMEOUT: ${modelId} exceeded ${options.timeoutMs}ms (504)`));
      }, options.timeoutMs);
    });

    const executePromise = Promise.resolve().then(() =>
      options.execute(ai, modelId, controller.signal),
    );
    // Attach no-op catch so an abandoned executePromise after timeout never causes UnhandledRejection
    executePromise.catch(() => {});

    try {
      const data = await Promise.race([executePromise, timeoutPromise]);

      if (
        data === null ||
        data === undefined ||
        (typeof data === 'string' && data.trim().length === 0)
      ) {
        throw new Error(`EMPTY_RESPONSE: ${modelId} returned empty output (502)`);
      }

      if (typeof data === 'object' && 'candidates' in (data as object)) {
        let extractedText: string | undefined;
        try {
          const maybeText = (data as { text?: unknown }).text;
          extractedText = typeof maybeText === 'string' ? maybeText : undefined;
        } catch {
          extractedText = undefined;
        }
        if (!extractedText || extractedText.trim().length === 0) {
          throw new Error(`EMPTY_RESPONSE: ${modelId} returned empty candidate text (502)`);
        }
      }

      return {
        data,
        usedModel: modelId,
        tier,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const status = extractGeminiHttpStatus(error);
      errors.push(`[Model: ${modelId} | HTTP ${status ?? 'ERR'}]: ${message}`);

      // Fast-fail immediately on authentication / permission errors
      if (isGeminiAuthError(status, message)) {
        throw error;
      }

      const hasNextModel = i < modelChain.length - 1;
      if (hasNextModel && isGeminiFailoverError(status, error, message)) {
        continue;
      }

      throw new Error(errors.join(' -> '));
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }
  }

  throw new Error(errors.join(' -> ') || 'Tất cả model Gemini dự phòng đều đang bận.');
}

/**
 * Binds per-request API key, AI tier, and task-group timeout into AsyncLocalStorage
 * so downstream engine modules using `runWithFixedGeminiModels` / `withTimeout`
 * transparently run on AI Core v2 without modifying their signatures.
 */
export function runWithGeminiExecutionContext<T>(
  context: { apiKey: string; tier?: AiTier; timeoutMs: number },
  fn: () => Promise<T>,
): Promise<T> {
  return geminiExecutionStorage.run(
    {
      apiKey: context.apiKey.trim(),
      tier: context.tier ?? 'fast',
      timeoutMs: context.timeoutMs,
    },
    fn,
  );
}

/**
 * Backwards-compatible wrapper used by existing domain engines.
 * Delegates to AI Core v2 (`callGeminiWithFallback`) whenever an API key is available
 * in the current execution context or server environment.
 */
export async function runWithFixedGeminiModels<T>(
  task: (model: string) => Promise<T>,
): Promise<{ data: T; usedModel: string }> {
  const ctx = geminiExecutionStorage.getStore();
  const effectiveKey = ctx?.apiKey || (process.env.GEMINI_API_KEY ?? '').trim();
  const tier: AiTier = ctx?.tier ?? 'fast';
  const timeoutMs = ctx?.timeoutMs ?? HEAVY_JSON_TIMEOUT_MS;

  if (effectiveKey) {
    const result = await callGeminiWithFallback<T>({
      apiKey: effectiveKey,
      tier,
      timeoutMs,
      execute: (_ai, modelId) => task(modelId),
    });
    return { data: result.data, usedModel: result.usedModel };
  }

  const errors: string[] = [];
  for (let i = 0; i < FIXED_GEMINI_MODELS.length; i++) {
    const model = FIXED_GEMINI_MODELS[i];
    try {
      const data = await task(model);
      return { data, usedModel: model };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const status = extractGeminiHttpStatus(error);
      errors.push(`[Model: ${model} | HTTP ${status ?? 'ERR'}]: ${message}`);

      if (isGeminiAuthError(status, message)) {
        throw error;
      }

      const hasNextModel = i < FIXED_GEMINI_MODELS.length - 1;
      if (hasNextModel && isGeminiFailoverError(status, error, message)) {
        continue;
      }
      throw new Error(errors.join(' -> '));
    }
  }

  throw new Error(errors.join(' -> ') || 'Tất cả model Gemini dự phòng đều đang bận.');
}