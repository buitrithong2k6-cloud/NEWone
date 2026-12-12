import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Languages,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Star,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  GrammarAiTaskState,
  GrammarFilterMode,
  GrammarFollowUpTurn,
  GrammarTopicStats,
} from '../../hooks/useGrammarStudio';
import {
  extractBlankIndices,
  gradeGrammarQuestion,
} from '../../modules/grammar/gradingEngine';
import {
  askGrammarFollowUp,
  GrammarServiceError,
} from '../../modules/grammar/grammarService';
import {
  buildGrammarAttemptId,
  type GrammarAttempt,
  type GrammarBlankItem,
  type GrammarQuestion,
  type GrammarTopicPack,
  type GrammarUserAnswer,
} from '../../modules/grammar/grammarTypes';
import { buildGrammarSpeechText } from '../../modules/grammar/grammarSpeech';
import {
  cycleTtsRate,
  getAudioPlaybackState,
  getStoredTtsRate,
  playUsSentence,
  setStoredTtsRate,
  stopWordPronunciation,
  subscribeAudioPlayback,
  type AudioPlaybackPhase,
  type TtsSpeechRate,
} from '../../services/pronunciationService';
import { FormattedGrammarAiText } from './FormattedGrammarAiText';

export interface GrammarPracticeViewProps {
  topic: GrammarTopicPack;
  topicAttempts: Record<string, GrammarAttempt>;
  topicStats: GrammarTopicStats;
  filterMode: GrammarFilterMode;
  onChangeFilterMode: (mode: GrammarFilterMode) => void;
  filteredQuestions: GrammarQuestion[];
  currentQuestionIndex: number;
  currentQuestion: GrammarQuestion | null;
  onSelectQuestionIndex: (index: number) => void;
  draftAnswers: Record<string, GrammarUserAnswer>;
  onSetDraftAnswer: (questionId: string, answer: GrammarUserAnswer) => void;
  onSubmitAnswer: (question: GrammarQuestion, answer: GrammarUserAnswer) => Promise<unknown>;
  onToggleBookmark: (topicId: string, questionId: string) => Promise<unknown>;
  onResetWrongAttempts: (topicId: string) => Promise<void>;
  onResetAllAttempts: (topicId: string) => Promise<void>;
  translationsByKey: Record<string, GrammarAiTaskState>;
  diagnosesByKey: Record<string, GrammarAiTaskState>;
  summaryState?: GrammarAiTaskState;
  showSummary?: boolean;
  onSetShowSummary?: (open: boolean) => void;
  followUpByQuestionId?: Record<string, GrammarFollowUpTurn[]>;
  followUpLoading?: boolean;
  followUpError?: string | null;
  onSendFollowUpQuestion?: (
    question: GrammarQuestion,
    attempt: GrammarAttempt,
    message: string,
  ) => Promise<string | null>;
  onRequestTranslation: (question: GrammarQuestion) => Promise<string | null>;
  onRetryTranslation: (question: GrammarQuestion) => Promise<string | null>;
  onRequestDiagnosis: (
    question: GrammarQuestion,
    attempt: GrammarAttempt,
  ) => Promise<string | null>;
  onRetryDiagnosis: (
    question: GrammarQuestion,
    attempt: GrammarAttempt,
  ) => Promise<string | null>;
  onRequestTopicSummary: (topicPack: GrammarTopicPack) => Promise<string | null>;
  onRetryTopicSummary: (topicPack: GrammarTopicPack) => Promise<string | null>;
  onBackToLibrary: () => void;
}

const BLANK_SPLIT_RE = /(\{\{\d+\}\})/g;
const BLANK_TOKEN_RE = /^\{\{(\d+)\}\}$/;

function getQuestionTypeLabel(question: GrammarQuestion, blankCount: number): string {
  switch (question.type) {
    case 'mcq':
      return 'Trắc nghiệm';
    case 'fill_blank':
      return blankCount > 1 ? 'Điền khuyết nhiều ô trống' : 'Điền khuyết';
    case 'rewrite':
      return 'Viết lại câu';
    default:
      return 'Ngữ pháp';
  }
}

function formatTtsRateLabel(rate: TtsSpeechRate): string {
  return rate === 1 ? '1.0x' : `${rate}x`;
}

/**
 * Matches the exact blank ordering used by `gradeGrammarQuestion()` in `gradingEngine.ts`
 * so multi-blank inputs map 1-to-1 to their grading indices.
 */
function resolveOrderedBlanks(question: GrammarQuestion): GrammarBlankItem[] {
  const promptIndices = extractBlankIndices(question.prompt);

  if (Array.isArray(question.blanks) && question.blanks.length > 0) {
    const byIndex = new Map<number, GrammarBlankItem>();
    for (const item of question.blanks) {
      if (item && Number.isInteger(item.index) && item.index > 0) {
        byIndex.set(item.index, item);
      }
    }

    if (promptIndices.length > 0) {
      const ordered: GrammarBlankItem[] = [];
      for (const idx of promptIndices) {
        const found = byIndex.get(idx);
        if (found) {
          ordered.push(found);
          byIndex.delete(idx);
        }
      }
      const remaining = Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
      return [...ordered, ...remaining];
    }

    return Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
  }

  const fallbackAccepted = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];
  return [{ index: promptIndices[0] ?? 1, acceptedAnswers: fallbackAccepted }];
}

function getFillBlankValues(
  rawAnswer: GrammarUserAnswer | undefined,
  blankCount: number,
): string[] {
  const result = new Array<string>(blankCount).fill('');
  if (Array.isArray(rawAnswer)) {
    for (let i = 0; i < blankCount; i++) {
      result[i] = typeof rawAnswer[i] === 'string' ? rawAnswer[i] : '';
    }
    return result;
  }
  if (typeof rawAnswer === 'string' && blankCount > 0) {
    result[0] = rawAnswer;
  }
  return result;
}

function formatCorrectAnswerForApi(question: GrammarQuestion): string {
  if (question.type === 'mcq') {
    const options = Array.isArray(question.options) ? question.options : [];
    const idx =
      typeof question.correctOptionIndex === 'number' ? question.correctOptionIndex : -1;
    if (idx >= 0 && idx < options.length) {
      return `${String.fromCharCode(65 + idx)}. ${options[idx]}`;
    }
    return '';
  }

  if (question.type === 'fill_blank') {
    const blanks = resolveOrderedBlanks(question);
    if (blanks.length === 1) {
      return blanks[0].acceptedAnswers.slice(0, 2).join(' / ');
    }
    return blanks
      .map((blank) => `(${blank.index}) ${blank.acceptedAnswers[0] ?? ''}`)
      .join(' | ');
  }

  const accepted = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];
  return accepted.slice(0, 2).join(' / ');
}

function formatUserAnswerForApi(
  question: GrammarQuestion,
  userAnswer: GrammarUserAnswer,
): string {
  if (userAnswer === null || userAnswer === undefined) {
    return '(Chưa trả lời)';
  }

  if (question.type === 'mcq') {
    const options = Array.isArray(question.options) ? question.options : [];
    const idx =
      typeof userAnswer === 'number'
        ? userAnswer
        : typeof userAnswer === 'string' && /^\d+$/.test(userAnswer.trim())
          ? Number(userAnswer.trim())
          : -1;
    if (idx >= 0 && idx < options.length) {
      return `${String.fromCharCode(65 + idx)}. ${options[idx]}`;
    }
    return String(userAnswer);
  }

  if (question.type === 'fill_blank') {
    const blanks = resolveOrderedBlanks(question);
    if (Array.isArray(userAnswer)) {
      if (blanks.length === 1) {
        return (userAnswer[0] ?? '').trim() || '(Trống)';
      }
      return blanks
        .map((blank, idx) => `(${blank.index}) ${(userAnswer[idx] ?? '').trim() || '(Trống)'}`)
        .join(' | ');
    }
    return String(userAnswer).trim() || '(Trống)';
  }

  if (Array.isArray(userAnswer)) {
    return userAnswer.join(' ').trim() || '(Trống)';
  }

  return String(userAnswer).trim() || '(Trống)';
}

