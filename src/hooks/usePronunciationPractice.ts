import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioRecorderController,
  AudioRecorderError,
  MAX_RECORDING_SECONDS,
  type RecordedAudioOutput,
} from '../services/audioRecorderService';
import {
  evaluatePronunciation,
  getLessonPracticeRecords,
  savePracticeEvaluation,
} from '../services/pronunciationEvalService';
import { stopWordPronunciation } from '../services/pronunciationService';
import type { Segment } from '../types/lesson';
import {
  PronunciationEvalError,
  type PronunciationErrorCode,
  type RecordedTake,
  type SentencePracticeMap,
  type SpeakingStudioPhase,
} from '../types/pronunciation';

export interface PronunciationErrorState {
  code: PronunciationErrorCode;
  message: string;
}

export interface PronunciationPracticeController {
  phase: SpeakingStudioPhase;
  remainingSeconds: number;
  liveLevel: number;
  recordedTake: RecordedTake | null;
  localError: string | null;
  evalError: PronunciationErrorState | null;
  practiceMap: SentencePracticeMap;
  completedCount: number;
  averageAccuracy: number | null;
  startRecording: () => Promise<void>;
  stopAndEvaluate: () => Promise<void>;
  stopForReview: () => Promise<void>;
  cancelRecording: () => void;
  submitEvaluation: () => Promise<void>;
  discardTake: () => void;
  abortAndCleanup: () => void;
  reload: () => Promise<void>;
}

interface UsePronunciationPracticeOptions {
  lessonId: string | null;
  segments: Segment[];
  activeSegment: Segment | null;
  isActive: boolean;
  onBeforeRecord: () => void;
  onNotify: (message: string) => void;
  onMutated?: () => void;
}

