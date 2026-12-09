import { getStoredGeminiApiKey, saveStoredGeminiApiKey } from './geminiDictionary';
import { isRecord } from './idbUtils';
import { supabase } from './supabaseClient';
import {
  buildCleanSyncPayload,
  executeMergeSummary,
  SyncServiceError,
  validateBackupPayload,
  type SyncBackupPayload,
  type SyncMergeSummary,
} from './syncService';

export type CloudThemePreference = 'light' | 'dark';

export interface CloudUserPreferences {
  theme?: CloudThemePreference;
  hasSeenOnboarding?: boolean;
  customApiKey?: string;
}

export interface CloudStatePayload extends SyncBackupPayload {
  preferences?: CloudUserPreferences;
}

export interface CloudPushOptions {
  theme: CloudThemePreference;
  syncApiKey?: boolean;
}

export interface CloudPushResult {
  updatedAt: number;
  vocabCount: number;
  practiceCount: number;
  writingCount: number;
  readingCount: number;
  grammarPackCount: number;
  grammarAttemptCount: number;
}

export interface CloudPullResult {
  status: 'merged' | 'seeded';
  summary: SyncMergeSummary | null;
  preferences: CloudUserPreferences | null;
  updatedAt: number;
}

export interface AppliedCloudPreferences {
  themeApplied?: CloudThemePreference;
  onboardingApplied: boolean;
  apiKeyApplied: boolean;
}

interface UserCloudStateRow {
  user_id: string;
  payload: unknown;
  updated_at: string | null;
}

const ONBOARDING_SEEN_KEY = 'es_onboarding_seen';
const SYNC_API_KEY_PREF_STORAGE_KEY = 'es_cloud_sync_api_key';

function safeReadLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteLocalStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or Safari private-mode restrictions
  }
}

function readLocalThemePreference(): CloudThemePreference {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

export function getSavedSyncApiKeyPreference(): boolean {
  return safeReadLocalStorage(SYNC_API_KEY_PREF_STORAGE_KEY) === '1';
}

export function saveSyncApiKeyPreference(enabled: boolean): void {
  safeWriteLocalStorage(SYNC_API_KEY_PREF_STORAGE_KEY, enabled ? '1' : '0');
}

function extractCloudPreferences(rawPayload: unknown): CloudUserPreferences | null {
  if (!isRecord(rawPayload) || !isRecord(rawPayload.preferences)) {
    return null;
  }

  const rawPrefs = rawPayload.preferences;
  const preferences: CloudUserPreferences = {};

  if (rawPrefs.theme === 'light' || rawPrefs.theme === 'dark') {
    preferences.theme = rawPrefs.theme;
  }

  if (typeof rawPrefs.hasSeenOnboarding === 'boolean') {
    preferences.hasSeenOnboarding = rawPrefs.hasSeenOnboarding;
  }

  if (typeof rawPrefs.customApiKey === 'string' && rawPrefs.customApiKey.trim().length > 0) {
    preferences.customApiKey = rawPrefs.customApiKey.trim();
  }

  return preferences;
}

function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err instanceof SyncServiceError && (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT')) {
    return true;
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (isRecord(err) && typeof err.message === 'string') {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('fetch') ||
      msg.includes('load failed') ||
      msg.includes('offline')
    );
  }
  return false;
}

export class CloudSyncError extends Error {
  readonly isOffline: boolean;

  constructor(message: string, isOffline: boolean) {
    super(message);
    this.name = 'CloudSyncError';
    this.isOffline = isOffline;
  }
}

export function applyCloudPreferences(
  preferences: CloudUserPreferences | null | undefined,
): AppliedCloudPreferences {
  const applied: AppliedCloudPreferences = {
    onboardingApplied: false,
    apiKeyApplied: false,
  };

  if (!preferences) {
    return applied;
  }

  if (preferences.theme === 'light' || preferences.theme === 'dark') {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<CloudThemePreference>('es:theme-sync', { detail: preferences.theme }),
      );
    }
    applied.themeApplied = preferences.theme;
  }

  if (preferences.hasSeenOnboarding === true) {
    safeWriteLocalStorage(ONBOARDING_SEEN_KEY, '1');
    applied.onboardingApplied = true;
  }

  if (preferences.customApiKey && !getStoredGeminiApiKey()) {
    saveStoredGeminiApiKey(preferences.customApiKey);
    applied.apiKeyApplied = true;
  }

  return applied;
}

