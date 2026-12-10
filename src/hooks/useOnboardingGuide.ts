import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppMode } from '../types/vocab';
import {
  ALL_TOUR_SCOPES,
  TOUR_STEPS_BY_SCOPE,
  getDefaultScopeForMode,
  getPracticeScopeForMode,
  type SpotlightStep,
  type TourScope,
} from '../components/guide/guideContent';

export const TOUR_SCREEN_ENTER_EVENT = 'es:tour-screen-enter';

const TOUR_STATE_V3_KEY = 'es_tour_state_v3';
const INITIAL_MOUNT_DELAY_MS = 450;
const HEADER_CHAIN_DELAY_MS = 350;
const MODE_SWITCH_DELAY_MS = 450;
const SCREEN_ENTER_DELAY_MS = 500;

interface TourStateV3 {
  autoEnabled: boolean;
  seenScopes: TourScope[];
}

const DEFAULT_TOUR_STATE: TourStateV3 = {
  autoEnabled: true,
  seenScopes: [],
};

const VALID_SCOPE_SET: ReadonlySet<string> = new Set<string>(ALL_TOUR_SCOPES);

function isValidTourScope(value: unknown): value is TourScope {
  return typeof value === 'string' && VALID_SCOPE_SET.has(value);
}

function readTourStateV3(): TourStateV3 {
  if (typeof window === 'undefined') {
    return { autoEnabled: true, seenScopes: [] };
  }
  try {
    const raw = window.localStorage.getItem(TOUR_STATE_V3_KEY);
    if (!raw) {
      return { autoEnabled: true, seenScopes: [] };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { autoEnabled: true, seenScopes: [] };
    }
    const record = parsed as Record<string, unknown>;
    const autoEnabled =
      typeof record.autoEnabled === 'boolean' ? record.autoEnabled : DEFAULT_TOUR_STATE.autoEnabled;
    const rawScopes = Array.isArray(record.seenScopes) ? record.seenScopes : [];
    const seenScopes: TourScope[] = [];
    for (const item of rawScopes) {
      if (isValidTourScope(item) && !seenScopes.includes(item)) {
        seenScopes.push(item);
      }
    }
    return { autoEnabled, seenScopes };
  } catch {
    return { autoEnabled: true, seenScopes: [] };
  }
}

function writeTourStateV3(state: TourStateV3): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUR_STATE_V3_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore Safari Private Mode / QuotaExceededError
  }
}

export function findVisibleTourElement(target: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (typeof window !== 'undefined') {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
    }
    return el;
  }
  return null;
}

export function resolveVisibleSteps(scope: TourScope): SpotlightStep[] {
  const steps = TOUR_STEPS_BY_SCOPE[scope] ?? [];
  return steps.filter((step) => findVisibleTourElement(step.target) !== null);
}

function resolveActiveScreenScope(mode: AppMode): TourScope {
  const practiceScope = getPracticeScopeForMode(mode);
  if (practiceScope && resolveVisibleSteps(practiceScope).length > 0) {
    return practiceScope;
  }
  return getDefaultScopeForMode(mode);
}

export interface UseOnboardingGuideResult {
  isQuickHelpOpen: boolean;
  openQuickHelp: () => void;
  closeQuickHelp: () => void;
  isTourActive: boolean;
  tourScope: TourScope;
  activeTourSteps: SpotlightStep[];
  tourStepIndex: number;
  autoToursEnabled: boolean;
  startTour: (scope: TourScope) => void;
  startCurrentScreenTour: () => void;
  nextTourStep: () => void;
  prevTourStep: () => void;
  skipTour: () => void;
  finishTour: () => void;
  disableAutoTours: () => void;
  toggleAutoTours: () => void;
  resetAllTours: () => void;
}