export function usePronunciationPractice({
  lessonId,
  segments,
  activeSegment,
  isActive,
  onBeforeRecord,
  onNotify,
  onMutated,
}: UsePronunciationPracticeOptions): PronunciationPracticeController {
  const [phase, setPhase] = useState<SpeakingStudioPhase>('idle');
  const [remainingSeconds, setRemainingSeconds] = useState<number>(MAX_RECORDING_SECONDS);
  const [liveLevel, setLiveLevel] = useState<number>(0);
  const [recordedTake, setRecordedTake] = useState<RecordedTake | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [evalError, setEvalError] = useState<PronunciationErrorState | null>(null);
  const [practiceMap, setPracticeMap] = useState<SentencePracticeMap>({});

  const recorderRef = useRef<AudioRecorderController | null>(null);
  const evalAbortRef = useRef<AbortController | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const practiceMapRef = useRef<SentencePracticeMap>(practiceMap);
  practiceMapRef.current = practiceMap;
  const activeContextRef = useRef<{ lessonId: string | null; segmentId: string | null }>({
    lessonId,
    segmentId: activeSegment?.id ?? null,
  });

  activeContextRef.current = {
    lessonId,
    segmentId: activeSegment?.id ?? null,
  };

  const revokeRecordedUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  const clearRecordedTake = useCallback(() => {
    revokeRecordedUrl();
    setRecordedTake(null);
  }, [revokeRecordedUrl]);

  const abortInFlightEvaluation = useCallback(() => {
    if (evalAbortRef.current) {
      evalAbortRef.current.abort();
      evalAbortRef.current = null;
    }
  }, []);

  const abortAndCleanup = useCallback(() => {
    abortInFlightEvaluation();
    if (recorderRef.current) {
      recorderRef.current.cancel();
    }
    revokeRecordedUrl();
    setRecordedTake(null);
    setLiveLevel(0);
    setRemainingSeconds(MAX_RECORDING_SECONDS);
    setLocalError(null);
    setEvalError(null);
    setPhase('idle');
  }, [abortInFlightEvaluation, revokeRecordedUrl]);

  const reload = useCallback(async () => {
    if (!lessonId) {
      setPracticeMap({});
      return;
    }
    const loaded = await getLessonPracticeRecords(lessonId);
    if (activeContextRef.current.lessonId === lessonId) {
      setPracticeMap(loaded);
    }
  }, [lessonId]);

  // Hydrate persisted practice records from IndexedDB when switching lessons
  useEffect(() => {
    let cancelled = false;
    if (!lessonId) {
      setPracticeMap({});
      return;
    }

    void getLessonPracticeRecords(lessonId).then((loaded) => {
      if (!cancelled) {
        setPracticeMap(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  // Auto-abort evaluation, stop mic, and revoke RAM ObjectURL on segment/lesson/tab change
  const activeSegmentId = activeSegment?.id ?? null;
  useEffect(() => {
    abortAndCleanup();
  }, [lessonId, activeSegmentId, isActive, abortAndCleanup]);

  // Cleanup hardware & ObjectURL on unmount
  useEffect(() => {
    return () => {
      if (evalAbortRef.current) {
        evalAbortRef.current.abort();
        evalAbortRef.current = null;
      }
      if (recorderRef.current) {
        recorderRef.current.dispose();
        recorderRef.current = null;
      }
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

  const createRamTake = useCallback(
    (output: RecordedAudioOutput): RecordedTake => {
      revokeRecordedUrl();
      const objectUrl = URL.createObjectURL(output.blob);
      activeObjectUrlRef.current = objectUrl;
      const take: RecordedTake = {
        blob: output.blob,
        mimeType: output.mimeType,
        durationMs: output.durationMs,
        peakRms: output.peakRms,
        objectUrl,
      };
      setRecordedTake(take);
      setLiveLevel(0);
      setLocalError(null);
      setEvalError(null);
      return take;
    },
    [revokeRecordedUrl],
  );

  const runEvaluationForTake = useCallback(
    async (take: RecordedTake) => {
      if (!lessonId || !activeSegment) return;

      abortInFlightEvaluation();
      const controller = new AbortController();
      evalAbortRef.current = controller;

      const targetLessonId = lessonId;
      const targetSegmentId = activeSegment.id;

      setEvalError(null);
      setLocalError(null);
      setPhase('evaluating');

      try {
        const result = await evaluatePronunciation({
          audioBlob: take.blob,
          mimeType: take.mimeType,
          targetText: activeSegment.text,
          signal: controller.signal,
        });

        // Guard against stale response if user navigated right before resolution
        if (
          controller.signal.aborted ||
          activeContextRef.current.lessonId !== targetLessonId ||
          activeContextRef.current.segmentId !== targetSegmentId
        ) {
          return;
        }

        const scoreVal = result.accuracyPercent ?? 0;
        const isInsufficient = result.isInsufficientAudio === true || scoreVal === 0;
        const existingRecord = practiceMapRef.current[String(targetSegmentId)];
        const existingBestScore = existingRecord?.bestScore ?? 0;

        let savedRecord;
        if (isInsufficient) {
          savedRecord = {
            key: existingRecord?.key ?? `${targetLessonId}_${targetSegmentId}`,
            lessonId: targetLessonId,
            sentenceId: targetSegmentId,
            bestScore: existingBestScore,
            completed: existingRecord?.completed ?? false,
            lastResult: result,
            updatedAt: Date.now(),
          };
        } else {
          savedRecord = await savePracticeEvaluation(targetLessonId, targetSegmentId, result);
          onMutated?.();
        }

        if (activeContextRef.current.lessonId === targetLessonId) {
          setPracticeMap((prev) => ({
            ...prev,
            [String(targetSegmentId)]: savedRecord,
          }));
        }

        // Keep `recordedTake` in RAM so the Result card offers inline "Nghe lại giọng mình"
        setPhase('idle');
        if (!result.isSpeechValid) {
          onNotify('AI chưa nhận diện rõ câu tiếng Anh. Hãy thử thu lại gần micro.');
        } else if (savedRecord.completed) {
          onNotify(`Đạt ${result.accuracyPercent}%! Câu này đã hoàn thành.`);
        }
      } catch (err) {
        if (
          (err instanceof PronunciationEvalError && err.code === 'ABORTED') ||
          controller.signal.aborted ||
          activeContextRef.current.lessonId !== targetLessonId ||
          activeContextRef.current.segmentId !== targetSegmentId
        ) {
          return;
        }

        const errorState: PronunciationErrorState =
          err instanceof PronunciationEvalError
            ? { code: err.code, message: err.message }
            : {
                code: 'NETWORK_ERROR',
                message: 'Không thể chấm phát âm lúc này. Bản thu vẫn được giữ — hãy bấm Thử lại.',
              };

        // Return to 'review' state so user keeps their recorded audio in RAM and can retry immediately!
        setEvalError(errorState);
        setPhase('review');
      } finally {
        if (evalAbortRef.current === controller) {
          evalAbortRef.current = null;
        }
      }
    },
    [lessonId, activeSegment, abortInFlightEvaluation, onNotify, onMutated],
  );

  const startRecording = useCallback(async () => {
    if (!activeSegment) return;

    const targetLessonId = lessonId;
    const targetSegmentId = activeSegment.id;

    abortInFlightEvaluation();
    onBeforeRecord();
    stopWordPronunciation();
    clearRecordedTake();
    setLocalError(null);
    setEvalError(null);
    setRemainingSeconds(MAX_RECORDING_SECONDS);
    setLiveLevel(0);

    if (!recorderRef.current) {
      recorderRef.current = new AudioRecorderController();
    }

    try {
      await recorderRef.current.start({
        onRemainingSeconds: (sec) => setRemainingSeconds(sec),
        onLevel: (level) => setLiveLevel(level),
        onAutoStop: (output) => {
          if (
            activeContextRef.current.lessonId !== targetLessonId ||
            activeContextRef.current.segmentId !== targetSegmentId
          ) {
            return;
          }
          createRamTake(output);
          setPhase('review');
          onNotify('Đã đạt giới hạn 30 giây. Bạn có thể nghe thử hoặc bấm Chấm điểm AI.');
        },
        onAutoStopError: (err) => {
          if (
            activeContextRef.current.lessonId !== targetLessonId ||
            activeContextRef.current.segmentId !== targetSegmentId
          ) {
            return;
          }
          setLiveLevel(0);
          setRemainingSeconds(MAX_RECORDING_SECONDS);
          setLocalError(err.message);
          setPhase('idle');
        },
      });

      if (
        activeContextRef.current.lessonId !== targetLessonId ||
        activeContextRef.current.segmentId !== targetSegmentId
      ) {
        recorderRef.current.cancel();
        return;
      }
      setPhase('recording');
    } catch (err) {
      if (
        activeContextRef.current.lessonId !== targetLessonId ||
        activeContextRef.current.segmentId !== targetSegmentId
      ) {
        return;
      }
      const message =
        err instanceof AudioRecorderError
          ? err.message
          : 'Không thể khởi động micro lúc này. Vui lòng thử lại.';
      setLocalError(message);
      setPhase('idle');
    }
  }, [
    lessonId,
    activeSegment,
    abortInFlightEvaluation,
    onBeforeRecord,
    clearRecordedTake,
    createRamTake,
    onNotify,
  ]);

  const stopForReview = useCallback(async () => {
    const controller = recorderRef.current;
    if (!controller) {
      setPhase('idle');
      return;
    }

    const targetLessonId = lessonId;
    const targetSegmentId = activeSegment?.id ?? null;

    try {
      const output = await controller.stop();
      if (
        activeContextRef.current.lessonId !== targetLessonId ||
        activeContextRef.current.segmentId !== targetSegmentId
      ) {
        return;
      }
      createRamTake(output);
      setPhase('review');
    } catch (err) {
      if (
        activeContextRef.current.lessonId !== targetLessonId ||
        activeContextRef.current.segmentId !== targetSegmentId
      ) {
        return;
      }
      setLiveLevel(0);
      setRemainingSeconds(MAX_RECORDING_SECONDS);
      const message =
        err instanceof AudioRecorderError
          ? err.message
          : 'Không thể lưu bản thu âm. Vui lòng thử lại.';
      setLocalError(message);
      setPhase('idle');
    }
  }, [lessonId, activeSegment, createRamTake]);

  const stopAndEvaluate = useCallback(async () => {
    const controller = recorderRef.current;
    if (!controller) {
      setPhase('idle');
      return;
    }

    const targetLessonId = lessonId;
    const targetSegmentId = activeSegment?.id ?? null;

    try {
      const output = await controller.stop();
      if (
        activeContextRef.current.lessonId !== targetLessonId ||
        activeContextRef.current.segmentId !== targetSegmentId
      ) {
        return;
      }
      const take = createRamTake(output);
      await runEvaluationForTake(take);
    } catch (err) {
      if (
        activeContextRef.current.lessonId !== targetLessonId ||
        activeContextRef.current.segmentId !== targetSegmentId
      ) {
        return;
      }
      setLiveLevel(0);
      setRemainingSeconds(MAX_RECORDING_SECONDS);
      const message =
        err instanceof AudioRecorderError
          ? err.message
          : 'Không thể lưu bản thu âm. Vui lòng thử lại.';
      setLocalError(message);
      setPhase('idle');
    }
  }, [lessonId, activeSegment, createRamTake, runEvaluationForTake]);

  const cancelRecording = useCallback(() => {
    if (recorderRef.current) {
      recorderRef.current.cancel();
    }
    setLiveLevel(0);
    setRemainingSeconds(MAX_RECORDING_SECONDS);
    setLocalError(null);
    setPhase('idle');
  }, []);

  const discardTake = useCallback(() => {
    abortInFlightEvaluation();
    clearRecordedTake();
    setEvalError(null);
    setLocalError(null);
    setPhase('idle');
  }, [abortInFlightEvaluation, clearRecordedTake]);

  const submitEvaluation = useCallback(async () => {
    if (!recordedTake) return;
    await runEvaluationForTake(recordedTake);
  }, [recordedTake, runEvaluationForTake]);

  const { completedCount, averageAccuracy } = useMemo(() => {
    let completed = 0;
    let scoredSum = 0;
    let scoredCount = 0;

    for (const seg of segments) {
      const record = practiceMap[String(seg.id)];
      if (!record) continue;
      if (record.completed) {
        completed += 1;
      }
      if (record.bestScore > 0 || record.lastResult.isSpeechValid) {
        scoredSum += record.bestScore;
        scoredCount += 1;
      }
    }

    return {
      completedCount: completed,
      averageAccuracy: scoredCount > 0 ? Math.round(scoredSum / scoredCount) : null,
    };
  }, [segments, practiceMap]);

  return {
    phase,
    remainingSeconds,
    liveLevel,
    recordedTake,
    localError,
    evalError,
    practiceMap,
    completedCount,
    averageAccuracy,
    startRecording,
    stopAndEvaluate,
    stopForReview,
    cancelRecording,
    submitEvaluation,
    discardTake,
    abortAndCleanup,
    reload,
  };
}