export async function pushLocalStateToCloud(
  userId: string,
  options: CloudPushOptions,
): Promise<CloudPushResult> {
  if (!supabase) {
    throw new CloudSyncError('Supabase chưa được cấu hình.', false);
  }
  if (!userId.trim()) {
    throw new CloudSyncError('Thiếu userId hợp lệ để đồng bộ Cloud.', false);
  }

  try {
    const basePayload = await buildCleanSyncPayload();
    const hasSeenOnboarding = safeReadLocalStorage(ONBOARDING_SEEN_KEY) === '1';

    const preferences: CloudUserPreferences = {
      theme: options.theme,
      hasSeenOnboarding,
    };

    const shouldSyncApiKey = options.syncApiKey === true;
    if (shouldSyncApiKey) {
      const localKey = getStoredGeminiApiKey();
      if (localKey) {
        preferences.customApiKey = localKey;
      }
    }

    const fullPayload: CloudStatePayload = {
      ...basePayload,
      preferences,
    };

    const updatedAtIso = new Date().toISOString();
    const { error } = await supabase.from('user_cloud_states').upsert(
      {
        user_id: userId,
        payload: fullPayload,
        updated_at: updatedAtIso,
      },
      { onConflict: 'user_id' },
    );

    if (error) {
      throw new CloudSyncError(error.message, isLikelyNetworkError(error));
    }

    return {
      updatedAt: Date.parse(updatedAtIso) || Date.now(),
      vocabCount: basePayload.vocabCards.length,
      practiceCount: basePayload.practiceRecords.length,
      writingCount: basePayload.writingLessons?.length ?? 0,
      readingCount: basePayload.readingPassages?.length ?? 0,
      grammarPackCount: basePayload.grammarTopicPacks?.length ?? 0,
      grammarAttemptCount: basePayload.grammarAttempts?.length ?? 0,
    };
  } catch (err) {
    if (err instanceof CloudSyncError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : 'Không thể đẩy dữ liệu lên Cloud.';
    throw new CloudSyncError(message, isLikelyNetworkError(err));
  }
}

export async function pullAndMergeCloudState(
  userId: string,
  options?: Partial<CloudPushOptions>,
): Promise<CloudPullResult> {
  if (!supabase) {
    throw new CloudSyncError('Supabase chưa được cấu hình.', false);
  }
  if (!userId.trim()) {
    throw new CloudSyncError('Thiếu userId hợp lệ để tải dữ liệu Cloud.', false);
  }

  try {
    const { data, error } = await supabase
      .from('user_cloud_states')
      .select('user_id, payload, updated_at')
      .eq('user_id', userId)
      .maybeSingle<UserCloudStateRow>();

    if (error) {
      throw new CloudSyncError(error.message, isLikelyNetworkError(error));
    }

    const localTheme = options?.theme ?? readLocalThemePreference();
    const localSyncApiKey =
      options?.syncApiKey !== undefined
        ? options.syncApiKey === true
        : getSavedSyncApiKeyPreference();

    if (!data || !data.payload) {
      const seeded = await pushLocalStateToCloud(userId, {
        theme: localTheme,
        syncApiKey: localSyncApiKey,
      });
      return {
        status: 'seeded',
        summary: null,
        preferences: null,
        updatedAt: seeded.updatedAt,
      };
    }

    const cloudPreferences = extractCloudPreferences(data.payload);
    const validated = validateBackupPayload(data.payload);

    const summary = await executeMergeSummary(
      validated.vocabCards,
      validated.practiceRecords,
      validated.writingLessons,
      validated.readingPassages,
      validated.vocabCustomFolders,
      validated.readingCustomFolders,
      validated.grammarTopicPacks,
      validated.grammarAttempts,
      validated.grammarCustomFolders,
    );

    applyCloudPreferences(cloudPreferences);

    const effectiveTheme = cloudPreferences?.theme ?? localTheme;
    const effectiveSyncApiKey = localSyncApiKey === true;

    const pushed = await pushLocalStateToCloud(userId, {
      theme: effectiveTheme,
      syncApiKey: effectiveSyncApiKey,
    });

    return {
      status: 'merged',
      summary,
      preferences: cloudPreferences,
      updatedAt: pushed.updatedAt,
    };
  } catch (err) {
    if (err instanceof CloudSyncError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu Cloud.';
    throw new CloudSyncError(message, isLikelyNetworkError(err));
  }
}
