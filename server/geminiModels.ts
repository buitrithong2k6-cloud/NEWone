import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { GoogleGenAI, ThinkingLevel, type GenerateContentConfig } from '@google/genai';

export type AiTier = 'fast' | 'advanced' | 'deep';

export type ResolvedApiKeyContext = {
  primaryKey: string;
  serverFallbackKey?: string;
  source: 'header' | 'body' | 'env' | 'none';
};

export interface GeminiAuthOptions {
  apiKey: string;
  serverFallbackKey?: string;
}

export const TIER_MODEL_KEYWORDS: Record<AiTier, readonly string[]> = {
  fast: [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-3-flash',
    'gemini-2.5-flash',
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

export const FAST_LOOKUP_TIMEOUT_MS = 10_000;
export const HEAVY_JSON_TIMEOUT_MS = 28_000;

const INTERACTIVE_TIMEOUT_BY_TIER: Record<AiTier, number> = {
  fast: 12_000,
  advanced: 16_000,
  deep: 18_000,
};

const FAILOVER_BACKOFF_MS = 500;
const MIN_ATTEMPT_BUDGET_MS = 1_500;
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

interface ThinkingRetryContext {
  disableThinkingConfig: boolean;
  activeTier: AiTier;
}

export interface CallGeminiWithFallbackOptions<T> {
  apiKey: string;
  serverFallbackKey?: string;
  tier?: AiTier;
  timeoutMs: number;
  perAttemptTimeoutMs?: number;
  maxMatchesPerKeyword?: number;
  operationLabel?: string;
  execute: (ai: GoogleGenAI, modelId: string, signal: AbortSignal) => Promise<T>;
}

export interface CallGeminiWithFallbackResult<T> {
  data: T;
  usedModel: string;
  tier: AiTier;
  latencyMs: number;
}

interface ChainPassSuccess<T> {
  ok: true;
  data: T;
  usedModel: string;
  tier: AiTier;
}

interface ChainPassFailure {
  ok: false;
  errors: string[];
  lastStatus: number | null;
  sawRateLimitError: boolean;
  exhausted: boolean;
  authError?: Error;
}

const listModelsCache = new Map<string, CachedModelsEntry>();
const inFlightListModels = new Map<string, Promise<string[]>>();
const thinkingRetryStorage = new AsyncLocalStorage<ThinkingRetryContext>();

function cleanApiKeyValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^\x21-\x7E]/g, '');
  if (!cleaned || cleaned === 'MY_GEMINI_API_KEY') return '';
  return cleaned;
}

/**
 * Single authoritative API key resolver for all backend Gemini routes.
 * Priority: header `x-gemini-api-key` -> `req.body?.apiKey` -> `process.env.GEMINI_API_KEY`.
 * Populates `serverFallbackKey` when using a personal key (header/body) and a distinct server env key exists.
 */
export function resolveGeminiApiKey(req: Pick<Request, 'header' | 'body'>): ResolvedApiKeyContext {
  const headerKey = cleanApiKeyValue(req.header('x-gemini-api-key'));
  const rawBodyKey =
    req.body && typeof req.body === 'object' && 'apiKey' in req.body
      ? (req.body as { apiKey?: unknown }).apiKey
      : undefined;
  const bodyKey = cleanApiKeyValue(rawBodyKey);
  const envKey = cleanApiKeyValue(process.env.GEMINI_API_KEY);

  if (headerKey) {
    return {
      primaryKey: headerKey,
      ...(envKey && envKey !== headerKey ? { serverFallbackKey: envKey } : {}),
      source: 'header',
    };
  }

  if (bodyKey) {
    return {
      primaryKey: bodyKey,
      ...(envKey && envKey !== bodyKey ? { serverFallbackKey: envKey } : {}),
      source: 'body',
    };
  }

  if (envKey) {
    return {
      primaryKey: envKey,
      source: 'env',
    };
  }

  return {
    primaryKey: '',
    source: 'none',
  };
}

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createStatusError(message: string, status: number | null): Error {
  const err = new Error(message) as Error & { status?: number };
  if (status !== null) {
    err.status = status;
  }
  return err;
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

/**
 * Builds `GenerateContentConfig` with tier-aware `thinkingConfig`.
 * Automatically strips `thinkingConfig` when `callGeminiWithFallback` retries after a 400 thinkingConfig error.
 */
export function buildTierGenerationConfig(
  tier: AiTier,
  modelId: string,
  extraConfig: GenerateContentConfig = {},
): GenerateContentConfig {
  const retryCtx = thinkingRetryStorage.getStore();
  if (retryCtx?.disableThinkingConfig) {
    const rest: GenerateContentConfig = { ...extraConfig };
    delete rest.thinkingConfig;
    return rest;
  }

  const effectiveTier = retryCtx?.activeTier ?? tier;
  if (!extraConfig.thinkingConfig && shouldUseMinimalThinking(effectiveTier, modelId)) {
    return {
      ...extraConfig,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    };
  }

  return { ...extraConfig };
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
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`MODEL_TIMEOUT: ${label} exceeded ${timeoutMs}ms (504)`));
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
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  );
}

