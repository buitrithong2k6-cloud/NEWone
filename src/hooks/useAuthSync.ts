import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  applyCloudPreferences,
  CloudSyncError,
  getSavedSyncApiKeyPreference,
  pullAndMergeCloudState,
  pushLocalStateToCloud,
  saveSyncApiKeyPreference,
  type CloudThemePreference,
} from '../services/cloudSyncService';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import type { SyncMergeSummary } from '../services/syncService';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface UseAuthSyncOptions {
  theme?: CloudThemePreference;
  onDataMerged?: (summary: SyncMergeSummary) => void | Promise<void>;
  onThemeApplied?: (theme: CloudThemePreference) => void;
  onNotify?: (message: string) => void;
}

export interface UseAuthSyncReturn {
  isConfigured: boolean;
  user: User | null;
  isAuthLoading: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  syncApiKeyEnabled: boolean;
  setSyncApiKeyEnabled: (enabled: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  triggerDebouncedSync: () => void;
  syncNow: (mode?: 'pull' | 'push') => Promise<void>;
}

const DEBOUNCE_SYNC_DELAY_MS = 2000;
const VISIBILITY_PULL_COOLDOWN_MS = 15_000;

function readCurrentTheme(fallback?: CloudThemePreference): CloudThemePreference {
  if (fallback === 'light' || fallback === 'dark') {
    return fallback;
  }
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

export function useAuthSync(options: UseAuthSyncOptions = {}): UseAuthSyncReturn {
  const { theme, onDataMerged, onThemeApplied, onNotify } = options;

  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncApiKeyEnabled, setSyncApiKeyEnabledState] = useState<boolean>(() =>
    getSavedSyncApiKeyPreference(),
  );

  const userRef = useRef<User | null>(null);
  const themeRef = useRef<CloudThemePreference>(readCurrentTheme(theme));
  const syncApiKeyRef = useRef<boolean>(syncApiKeyEnabled);
  const debounceTimerRef = useRef<number | null>(null);
  const inFlightSyncRef = useRef<boolean>(false);
  const lastPullTimestampRef = useRef<number>(0);
  const initialSyncedUserIdRef = useRef<string | null>(null);

  const onDataMergedRef = useRef(onDataMerged);
  const onThemeAppliedRef = useRef(onThemeApplied);
  const onNotifyRef = useRef(onNotify);

  themeRef.current = readCurrentTheme(theme);
  syncApiKeyRef.current = syncApiKeyEnabled;
  onDataMergedRef.current = onDataMerged;
  onThemeAppliedRef.current = onThemeApplied;
  onNotifyRef.current = onNotify;

  const clearPendingDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const handleSyncFailure = useCallback((err: unknown) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSyncStatus('offline');
      return;
    }
    if (err instanceof CloudSyncError && err.isOffline) {
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('error');
  }, []);

