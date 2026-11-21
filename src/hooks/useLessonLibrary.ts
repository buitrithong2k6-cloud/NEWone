import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteLocalLessonEntry,
  loadAllLessonEntries,
  resolveLessonEntry,
  upsertLocalLessonEntry,
} from '../services/lessonLoader';
import { storageService } from '../services/storageService';
import { LessonListEntry, LoadedLesson } from '../types/lesson';

interface UseLessonLibraryOptions {
  onBeforeSwitch?: () => void;
  onLessonActivated?: (lesson: LoadedLesson) => void;
  onLessonCleared?: () => void;
  onNotify: (message: string) => void;
}

export interface UseLessonLibraryReturn {
  allLessons: LessonListEntry[];
  currentLessonId: string;
  loadedLesson: LoadedLesson | null;
  isLoadingLesson: boolean;
  loadError: string | null;
  reloadLibrary: () => Promise<void>;
  selectLessonById: (lessonId: string) => Promise<void>;
  addOrUpdateLocalLesson: (entry: LessonListEntry) => void;
  deleteCurrentLocalLesson: () => Promise<void>;
}

export function useLessonLibrary({
  onBeforeSwitch,
  onLessonActivated,
  onLessonCleared,
  onNotify,
}: UseLessonLibraryOptions): UseLessonLibraryReturn {
  const [allLessons, setAllLessons] = useState<LessonListEntry[]>([]);
  const [currentLessonId, setCurrentLessonId] = useState<string>('');
  const [loadedLesson, setLoadedLesson] = useState<LoadedLesson | null>(null);
  const [isLoadingLesson, setIsLoadingLesson] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const allLessonsRef = useRef<LessonListEntry[]>([]);
  const callbacksRef = useRef({
    onBeforeSwitch,
    onLessonActivated,
    onLessonCleared,
    onNotify,
  });

  useEffect(() => {
    callbacksRef.current = {
      onBeforeSwitch,
      onLessonActivated,
      onLessonCleared,
      onNotify,
    };
  }, [onBeforeSwitch, onLessonActivated, onLessonCleared, onNotify]);

  useEffect(() => {
    allLessonsRef.current = allLessons;
  }, [allLessons]);

  useEffect(() => {
    return () => {
      for (const entry of allLessonsRef.current) {
        const url = entry.localLoaded?.objectUrlToRevoke;
        if (url) {
          URL.revokeObjectURL(url);
        }
      }
    };
  }, []);

  const activateLesson = useCallback((entryId: string, nextLesson: LoadedLesson) => {
    setCurrentLessonId(entryId);
    setLoadedLesson(nextLesson);
    storageService.saveLastLessonId(entryId);
    callbacksRef.current.onLessonActivated?.(nextLesson);
  }, []);

  const reloadLibrary = useCallback(async () => {
    setIsLoadingLesson(true);
    setLoadError(null);
    try {
      for (const prev of allLessonsRef.current) {
        const oldUrl = prev.localLoaded?.objectUrlToRevoke;
        if (oldUrl) {
          URL.revokeObjectURL(oldUrl);
        }
      }

      const entries = await loadAllLessonEntries();
      setAllLessons(entries);

      if (entries.length === 0) {
        setCurrentLessonId('');
        setLoadedLesson(null);
        callbacksRef.current.onLessonCleared?.();
        return;
      }

      const lastId = storageService.getLastLessonId();
      const targetEntry = entries.find((item) => item.id === lastId) ?? entries[0];
      const resolved = await resolveLessonEntry(targetEntry);
      activateLesson(targetEntry.id, resolved);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể tải danh sách bài học.';
      setLoadError(message);
    } finally {
      setIsLoadingLesson(false);
    }
  }, [activateLesson]);

  useEffect(() => {
    void reloadLibrary();
  }, [reloadLibrary]);

  const selectLessonById = useCallback(
    async (lessonId: string) => {
      if (lessonId === currentLessonId) return;
      const targetEntry = allLessons.find((item) => item.id === lessonId);
      if (!targetEntry) return;

      callbacksRef.current.onBeforeSwitch?.();
      setIsLoadingLesson(true);
      setLoadError(null);
      try {
        const resolved = await resolveLessonEntry(targetEntry);
        activateLesson(targetEntry.id, resolved);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Không thể nạp bài học đã chọn.';
        callbacksRef.current.onNotify(message);
      } finally {
        setIsLoadingLesson(false);
      }
    },
    [allLessons, currentLessonId, activateLesson],
  );

  const addOrUpdateLocalLesson = useCallback(
    (newEntry: LessonListEntry) => {
      if (!newEntry.localLoaded) return;
      callbacksRef.current.onBeforeSwitch?.();
      setAllLessons((prev) => upsertLocalLessonEntry(prev, newEntry));
      activateLesson(newEntry.id, newEntry.localLoaded);
      callbacksRef.current.onNotify(`Đã lưu & mở bài học từ máy: ${newEntry.title}`);
    },
    [activateLesson],
  );

  const deleteCurrentLocalLesson = useCallback(async () => {
    const targetEntry = allLessons.find((item) => item.id === currentLessonId);
    if (!targetEntry || targetEntry.source !== 'local') return;

    callbacksRef.current.onBeforeSwitch?.();
    try {
      await deleteLocalLessonEntry(targetEntry);
      const remaining = allLessons.filter((item) => item.id !== targetEntry.id);
      setAllLessons(remaining);

      if (remaining.length === 0) {
        setCurrentLessonId('');
        setLoadedLesson(null);
        callbacksRef.current.onLessonCleared?.();
        callbacksRef.current.onNotify(`Đã xóa bài học "${targetEntry.title}" khỏi bộ nhớ máy.`);
        return;
      }

      setIsLoadingLesson(true);
      const nextEntry = remaining[0];
      const resolved = await resolveLessonEntry(nextEntry);
      activateLesson(nextEntry.id, resolved);
      callbacksRef.current.onNotify(`Đã xóa bài học "${targetEntry.title}" khỏi bộ nhớ máy.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Không thể xóa bài học từ máy.';
      callbacksRef.current.onNotify(message);
    } finally {
      setIsLoadingLesson(false);
    }
  }, [allLessons, currentLessonId, activateLesson]);

  return {
    allLessons,
    currentLessonId,
    loadedLesson,
    isLoadingLesson,
    loadError,
    reloadLibrary,
    selectLessonById,
    addOrUpdateLocalLesson,
    deleteCurrentLocalLesson,
  };
}
