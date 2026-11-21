const LAST_LESSON_STORAGE_KEY = 'english_studio_last_lesson_id_v1';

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
};