export function isGeminiRateLimitError(status: number | null, message: string): boolean {
  if (status === 429) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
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
    lower.includes('rate limit') ||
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

function shouldBackoffBeforeNextModel(
  status: number | null,
  error: unknown,
  message: string,
): boolean {
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('429') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('model_timeout') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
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
  const trimmedKey = cleanApiKeyValue(apiKey);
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
  maxMatchesPerKeyword: number = MAX_MATCHES_PER_KEYWORD,
): Promise<string[]> {
  const trimmedKey = cleanApiKeyValue(apiKey);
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

  const effectiveMaxMatches = Math.max(1, maxMatchesPerKeyword);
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
      if (addedForKeyword >= effectiveMaxMatches) break;
    }
  }

  return resolved.length > 0 ? resolved : staticFallback;
}

function validateNonEmptyModelOutput<T>(data: T, modelId: string): T {
  if (
    data === null ||
    data === undefined ||
    (typeof data === 'string' && data.trim().length === 0)
  ) {
    throw createStatusError(`EMPTY_RESPONSE: ${modelId} returned empty output (502)`, 502);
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
      throw createStatusError(`EMPTY_RESPONSE: ${modelId} returned empty candidate text (502)`, 502);
    }
  }

  return data;
}

async function runSingleModelAttempt<T>(
  ai: GoogleGenAI,
  modelId: string,
  tier: AiTier,
  timeoutMs: number,
  execute: CallGeminiWithFallbackOptions<T>['execute'],
): Promise<T> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(
        createStatusError(`MODEL_TIMEOUT: ${modelId} exceeded ${timeoutMs}ms (504)`, 504),
      );
    }, timeoutMs);
  });

  const invokeWithThinkingGuard = async (): Promise<T> => {
    try {
      return await thinkingRetryStorage.run(
        { disableThinkingConfig: false, activeTier: tier },
        () => execute(ai, modelId, controller.signal),
      );
    } catch (firstErr) {
      if (!controller.signal.aborted && isThinkingConfigParamError(firstErr)) {
        return await thinkingRetryStorage.run(
          { disableThinkingConfig: true, activeTier: tier },
          () => execute(ai, modelId, controller.signal),
        );
      }
      throw firstErr;
    }
  };

  const executePromise = Promise.resolve().then(invokeWithThinkingGuard);
  // Attach no-op catch so an abandoned executePromise after timeout never causes UnhandledRejection
  executePromise.catch(() => {});

  try {
    const data = await Promise.race([executePromise, timeoutPromise]);
    return validateNonEmptyModelOutput(data, modelId);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

async function executeModelChainPass<T>(options: {
  apiKey: string;
  tier: AiTier;
  timeoutMs: number;
  perAttemptTimeoutMs?: number;
  maxMatchesPerKeyword?: number;
  operationLabel?: string;
  isPersonalKey: boolean;
  execute: CallGeminiWithFallbackOptions<T>['execute'];
}): Promise<ChainPassSuccess<T> | ChainPassFailure> {
  const passStartedAt = Date.now();
  const modelChain = await resolveDynamicModelChain(
    options.tier,
    options.apiKey,
    options.maxMatchesPerKeyword,
  );
  const ai = createGeminiClient(options.apiKey);
  const errors: string[] = [];
  const attemptLogs: string[] = [];
  let lastStatus: number | null = null;
  let sawRateLimitError = false;
  const labelPrefix = options.operationLabel ? ` [${options.operationLabel}]` : '';

  for (let i = 0; i < modelChain.length; i++) {
    const modelId = modelChain[i];
    const remainingBudgetMs = options.timeoutMs - (Date.now() - passStartedAt);
    if (remainingBudgetMs < MIN_ATTEMPT_BUDGET_MS) {
      errors.push(
        `[BudgetExhausted before ${modelId}]: remaining=${remainingBudgetMs}ms < ${MIN_ATTEMPT_BUDGET_MS}ms`,
      );
      attemptLogs.push(`${modelId} (SKIPPED_BUDGET, ${remainingBudgetMs}ms left)`);
      break;
    }

    const attemptTimeoutMs =
      typeof options.perAttemptTimeoutMs === 'number' && options.perAttemptTimeoutMs > 0
        ? Math.min(options.perAttemptTimeoutMs, remainingBudgetMs)
        : remainingBudgetMs;

    const attemptStartedAt = Date.now();
    try {
      const data = await runSingleModelAttempt(
        ai,
        modelId,
        options.tier,
        attemptTimeoutMs,
        options.execute,
      );
      const attemptMs = Date.now() - attemptStartedAt;
      if (i > 0) {
        console.info(
          `[GeminiCore v2.1]${labelPrefix} Recovered on ${modelId} (${attemptMs}ms) after failover: ${attemptLogs.join(' -> ')}`,
        );
      }
      return {
        ok: true,
        data,
        usedModel: modelId,
        tier: options.tier,
      };
    } catch (error: unknown) {
      const attemptMs = Date.now() - attemptStartedAt;
      const message = error instanceof Error ? error.message : String(error);
      const status = extractGeminiHttpStatus(error);
      const statusTag = status ?? 'ERR';
      lastStatus = status ?? lastStatus;
      attemptLogs.push(`${modelId} (HTTP ${statusTag}, ${attemptMs}ms)`);
      errors.push(`[Model: ${modelId} | HTTP ${statusTag} | ${attemptMs}ms]: ${message}`);

      // Fast-fail immediately on authentication / permission errors (401/403)
      if (isGeminiAuthError(status, message)) {
        const authMessage = options.isPersonalKey
          ? 'API_KEY_INVALID (401): API Key Gemini cá nhân không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại trong Cài đặt.'
          : 'API_KEY_INVALID (401): API Key Gemini không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại trong Cài đặt.';
        return {
          ok: false,
          errors,
          lastStatus: 401,
          sawRateLimitError: false,
          exhausted: false,
          authError: createStatusError(authMessage, 401),
        };
      }

      if (isGeminiRateLimitError(status, message)) {
        sawRateLimitError = true;
      }

      const hasNextModel = i < modelChain.length - 1;
      if (hasNextModel && isGeminiFailoverError(status, error, message)) {
        console.warn(
          `[GeminiCore v2.1]${labelPrefix} Attempt ${i + 1}/${modelChain.length} failed: ${modelId} (HTTP ${statusTag}, ${attemptMs}ms) -> failing over to ${modelChain[i + 1]}`,
        );
        if (shouldBackoffBeforeNextModel(status, error, message)) {
          const remainingAfterAttemptMs = options.timeoutMs - (Date.now() - passStartedAt);
          if (remainingAfterAttemptMs > FAILOVER_BACKOFF_MS + MIN_ATTEMPT_BUDGET_MS) {
            await sleep(FAILOVER_BACKOFF_MS);
          }
        }
        continue;
      }

      console.error(
        `[GeminiCore v2.1]${labelPrefix} Aborted (${Date.now() - passStartedAt}ms, tier=${options.tier}): ${attemptLogs.join(' -> ')}`,
      );
      return {
        ok: false,
        errors,
        lastStatus,
        sawRateLimitError,
        exhausted: !hasNextModel,
      };
    }
  }

  console.error(
    `[GeminiCore v2.1]${labelPrefix} Chain exhausted (${Date.now() - passStartedAt}ms, tier=${options.tier}): ${attemptLogs.join(' -> ')}`,
  );
  return {
    ok: false,
    errors,
    lastStatus,
    sawRateLimitError,
    exhausted: true,
  };
}

/**
 * Unified Gemini execution wrapper v2.1:
 * - Always sanitizes/trims API key before initializing GoogleGenAI
 * - Resolves dynamic model chain via ListModels (fast / advanced / deep), with 3-flash/2.5-flash rescue on `fast`
 * - Wraps each attempt with AbortController + Promise.race timeout + automatic 400 `thinkingConfig` retry
 * - Applies 500ms backoff before jumping to next model on 503/429/504/network errors (bounded by remaining timeout)
 * - Fast-fails immediately on 401/403 (never falls back to server key on invalid personal key)
 * - Automatically falls back once to `serverFallbackKey` on `fast` tier if entire personal key chain hits 429
 */
export async function callGeminiWithFallback<T>(
  options: CallGeminiWithFallbackOptions<T>,
): Promise<CallGeminiWithFallbackResult<T>> {
  const startedAt = Date.now();
  const primaryKey = cleanApiKeyValue(options.apiKey);
  const serverFallbackKey = cleanApiKeyValue(options.serverFallbackKey);
  const tier: AiTier = options.tier ?? 'fast';

  if (!primaryKey) {
    throw createStatusError('API_KEY_INVALID: Missing Gemini API Key (401)', 401);
  }

  const hasDistinctFallback = Boolean(serverFallbackKey && serverFallbackKey !== primaryKey);

  const primaryPass = await executeModelChainPass<T>({
    apiKey: primaryKey,
    tier,
    timeoutMs: options.timeoutMs,
    perAttemptTimeoutMs: options.perAttemptTimeoutMs,
    maxMatchesPerKeyword: options.maxMatchesPerKeyword,
    operationLabel: options.operationLabel,
    isPersonalKey: hasDistinctFallback,
    execute: options.execute,
  });

  if (primaryPass.ok) {
    return {
      data: primaryPass.data,
      usedModel: primaryPass.usedModel,
      tier: primaryPass.tier,
      latencyMs: Date.now() - startedAt,
    };
  }

  // Never fall back to server key when personal key is invalid/expired (401/403)
  if (primaryPass.authError) {
    throw primaryPass.authError;
  }

  // Fallback once to server key on 'fast' tier when the entire primary key chain hit 429 rate limits
  if (primaryPass.exhausted && primaryPass.sawRateLimitError && hasDistinctFallback) {
    console.warn(
      `[GeminiCore v2.1]${options.operationLabel ? ` [${options.operationLabel}]` : ''} Primary key hit 429 across chain; retrying once with server fallback key (tier=fast).`,
    );
    const fallbackPass = await executeModelChainPass<T>({
      apiKey: serverFallbackKey,
      tier: 'fast',
      timeoutMs: options.timeoutMs,
      perAttemptTimeoutMs: options.perAttemptTimeoutMs,
      maxMatchesPerKeyword: options.maxMatchesPerKeyword,
      operationLabel: options.operationLabel ? `${options.operationLabel}:fallbackKey` : 'fallbackKey',
      isPersonalKey: false,
      execute: options.execute,
    });

    if (fallbackPass.ok) {
      return {
        data: fallbackPass.data,
        usedModel: fallbackPass.usedModel,
        tier: fallbackPass.tier,
        latencyMs: Date.now() - startedAt,
      };
    }

    // If fallback server key had an auth issue, preserve the primary 429 error instead of blaming the user's key
    if (fallbackPass.authError) {
      throw createStatusError(
        primaryPass.errors.join(' -> ') || 'Gemini API vượt quá giới hạn lượt gọi (429).',
        429,
      );
    }

    const combinedErrors = [...primaryPass.errors, ...fallbackPass.errors];
    throw createStatusError(
      combinedErrors.join(' -> ') || 'Tất cả model Gemini dự phòng đều đang bận.',
      fallbackPass.lastStatus ?? primaryPass.lastStatus,
    );
  }

  throw createStatusError(
    primaryPass.errors.join(' -> ') || 'Tất cả model Gemini dự phòng đều đang bận.',
    primaryPass.lastStatus,
  );
}