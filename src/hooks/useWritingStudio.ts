import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  WritingCefrLevel,
  WritingHintItem,
  WritingLesson,
  WritingSegmentIndex,
  WritingTutorMessage,
} from '../types/writing';
import {
  deleteWritingLesson,
  getActiveWritingLessonId,
  getAllWritingLessons,
  mergeSegmentMistakes,
  saveActiveWritingLessonId,
  saveWritingLesson,
} from '../services/writingStorage';
import {
  requestAskWritingTutor,
  requestEvaluateWritingSegment,
  requestGenerateWritingLesson,
  WritingApiError,
} from '../services/writingService';
import {
  getStoredTtsRate,
  playUsSentence,
  playUsWord,
  stopWordPronunciation,
  type TtsSpeechRate,
} from '../services/pronunciationService';

const MAX_TUTOR_MESSAGES_PER_SEGMENT = 12;

function countMeaningfulWords(text: string): number {
  return text
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^['-]+|['-]+$/g, ''))
    .filter((token) => token.length > 0).length;
}

interface UseWritingStudioProps {
  onNotify: (msg: string) => void;
  onSaveHintToVocab: (hint: WritingHintItem, contextSentence: string) => void | Promise<void>;
  onMutated?: () => void;
}

export function useWritingStudio({ onNotify, onMutated }: UseWritingStudioProps) {
  const [lessons, setLessons] = useState<WritingLesson[]>([]);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'practice' | 'library'>('practice');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [isAskingTutor, setIsAskingTutor] = useState<boolean>(false);
  const [isDraftSaved, setIsDraftSaved] = useState<boolean>(true);
  const [playingSegmentIndex, setPlayingSegmentIndex] = useState<number | null>(null);

  const lessonsRef = useRef<WritingLesson[]>(lessons);
  lessonsRef.current = lessons;

  const evalAbortRef = useRef<AbortController | null>(null);
  const tutorAbortRef = useRef<AbortController | null>(null);
  const essayAbortRef = useRef<boolean>(false);
  const essayRunSeqRef = useRef<number>(0);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<WritingLesson | null>(null);

  const clearPendingDraftForLesson = useCallback((lessonId: string) => {
    if (pendingDraftRef.current?.id === lessonId) {
      pendingDraftRef.current = null;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setIsDraftSaved(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pendingDraftRef.current) {
        void saveWritingLesson(pendingDraftRef.current);
        pendingDraftRef.current = null;
      }
      if (evalAbortRef.current) {
        evalAbortRef.current.abort();
        evalAbortRef.current = null;
      }
      if (tutorAbortRef.current) {
        tutorAbortRef.current.abort();
        tutorAbortRef.current = null;
      }
      essayAbortRef.current = true;
      stopWordPronunciation();
    };
  }, []);

  useEffect(() => {
    getAllWritingLessons().then((list) => {
      setLessons(list);
      const savedActiveId = getActiveWritingLessonId();
      const inProgress = list.find((l) => l.status === 'in_progress');
      const targetId =
        (savedActiveId && list.some((l) => l.id === savedActiveId) ? savedActiveId : null) ||
        inProgress?.id ||
        list[0]?.id ||
        null;

      setActiveLessonId(targetId);
      if (targetId) {
        const found = list.find((l) => l.id === targetId);
        if (found && found.status === 'completed' && !inProgress) {
          setSubTab('library');
        } else {
          setSubTab('practice');
        }
      } else {
        setSubTab('library');
      }
    });
  }, []);

  const activeLesson = lessons.find((l) => l.id === activeLessonId) || null;

  const reload = useCallback(async () => {
    const list = await getAllWritingLessons();
    setLessons(list);
  }, []);

  const generateLesson = useCallback(
    async (topic: string, level: WritingCefrLevel, signal?: AbortSignal) => {
      if (!topic.trim()) return;
      setIsGenerating(true);
      try {
        const newLesson = await requestGenerateWritingLesson(topic, level, signal);
        await saveWritingLesson(newLesson);
        onMutated?.();
        setLessons((prev) => [newLesson, ...prev.filter((l) => l.id !== newLesson.id)]);
        setActiveLessonId(newLesson.id);
        saveActiveWritingLessonId(newLesson.id);
        setSubTab('practice');
        onNotify('Đã tạo bài luyện viết thành công!');
      } catch (err) {
        if (err instanceof WritingApiError && err.code === 'ABORTED') return;
        onNotify(err instanceof Error ? err.message : 'Không thể tạo bài viết.');
      } finally {
        setIsGenerating(false);
      }
    },
    [onNotify, onMutated],
  );

  const updateDraft = useCallback(
    (segmentIndex: WritingSegmentIndex, text: string) => {
      if (!activeLessonId) return;

      const baseLesson =
        pendingDraftRef.current?.id === activeLessonId
          ? pendingDraftRef.current
          : lessonsRef.current.find((l) => l.id === activeLessonId);
      if (!baseLesson) return;

      setIsDraftSaved(false);

      const segs = [...baseLesson.segments] as [
        WritingLesson['segments'][0],
        WritingLesson['segments'][1],
        WritingLesson['segments'][2],
      ];
      segs[segmentIndex] = { ...segs[segmentIndex], userDraft: text };
      const updatedLesson: WritingLesson = { ...baseLesson, segments: segs, updatedAt: Date.now() };
      pendingDraftRef.current = updatedLesson;

      setLessons((prev) => prev.map((l) => (l.id === activeLessonId ? updatedLesson : l)));

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = window.setTimeout(async () => {
        debounceTimerRef.current = null;
        const toSave = pendingDraftRef.current;
        pendingDraftRef.current = null;
        if (toSave) {
          await saveWritingLesson(toSave);
          onMutated?.();
          setIsDraftSaved(true);
        }
      }, 500);
    },
    [activeLessonId, onMutated],
  );

  const evaluateCurrentSegment = useCallback(async () => {
    if (!activeLesson) return;
    const segIdx = activeLesson.currentSegmentIndex;
    const currentSegment = activeLesson.segments[segIdx];
    if (!currentSegment.userDraft.trim()) {
      onNotify('Vui lòng viết bản nháp trước khi chấm bài.');
      return;
    }

    if (countMeaningfulWords(currentSegment.userDraft) < 4) {
      onNotify('Vui lòng dịch ít nhất 4 từ trước khi bấm chấm điểm.');
      return;
    }

    if (evalAbortRef.current) {
      evalAbortRef.current.abort();
    }
    const controller = new AbortController();
    evalAbortRef.current = controller;

    setIsEvaluating(true);
    try {
      let previousVietnamese: string | undefined;
      let previousEnglish: string | undefined;
      if (segIdx > 0) {
        const prevSeg = activeLesson.segments[segIdx - 1];
        previousVietnamese = prevSeg.vietnamese;
        previousEnglish = prevSeg.lastEvaluation?.naturalVersion || prevSeg.userDraft;
      }

      const targetHints = activeLesson.hints
        .filter((h) => h.segmentIndex === segIdx)
        .map((h) => ({ vi: h.vi, en: h.en }));

      const evalResult = await requestEvaluateWritingSegment(
        {
          segmentIndex: segIdx,
          vietnamese: currentSegment.vietnamese,
          userTranslation: currentSegment.userDraft,
          previousVietnamese,
          previousEnglish,
          level: activeLesson.level,
          targetHints,
        },
        controller.signal,
      );

      const mergedMistakes = mergeSegmentMistakes(currentSegment.mistakeLog, evalResult.mistakes);

      const updatedSegments = [...activeLesson.segments] as [
        WritingLesson['segments'][0],
        WritingLesson['segments'][1],
        WritingLesson['segments'][2],
      ];
      updatedSegments[segIdx] = {
        ...currentSegment,
        lastEvaluation: evalResult,
        mistakeLog: mergedMistakes,
      };

      const updatedLesson: WritingLesson = {
        ...activeLesson,
        segments: updatedSegments,
        updatedAt: Date.now(),
      };

      clearPendingDraftForLesson(updatedLesson.id);
      await saveWritingLesson(updatedLesson);
      onMutated?.();
      setLessons((prev) => prev.map((l) => (l.id === updatedLesson.id ? updatedLesson : l)));
      onNotify(`Đã chấm xong đoạn ${segIdx + 1}! Điểm: ${evalResult.score}/100`);
    } catch (err) {
      if (err instanceof WritingApiError && err.code === 'ABORTED') return;
      onNotify(err instanceof Error ? err.message : 'Không thể chấm bài. Vui lòng thử lại.');
    } finally {
      if (evalAbortRef.current === controller) {
        evalAbortRef.current = null;
        setIsEvaluating(false);
      }
    }
  }, [activeLesson, clearPendingDraftForLesson, onNotify, onMutated]);

  const askTutor = useCallback(
    async (question: string) => {
      if (!activeLesson) return;
      const trimmedQuestion = question.trim();
      if (!trimmedQuestion) return;

      const targetLessonId = activeLesson.id;
      const segIdx = activeLesson.currentSegmentIndex;
      const currentSegment = activeLesson.segments[segIdx];
      const existingMessages = currentSegment.tutorMessages ?? [];

      const historyPayload = existingMessages.slice(-10).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      let previousVietnamese: string | undefined;
      let previousEnglish: string | undefined;
      if (segIdx > 0) {
        const prevSeg = activeLesson.segments[segIdx - 1];
        previousVietnamese = prevSeg.vietnamese;
        previousEnglish = prevSeg.lastEvaluation?.naturalVersion || prevSeg.userDraft;
      }

      const userNow = Date.now();
      const userMessage: WritingTutorMessage = {
        id: `wt_u_${userNow}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        text: trimmedQuestion,
        createdAt: userNow,
      };

      setLessons((prev) =>
        prev.map((l) => {
          if (l.id !== targetLessonId) return l;
          const segs = [...l.segments] as [
            WritingLesson['segments'][0],
            WritingLesson['segments'][1],
            WritingLesson['segments'][2],
          ];
          const targetSeg = segs[segIdx];
          segs[segIdx] = {
            ...targetSeg,
            tutorMessages: [...(targetSeg.tutorMessages ?? []), userMessage].slice(
              -MAX_TUTOR_MESSAGES_PER_SEGMENT,
            ),
          };
          return { ...l, segments: segs };
        }),
      );

      if (tutorAbortRef.current) {
        tutorAbortRef.current.abort();
      }
      const controller = new AbortController();
      tutorAbortRef.current = controller;

      setIsAskingTutor(true);
      try {
        const replyText = await requestAskWritingTutor(
          {
            segmentIndex: segIdx,
            vietnamese: currentSegment.vietnamese,
            userTranslation: currentSegment.userDraft,
            previousVietnamese,
            previousEnglish,
            level: activeLesson.level,
            lastEvaluation: currentSegment.lastEvaluation,
            history: historyPayload,
            question: trimmedQuestion,
          },
          controller.signal,
        );

        const assistantNow = Date.now();
        const assistantMessage: WritingTutorMessage = {
          id: `wt_a_${assistantNow}_${Math.random().toString(36).slice(2, 7)}`,
          role: 'assistant',
          text: replyText,
          createdAt: assistantNow,
        };

        const latestLesson =
          lessonsRef.current.find((l) => l.id === targetLessonId) ?? activeLesson;
        const latestSegments = [...latestLesson.segments] as [
          WritingLesson['segments'][0],
          WritingLesson['segments'][1],
          WritingLesson['segments'][2],
        ];
        const latestSeg = latestSegments[segIdx];
        const latestMessages = latestSeg.tutorMessages ?? [];
        const hasUserMsg = latestMessages.some((m) => m.id === userMessage.id);
        const mergedMessages = (
          hasUserMsg
            ? [...latestMessages, assistantMessage]
            : [...latestMessages, userMessage, assistantMessage]
        ).slice(-MAX_TUTOR_MESSAGES_PER_SEGMENT);

        latestSegments[segIdx] = {
          ...latestSeg,
          tutorMessages: mergedMessages,
        };

        const updatedLesson: WritingLesson = {
          ...latestLesson,
          segments: latestSegments,
          updatedAt: assistantNow,
        };

        await saveWritingLesson(updatedLesson);
        onMutated?.();
        setLessons((prev) => prev.map((l) => (l.id === targetLessonId ? updatedLesson : l)));
      } catch (err) {
        if (err instanceof WritingApiError && err.code === 'ABORTED') return;
        onNotify(err instanceof Error ? err.message : 'Không thể kết nối AI Tutor. Vui lòng thử lại.');
      } finally {
        if (tutorAbortRef.current === controller) {
          tutorAbortRef.current = null;
          setIsAskingTutor(false);
        }
      }
    },
    [activeLesson, onNotify, onMutated],
  );

  const goToNextSegment = useCallback(async () => {
    if (!activeLesson) return;
    const segIdx = activeLesson.currentSegmentIndex;
    const currentSeg = activeLesson.segments[segIdx];
    if (!currentSeg.lastEvaluation) {
      onNotify('Vui lòng chấm bài đoạn này trước khi chuyển sang đoạn tiếp theo.');
      return;
    }

    if (segIdx < 2) {
      const nextIdx = (segIdx + 1) as WritingSegmentIndex;
      const updated: WritingLesson = {
        ...activeLesson,
        currentSegmentIndex: nextIdx,
        updatedAt: Date.now(),
      };
      await saveWritingLesson(updated);
      onMutated?.();
      setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    } else {
      const scores = activeLesson.segments.map((s) => s.lastEvaluation?.score ?? 0);
      const overallScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const updated: WritingLesson = {
        ...activeLesson,
        status: 'completed',
        overallScore,
        updatedAt: Date.now(),
      };
      await saveWritingLesson(updated);
      onMutated?.();
      setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      onNotify(`Chúc mừng! Bạn đã hoàn thành bài viết với điểm trung bình ${overallScore}/100.`);
      setSubTab('library');
    }
  }, [activeLesson, onNotify, onMutated]);

  const retryCurrentSegment = useCallback(async () => {
    if (!activeLesson) return;
    const segIdx = activeLesson.currentSegmentIndex;
    const currentSeg = activeLesson.segments[segIdx];
    const updatedSegments = [...activeLesson.segments] as [
      WritingLesson['segments'][0],
      WritingLesson['segments'][1],
      WritingLesson['segments'][2],
    ];
    updatedSegments[segIdx] = {
      ...currentSeg,
      lastEvaluation: undefined,
    };
    const updated: WritingLesson = {
      ...activeLesson,
      segments: updatedSegments,
      updatedAt: Date.now(),
    };
      clearPendingDraftForLesson(updated.id);
      await saveWritingLesson(updated);
      onMutated?.();
      setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      onNotify('Đã thiết lập lại đoạn để bạn chỉnh sửa và chấm lại.');
  }, [activeLesson, clearPendingDraftForLesson, onNotify, onMutated]);

  const restartLesson = useCallback(
    async (lessonId?: string) => {
      const targetId = lessonId || activeLessonId;
      if (!targetId) return;
      const lesson = lessons.find((l) => l.id === targetId);
      if (!lesson) return;

      const resetSegments: [
        WritingLesson['segments'][0],
        WritingLesson['segments'][1],
        WritingLesson['segments'][2],
      ] = [
        { ...lesson.segments[0], userDraft: '', lastEvaluation: undefined },
        { ...lesson.segments[1], userDraft: '', lastEvaluation: undefined },
        { ...lesson.segments[2], userDraft: '', lastEvaluation: undefined },
      ];

      const updated: WritingLesson = {
        ...lesson,
        status: 'in_progress',
        currentSegmentIndex: 0,
        segments: resetSegments,
        overallScore: null,
        updatedAt: Date.now(),
      };

      clearPendingDraftForLesson(updated.id);
      await saveWritingLesson(updated);
      onMutated?.();
      setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      setActiveLessonId(updated.id);
      saveActiveWritingLessonId(updated.id);
      setSubTab('practice');
      onNotify('Đã làm lại bài viết từ đầu.');
    },
    [activeLessonId, lessons, clearPendingDraftForLesson, onNotify, onMutated],
  );

  const deleteLesson = useCallback(
    async (lessonId: string) => {
      clearPendingDraftForLesson(lessonId);
      await deleteWritingLesson(lessonId);
      onMutated?.();
      const remaining = lessons.filter((l) => l.id !== lessonId);
      setLessons(remaining);
      if (activeLessonId === lessonId) {
        const nextId = remaining[0]?.id || null;
        setActiveLessonId(nextId);
        saveActiveWritingLessonId(nextId);
        if (!nextId) setSubTab('library');
      }
      onNotify('Đã xóa bài viết.');
    },
    [activeLessonId, lessons, clearPendingDraftForLesson, onNotify, onMutated],
  );

  const selectLesson = useCallback((lessonId: string) => {
    setActiveLessonId(lessonId);
    saveActiveWritingLessonId(lessonId);
    setSubTab('practice');
  }, []);

  const incrementReadAloud = useCallback(async () => {
    if (!activeLesson) return;
    const updated: WritingLesson = {
      ...activeLesson,
      readAloudCount: (activeLesson.readAloudCount || 0) + 1,
      updatedAt: Date.now(),
    };
    await saveWritingLesson(updated);
    onMutated?.();
    setLessons((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  }, [activeLesson, onMutated]);

  const stopAudio = useCallback(() => {
    essayRunSeqRef.current += 1;
    essayAbortRef.current = true;
    setPlayingSegmentIndex(null);
    stopWordPronunciation();
  }, []);

  const playHintAudio = useCallback((term: string) => {
    void playUsWord(term);
  }, []);

  const playSegmentModel = useCallback(
    (text: string, rate?: TtsSpeechRate, playbackKey?: string) => {
      void playUsSentence(text, rate, playbackKey);
    },
    [],
  );

  const playFullEssay = useCallback(
    async (rate?: TtsSpeechRate) => {
      if (!activeLesson) return;
      const targetRate = rate ?? getStoredTtsRate();
      const runSeq = ++essayRunSeqRef.current;
      essayAbortRef.current = false;
      for (let i = 0; i < 3; i++) {
        if (essayAbortRef.current || essayRunSeqRef.current !== runSeq) break;
        const seg = activeLesson.segments[i];
        const textToPlay = seg.lastEvaluation?.naturalVersion || seg.userDraft || seg.vietnamese;
        if (!textToPlay) continue;

        setPlayingSegmentIndex(i);
        await playUsSentence(textToPlay, targetRate);
        if (essayAbortRef.current || essayRunSeqRef.current !== runSeq) break;
        await new Promise((r) => window.setTimeout(r, 400));
      }
      if (!essayAbortRef.current && essayRunSeqRef.current === runSeq) {
        setPlayingSegmentIndex(null);
      }
    },
    [activeLesson],
  );

  return {
    lessons,
    activeLesson,
    activeLessonId,
    subTab,
    setSubTab,
    isGenerating,
    isEvaluating,
    isAskingTutor,
    isDraftSaved,
    playingSegmentIndex,
    generateLesson,
    updateDraft,
    evaluateCurrentSegment,
    askTutor,
    goToNextSegment,
    retryCurrentSegment,
    restartLesson,
    deleteLesson,
    selectLesson,
    incrementReadAloud,
    reload,
    playHintAudio,
    playSegmentModel,
    playFullEssay,
    stopAudio,
  };
}
