import { SavedVocabItem } from '../types/dictionary';

export const GEMINI_API_KEY_STORAGE_KEY = 'english_studio_gemini_key';
const LAST_LESSON_STORAGE_KEY = 'english_studio_last_lesson_id_v1';
const LAST_PLAYBACK_STORAGE_KEY = 'english_studio_last_playback_v1';
const SAVED_VOCAB_STORAGE_KEY = 'saved_vocab';

export interface SavedPlaybackPosition {
  lessonId: string;
  currentTime: number;
}

export function getStoredGeminiApiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveStoredGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearStoredGeminiApiKey(): void {
  try {
    window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function hasCustomGeminiApiKey(): boolean {
  return getStoredGeminiApiKey().length > 0;
}

/**
 * Single source of truth for resolving the client-side Gemini API Key:
 * 1) User's saved key in localStorage (`english_studio_gemini_key`)
 * 2) Optional VITE_GEMINI_API_KEY env fallback
 */
export function resolveClientGeminiApiKey(): string {
  const fromLocalStorage = getStoredGeminiApiKey();
  if (fromLocalStorage) return fromLocalStorage;

  const viteKey =
    typeof import.meta.env.VITE_GEMINI_API_KEY === 'string'
      ? import.meta.env.VITE_GEMINI_API_KEY.trim()
      : '';
  return viteKey;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSavedVocabItem(value: unknown): value is SavedVocabItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.word === 'string' &&
    typeof value.contextualMeaning === 'string' &&
    typeof value.savedAt === 'number'
  );
}

export const storageService = {
  getLastLessonId(): string | null {
    try {
      return window.localStorage.getItem(LAST_LESSON_STORAGE_KEY);
    } catch {
      return null;
    }
  },

  saveLastLessonId(lessonId: string): void {
    try {
      window.localStorage.setItem(LAST_LESSON_STORAGE_KEY, lessonId);
    } catch {
      // Ignore storage quota / private browsing errors gracefully on Safari iPadOS/iOS
    }
  },

  getLastPlaybackPosition(): SavedPlaybackPosition | null {
    try {
      const raw = window.localStorage.getItem(LAST_PLAYBACK_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        isRecord(parsed) &&
        typeof parsed.lessonId === 'string' &&
        typeof parsed.currentTime === 'number' &&
        Number.isFinite(parsed.currentTime) &&
        parsed.currentTime >= 0
      ) {
        return {
          lessonId: parsed.lessonId,
          currentTime: parsed.currentTime,
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  saveLastPlaybackPosition(lessonId: string, currentTime: number): void {
    if (!lessonId || !Number.isFinite(currentTime) || currentTime < 0) return;
    try {
      window.localStorage.setItem(LAST_LESSON_STORAGE_KEY, lessonId);
      window.localStorage.setItem(
        LAST_PLAYBACK_STORAGE_KEY,
        JSON.stringify({
          lessonId,
          currentTime: Math.round(currentTime * 100) / 100,
        }),
      );
    } catch {
      // Ignore storage errors gracefully
    }
  },

  getSavedVocab(): SavedVocabItem[] {
    try {
      const raw = window.localStorage.getItem(SAVED_VOCAB_STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isSavedVocabItem);
    } catch {
      return [];
    }
  },

  isVocabSaved(word: string): boolean {
    const normalized = word.trim().toLowerCase();
    return this.getSavedVocab().some((item) => item.word.trim().toLowerCase() === normalized);
  },

  toggleSavedVocab(item: SavedVocabItem): boolean {
    const normalized = item.word.trim().toLowerCase();
    const list = this.getSavedVocab();
    const exists = list.some((entry) => entry.word.trim().toLowerCase() === normalized);

    const nextList = exists
      ? list.filter((entry) => entry.word.trim().toLowerCase() !== normalized)
      : [item, ...list];

    try {
      window.localStorage.setItem(SAVED_VOCAB_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore quota errors
    }

    return !exists;
  },
};