function formatInlineExpectedAnswer(
  question: GrammarQuestion,
  orderedBlanks: GrammarBlankItem[],
): string {
  if (question.type === 'fill_blank') {
    return orderedBlanks
      .map((blank) => `(${blank.index}) ${blank.acceptedAnswers.join(' / ')}`)
      .join(' · ');
  }
  if (question.type === 'rewrite' && Array.isArray(question.acceptedAnswers)) {
    return question.acceptedAnswers.join(' / ');
  }
  return '';
}

export function GrammarPracticeView({
  topic,
  topicAttempts,
  topicStats,
  filterMode,
  onChangeFilterMode,
  filteredQuestions,
  currentQuestionIndex,
  currentQuestion,
  onSelectQuestionIndex,
  draftAnswers,
  onSetDraftAnswer,
  onSubmitAnswer,
  onToggleBookmark,
  onResetWrongAttempts,
  onResetAllAttempts,
  translationsByKey,
  diagnosesByKey,
  summaryState,
  showSummary,
  onSetShowSummary,
  followUpByQuestionId,
  followUpLoading,
  followUpError,
  onSendFollowUpQuestion,
  onRequestTranslation,
  onRetryTranslation,
  onRequestDiagnosis,
  onRetryDiagnosis,
  onRequestTopicSummary,
  onRetryTopicSummary,
  onBackToLibrary,
}: GrammarPracticeViewProps) {
  const [isGridOpen, setIsGridOpen] = useState<boolean>(false);
  const [confirmResetAction, setConfirmResetAction] = useState<'wrong' | 'all' | null>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [isTranslationOpen, setIsTranslationOpen] = useState<boolean>(false);
  const [localSummaryOpen, setLocalSummaryOpen] = useState<boolean>(false);

  // Follow-up input + local fallback state (when parent does not pass followUp props)
  const [followUpInput, setFollowUpInput] = useState<string>('');
  const [lastFollowUpMessage, setLastFollowUpMessage] = useState<string>('');
  const [localFollowUpByQuestionId, setLocalFollowUpByQuestionId] = useState<
    Record<string, GrammarFollowUpTurn[]>
  >({});
  const [localFollowUpLoading, setLocalFollowUpLoading] = useState<boolean>(false);
  const [localFollowUpError, setLocalFollowUpError] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const followUpAbortRef = useRef<AbortController | null>(null);
  const localFollowUpRef = useRef<Record<string, GrammarFollowUpTurn[]>>(localFollowUpByQuestionId);
  localFollowUpRef.current = localFollowUpByQuestionId;
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('es:tour-screen-enter', { detail: 'grammar-practice' }));
  }, []);

  const isSummaryOpen = showSummary !== undefined ? showSummary : localSummaryOpen;
  const setSummaryOpen = useCallback(
    (next: boolean) => {
      setLocalSummaryOpen(next);
      onSetShowSummary?.(next);
    },
    [onSetShowSummary],
  );

  const currentAttempt = currentQuestion ? topicAttempts[currentQuestion.id] : undefined;
  const isSubmitted = Boolean(currentAttempt && currentAttempt.status !== 'unanswered');
  const isBookmarked = Boolean(currentAttempt?.isBookmarked);

  const [speechRate, setSpeechRate] = useState<TtsSpeechRate>(() => getStoredTtsRate());
  const speechPlaybackKey = currentQuestion
    ? `grammar:${topic.id}:${currentQuestion.id}`
    : null;
  const [speechPhase, setSpeechPhase] = useState<AudioPlaybackPhase>(() => {
    const state = getAudioPlaybackState();
    return speechPlaybackKey && state.key === speechPlaybackKey ? state.phase : 'idle';
  });
  const isSpeaking = speechPhase !== 'idle';

  const speechText = useMemo(
    () => (currentQuestion ? buildGrammarSpeechText(currentQuestion, isSubmitted) : ''),
    [currentQuestion, isSubmitted],
  );

  const currentStateKey = currentQuestion
    ? buildGrammarAttemptId(topic.id, currentQuestion.id)
    : '';
  const translationState = currentStateKey ? translationsByKey[currentStateKey] : undefined;
  const diagnosisState = currentStateKey ? diagnosesByKey[currentStateKey] : undefined;

  const isControlledFollowUp = typeof onSendFollowUpQuestion === 'function';
  const activeFollowUpMap = isControlledFollowUp
    ? (followUpByQuestionId ?? {})
    : localFollowUpByQuestionId;
  const activeFollowUpLoading = isControlledFollowUp
    ? Boolean(followUpLoading)
    : localFollowUpLoading;
  const activeFollowUpError = isControlledFollowUp
    ? (followUpError ?? null)
    : localFollowUpError;
  const currentFollowUpTurns = currentQuestion
    ? (activeFollowUpMap[currentQuestion.id] ?? [])
    : [];

  const isAllCompleted = topicStats.total > 0 && topicStats.answered === topicStats.total;
  const isPerfectScore = isAllCompleted && topicStats.wrong === 0;
  const canShowSummaryChip = topicStats.wrong > 0 || isAllCompleted;
  const isLastQuestion =
    filteredQuestions.length > 0 && currentQuestionIndex >= filteredQuestions.length - 1;

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      followUpAbortRef.current?.abort();
      followUpAbortRef.current = null;
    };
  }, []);

  // Reset local topic states when switching to another topic
  useEffect(() => {
    setIsGridOpen(false);
    setConfirmResetAction(null);
    setIsTranslationOpen(false);
    setLocalSummaryOpen(false);
    setFollowUpInput('');
    setLastFollowUpMessage('');
    setLocalFollowUpByQuestionId({});
    setLocalFollowUpLoading(false);
    setLocalFollowUpError(null);
    followUpAbortRef.current?.abort();
    followUpAbortRef.current = null;
  }, [topic.id]);

  // Reset per-question ephemeral toggles when moving to a different question
  useEffect(() => {
    setIsTranslationOpen(false);
    setFollowUpInput('');
    setLastFollowUpMessage('');
    setLocalFollowUpError(null);
    setConfirmResetAction(null);
  }, [currentQuestion?.id]);

  // Sync US pronunciation playback state with shared audio engine
  useEffect(() => {
    return subscribeAudioPlayback((state) => {
      if (speechPlaybackKey && state.key === speechPlaybackKey) {
        setSpeechPhase(state.phase);
      } else {
        setSpeechPhase('idle');
      }
    });
  }, [speechPlaybackKey]);

  // Sync shared TTS speech rate if updated elsewhere in the app
  useEffect(() => {
    const handleRateChange = (event: Event) => {
      const customEvent = event as CustomEvent<TtsSpeechRate>;
      if (
        customEvent.detail === 1 ||
        customEvent.detail === 0.75 ||
        customEvent.detail === 0.6
      ) {
        setSpeechRate(customEvent.detail);
      } else {
        setSpeechRate(getStoredTtsRate());
      }
    };
    window.addEventListener('es:tts-rate-changed', handleRateChange);
    return () => {
      window.removeEventListener('es:tts-rate-changed', handleRateChange);
    };
  }, []);

  // Stop US pronunciation cleanly on question change, filter change, topic switch, or unmount
  useEffect(() => {
    return () => {
      stopWordPronunciation();
      if (isMountedRef.current) {
        setSpeechPhase('idle');
      }
    };
  }, [topic.id, currentQuestion?.id, filterMode]);

  // Auto-dismiss 2-step reset confirmation after 5s or Escape
  useEffect(() => {
    if (!confirmResetAction) return;
    const timer = window.setTimeout(() => setConfirmResetAction(null), 5000);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmResetAction(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [confirmResetAction]);

  // Keyboard navigation (ArrowLeft / ArrowRight / Escape for grid) when not typing in form fields
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isGridOpen) {
        setIsGridOpen(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft' && currentQuestionIndex > 0) {
        e.preventDefault();
        onSelectQuestionIndex(currentQuestionIndex - 1);
      } else if (
        e.key === 'ArrowRight' &&
        currentQuestionIndex < filteredQuestions.length - 1
      ) {
        e.preventDefault();
        onSelectQuestionIndex(currentQuestionIndex + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentQuestionIndex, filteredQuestions.length, isGridOpen, onSelectQuestionIndex]);

  const orderedBlanks = useMemo(
    () =>
      currentQuestion && currentQuestion.type === 'fill_blank'
        ? resolveOrderedBlanks(currentQuestion)
        : [],
    [currentQuestion],
  );

  const blankPosByIndex = useMemo(() => {
    const map = new Map<number, { blank: GrammarBlankItem; pos: number }>();
    orderedBlanks.forEach((blank, pos) => {
      map.set(blank.index, { blank, pos });
    });
    return map;
  }, [orderedBlanks]);

  const currentAnswerValue: GrammarUserAnswer = useMemo(() => {
    if (!currentQuestion) return null;
    if (isSubmitted && currentAttempt) {
      return currentAttempt.userAnswer;
    }
    return draftAnswers[currentQuestion.id] ?? null;
  }, [currentQuestion, isSubmitted, currentAttempt, draftAnswers]);

  const submittedGrade = useMemo(() => {
    if (!currentQuestion || !isSubmitted || !currentAttempt) return null;
    return gradeGrammarQuestion(currentQuestion, currentAttempt.userAnswer);
  }, [currentQuestion, isSubmitted, currentAttempt]);

  const canSubmitCurrent = useMemo(() => {
    if (!currentQuestion || isSubmitted) return false;
    const draft = draftAnswers[currentQuestion.id];
    if (draft === null || draft === undefined) return false;
    if (currentQuestion.type === 'mcq') {
      return typeof draft === 'number' && Number.isInteger(draft) && draft >= 0;
    }
    if (currentQuestion.type === 'fill_blank') {
      const values = getFillBlankValues(draft, orderedBlanks.length);
      return values.some((val) => val.trim().length > 0);
    }
    return typeof draft === 'string' && draft.trim().length > 0;
  }, [currentQuestion, isSubmitted, draftAnswers, orderedBlanks.length]);

  const handleCheckAnswer = async () => {
    if (!currentQuestion || !canSubmitCurrent) return;
    const draft = draftAnswers[currentQuestion.id] ?? null;
    const previewGrade = gradeGrammarQuestion(currentQuestion, draft);
    if (previewGrade.status === 'unanswered') return;

    const willReachFullCompletion =
      !isSubmitted &&
      topic.questions.length > 0 &&
      topicStats.answered + 1 === topic.questions.length;

    await onSubmitAnswer(currentQuestion, draft);

    if (willReachFullCompletion) {
      setSummaryOpen(true);
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFillBlankChange = (pos: number, value: string) => {
    if (!currentQuestion || isSubmitted) return;
    const nextValues = getFillBlankValues(
      draftAnswers[currentQuestion.id],
      orderedBlanks.length,
    );
    nextValues[pos] = value;
    onSetDraftAnswer(currentQuestion.id, nextValues);
  };

  const handleToggleSpeech = () => {
    if (!currentQuestion || !speechPlaybackKey) return;
    if (isSpeaking) {
      stopWordPronunciation();
      setSpeechPhase('idle');
      return;
    }
    if (!speechText.trim()) return;
    void playUsSentence(speechText, speechRate, speechPlaybackKey);
  };

  const handleCycleSpeechRate = () => {
    const nextRate = cycleTtsRate(speechRate);
    setSpeechRate(nextRate);
    setStoredTtsRate(nextRate);

    if (isSpeaking && currentQuestion && speechPlaybackKey && speechText.trim()) {
      stopWordPronunciation();
      void playUsSentence(speechText, nextRate, speechPlaybackKey);
    }
  };

  const handleBackToLibrary = () => {
    stopWordPronunciation();
    setSpeechPhase('idle');
    onBackToLibrary();
  };

  const handleToggleTranslation = () => {
    if (!currentQuestion) return;
    if (isTranslationOpen) {
      setIsTranslationOpen(false);
      return;
    }
    setIsTranslationOpen(true);
    if (!translationState?.data && !translationState?.isLoading) {
      void onRequestTranslation(currentQuestion);
    }
  };

  const handleToggleSummaryPanel = () => {
    if (!canShowSummaryChip) return;
    if (isSummaryOpen) {
      setSummaryOpen(false);
      return;
    }
    setSummaryOpen(true);
    if (topicStats.wrong > 0 && !summaryState?.data && !summaryState?.isLoading) {
      void onRequestTopicSummary(topic);
    }
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSummaryFromBottom = () => {
    setSummaryOpen(true);
    if (topicStats.wrong > 0 && !summaryState?.data && !summaryState?.isLoading) {
      void onRequestTopicSummary(topic);
    }
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const dispatchFollowUp = useCallback(
    async (question: GrammarQuestion, attempt: GrammarAttempt, rawMessage: string) => {
      const trimmed = rawMessage.trim();
      if (!trimmed) return;

      setLastFollowUpMessage(trimmed);

      if (onSendFollowUpQuestion) {
        await onSendFollowUpQuestion(question, attempt, trimmed);
        return;
      }

      // Uncontrolled fallback when parent does not wire follow-up props
      const qId = question.id;
      const existingTurns = localFollowUpRef.current[qId] ?? [];
      const lastTurn = existingTurns[existingTurns.length - 1];
      const isRetryOfLastUserTurn = lastTurn?.role === 'user' && lastTurn.text === trimmed;
      const historyForApi = isRetryOfLastUserTurn ? existingTurns.slice(0, -1) : existingTurns;

      if (!isRetryOfLastUserTurn) {
        const nextWithUser: GrammarFollowUpTurn[] = [
          ...existingTurns,
          { role: 'user', text: trimmed },
        ];
        localFollowUpRef.current = {
          ...localFollowUpRef.current,
          [qId]: nextWithUser,
        };
        setLocalFollowUpByQuestionId((prev) => ({
          ...prev,
          [qId]: nextWithUser,
        }));
      }

      followUpAbortRef.current?.abort();
      const controller = new AbortController();
      followUpAbortRef.current = controller;

      setLocalFollowUpLoading(true);
      setLocalFollowUpError(null);

      try {
        const res = await askGrammarFollowUp(
          {
            questionPrompt: question.prompt,
            userAnswer: formatUserAnswerForApi(question, attempt.userAnswer),
            correctAnswer: formatCorrectAnswerForApi(question),
            initialDiagnosis: diagnosisState?.data ?? undefined,
            history: historyForApi,
            userMessage: trimmed,
          },
          { signal: controller.signal },
        );

        if (!isMountedRef.current) return;
        const baseTurns = localFollowUpRef.current[qId] ?? [];
        const updatedTurns: GrammarFollowUpTurn[] = [
          ...baseTurns,
          { role: 'ai', text: res.reply },
        ];
        localFollowUpRef.current = {
          ...localFollowUpRef.current,
          [qId]: updatedTurns,
        };
        setLocalFollowUpByQuestionId((prev) => ({
          ...prev,
          [qId]: updatedTurns,
        }));
        setLocalFollowUpLoading(false);
        setLocalFollowUpError(null);
      } catch (err) {
        if (err instanceof GrammarServiceError && err.code === 'ABORTED') {
          if (isMountedRef.current) {
            setLocalFollowUpLoading(false);
          }
          return;
        }
        const errMessage =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể gửi câu hỏi tiếp nối lúc này. Vui lòng thử lại.';
        if (isMountedRef.current) {
          setLocalFollowUpLoading(false);
          setLocalFollowUpError(errMessage);
        }
      } finally {
        if (followUpAbortRef.current === controller) {
          followUpAbortRef.current = null;
        }
      }
    },
    [diagnosisState?.data, onSendFollowUpQuestion],
  );

  const handleFollowUpSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentQuestion || !currentAttempt || !isSubmitted || activeFollowUpLoading) return;
    const trimmed = followUpInput.trim();
    if (!trimmed) return;
    setFollowUpInput('');
    void dispatchFollowUp(currentQuestion, currentAttempt, trimmed);
  };

  const handleRetryFollowUp = () => {
    if (!currentQuestion || !currentAttempt || !isSubmitted || activeFollowUpLoading) return;
    const lastUserTurn = [...currentFollowUpTurns]
      .reverse()
      .find((turn) => turn.role === 'user');
    const retryText = lastUserTurn?.text || lastFollowUpMessage;
    if (!retryText.trim()) return;
    void dispatchFollowUp(currentQuestion, currentAttempt, retryText);
  };

  const handleResetActionClick = async (action: 'wrong' | 'all') => {
    if (isResetting) return;
    if (confirmResetAction !== action) {
      setConfirmResetAction(action);
      return;
    }

    setIsResetting(true);
    try {
      if (action === 'wrong') {
        await onResetWrongAttempts(topic.id);
      } else {
        await onResetAllAttempts(topic.id);
      }
      setConfirmResetAction(null);
      setSummaryOpen(false);
      setLocalFollowUpByQuestionId({});
      setLocalFollowUpError(null);
    } finally {
      setIsResetting(false);
    }
  };

  const promptHasBlankTokens = useMemo(() => {
    if (!currentQuestion || currentQuestion.type !== 'fill_blank') return false;
    return /\{\{\d+\}\}/.test(currentQuestion.prompt);
  }, [currentQuestion]);

  const fillBlankValues = useMemo(
    () =>
      currentQuestion && currentQuestion.type === 'fill_blank'
        ? getFillBlankValues(currentAnswerValue, orderedBlanks.length)
        : [],
    [currentQuestion, currentAnswerValue, orderedBlanks.length],
  );

  const originalQuestionNumber = useMemo(() => {
    if (!currentQuestion) return 0;
    const idx = topic.questions.findIndex((q) => q.id === currentQuestion.id);
    return idx >= 0 ? idx + 1 : currentQuestionIndex + 1;
  }, [topic.questions, currentQuestion, currentQuestionIndex]);

  const inlineExpectedAnswer = useMemo(() => {
    if (!currentQuestion || !isSubmitted || currentAttempt?.status !== 'wrong') return '';
    return formatInlineExpectedAnswer(currentQuestion, orderedBlanks);
  }, [currentQuestion, isSubmitted, currentAttempt?.status, orderedBlanks]);

  const correctProgressPercent =
    topicStats.total > 0 ? Math.min(100, (topicStats.correct / topicStats.total) * 100) : 0;
  const wrongProgressPercent =
    topicStats.total > 0
      ? Math.min(100 - correctProgressPercent, (topicStats.wrong / topicStats.total) * 100)
      : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-canvas">
      {/* Main Scrollable Content: Compact Top Control Stack + Central Question Card */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3.5 sm:px-6 pt-3.5 sm:pt-5 pb-6"
      >
        <div className="max-w-[820px] mx-auto space-y-3.5 sm:space-y-4">
          {/* TOP CONTROL STACK */}
          <section className="space-y-3">
            {/* Row 1: Back to Library + Clean Topic Title */}
            <div data-no-lookup="true" className="flex items-center gap-2.5 sm:gap-3 select-none">
              <button
                type="button"
                onClick={handleBackToLibrary}
                aria-label="Quay về Thư viện chuyên đề"
                title="Quay về Thư viện chuyên đề"
                className="es-pressable min-h-[40px] min-w-[40px] rounded-2xl bg-surface border border-border-hairline text-ink hover:text-accent flex items-center justify-center shrink-0 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h1 className="min-w-0 flex-1 text-base sm:text-xl font-bold text-ink leading-snug line-clamp-2">
                {topic.title}
              </h1>
            </div>

            {/* Row 2: 3-Mode Pill Filter Bar */}
            <div
              data-no-lookup="true"
              data-tour="grammar-filter"
              role="tablist"
              aria-label="Lọc câu hỏi"
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-surface-inset border border-border-hairline select-none"
            >
              {(
                [
                  { id: 'all', label: `Tất cả (${topicStats.total})` },
                  { id: 'wrong', label: `Câu sai (${topicStats.wrong})` },
                  { id: 'bookmarked', label: `Đã lưu (${topicStats.bookmarked})` },
                ] as const
              ).map((tab) => {
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeFilterMode(tab.id)}
                    className={`es-pressable min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] truncate transition-all cursor-pointer ${
                      active
                        ? 'bg-surface text-ink font-bold shadow-[var(--es-shadow-card)]'
                        : 'bg-transparent text-ink-muted hover:text-ink font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Row 3: Slim 1-Line Progress Bar + Stats + Compact AI Summary Chip */}
            <div data-no-lookup="true" className="space-y-1.5 select-none">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink-muted font-mono tabular-nums">
                  Đã làm {topicStats.answered}/{topicStats.total} câu
                </span>

                <div className="flex items-center gap-2">
                  <span className="font-medium font-mono tabular-nums text-ink-subtle">
                    <span className="text-pastel-mint-fg font-semibold">{topicStats.correct} đúng</span>
                    <span className="mx-1.5">·</span>
                    <span className="text-pastel-rose-fg font-semibold">{topicStats.wrong} sai</span>
                  </span>

                  {canShowSummaryChip && (
                    <button
                      type="button"
                      onClick={handleToggleSummaryPanel}
                      aria-expanded={isSummaryOpen}
                      className={`es-pressable min-h-[30px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        isSummaryOpen
                          ? 'bg-pastel-lavender text-pastel-lavender-fg border-accent/40'
                          : 'bg-pastel-lavender/75 text-pastel-lavender-fg border-accent/20 hover:bg-pastel-lavender'
                      }`}
                    >
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>Tổng kết AI</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-surface-inset overflow-hidden flex">
                {correctProgressPercent > 0 && (
                  <div
                    className="h-full bg-correct transition-all duration-300"
                    style={{ width: `${correctProgressPercent}%` }}
                  />
                )}
                {wrongProgressPercent > 0 && (
                  <div
                    className="h-full bg-incorrect transition-all duration-300"
                    style={{ width: `${wrongProgressPercent}%` }}
                  />
                )}
              </div>
            </div>

            {/* Collapsible AI Summary Panel (directly beneath the progress row) */}
            {isSummaryOpen && (
              <section
                aria-label="Tổng kết chuyên đề AI"
                className={`rounded-2xl border p-4 shadow-[var(--es-shadow-card)] space-y-3 ${
                  isPerfectScore
                    ? 'bg-pastel-mint/65 border-correct/35'
                    : 'bg-surface border-accent/25'
                }`}
              >
                {isPerfectScore ? (
                  <div
                    data-no-lookup="true"
                    className="flex items-start justify-between gap-3 select-none"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-pastel-mint text-pastel-mint-fg flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <h2 className="text-sm font-bold text-pastel-mint-fg">
                          Hoàn thành xuất sắc ({topicStats.correct}/{topicStats.total} câu đúng 100%)
                        </h2>
                        <p className="text-xs text-ink-muted leading-relaxed">
                          Bạn đã chinh phục trọn vẹn chuyên đề này mà không mắc lỗi sai nào.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSummaryOpen(false)}
                      aria-label="Đóng khung tổng kết"
                      className="es-pressable min-h-[34px] min-w-[34px] rounded-xl bg-surface/80 text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : topicStats.wrong === 0 ? (
                  <div
                    data-no-lookup="true"
                    className="flex items-start justify-between gap-3 select-none"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-pastel-mint text-pastel-mint-fg flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <h2 className="text-sm font-bold text-ink">
                          Chưa có lỗi sai nào ({topicStats.answered}/{topicStats.total} câu đã làm)
                        </h2>
                        <p className="text-xs text-ink-muted leading-relaxed">
                          Hoàn thành các câu còn lại để chốt điểm chuyên đề; khi có câu sai, AI sẽ tự động tổng hợp các quy tắc cần ghi nhớ tại đây.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSummaryOpen(false)}
                      aria-label="Đóng khung tổng kết"
                      className="es-pressable min-h-[34px] min-w-[34px] rounded-xl bg-surface-inset text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div
                      data-no-lookup="true"
                      className="flex items-center justify-between gap-2 select-none"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
                          <Sparkles className="w-3.5 h-3.5" />
                        </div>
                        <h2 className="text-sm font-bold text-ink truncate">
                          Tổng kết lỗi sai AI ({topicStats.wrong} câu)
                        </h2>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!summaryState?.isLoading && topicStats.wrong > 0 && (
                          <button
                            type="button"
                            onClick={() => void onRetryTopicSummary(topic)}
                            className="es-pressable min-h-[34px] px-2.5 py-1 rounded-xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Phân tích lại</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSummaryOpen(false)}
                          aria-label="Đóng khung tổng kết AI"
                          className="es-pressable min-h-[34px] min-w-[34px] rounded-xl bg-surface-inset text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {summaryState?.isLoading ? (
                      <div
                        data-no-lookup="true"
                        className="rounded-xl bg-pastel-lavender/60 px-3.5 py-3 flex items-center gap-2.5 text-xs font-medium text-pastel-lavender-fg select-none"
                      >
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>AI đang tổng hợp lỗi sai và rút ra quy tắc ghi nhớ...</span>
                      </div>
                    ) : summaryState?.error ? (
                      <div
                        data-no-lookup="true"
                        role="alert"
                        className="rounded-xl bg-pastel-rose border border-incorrect/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-pastel-rose-fg select-none"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{summaryState.error}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onRetryTopicSummary(topic)}
                          className="es-pressable min-h-[34px] px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Thử lại</span>
                        </button>
                      </div>
                    ) : summaryState?.data ? (
                      <div className="select-text pt-0.5">
                        <FormattedGrammarAiText content={summaryState.data} />
                      </div>
                    ) : (
                      <div
                        data-no-lookup="true"
                        className="flex items-center justify-between gap-2 text-xs text-ink-muted select-none"
                      >
                        <span>Tổng hợp điểm yếu &amp; 3 quy tắc cần nhớ cho các câu sai.</span>
                        <button
                          type="button"
                          onClick={() => void onRequestTopicSummary(topic)}
                          className="es-pressable min-h-[34px] px-3 py-1 rounded-xl bg-pastel-lavender text-pastel-lavender-fg font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Phân tích ngay</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* Row 4: SINGLE Question Navigation Bar */}
            <nav
              data-no-lookup="true"
              aria-label="Điều hướng câu hỏi"
              className="flex items-center justify-center gap-2 pt-0.5 select-none"
            >
              <button
                type="button"
                disabled={currentQuestionIndex <= 0 || filteredQuestions.length === 0}
                onClick={() => onSelectQuestionIndex(currentQuestionIndex - 1)}
                aria-label="Câu trước"
                className="es-pressable min-h-[40px] min-w-[40px] rounded-xl bg-surface border border-border-hairline text-ink hover:text-accent disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer shadow-[var(--es-shadow-card)]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-tour="grammar-jump"
                onClick={() => setIsGridOpen((prev) => !prev)}
                aria-expanded={isGridOpen}
                aria-label="Mở bảng nhảy nhanh số câu"
                className={`es-pressable min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-[13px] font-bold font-mono tabular-nums inline-flex items-center gap-2 cursor-pointer transition-colors shadow-[var(--es-shadow-card)] ${
                  isGridOpen
                    ? 'bg-pastel-lavender text-pastel-lavender-fg border-accent/35'
                    : 'bg-surface text-ink border-border-hairline hover:border-accent/40'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Câu {filteredQuestions.length > 0 ? currentQuestionIndex + 1 : 0} /{' '}
                  {filteredQuestions.length}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    isGridOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                disabled={
                  filteredQuestions.length === 0 ||
                  currentQuestionIndex >= filteredQuestions.length - 1
                }
                onClick={() => onSelectQuestionIndex(currentQuestionIndex + 1)}
                aria-label="Câu tiếp theo"
                className="es-pressable min-h-[40px] min-w-[40px] rounded-xl bg-surface border border-border-hairline text-ink hover:text-accent disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer shadow-[var(--es-shadow-card)]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </nav>

            {/* Collapsible Quick Jump Question Grid */}
            {isGridOpen && (
              <div
                data-no-lookup="true"
                className="rounded-2xl bg-surface border border-border-hairline p-3.5 shadow-[var(--es-shadow-card)] space-y-2.5 select-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                    Chọn nhanh câu hỏi ({filteredQuestions.length})
                  </span>
                  <div className="flex items-center gap-2.5 text-[11px] text-ink-subtle">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-correct" /> Đúng
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-incorrect" /> Sai
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-pastel-peach-fg" /> Lưu
                    </span>
                  </div>
                </div>

                {filteredQuestions.length === 0 ? (
                  <p className="text-xs text-ink-subtle py-1">
                    Không có câu hỏi nào trong bộ lọc hiện tại.
                  </p>
                ) : (
                  <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5 max-h-44 overflow-y-auto studio-scroll pr-1">
                    {filteredQuestions.map((q, idx) => {
                      const attempt = topicAttempts[q.id];
                      const isCurrent = idx === currentQuestionIndex;
                      const status = attempt?.status ?? 'unanswered';
                      const marked = Boolean(attempt?.isBookmarked);

                      let toneClass =
                        'bg-surface-inset/70 text-ink-muted border-border-hairline hover:border-accent/40';
                      if (status === 'correct') {
                        toneClass =
                          'bg-pastel-mint text-pastel-mint-fg border-correct/30 font-bold';
                      } else if (status === 'wrong') {
                        toneClass =
                          'bg-pastel-rose text-pastel-rose-fg border-incorrect/30 font-bold';
                      }

                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            onSelectQuestionIndex(idx);
                            setIsGridOpen(false);
                          }}
                          className={`es-pressable relative min-h-[38px] rounded-xl border text-xs font-mono tabular-nums flex items-center justify-center cursor-pointer transition-all ${toneClass} ${
                            isCurrent ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''
                          }`}
                        >
                          <span>{idx + 1}</span>
                          {marked && (
                            <span
                              className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-pastel-peach-fg"
                              aria-label="Đã lưu"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* CENTRAL QUESTION CARD OR EMPTY FILTER STATE */}
          {!currentQuestion ? (
            <div
              data-no-lookup="true"
              className="rounded-3xl bg-surface border border-border-hairline px-6 py-12 text-center space-y-3.5 shadow-[var(--es-shadow-card)] select-none"
            >
              <div className="w-12 h-12 rounded-2xl bg-pastel-mint text-pastel-mint-fg flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-ink">
                  {filterMode === 'wrong'
                    ? 'Không có câu làm sai nào'
                    : filterMode === 'bookmarked'
                      ? 'Chưa có câu hỏi nào được lưu'
                      : 'Chuyên đề này chưa có câu hỏi'}
                </h2>
                <p className="text-xs sm:text-[13px] text-ink-subtle">
                  {filterMode !== 'all'
                    ? 'Chuyển về chế độ "Tất cả" để tiếp tục luyện tập toàn bộ chuyên đề.'
                    : 'Hãy quay lại thư viện để nạp chuyên đề mới.'}
                </p>
              </div>
              {filterMode !== 'all' && (
                <button
                  type="button"
                  onClick={() => onChangeFilterMode('all')}
                  className="es-pressable min-h-[42px] px-4 py-2 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold cursor-pointer"
                >
                  Xem tất cả câu hỏi
                </button>
              )}
            </div>
          ) : (
            <article className="rounded-3xl bg-surface border border-border-hairline p-4 sm:p-6 shadow-[var(--es-shadow-card)] space-y-4 sm:space-y-5">
              {/* Card Top Row: Section + Question Type (Left) | Listen + Speed Pill + Translate + Star Bookmark (Right) */}
              <div
                data-no-lookup="true"
                className="flex flex-wrap items-start justify-between gap-2 sm:gap-3 select-none"
              >
                <div className="flex-1 min-w-[min(140px,100%)] pt-1 text-xs leading-relaxed">
                  <span className="font-semibold text-ink-muted">
                    {currentQuestion.section || `Câu ${originalQuestionNumber}`}
                  </span>
                  <span className="text-ink-subtle">
                    {' '}
                    · {getQuestionTypeLabel(currentQuestion, orderedBlanks.length)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <div
                    data-tour="grammar-tts"
                    role="group"
                    aria-label="Phát âm và tốc độ đọc giọng Mỹ"
                    className={`inline-flex items-stretch overflow-hidden rounded-full border border-[var(--es-border)] transition-shadow ${
                      isSpeaking
                        ? 'bg-[var(--es-surface)] shadow-[var(--es-shadow-card)]'
                        : 'bg-[var(--es-surface-inset)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleToggleSpeech}
                      disabled={!speechText}
                      aria-pressed={isSpeaking}
                      aria-label={
                        isSpeaking
                          ? 'Dừng phát âm câu hỏi'
                          : isSubmitted
                            ? `Nghe câu hoàn chỉnh giọng Mỹ tốc độ ${formatTtsRateLabel(speechRate)}`
                            : `Nghe câu hỏi giọng Mỹ tốc độ ${formatTtsRateLabel(speechRate)}`
                      }
                      title={
                        isSpeaking
                          ? 'Dừng phát âm'
                          : isSubmitted
                            ? 'Nghe câu hoàn chỉnh (US)'
                            : 'Nghe câu hỏi (US)'
                      }
                      className={`es-pressable min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                        isSpeaking
                          ? 'bg-[var(--es-pastel-mint)] text-[var(--es-pastel-mint-fg)]'
                          : 'text-[var(--es-ink-muted)] hover:text-[var(--es-ink)] hover:bg-[var(--es-surface)]/70'
                      }`}
                    >
                      {speechPhase === 'loading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : isSpeaking ? (
                        <Square className="w-3 h-3 fill-current shrink-0" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{isSpeaking ? 'Dừng' : 'Nghe'}</span>
                    </button>

                    <span
                      aria-hidden="true"
                      className="w-px self-stretch bg-[var(--es-border)] shrink-0"
                    />

                    <button
                      type="button"
                      onClick={handleCycleSpeechRate}
                      aria-label={`Đổi tốc độ đọc, hiện tại ${formatTtsRateLabel(speechRate)}`}
                      title="Đổi tốc độ đọc (1.0x / 0.75x / 0.6x)"
                      className={`es-pressable min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs font-bold font-mono tabular-nums whitespace-nowrap inline-flex items-center justify-center cursor-pointer transition-colors ${
                        speechRate !== 1
                          ? 'bg-[var(--es-pastel-lavender)] text-[var(--es-pastel-lavender-fg)]'
                          : 'text-[var(--es-ink-muted)] hover:text-[var(--es-ink)] hover:bg-[var(--es-surface)]/70'
                      }`}
                    >
                      {formatTtsRateLabel(speechRate)}
                    </button>
                  </div>

                  <button
                    type="button"
                    data-tour="grammar-translate"
                    onClick={handleToggleTranslation}
                    aria-pressed={isTranslationOpen}
                    className={`es-pressable min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-pastel-lavender text-pastel-lavender-fg border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      isTranslationOpen
                        ? 'border-accent/45 shadow-[var(--es-shadow-card)]'
                        : 'border-accent/15 hover:border-accent/35'
                    }`}
                  >
                    {translationState?.isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Languages className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Dịch</span>
                  </button>

                  <button
                    type="button"
                    data-tour="grammar-bookmark"
                    onClick={() => void onToggleBookmark(topic.id, currentQuestion.id)}
                    aria-pressed={isBookmarked}
                    aria-label={isBookmarked ? 'Bỏ lưu câu hỏi' : 'Lưu câu hỏi'}
                    title={isBookmarked ? 'Đã lưu câu hỏi' : 'Lưu câu hỏi'}
                    className={`es-pressable min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                      isBookmarked
                        ? 'bg-pastel-peach text-pastel-peach-fg border-transparent'
                        : 'bg-surface-inset text-ink-muted border-border-hairline hover:text-ink'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Question Prompt (font-en, supports WordLookupPopover) */}
              {currentQuestion.type === 'fill_blank' && promptHasBlankTokens ? (
                <div className="font-en select-text text-base sm:text-[18px] leading-[2.4] text-ink font-medium">
                  {currentQuestion.prompt.split(BLANK_SPLIT_RE).map((part, idx) => {
                    const match = BLANK_TOKEN_RE.exec(part);
                    if (!match) {
                      return <span key={`txt-${idx}`}>{part}</span>;
                    }

                    const blankIndex = Number(match[1]);
                    const mapped = blankPosByIndex.get(blankIndex);
                    if (!mapped) {
                      return <span key={`raw-${idx}`}>{part}</span>;
                    }

                    const { blank, pos } = mapped;
                    const val = fillBlankValues[pos] ?? '';
                    const blankGrade = submittedGrade?.blankResults?.find(
                      (item) => item.index === blank.index,
                    );
                    const isBlankCorrect = Boolean(isSubmitted && blankGrade?.isCorrect);
                    const isBlankWrong = Boolean(isSubmitted && blankGrade && !blankGrade.isCorrect);

                    let containerTone =
                      'bg-surface-inset border-border-hairline focus-within:border-ink focus-within:ring-1 focus-within:ring-ink/20';
                    let badgeTone =
                      'bg-surface text-ink-muted border-r border-border-hairline';
                    let inputTextTone = 'text-ink placeholder:text-ink-subtle/75';

                    if (isBlankCorrect) {
                      containerTone = 'bg-pastel-mint border-correct/50';
                      badgeTone = 'bg-correct text-cta-fg border-r border-correct/40';
                      inputTextTone = 'text-pastel-mint-fg font-semibold';
                    } else if (isBlankWrong) {
                      containerTone = 'bg-pastel-rose border-incorrect/50';
                      badgeTone = 'bg-incorrect text-cta-fg border-r border-incorrect/40';
                      inputTextTone = 'text-pastel-rose-fg font-semibold';
                    }

                    return (
                      <span
                        key={`blank-${blank.index}-${idx}`}
                        className={`inline-flex items-stretch align-middle mx-1 my-0.5 rounded-xl border overflow-hidden transition-colors ${containerTone}`}
                      >
                        <span
                          data-no-lookup="true"
                          className={`px-2 py-1 text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0 select-none ${badgeTone}`}
                        >
                          {blank.index}
                        </span>
                        <input
                          type="text"
                          value={val}
                          readOnly={isSubmitted}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          aria-label={`Ô trống số ${blank.index}`}
                          placeholder={blank.hint || '...'}
                          onChange={(e) => handleFillBlankChange(pos, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !isSubmitted && canSubmitCurrent) {
                              e.preventDefault();
                              void handleCheckAnswer();
                            }
                          }}
                          className={`font-en bg-transparent min-h-[36px] w-28 sm:w-36 px-2.5 py-1 text-sm sm:text-[15px] focus:outline-none ${inputTextTone}`}
                        />
                        {isBlankCorrect && (
                          <span
                            data-no-lookup="true"
                            aria-label="Đúng"
                            className="pr-2 flex items-center text-pastel-mint-fg shrink-0 select-none"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                          </span>
                        )}
                        {isBlankWrong && (
                          <span
                            data-no-lookup="true"
                            aria-label="Sai"
                            className="pr-2 flex items-center text-pastel-rose-fg shrink-0 select-none"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="font-en select-text text-base sm:text-[18px] leading-relaxed text-ink font-medium whitespace-pre-line">
                  {currentQuestion.prompt}
                </p>
              )}

              {/* Instant Vietnamese Translation Box (directly under prompt) */}
              {isTranslationOpen && (
                <div
                  data-no-lookup="true"
                  className="rounded-2xl bg-pastel-lavender/75 border border-accent/20 px-4 py-3 space-y-1.5 select-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-pastel-lavender-fg inline-flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5" />
                      <span>Dịch nghĩa tiếng Việt</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsTranslationOpen(false)}
                      aria-label="Ẩn bản dịch"
                      className="text-pastel-lavender-fg/75 hover:text-pastel-lavender-fg p-1 rounded-lg cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {translationState?.isLoading ? (
                    <div className="flex items-center gap-2 text-xs text-pastel-lavender-fg">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang dịch câu hỏi...</span>
                    </div>
                  ) : translationState?.error ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-pastel-rose-fg">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{translationState.error}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void onRetryTranslation(currentQuestion)}
                        className="es-pressable min-h-[32px] px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  ) : translationState?.data ? (
                    <p className="text-xs sm:text-sm text-ink leading-relaxed">
                      {translationState.data}
                    </p>
                  ) : null}
                </div>
              )}

              {/* TYPE 1: MCQ Options */}
              {currentQuestion.type === 'mcq' && Array.isArray(currentQuestion.options) && (
                <div className="grid grid-cols-1 gap-2.5">
                  {currentQuestion.options.map((optionText, optIdx) => {
                    const letter = String.fromCharCode(65 + optIdx);
                    const selectedIdx =
                      typeof currentAnswerValue === 'number'
                        ? currentAnswerValue
                        : typeof currentAnswerValue === 'string' &&
                            /^\d+$/.test(currentAnswerValue)
                          ? Number(currentAnswerValue)
                          : -1;
                    const isSelected = selectedIdx === optIdx;
                    const isCorrectOption = currentQuestion.correctOptionIndex === optIdx;

                    let buttonStyle =
                      'bg-surface-inset/60 border-border-hairline text-ink hover:border-accent/45';
                    let badgeStyle =
                      'bg-surface border border-border-hairline text-ink-muted';

                    if (isSubmitted) {
                      if (isCorrectOption) {
                        buttonStyle =
                          'bg-pastel-mint border-correct/45 text-ink font-semibold';
                        badgeStyle = 'bg-correct text-cta-fg border-transparent';
                      } else if (isSelected && !isCorrectOption) {
                        buttonStyle =
                          'bg-pastel-rose border-incorrect/45 text-pastel-rose-fg font-semibold';
                        badgeStyle = 'bg-incorrect text-cta-fg border-transparent';
                      } else {
                        buttonStyle =
                          'bg-surface-inset/40 border-border-hairline text-ink-subtle opacity-75';
                      }
                    } else if (isSelected) {
                      buttonStyle =
                        'bg-pastel-lavender border-accent/50 text-ink font-semibold shadow-[var(--es-shadow-card)]';
                      badgeStyle = 'bg-accent text-cta-fg border-transparent';
                    }

                    return (
                      <button
                        key={`opt-${optIdx}`}
                        type="button"
                        disabled={isSubmitted}
                        onClick={() => onSetDraftAnswer(currentQuestion.id, optIdx)}
                        className={`es-pressable w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${buttonStyle}`}
                      >
                        <span
                          data-no-lookup="true"
                          className={`w-7 h-7 rounded-xl text-xs font-bold font-mono flex items-center justify-center shrink-0 select-none ${badgeStyle}`}
                        >
                          {letter}
                        </span>
                        <span className="font-en select-text text-sm sm:text-[15px] leading-snug flex-1 min-w-0 break-words">
                          {optionText}
                        </span>
                        {isSubmitted && isCorrectOption && (
                          <CheckCircle2 className="w-4 h-4 text-pastel-mint-fg shrink-0" />
                        )}
                        {isSubmitted && isSelected && !isCorrectOption && (
                          <XCircle className="w-4 h-4 text-pastel-rose-fg shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* TYPE 2 (Fallback numbered-badge inputs when prompt has no {{n}} placeholders) */}
              {currentQuestion.type === 'fill_blank' && !promptHasBlankTokens && (
                <div className="space-y-2.5">
                  {orderedBlanks.map((blank, pos) => {
                    const val = fillBlankValues[pos] ?? '';
                    const blankGrade = submittedGrade?.blankResults?.find(
                      (item) => item.index === blank.index,
                    );
                    const isBlankCorrect = Boolean(isSubmitted && blankGrade?.isCorrect);
                    const isBlankWrong = Boolean(isSubmitted && blankGrade && !blankGrade.isCorrect);

                    let containerTone =
                      'bg-surface-inset border-border-hairline focus-within:border-ink focus-within:ring-1 focus-within:ring-ink/20';
                    let badgeTone =
                      'bg-surface text-ink-muted border-r border-border-hairline';
                    let inputTextTone = 'text-ink placeholder:text-ink-subtle';

                    if (isBlankCorrect) {
                      containerTone = 'bg-pastel-mint border-correct/50';
                      badgeTone = 'bg-correct text-cta-fg border-r border-correct/40';
                      inputTextTone = 'text-pastel-mint-fg font-semibold';
                    } else if (isBlankWrong) {
                      containerTone = 'bg-pastel-rose border-incorrect/50';
                      badgeTone = 'bg-incorrect text-cta-fg border-r border-incorrect/40';
                      inputTextTone = 'text-pastel-rose-fg font-semibold';
                    }

                    return (
                      <div
                        key={`fb-row-${blank.index}`}
                        className={`flex items-stretch rounded-2xl border overflow-hidden transition-colors ${containerTone}`}
                      >
                        <span
                          data-no-lookup="true"
                          className={`px-3 text-xs font-bold font-mono tabular-nums flex items-center justify-center shrink-0 select-none ${badgeTone}`}
                        >
                          {blank.index}
                        </span>
                        <input
                          id={`grammar-blank-${blank.index}`}
                          type="text"
                          value={val}
                          readOnly={isSubmitted}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          aria-label={`Ô trống số ${blank.index}`}
                          placeholder={blank.hint || 'Nhập từ cần điền...'}
                          onChange={(e) => handleFillBlankChange(pos, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !isSubmitted && canSubmitCurrent) {
                              e.preventDefault();
                              void handleCheckAnswer();
                            }
                          }}
                          className={`font-en bg-transparent flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm sm:text-base focus:outline-none ${inputTextTone}`}
                        />
                        {isBlankCorrect && (
                          <span
                            data-no-lookup="true"
                            aria-label="Đúng"
                            className="pr-3 flex items-center text-pastel-mint-fg shrink-0 select-none"
                          >
                            <Check className="w-4 h-4 stroke-[2.75]" />
                          </span>
                        )}
                        {isBlankWrong && (
                          <span
                            data-no-lookup="true"
                            aria-label="Sai"
                            className="pr-3 flex items-center text-pastel-rose-fg shrink-0 select-none"
                          >
                            <XCircle className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TYPE 3: Rewrite Textarea */}
              {currentQuestion.type === 'rewrite' && (
                <textarea
                  rows={3}
                  value={typeof currentAnswerValue === 'string' ? currentAnswerValue : ''}
                  readOnly={isSubmitted}
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Nhập câu viết lại hoàn chỉnh tại đây..."
                  onChange={(e) => onSetDraftAnswer(currentQuestion.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      (e.metaKey || e.ctrlKey) &&
                      !isSubmitted &&
                      canSubmitCurrent
                    ) {
                      e.preventDefault();
                      void handleCheckAnswer();
                    }
                  }}
                  className={`font-en w-full min-h-[96px] px-4 py-3 rounded-2xl border text-sm sm:text-base leading-relaxed focus:outline-none resize-y transition-colors ${
                    isSubmitted
                      ? currentAttempt?.status === 'correct'
                        ? 'bg-pastel-mint border-correct/50 text-pastel-mint-fg font-medium'
                        : 'bg-pastel-rose border-incorrect/50 text-pastel-rose-fg font-medium'
                      : 'bg-surface-inset border-border-hairline text-ink focus:border-ink focus:ring-1 focus:ring-ink/20 placeholder:text-ink-subtle'
                  }`}
                />
              )}

              {/* POST-SUBMISSION: Result + Textbook Explanation Box (3A) */}
              {isSubmitted && currentAttempt && (
                <div
                  className={`rounded-2xl border px-4 py-3.5 space-y-2 ${
                    currentAttempt.status === 'correct'
                      ? 'bg-pastel-mint/65 border-correct/35'
                      : 'bg-pastel-rose/65 border-incorrect/35'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-xs sm:text-sm">
                    <span
                      data-no-lookup="true"
                      className={`font-bold inline-flex items-center gap-1.5 shrink-0 select-none ${
                        currentAttempt.status === 'correct'
                          ? 'text-pastel-mint-fg'
                          : 'text-pastel-rose-fg'
                      }`}
                    >
                      {currentAttempt.status === 'correct' ? (
                        <>
                          <Check className="w-4 h-4 stroke-[2.75]" />
                          <span>Chính xác</span>
                        </>
                      ) : (
                        <>
                          <X className="w-4 h-4 stroke-[2.75]" />
                          <span>Chưa chính xác</span>
                        </>
                      )}
                    </span>

                    {inlineExpectedAnswer && (
                      <span className="text-ink leading-relaxed">
                        <span
                          data-no-lookup="true"
                          className="text-ink-muted font-semibold select-none"
                        >
                          · Đáp án đúng:{' '}
                        </span>
                        <span className="font-en select-text font-bold text-ink">
                          {inlineExpectedAnswer}
                        </span>
                      </span>
                    )}
                  </div>

                  {currentQuestion.explanation && (
                    <p className="text-xs sm:text-sm text-ink-muted leading-relaxed select-text pt-1.5 border-t border-border-hairline/60">
                      {currentQuestion.explanation}
                    </p>
                  )}
                </div>
              )}

              {/* POST-SUBMISSION: Unified AI Diagnosis & Follow-Up Q&A Box (2B) */}
              {isSubmitted && currentAttempt && (
                <section
                  aria-label="Phân tích và hỏi đáp AI"
                  className="rounded-2xl bg-pastel-lavender/50 border border-border-hairline p-3.5 sm:p-4 space-y-3.5"
                >
                  {/* Part 1: AI Mistake Analysis */}
                  {diagnosisState?.isLoading ? (
                    <div
                      data-no-lookup="true"
                      className="flex items-center gap-2 text-xs font-medium text-pastel-lavender-fg select-none"
                    >
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>AI đang phân tích ngữ pháp và rút ra công thức chuẩn...</span>
                    </div>
                  ) : diagnosisState?.error ? (
                    <div
                      data-no-lookup="true"
                      role="alert"
                      className="rounded-xl bg-pastel-rose border border-incorrect/25 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-pastel-rose-fg select-none"
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{diagnosisState.error}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onRetryDiagnosis(currentQuestion, currentAttempt)}
                        className="es-pressable min-h-[34px] px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  ) : diagnosisState?.data ? (
                    <div className="space-y-2.5">
                      <div
                        data-no-lookup="true"
                        className="flex items-center justify-between gap-2 select-none"
                      >
                        <span className="text-xs font-bold text-pastel-lavender-fg inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Giải thích từ Gia sư AI</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => void onRetryDiagnosis(currentQuestion, currentAttempt)}
                          className="es-pressable min-h-[32px] px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Tạo lại</span>
                        </button>
                      </div>
                      <FormattedGrammarAiText content={diagnosisState.data} />
                    </div>
                  ) : (
                    <div
                      data-no-lookup="true"
                      className="flex items-center justify-between gap-2 select-none"
                    >
                      <button
                        type="button"
                        onClick={() => void onRequestDiagnosis(currentQuestion, currentAttempt)}
                        className="es-pressable min-h-[40px] px-3.5 py-2 rounded-xl bg-surface border border-accent/25 text-pastel-lavender-fg hover:border-accent/45 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)]"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Phân tích lỗi bằng AI</span>
                      </button>
                    </div>
                  )}

                  {/* Part 2: Inline Follow-Up Q&A Thread + Input */}
                  <div className="pt-3 border-t border-border-hairline/80 space-y-2.5">
                    {currentFollowUpTurns.length > 0 && (
                      <div className="space-y-2">
                        {currentFollowUpTurns.map((turn, idx) =>
                          turn.role === 'user' ? (
                            <div
                              key={`fu-${idx}`}
                              data-no-lookup="true"
                              className="ml-auto max-w-[88%] w-fit rounded-2xl rounded-br-md bg-surface border border-border-hairline px-3.5 py-2 text-xs sm:text-sm text-ink font-medium leading-relaxed"
                            >
                              {turn.text}
                            </div>
                          ) : (
                            <div
                              key={`fu-${idx}`}
                              className="mr-auto w-full rounded-2xl rounded-bl-md bg-surface/90 border border-border-hairline px-3.5 py-2.5"
                            >
                              <FormattedGrammarAiText content={turn.text} />
                            </div>
                          ),
                        )}
                      </div>
                    )}

                    {activeFollowUpLoading && (
                      <div
                        data-no-lookup="true"
                        className="flex items-center gap-2 text-xs font-medium text-pastel-lavender-fg px-1 select-none"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Gia sư AI đang trả lời...</span>
                      </div>
                    )}

                    {activeFollowUpError && !activeFollowUpLoading && (
                      <div
                        data-no-lookup="true"
                        role="alert"
                        className="rounded-xl bg-pastel-rose border border-incorrect/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-pastel-rose-fg select-none"
                      >
                        <div className="flex items-start gap-1.5 min-w-0 flex-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{activeFollowUpError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRetryFollowUp}
                          className="es-pressable min-h-[32px] px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Thử lại</span>
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleFollowUpSubmit} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={followUpInput}
                        disabled={activeFollowUpLoading}
                        onChange={(e) => setFollowUpInput(e.target.value)}
                        placeholder="Đặt câu hỏi thêm về điểm ngữ pháp này..."
                        aria-label="Đặt câu hỏi thêm về điểm ngữ pháp này"
                        className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl bg-surface border border-border-hairline text-xs sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink/20 disabled:opacity-60 transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={activeFollowUpLoading || !followUpInput.trim()}
                        aria-label="Gửi câu hỏi cho AI"
                        className="es-pressable min-h-[42px] min-w-[42px] rounded-xl bg-cta hover:bg-cta-hover text-cta-fg disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        {activeFollowUpLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                      </button>
                    </form>
                  </div>
                </section>
              )}
            </article>
          )}
        </div>
      </div>

      {/* STICKY BOTTOM ACTION BAR */}
      <footer
        data-no-lookup="true"
        data-tour="grammar-action-bar"
        className="shrink-0 bg-surface border-t border-border-hairline px-3 sm:px-5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] select-none"
      >
        <div className="max-w-[820px] mx-auto flex items-center justify-between gap-2">
          {/* Left: Previous Question */}
          <button
            type="button"
            disabled={currentQuestionIndex <= 0 || filteredQuestions.length === 0}
            onClick={() => onSelectQuestionIndex(currentQuestionIndex - 1)}
            aria-label="Câu trước"
            title="Câu trước"
            className="es-pressable min-h-[44px] px-3 sm:px-3.5 py-2 rounded-2xl bg-surface-inset border border-border-hairline text-xs sm:text-[13px] font-semibold text-ink hover:text-accent disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Trước</span>
            <span className="hidden sm:inline">Câu trước</span>
          </button>

          {/* Center: Retry Wrong (with badge) & Reset All (2-step inline confirmation) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {confirmResetAction ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleResetActionClick(confirmResetAction)}
                  className="es-pressable min-h-[44px] px-3 sm:px-3.5 py-2 rounded-2xl bg-pastel-rose text-pastel-rose-fg border border-incorrect/35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isResetting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isResetting
                      ? 'Đang xử lý...'
                      : confirmResetAction === 'wrong'
                        ? `Làm lại ${topicStats.wrong} câu sai?`
                        : 'Làm lại cả bài?'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => setConfirmResetAction(null)}
                  className="es-pressable min-h-[44px] px-3 py-2 rounded-2xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <>
                {topicStats.wrong > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleResetActionClick('wrong')}
                    title="Làm lại các câu sai"
                    className="es-pressable min-h-[44px] px-3 sm:px-3.5 py-2 rounded-2xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink hover:text-pastel-rose-fg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Làm lại sai</span>
                    <span className="font-mono tabular-nums text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-pastel-rose text-pastel-rose-fg">
                      {topicStats.wrong}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={topicStats.answered === 0}
                  onClick={() => void handleResetActionClick('all')}
                  aria-label="Làm lại toàn bộ bài"
                  title="Làm lại toàn bộ bài"
                  className="es-pressable min-h-[44px] min-w-[44px] px-3 rounded-2xl bg-surface-inset border border-border-hairline text-ink-muted hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Right: Primary CTA (Check -> Next Question / View Summary) */}
          <div className="shrink-0">
            {!currentQuestion ? (
              <button
                type="button"
                onClick={() => onChangeFilterMode('all')}
                className="es-pressable min-h-[44px] px-4 sm:px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)]"
              >
                <span>Xem tất cả</span>
              </button>
            ) : !isSubmitted ? (
              <button
                type="button"
                disabled={!canSubmitCurrent}
                onClick={() => void handleCheckAnswer()}
                className="es-pressable min-h-[44px] px-4 sm:px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-45 disabled:cursor-not-allowed text-cta-fg text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Kiểm tra</span>
              </button>
            ) : !isLastQuestion ? (
              <button
                type="button"
                onClick={() => onSelectQuestionIndex(currentQuestionIndex + 1)}
                className="es-pressable min-h-[44px] px-4 sm:px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <span>Câu tiếp</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenSummaryFromBottom}
                className="es-pressable min-h-[44px] px-4 sm:px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <Sparkles className="w-4 h-4" />
                <span>Xem tổng kết</span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
