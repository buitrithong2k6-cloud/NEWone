import { SavedVocabItem } from '../types/dictionary';

const LAST_LESSON_STORAGE_KEY = 'english_studio_last_lesson_id_v1';
const SAVED_VOCAB_STORAGE_KEY = 'saved_vocab';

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