export function useOnboardingGuide(currentMode: AppMode): UseOnboardingGuideResult {
  const [tourState, setTourState] = useState<TourStateV3>(() => readTourStateV3());
  const [isQuickHelpOpen, setIsQuickHelpOpen] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);
  const [tourScope, setTourScope] = useState<TourScope>('header');
  const [activeTourSteps, setActiveTourSteps] = useState<SpotlightStep[]>(() => [
    ...TOUR_STEPS_BY_SCOPE.header,
  ]);
  const [tourStepIndex, setTourStepIndex] = useState(0);

  const pendingAutoTimerRef = useRef<number | null>(null);
  const isFirstModeEffectRef = useRef(true);

  const tourStateRef = useRef<TourStateV3>(tourState);
  tourStateRef.current = tourState;

  const isTourActiveRef = useRef<boolean>(isTourActive);
  isTourActiveRef.current = isTourActive;

  const isQuickHelpOpenRef = useRef<boolean>(isQuickHelpOpen);
  isQuickHelpOpenRef.current = isQuickHelpOpen;

  const tourScopeRef = useRef<TourScope>(tourScope);
  tourScopeRef.current = tourScope;

  const currentModeRef = useRef<AppMode>(currentMode);
  currentModeRef.current = currentMode;

  const cancelPendingAutoTour = useCallback(() => {
    if (pendingAutoTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(pendingAutoTimerRef.current);
      pendingAutoTimerRef.current = null;
    }
  }, []);

  const persistTourState = useCallback((next: TourStateV3) => {
    tourStateRef.current = next;
    setTourState(next);
    writeTourStateV3(next);
  }, []);

  const markScopeSeen = useCallback(
    (scope: TourScope) => {
      const prev = tourStateRef.current;
      if (prev.seenScopes.includes(scope)) return;
      persistTourState({
        autoEnabled: prev.autoEnabled,
        seenScopes: [...prev.seenScopes, scope],
      });
    },
    [persistTourState],
  );

  const activateTourWithSteps = useCallback((scope: TourScope, steps: SpotlightStep[]) => {
    tourScopeRef.current = scope;
    isTourActiveRef.current = true;
    setTourScope(scope);
    setActiveTourSteps(steps);
    setTourStepIndex(0);
    setIsTourActive(true);
  }, []);

  const launchManualTour = useCallback(
    (requestedScope: TourScope) => {
      let resolvedSteps = resolveVisibleSteps(requestedScope);
      let effectiveScope: TourScope = requestedScope;

      if (requestedScope !== 'header' && resolvedSteps.length === 0) {
        resolvedSteps = resolveVisibleSteps('header');
        effectiveScope = 'header';
      }

      if (resolvedSteps.length === 0) {
        resolvedSteps = [...TOUR_STEPS_BY_SCOPE.header];
        effectiveScope = 'header';
      }

      activateTourWithSteps(effectiveScope, resolvedSteps);
    },
    [activateTourWithSteps],
  );

  const triggerAutoTourForScope = useCallback(
    (scope: TourScope): boolean => {
      const state = tourStateRef.current;
      if (!state.autoEnabled) return false;
      if (state.seenScopes.includes(scope)) return false;
      if (isTourActiveRef.current || isQuickHelpOpenRef.current) return false;

      const visibleSteps = resolveVisibleSteps(scope);
      if (visibleSteps.length === 0) {
        if (scope === 'header') {
          activateTourWithSteps('header', [...TOUR_STEPS_BY_SCOPE.header]);
          return true;
        }
        return false;
      }

      activateTourWithSteps(scope, visibleSteps);
      return true;
    },
    [activateTourWithSteps],
  );

  const scheduleAutoTour = useCallback(
    (delayMs: number, resolveScope: () => TourScope) => {
      if (typeof window === 'undefined') return;
      cancelPendingAutoTour();
      pendingAutoTimerRef.current = window.setTimeout(() => {
        pendingAutoTimerRef.current = null;
        const targetScope = resolveScope();
        triggerAutoTourForScope(targetScope);
      }, delayMs);
    },
    [cancelPendingAutoTour, triggerAutoTourForScope],
  );

  // Flow 1: First mount — auto-run Header tour if enabled and not yet seen;
  // otherwise if Header was already seen, auto-check initial mode screen once.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const state = tourStateRef.current;
    if (!state.autoEnabled) return;

    if (!state.seenScopes.includes('header')) {
      scheduleAutoTour(INITIAL_MOUNT_DELAY_MS, () => 'header');
    } else {
      scheduleAutoTour(INITIAL_MOUNT_DELAY_MS, () =>
        resolveActiveScreenScope(currentModeRef.current),
      );
    }

    return () => {
      cancelPendingAutoTour();
    };
  }, [cancelPendingAutoTour, scheduleAutoTour]);

  // Flow 2: Mode switch — cancel stale timers, close non-header tours from previous mode,
  // and auto-trigger the new mode's screen tour if unseen.
  useEffect(() => {
    if (isFirstModeEffectRef.current) {
      isFirstModeEffectRef.current = false;
      return;
    }

    cancelPendingAutoTour();

    if (isTourActiveRef.current && tourScopeRef.current !== 'header') {
      isTourActiveRef.current = false;
      setIsTourActive(false);
      setTourStepIndex(0);
    }

    const state = tourStateRef.current;
    if (!state.autoEnabled) return;
    if (!state.seenScopes.includes('header')) return;
    if (isQuickHelpOpenRef.current) return;

    scheduleAutoTour(MODE_SWITCH_DELAY_MS, () => resolveActiveScreenScope(currentMode));

    return () => {
      cancelPendingAutoTour();
    };
  }, [currentMode, cancelPendingAutoTour, scheduleAutoTour]);

  // Flow 3: Practice screen mount event ('es:tour-screen-enter') for Reading / Grammar / Writing
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleScreenEnter = (event: Event) => {
      const customEvent = event as CustomEvent<unknown>;
      const scope = customEvent.detail;
      if (!isValidTourScope(scope)) return;

      const state = tourStateRef.current;
      if (!state.autoEnabled) return;
      if (!state.seenScopes.includes('header')) return;
      if (state.seenScopes.includes(scope)) return;
      if (isTourActiveRef.current || isQuickHelpOpenRef.current) return;

      scheduleAutoTour(SCREEN_ENTER_DELAY_MS, () => scope);
    };

    window.addEventListener(TOUR_SCREEN_ENTER_EVENT, handleScreenEnter);
    return () => {
      window.removeEventListener(TOUR_SCREEN_ENTER_EVENT, handleScreenEnter);
    };
  }, [scheduleAutoTour]);

  const openQuickHelp = useCallback(() => {
    cancelPendingAutoTour();
    isTourActiveRef.current = false;
    setIsTourActive(false);
    isQuickHelpOpenRef.current = true;
    setIsQuickHelpOpen(true);
  }, [cancelPendingAutoTour]);

  const closeQuickHelp = useCallback(() => {
    isQuickHelpOpenRef.current = false;
    setIsQuickHelpOpen(false);
  }, []);

  const startTour = useCallback(
    (scope: TourScope) => {
      cancelPendingAutoTour();
      isQuickHelpOpenRef.current = false;
      setIsQuickHelpOpen(false);
      launchManualTour(scope);
    },
    [cancelPendingAutoTour, launchManualTour],
  );

  const startCurrentScreenTour = useCallback(() => {
    cancelPendingAutoTour();
    isQuickHelpOpenRef.current = false;
    setIsQuickHelpOpen(false);

    const mode = currentModeRef.current;
    const practiceScope = getPracticeScopeForMode(mode);
    if (practiceScope && resolveVisibleSteps(practiceScope).length > 0) {
      launchManualTour(practiceScope);
      return;
    }

    const defaultScope = getDefaultScopeForMode(mode);
    if (resolveVisibleSteps(defaultScope).length > 0) {
      launchManualTour(defaultScope);
      return;
    }

    launchManualTour('header');
  }, [cancelPendingAutoTour, launchManualTour]);

  const finishTour = useCallback(() => {
    cancelPendingAutoTour();
    const completedScope = tourScopeRef.current;
    markScopeSeen(completedScope);

    isTourActiveRef.current = false;
    setIsTourActive(false);
    setTourStepIndex(0);

    // Chain smoothly from Header overview tour -> active screen tour
    if (completedScope === 'header' && tourStateRef.current.autoEnabled) {
      scheduleAutoTour(HEADER_CHAIN_DELAY_MS, () =>
        resolveActiveScreenScope(currentModeRef.current),
      );
    }
  }, [cancelPendingAutoTour, markScopeSeen, scheduleAutoTour]);

  const skipTour = useCallback(() => {
    cancelPendingAutoTour();
    const skippedScope = tourScopeRef.current;
    markScopeSeen(skippedScope);

    isTourActiveRef.current = false;
    setIsTourActive(false);
    setTourStepIndex(0);
  }, [cancelPendingAutoTour, markScopeSeen]);

  const disableAutoTours = useCallback(() => {
    cancelPendingAutoTour();
    const prev = tourStateRef.current;
    const currentScope = tourScopeRef.current;
    const nextSeen = prev.seenScopes.includes(currentScope)
      ? prev.seenScopes
      : [...prev.seenScopes, currentScope];

    persistTourState({
      autoEnabled: false,
      seenScopes: nextSeen,
    });

    isTourActiveRef.current = false;
    setIsTourActive(false);
    setTourStepIndex(0);
  }, [cancelPendingAutoTour, persistTourState]);

  const toggleAutoTours = useCallback(() => {
    const prev = tourStateRef.current;
    const nextAutoEnabled = !prev.autoEnabled;
    if (!nextAutoEnabled) {
      cancelPendingAutoTour();
    }
    persistTourState({
      autoEnabled: nextAutoEnabled,
      seenScopes: prev.seenScopes,
    });
  }, [cancelPendingAutoTour, persistTourState]);

  const resetAllTours = useCallback(() => {
    cancelPendingAutoTour();
    persistTourState({
      autoEnabled: true,
      seenScopes: [],
    });
    isQuickHelpOpenRef.current = false;
    setIsQuickHelpOpen(false);
    launchManualTour('header');
  }, [cancelPendingAutoTour, persistTourState, launchManualTour]);

  const nextTourStep = useCallback(() => {
    if (tourStepIndex < activeTourSteps.length - 1) {
      setTourStepIndex((prev) => Math.min(prev + 1, activeTourSteps.length - 1));
      return;
    }
    finishTour();
  }, [tourStepIndex, activeTourSteps.length, finishTour]);

  const prevTourStep = useCallback(() => {
    setTourStepIndex((prev) => (prev > 0 ? prev - 1 : 0));
  }, []);

  return {
    isQuickHelpOpen,
    openQuickHelp,
    closeQuickHelp,
    isTourActive,
    tourScope,
    activeTourSteps,
    tourStepIndex,
    autoToursEnabled: tourState.autoEnabled,
    startTour,
    startCurrentScreenTour,
    nextTourStep,
    prevTourStep,
    skipTour,
    finishTour,
    disableAutoTours,
    toggleAutoTours,
    resetAllTours,
  };
}