  const runPullAndMerge = useCallback(
    async (targetUserId: string) => {
      if (!isSupabaseConfigured || !supabase) return;
      if (inFlightSyncRef.current) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline');
        return;
      }

      inFlightSyncRef.current = true;
      setSyncStatus('syncing');

      try {
        const result = await pullAndMergeCloudState(targetUserId, {
          theme: themeRef.current,
          syncApiKey: syncApiKeyRef.current,
        });

        if (result.preferences) {
          const applied = applyCloudPreferences(result.preferences);
          if (applied.themeApplied) {
            onThemeAppliedRef.current?.(applied.themeApplied);
          }
          if (result.preferences.customApiKey && !syncApiKeyRef.current) {
            saveSyncApiKeyPreference(true);
            setSyncApiKeyEnabledState(true);
          }
        }

        if (result.status === 'merged' && result.summary) {
          await onDataMergedRef.current?.(result.summary);
        }

        lastPullTimestampRef.current = Date.now();
        setLastSyncedAt(result.updatedAt);
        setSyncStatus('synced');
      } catch (err) {
        handleSyncFailure(err);
      } finally {
        inFlightSyncRef.current = false;
      }
    },
    [handleSyncFailure],
  );

  const runPush = useCallback(
    async (targetUserId: string) => {
      if (!isSupabaseConfigured || !supabase) return;
      if (inFlightSyncRef.current) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline');
        return;
      }

      inFlightSyncRef.current = true;
      setSyncStatus('syncing');

      try {
        const result = await pushLocalStateToCloud(targetUserId, {
          theme: themeRef.current,
          syncApiKey: syncApiKeyRef.current,
        });
        setLastSyncedAt(result.updatedAt);
        setSyncStatus('synced');
      } catch (err) {
        handleSyncFailure(err);
      } finally {
        inFlightSyncRef.current = false;
      }
    },
    [handleSyncFailure],
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsAuthLoading(false);
      return;
    }

    let isMounted = true;

    const applySessionUser = (nextUser: User | null, triggerInitialPull: boolean) => {
      if (!isMounted) return;
      userRef.current = nextUser;
      setUser(nextUser);
      setIsAuthLoading(false);

      if (!nextUser) {
        initialSyncedUserIdRef.current = null;
        clearPendingDebounce();
        setSyncStatus('idle');
        return;
      }

      if (triggerInitialPull && initialSyncedUserIdRef.current !== nextUser.id) {
        initialSyncedUserIdRef.current = nextUser.id;
        void runPullAndMerge(nextUser.id);
      }
    };

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        applySessionUser(data.session?.user ?? null, true);
      })
      .catch(() => {
        if (isMounted) {
          setIsAuthLoading(false);
        }
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      const shouldPull =
        Boolean(nextUser) &&
        (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED');
      applySessionUser(nextUser, shouldPull);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [clearPendingDebounce, runPullAndMerge]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const activeUser = userRef.current;
      if (!activeUser) return;

      const elapsed = Date.now() - lastPullTimestampRef.current;
      if (elapsed < VISIBILITY_PULL_COOLDOWN_MS) return;

      void runPullAndMerge(activeUser.id);
    };

    const handleOnline = () => {
      const activeUser = userRef.current;
      if (!activeUser) return;
      void runPullAndMerge(activeUser.id);
    };

    const handleOffline = () => {
      if (userRef.current) {
        setSyncStatus('offline');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [runPullAndMerge]);

  useEffect(() => {
    return () => {
      clearPendingDebounce();
    };
  }, [clearPendingDebounce]);

  const setSyncApiKeyEnabled = useCallback((enabled: boolean) => {
    saveSyncApiKeyPreference(enabled);
    setSyncApiKeyEnabledState(enabled);
    syncApiKeyRef.current = enabled;

    const activeUser = userRef.current;
    if (activeUser && isSupabaseConfigured && supabase) {
      void pushLocalStateToCloud(activeUser.id, {
        theme: themeRef.current,
        syncApiKey: enabled,
      })
        .then((res) => {
          setLastSyncedAt(res.updatedAt);
          setSyncStatus('synced');
        })
        .catch(handleSyncFailure);
    }
  }, [handleSyncFailure]);

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      onNotifyRef.current?.('Chưa cấu hình kết nối Supabase cho đăng nhập Google.');
      return;
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      onNotifyRef.current?.(`Không thể đăng nhập Google: ${error.message}`);
    }
  }, []);

  const signOut = useCallback(async () => {
    clearPendingDebounce();
    if (!isSupabaseConfigured || !supabase) return;

    const { error } = await supabase.auth.signOut();
    if (error) {
      onNotifyRef.current?.(`Lỗi đăng xuất: ${error.message}`);
      return;
    }

    userRef.current = null;
    initialSyncedUserIdRef.current = null;
    setUser(null);
    setSyncStatus('idle');
    onNotifyRef.current?.('Đã đăng xuất. Dữ liệu trên máy vẫn được giữ nguyên.');
  }, [clearPendingDebounce]);

  const triggerDebouncedSync = useCallback(() => {
    if (!isSupabaseConfigured || !supabase) return;
    if (!userRef.current) return;

    clearPendingDebounce();
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      const activeUser = userRef.current;
      if (!activeUser) return;
      void runPush(activeUser.id);
    }, DEBOUNCE_SYNC_DELAY_MS);
  }, [clearPendingDebounce, runPush]);

  const syncNow = useCallback(
    async (mode: 'pull' | 'push' = 'pull') => {
      const activeUser = userRef.current;
      if (!activeUser || !isSupabaseConfigured || !supabase) return;

      clearPendingDebounce();
      if (mode === 'push') {
        await runPush(activeUser.id);
      } else {
        await runPullAndMerge(activeUser.id);
      }
    },
    [clearPendingDebounce, runPullAndMerge, runPush],
  );

  return {
    isConfigured: isSupabaseConfigured,
    user,
    isAuthLoading,
    syncStatus,
    lastSyncedAt,
    syncApiKeyEnabled,
    setSyncApiKeyEnabled,
    signInWithGoogle,
    signOut,
    triggerDebouncedSync,
    syncNow,
  };
}
