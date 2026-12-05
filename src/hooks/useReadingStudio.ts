import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createFreeReadingPassage,
  processReadingWithAi,
  ReadingApiError,
  sendReadingChatMessage,
} from '../services/readingService';
import {
  buildReadingFolderSummaries,
  createCustomReadingFolder,
  deleteReadingPassage,
  getAllReadingFolders,
  getCustomReadingFolders,
  getReadingFolderGroupById,
  loadReadingPassages,
  movePassageToFolder as moveReadingPassageToFolderStorage,
  resolveReadingFolderId,
  saveReadingPassage,
  updateReadingAttempt,
} from '../services/readingStorage';
import { SYNC_DATA_MERGED_EVENT } from '../services/syncService';
import type {
  ReadingAttempt,
  ReadingChatMessage,
  ReadingFolder,
  ReadingFolderGroup,
  ReadingGenre,
  ReadingPassage,
  ReadingProcessRequest,
} from '../types/reading';

export type ReadingPracticeMode = 'timed' | 'free';
export type ReadingFolderFilterId = 'all' | 'group:medical' | 'group:general' | (string & {});

export interface UseReadingStudioOptions {
  isActive?: boolean;
  onNotify?: (message: string) => void;
  onMutated?: () => void;
}

function createChatMessageId(prefix: 'u' | 'a'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `rc_${prefix}_${crypto.randomUUID()}`;
  }
  return `rc_${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useReadingStudio(options: UseReadingStudioOptions = {}) {
  const { isActive = true, onNotify, onMutated } = options;

  const [passages, setPassages] = useState<ReadingPassage[]>([]);
  const [activePassageId, setActivePassageId] = useState<string | null>(null);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedFolderId, setSelectedFolderId] = useState<ReadingFolderFilterId>('all');
  const [selectedGenre, setSelectedGenre] = useState<'all' | ReadingGenre>('all');
  const [customFolders, setCustomFolders] = useState<ReadingFolder[]>(() => getCustomReadingFolders());

  const [practiceMode, setPracticeModeState] = useState<ReadingPracticeMode>('timed');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [activeEvidenceQuestionId, setActiveEvidenceQuestionId] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ReadingChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const passagesRef = useRef<ReadingPassage[]>(passages);
  passagesRef.current = passages;

  const activePassageIdRef = useRef<string | null>(activePassageId);
  activePassageIdRef.current = activePassageId;

  const chatMessagesRef = useRef<ReadingChatMessage[]>(chatMessages);
  chatMessagesRef.current = chatMessages;

  const isProcessingRef = useRef<boolean>(false);
  const processAbortRef = useRef<AbortController | null>(null);
  const isChatLoadingRef = useRef<boolean>(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (processAbortRef.current) {
        processAbortRef.current.abort();
        processAbortRef.current = null;
      }
      if (chatAbortRef.current) {
        chatAbortRef.current.abort();
        chatAbortRef.current = null;
      }
    };
  }, []);

  const reload = useCallback(async () => {
    const list = await loadReadingPassages();
    if (!isMountedRef.current) return;
    setPassages(list);
    setCustomFolders(getCustomReadingFolders());
    setIsLoadingList(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingList(true);
    loadReadingPassages()
      .then((list) => {
        if (!cancelled && isMountedRef.current) {
          setPassages(list);
          setCustomFolders(getCustomReadingFolders());
        }
      })
      .finally(() => {
        if (!cancelled && isMountedRef.current) {
          setIsLoadingList(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSyncMerged = () => {
      void reload();
    };
    window.addEventListener(SYNC_DATA_MERGED_EVENT, handleSyncMerged);
    return () => {
      window.removeEventListener(SYNC_DATA_MERGED_EVENT, handleSyncMerged);
    };
  }, [reload]);

  const activePassage = useMemo(
    () => passages.find((p) => p.id === activePassageId) ?? null,
    [passages, activePassageId],
  );

  const allFolders = useMemo(
    () => getAllReadingFolders(customFolders),
    [customFolders],
  );

  const folderSummaries = useMemo(
    () => buildReadingFolderSummaries(passages, customFolders),
    [passages, customFolders],
  );

  const filteredPassages = useMemo(() => {
    return passages.filter((passage) => {
      const resolvedFolderId = resolveReadingFolderId(passage);

      if (selectedFolderId === 'group:medical') {
        if (getReadingFolderGroupById(resolvedFolderId, customFolders) !== 'medical') {
          return false;
        }
      } else if (selectedFolderId === 'group:general') {
        if (getReadingFolderGroupById(resolvedFolderId, customFolders) !== 'general') {
          return false;
        }
      } else if (selectedFolderId !== 'all') {
        if (resolvedFolderId !== selectedFolderId) {
          return false;
        }
      }

      if (selectedGenre !== 'all' && passage.genre !== selectedGenre) {
        return false;
      }

      return true;
    });
  }, [passages, selectedFolderId, selectedGenre, customFolders]);

  const clearChat = useCallback(() => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    isChatLoadingRef.current = false;
    setIsChatLoading(false);
    setChatMessages([]);
    setChatError(null);
  }, []);

  const resetSessionForPassage = useCallback(
    (passage: ReadingPassage | null) => {
      setPracticeModeState(passage && passage.questions.length > 0 ? 'timed' : 'free');
      setElapsedSec(0);
      setSelectedAnswers({});
      setIsSubmitted(false);
      setActiveEvidenceQuestionId(null);
      clearChat();
    },
    [clearChat],
  );

  // Timer counts seconds ONLY when Reading tab is active, a passage is open, mode is 'timed', and not submitted
  useEffect(() => {
    if (!isActive || !activePassage || activePassage.questions.length === 0 || practiceMode !== 'timed' || isSubmitted) {
      return;
    }

    const timerId = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isActive, activePassage?.id, activePassage?.questions.length, practiceMode, isSubmitted]);

  const isLookupLocked = useMemo(
    () =>
      activePassage !== null &&
      activePassage.questions.length > 0 &&
      practiceMode === 'timed' &&
      !isSubmitted,
    [activePassage, practiceMode, isSubmitted],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const openPassage = useCallback(
    (id: string) => {
      const target = passagesRef.current.find((p) => p.id === id) ?? null;
      if (!target) return;
      setError(null);
      setActivePassageId(target.id);
      resetSessionForPassage(target);
    },
    [resetSessionForPassage],
  );

  const closePassage = useCallback(() => {
    setError(null);
    setActivePassageId(null);
    resetSessionForPassage(null);
  }, [resetSessionForPassage]);

  const createCustomFolder = useCallback(
    (name: string, group: ReadingFolderGroup): ReadingFolder | null => {
      try {
        const created = createCustomReadingFolder(name, group);
        setCustomFolders(getCustomReadingFolders());
        onMutated?.();
        onNotify?.(`Đã tạo thư mục "${created.name}".`);
        return created;
      } catch (err) {
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể tạo thư mục bài đọc mới.';
        onNotify?.(message);
        return null;
      }
    },
    [onMutated, onNotify],
  );

  const movePassageToFolder = useCallback(
    async (id: string, folderId: string): Promise<ReadingPassage | null> => {
      const cleanedId = id.trim();
      const cleanedFolderId = folderId.trim();
      if (!cleanedId || !cleanedFolderId) return null;

      const existing = passagesRef.current.find((p) => p.id === cleanedId);
      if (!existing) return null;

      const optimisticUpdated: ReadingPassage = {
        ...existing,
        folderId: cleanedFolderId,
        updatedAt: Date.now(),
      };

      setPassages((prev) => prev.map((p) => (p.id === cleanedId ? optimisticUpdated : p)));

      const persisted = await moveReadingPassageToFolderStorage(cleanedId, cleanedFolderId);
      if (persisted && isMountedRef.current) {
        setPassages((prev) => prev.map((p) => (p.id === persisted.id ? persisted : p)));
      }
      onMutated?.();

      const targetFolder = allFolders.find((f) => f.id === cleanedFolderId);
      onNotify?.(
        targetFolder
          ? `Đã chuyển bài đọc vào "${targetFolder.name}".`
          : 'Đã cập nhật thư mục cho bài đọc.',
      );
      return persisted ?? optimisticUpdated;
    },
    [allFolders, onMutated, onNotify],
  );

  const processAndSavePassage = useCallback(
    async (req: ReadingProcessRequest): Promise<ReadingPassage | null> => {
      if (isProcessingRef.current) return null;

      isProcessingRef.current = true;
      setIsProcessing(true);
      setError(null);

      if (processAbortRef.current) {
        processAbortRef.current.abort();
      }
      const controller = new AbortController();
      processAbortRef.current = controller;

      try {
        const processed = await processReadingWithAi(req, controller.signal);
        const explicitFolderId = req.folderId?.trim();
        const passageWithFolder: ReadingPassage = {
          ...processed,
          folderId: explicitFolderId || resolveReadingFolderId(processed),
        };
        const saved = await saveReadingPassage(passageWithFolder);
        onMutated?.();
        if (!isMountedRef.current) return saved;

        setPassages((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
        setActivePassageId(saved.id);
        resetSessionForPassage(saved);
        onNotify?.('Đã tạo và lưu bài đọc thành công.');
        return saved;
      } catch (err) {
        if (err instanceof ReadingApiError && err.code === 'ABORTED') {
          return null;
        }
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể xử lý bài đọc lúc này. Vui lòng thử lại.';
        if (isMountedRef.current) {
          setError(message);
        }
        onNotify?.(message);
        return null;
      } finally {
        if (processAbortRef.current === controller) {
          processAbortRef.current = null;
        }
        isProcessingRef.current = false;
        if (isMountedRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [onMutated, onNotify, resetSessionForPassage],
  );

  const createAndSaveFreePassage = useCallback(
    async (
      title: string,
      rawText: string,
      topicTag?: string,
      folderId?: string,
      genre?: ReadingGenre,
    ): Promise<ReadingPassage | null> => {
      if (isProcessingRef.current) return null;
      setError(null);

      try {
        const freePassage = createFreeReadingPassage(title, rawText, topicTag, folderId, genre);
        const passageWithFolder: ReadingPassage = {
          ...freePassage,
          folderId: freePassage.folderId || resolveReadingFolderId(freePassage),
        };
        const saved = await saveReadingPassage(passageWithFolder);
        onMutated?.();
        if (!isMountedRef.current) return saved;

        setPassages((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
        setActivePassageId(saved.id);
        resetSessionForPassage(saved);
        onNotify?.('Đã tạo bài đọc tự do (0 tốn quota AI).');
        return saved;
      } catch (err) {
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể tạo bài đọc tự do. Vui lòng kiểm tra lại văn bản.';
        if (isMountedRef.current) {
          setError(message);
        }
        onNotify?.(message);
        return null;
      }
    },
    [onMutated, onNotify, resetSessionForPassage],
  );

  const deletePassage = useCallback(
    async (id: string) => {
      await deleteReadingPassage(id);
      onMutated?.();
      if (!isMountedRef.current) return;

      setPassages((prev) => prev.filter((p) => p.id !== id));
      if (activePassageId === id) {
        closePassage();
      }
      onNotify?.('Đã xóa bài đọc.');
    },
    [activePassageId, closePassage, onMutated, onNotify],
  );

  const setPracticeMode = useCallback(
    (mode: ReadingPracticeMode) => {
      if (activePassage && activePassage.questions.length === 0) {
        setPracticeModeState('free');
        return;
      }
      setPracticeModeState(mode);
    },
    [activePassage],
  );

  const selectAnswer = useCallback(
    (questionId: string, optionIndex: number) => {
      if (!activePassage || isSubmitted) return;
      setSelectedAnswers((prev) => ({
        ...prev,
        [questionId]: optionIndex,
      }));
    },
    [activePassage, isSubmitted],
  );

  const submitAttempt = useCallback(async () => {
    if (!activePassage || activePassage.questions.length === 0 || isSubmitted) return;

    const total = activePassage.questions.length;
    let score = 0;
    for (const q of activePassage.questions) {
      if (selectedAnswers[q.id] === q.correctIndex) {
        score += 1;
      }
    }

    const attempt: ReadingAttempt = {
      answers: { ...selectedAnswers },
      score,
      total,
      durationSec: elapsedSec,
      completedAt: Date.now(),
    };

    setIsSubmitted(true);
    setPassages((prev) =>
      prev.map((p) =>
        p.id === activePassage.id
          ? { ...p, lastAttempt: attempt, updatedAt: attempt.completedAt }
          : p,
      ),
    );

    const persisted = await updateReadingAttempt(activePassage.id, attempt);
    if (persisted && isMountedRef.current) {
      setPassages((prev) => prev.map((p) => (p.id === persisted.id ? persisted : p)));
    }
    onMutated?.();

    onNotify?.(`Đã nộp bài! Kết quả: ${score}/${total} câu đúng.`);
  }, [activePassage, elapsedSec, isSubmitted, onMutated, onNotify, selectedAnswers]);

  const resetAttempt = useCallback(() => {
    setSelectedAnswers({});
    setIsSubmitted(false);
    setElapsedSec(0);
    setActiveEvidenceQuestionId(null);
  }, []);

  const sendChatMessage = useCallback(
    async (text: string): Promise<void> => {
      const trimmed = text.trim();
      if (!activePassage || !trimmed || isChatLoadingRef.current) return;

      const targetPassageId = activePassage.id;
      const historySnapshot = chatMessagesRef.current;
      const userMessage: ReadingChatMessage = {
        id: createChatMessageId('u'),
        role: 'user',
        content: trimmed,
        createdAt: Date.now(),
      };

      if (chatAbortRef.current) {
        chatAbortRef.current.abort();
      }
      const controller = new AbortController();
      chatAbortRef.current = controller;

      isChatLoadingRef.current = true;
      setIsChatLoading(true);
      setChatError(null);
      setChatMessages((prev) => [...prev, userMessage]);

      try {
        const reply = await sendReadingChatMessage(
          {
            passageTitle: activePassage.title,
            paragraphs: activePassage.paragraphs,
            questions: activePassage.questions,
            userAnswers: selectedAnswers,
            isSubmitted,
            history: historySnapshot,
            message: trimmed,
          },
          controller.signal,
        );

        if (!isMountedRef.current || activePassageIdRef.current !== targetPassageId) {
          return;
        }

        const assistantMessage: ReadingChatMessage = {
          id: createChatMessageId('a'),
          role: 'assistant',
          content: reply,
          createdAt: Date.now(),
        };
        setChatMessages((prev) => [...prev, assistantMessage]);
      } catch (err) {
        if (err instanceof ReadingApiError && err.code === 'ABORTED') {
          return;
        }
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể gửi câu hỏi tới AI Reading Coach lúc này.';
        if (isMountedRef.current && activePassageIdRef.current === targetPassageId) {
          setChatError(message);
        }
        onNotify?.(message);
      } finally {
        if (chatAbortRef.current === controller) {
          chatAbortRef.current = null;
        }
        isChatLoadingRef.current = false;
        if (isMountedRef.current) {
          setIsChatLoading(false);
        }
      }
    },
    [activePassage, isSubmitted, onNotify, selectedAnswers],
  );

  return {
    passages,
    filteredPassages,
    activePassageId,
    activePassage,
    isLoadingList,
    isProcessing,
    error,
    clearError,
    selectedFolderId,
    setSelectedFolderId,
    selectedGenre,
    setSelectedGenre,
    customFolders,
    allFolders,
    folderSummaries,
    createCustomFolder,
    movePassageToFolder,
    practiceMode,
    elapsedSec,
    selectedAnswers,
    isSubmitted,
    activeEvidenceQuestionId,
    isLookupLocked,
    chatMessages,
    isChatLoading,
    chatError,
    sendChatMessage,
    clearChat,
    processAndSavePassage,
    createAndSaveFreePassage,
    openPassage,
    closePassage,
    deletePassage,
    setPracticeMode,
    selectAnswer,
    submitAttempt,
    resetAttempt,
    setActiveEvidenceQuestionId,
    reload,
  };
}
