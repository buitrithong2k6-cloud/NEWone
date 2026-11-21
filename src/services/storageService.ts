import { LessonAdjustmentsMap, SegmentAdjustment } from '../types/lesson';

const ADJUSTMENTS_STORAGE_KEY = 'english_studio_segment_adjustments_v1';
const LAST_LESSON_STORAGE_KEY = 'english_studio_last_lesson_id_v1';

type AllAdjustmentsStore = Record<string, LessonAdjustmentsMap>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSegmentAdjustment(value: unknown): value is SegmentAdjustment {
  if (!isRecord(value)) return false;
  return (
    typeof value.startDelta === 'number' &&
    Number.isFinite(value.startDelta) &&
    typeof value.endDelta === 'number' &&
    Number.isFinite(value.endDelta)
  );
}

function readAllAdjustments(): AllAdjustmentsStore {
  try {
    const raw = window.localStorage.getItem(ADJUSTMENTS_STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};

    const store: AllAdjustmentsStore = {};
    for (const [lessonId, lessonMap] of Object.entries(parsed)) {
      if (!isRecord(lessonMap)) continue;
      const validLessonMap: LessonAdjustmentsMap = {};
      for (const [segmentId, adj] of Object.entries(lessonMap)) {
        if (isSegmentAdjustment(adj)) {
          validLessonMap[segmentId] = {
            startDelta: Math.round(adj.startDelta * 100) / 100,
            endDelta: Math.round(adj.endDelta * 100) / 100,
          };
        }
      }
      store[lessonId] = validLessonMap;
    }
    return store;
  } catch {
    return {};
  }
}

function writeAllAdjustments(store: AllAdjustmentsStore): void {
  try {
    window.localStorage.setItem(ADJUSTMENTS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota / private browsing errors gracefully on Safari iPadOS
  }
}

export const storageService = {
  getLessonAdjustments(lessonId: string): LessonAdjustmentsMap {
    const all = readAllAdjustments();
    return all[lessonId] ? { ...all[lessonId] } : {};
  },

  saveSegmentAdjustment(
    lessonId: string,
    segmentId: string,
    adjustment: SegmentAdjustment,
  ): LessonAdjustmentsMap {
    const all = readAllAdjustments();
    const currentLessonMap: LessonAdjustmentsMap = all[lessonId] ? { ...all[lessonId] } : {};

    const normalizedStart = Math.round(adjustment.startDelta * 100) / 100;
    const normalizedEnd = Math.round(adjustment.endDelta * 100) / 100;

    if (normalizedStart === 0 && normalizedEnd === 0) {
      delete currentLessonMap[segmentId];
    } else {
      currentLessonMap[segmentId] = {
        startDelta: normalizedStart,
        endDelta: normalizedEnd,
      };
    }

    all[lessonId] = currentLessonMap;
    writeAllAdjustments(all);
    return currentLessonMap;
  },

  resetSegmentAdjustment(lessonId: string, segmentId: string): LessonAdjustmentsMap {
    return this.saveSegmentAdjustment(lessonId, segmentId, { startDelta: 0, endDelta: 0 });
  },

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
      // Ignore storage errors gracefully
    }
  },
};
