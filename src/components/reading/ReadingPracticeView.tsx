import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookOpenText,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MinusCircle,
  RotateCcw,
  Sparkles,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import type { ReadingPracticeMode } from '../../hooks/useReadingStudio';
import type {
  ReadingChatMessage,
  ReadingPassage,
  ReadingQuestion,
} from '../../types/reading';
import {
  READING_COACH_QUICK_PROMPTS,
  ReadingCoachDrawer,
} from './ReadingCoachDrawer';

export interface ReadingPracticeViewProps {
  passage: ReadingPassage;
  practiceMode: ReadingPracticeMode;
  elapsedSec: number;
  selectedAnswers: Record<string, number>;
  isSubmitted: boolean;
  activeEvidenceQuestionId: string | null;
  isLookupLocked: boolean;
  chatMessages: ReadingChatMessage[];
  isChatLoading: boolean;
  chatError: string | null;
  onSendChatMessage: (text: string) => Promise<void>;
  onClearChat: () => void;
  onOpenApiKeyModal: () => void;
  onBackToLibrary: () => void;
  onChangePracticeMode: (mode: ReadingPracticeMode) => void;
  onSelectAnswer: (questionId: string, optionIndex: number) => void;
  onSubmitAttempt: () => Promise<void> | void;
  onResetAttempt: () => void;
  onSelectEvidenceQuestion: (questionId: string | null) => void;
}

interface EvidenceMatch {
  paragraphIndex: number;
  start: number;
  end: number;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeForMatch(input: string): { text: string; indexMap: number[] } {
  let text = '';
  const indexMap: number[] = [];
  let pendingSpace = false;

  for (let i = 0; i < input.length; i += 1) {
    let ch = input[i];
    if (ch === '\u2018' || ch === '\u2019' || ch === '`') ch = "'";
    else if (ch === '\u201C' || ch === '\u201D') ch = '"';
    else if (ch === '\u2013' || ch === '\u2014') ch = '-';

    if (/\s/.test(ch)) {
      if (text.length > 0) {
        pendingSpace = true;
      }
      continue;
    }

    if (pendingSpace) {
      text += ' ';
      indexMap.push(i);
      pendingSpace = false;
    }

    text += ch.toLowerCase();
    indexMap.push(i);
  }

  return { text, indexMap };
}

function cleanQuoteCandidate(raw: string): string {
  return raw
    .trim()
    .replace(/^["'“”‘’«»(\[\s]+/, '')
    .replace(/["'“”‘’«»)\]\s]+$/, '')
    .trim();
}

function findEvidenceMatch(paragraphs: string[], rawQuote: string): EvidenceMatch | null {
  const cleaned = cleanQuoteCandidate(rawQuote);
  if (!cleaned) return null;

  // Build candidate strings: full cleaned quote first, then longest segments split by ellipsis
  const candidates: string[] = [cleaned];
  if (/\.{3}|…/.test(cleaned)) {
    const parts = cleaned
      .split(/\.{3}|…/)
      .map((part) => cleanQuoteCandidate(part))
      .filter((part) => part.length >= 16)
      .sort((a, b) => b.length - a.length);
    candidates.push(...parts);
  }

  const normalizedParagraphs = paragraphs.map((p) => normalizeForMatch(p));

  for (const candidate of candidates) {
    const { text: normQuote } = normalizeForMatch(candidate);
    if (!normQuote) continue;

    for (let pIdx = 0; pIdx < normalizedParagraphs.length; pIdx += 1) {
      const { text: normPara, indexMap } = normalizedParagraphs[pIdx];
      const pos = normPara.indexOf(normQuote);
      if (pos !== -1) {
        const start = indexMap[pos];
        const end = indexMap[pos + normQuote.length - 1] + 1;
        if (typeof start === 'number' && typeof end === 'number' && end > start) {
          return { paragraphIndex: pIdx, start, end };
        }
      }
    }
  }

  return null;
}

function getScoreBadgeInfo(score: number, total: number): {
  toneClass: string;
  label: string;
} {
  if (total <= 0) {
    return { toneClass: 'bg-surface-inset/70 text-ink-muted', label: 'Hoàn thành' };
  }
  const ratio = score / total;
  if (ratio >= 0.8) {
    return { toneClass: 'bg-pastel-mint text-pastel-mint-fg', label: 'Xuất sắc' };
  }
  if (ratio >= 0.5) {
    return { toneClass: 'bg-pastel-peach text-pastel-peach-fg', label: 'Khá tốt' };
  }
  return { toneClass: 'bg-pastel-rose text-pastel-rose-fg', label: 'Cần ôn thêm' };
}

interface PassageParagraphsProps {
  passage: ReadingPassage;
  evidenceMatch: EvidenceMatch | null;
  fallbackEvidenceQuote: string | null;
  activeEvidenceLabel: string | null;
  onClearEvidence?: () => void;
}

function PassageParagraphs({
  passage,
  evidenceMatch,
  fallbackEvidenceQuote,
  activeEvidenceLabel,
  onClearEvidence,
}: PassageParagraphsProps) {
  const metaParts: string[] = [];
  if (passage.topicTag) metaParts.push(passage.topicTag);
  if (passage.cefrLevel) metaParts.push(passage.cefrLevel);
  metaParts.push(`${passage.paragraphs.length} đoạn`);

  return (
    <div className="space-y-5">
      <header className="space-y-2 pb-4 border-b border-border-hairline">
        <div
          data-no-lookup="true"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-ink-subtle select-none"
        >
          {metaParts.map((part, idx) => (
            <span key={`passage-meta-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <span aria-hidden="true" className="opacity-60">
                  ·
                </span>
              )}
              <span className={part === passage.cefrLevel ? 'font-mono font-semibold text-accent' : ''}>
                {part}
              </span>
            </span>
          ))}
        </div>

        <h1 className="font-en text-xl sm:text-2xl font-bold text-ink leading-snug tracking-tight text-balance select-text">
          {passage.title}
        </h1>
      </header>

      {/* Fallback quote banner when AI quote cannot be matched verbatim inside paragraph */}
      {fallbackEvidenceQuote && (
        <div className="rounded-2xl bg-pastel-lavender/70 border border-accent/25 px-4 py-3 space-y-1.5">
          <div
            data-no-lookup="true"
            className="flex items-center justify-between gap-2 text-xs font-semibold text-pastel-lavender-fg select-none"
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>Dẫn chứng {activeEvidenceLabel ?? ''}</span>
            </span>
            {onClearEvidence && (
              <button
                type="button"
                onClick={onClearEvidence}
                className="es-pressable px-2 py-1 rounded-lg hover:bg-surface/60 text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Ẩn
              </button>
            )}
          </div>
          <p className="font-en text-sm leading-relaxed text-ink select-text">
            &ldquo;{fallbackEvidenceQuote}&rdquo;
          </p>
        </div>
      )}

      <div className="space-y-4">
        {passage.paragraphs.map((paragraph, index) => {
          const paraNum = String(index + 1).padStart(2, '0');
          const hasMatch = evidenceMatch !== null && evidenceMatch.paragraphIndex === index;

          return (
            <div key={`para-${index}`} className="flex items-start gap-3 sm:gap-3.5">
              <span
                data-no-lookup="true"
                aria-hidden="true"
                className="font-mono tabular-nums text-[11px] font-semibold text-ink-subtle pt-[7px] shrink-0 select-none w-5 text-right"
              >
                {paraNum}
              </span>

              <p className="flex-1 min-w-0 text-[15.5px] sm:text-[16.5px] leading-[1.78] tracking-[0.005em] text-ink font-en select-text">
                {hasMatch ? (
                  <>
                    {paragraph.slice(0, evidenceMatch.start)}
                    <mark
                      data-evidence-mark="true"
                      className="bg-pastel-lavender text-ink rounded-md px-1 py-0.5 transition-colors"
                    >
                      {paragraph.slice(evidenceMatch.start, evidenceMatch.end)}
                    </mark>
                    {paragraph.slice(evidenceMatch.end)}
                  </>
                ) : (
                  paragraph
                )}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReadingPracticeView({
  passage,
  practiceMode,
  elapsedSec,
  selectedAnswers,
  isSubmitted,
  activeEvidenceQuestionId,
  isLookupLocked,
  chatMessages,
  isChatLoading,
  chatError,
  onSendChatMessage,
  onClearChat,
  onOpenApiKeyModal,
  onBackToLibrary,
  onChangePracticeMode,
  onSelectAnswer,
  onSubmitAttempt,
  onResetAttempt,
  onSelectEvidenceQuestion,
}: ReadingPracticeViewProps) {
  const hasQuestions = passage.questions.length > 0;
  const totalQuestions = passage.questions.length;

  const [showQuickPeekFab, setShowQuickPeekFab] = useState<boolean>(false);
  const [isQuickPeekOpen, setIsQuickPeekOpen] = useState<boolean>(false);
  const [isCoachOpen, setIsCoachOpen] = useState<boolean>(false);
  const [showLockedCoachHint, setShowLockedCoachHint] = useState<boolean>(false);
  const [evidenceScrollTick, setEvidenceScrollTick] = useState<number>(0);

  const mobileScrollRef = useRef<HTMLDivElement | null>(null);
  const desktopPassageScrollRef = useRef<HTMLDivElement | null>(null);
  const quickPeekScrollRef = useRef<HTMLDivElement | null>(null);
  const passageEndSentinelRef = useRef<HTMLDivElement | null>(null);
  const summaryCardRef = useRef<HTMLDivElement | null>(null);
  const savedMobileScrollTopRef = useRef<number>(0);
  const lockedHintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('es:tour-screen-enter', { detail: 'reading-practice' }));
  }, []);

  const answeredCount = useMemo(
    () =>
      passage.questions.reduce(
        (count, q) => (typeof selectedAnswers[q.id] === 'number' ? count + 1 : count),
        0,
      ),
    [passage.questions, selectedAnswers],
  );

  const scoreCount = useMemo(() => {
    if (!isSubmitted) return 0;
    return passage.questions.reduce(
      (sum, q) => (selectedAnswers[q.id] === q.correctIndex ? sum + 1 : sum),
      0,
    );
  }, [isSubmitted, passage.questions, selectedAnswers]);

  const activeEvidenceQuestion = useMemo(() => {
    if (!isSubmitted || !activeEvidenceQuestionId) return null;
    const index = passage.questions.findIndex((q) => q.id === activeEvidenceQuestionId);
    if (index === -1) return null;
    return {
      question: passage.questions[index],
      label: `Q${index + 1}`,
    };
  }, [isSubmitted, activeEvidenceQuestionId, passage.questions]);

  const evidenceMatch = useMemo(() => {
    if (!activeEvidenceQuestion) return null;
    return findEvidenceMatch(passage.paragraphs, activeEvidenceQuestion.question.evidenceQuote);
  }, [activeEvidenceQuestion, passage.paragraphs]);

  const fallbackEvidenceQuote = useMemo(() => {
    if (!activeEvidenceQuestion || evidenceMatch) return null;
    const quote = activeEvidenceQuestion.question.evidenceQuote.trim();
    return quote || null;
  }, [activeEvidenceQuestion, evidenceMatch]);

  const openQuickPeek = useCallback(() => {
    if (mobileScrollRef.current) {
      savedMobileScrollTopRef.current = mobileScrollRef.current.scrollTop;
    }
    setIsQuickPeekOpen(true);
  }, []);

  const closeQuickPeek = useCallback(() => {
    setIsQuickPeekOpen(false);
    const savedTop = savedMobileScrollTopRef.current;
    window.requestAnimationFrame(() => {
      const el = mobileScrollRef.current;
      if (el && Math.abs(el.scrollTop - savedTop) > 2) {
        el.scrollTop = savedTop;
      }
    });
  }, []);

  // Reset Quick-Peek & AI Coach UI state when switching passage
  useEffect(() => {
    setIsQuickPeekOpen(false);
    setShowQuickPeekFab(false);
    setIsCoachOpen(false);
    setShowLockedCoachHint(false);
  }, [passage.id]);

  // Synchronize AI Coach drawer lock with timed exam mode
  useEffect(() => {
    if (isLookupLocked) {
      setIsCoachOpen(false);
    } else {
      setShowLockedCoachHint(false);
    }
  }, [isLookupLocked]);

  useEffect(() => {
    return () => {
      if (lockedHintTimerRef.current !== null) {
        window.clearTimeout(lockedHintTimerRef.current);
      }
    };
  }, []);

  const handleCoachButtonClick = useCallback(() => {
    if (isLookupLocked) {
      setShowLockedCoachHint(true);
      if (lockedHintTimerRef.current !== null) {
        window.clearTimeout(lockedHintTimerRef.current);
      }
      lockedHintTimerRef.current = window.setTimeout(() => {
        setShowLockedCoachHint(false);
        lockedHintTimerRef.current = null;
      }, 3400);
      return;
    }
    setIsQuickPeekOpen(false);
    setIsCoachOpen(true);
  }, [isLookupLocked]);

  const handleAskAiAnalyzeMistakes = useCallback(() => {
    if (isLookupLocked) return;
    setIsQuickPeekOpen(false);
    setIsCoachOpen(true);
    if (chatMessages.length === 0 && !isChatLoading) {
      void onSendChatMessage(READING_COACH_QUICK_PROMPTS[0]);
    }
  }, [isLookupLocked, chatMessages.length, isChatLoading, onSendChatMessage]);

  // Auto-close Quick-Peek if viewport widens to iPad/Desktop (>= 768px)
  useEffect(() => {
    if (!isQuickPeekOpen) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsQuickPeekOpen(false);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [isQuickPeekOpen]);

  // Close Quick-Peek with Escape key
  useEffect(() => {
    if (!isQuickPeekOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeQuickPeek();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isQuickPeekOpen, closeQuickPeek]);

  // Mobile IntersectionObserver: show floating Quick-Peek button when user scrolls past the passage
  useEffect(() => {
    if (!hasQuestions) {
      setShowQuickPeekFab(false);
      return;
    }

    const rootEl = mobileScrollRef.current;
    const sentinelEl = passageEndSentinelRef.current;
    if (!rootEl || !sentinelEl || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const rootTop = entry.rootBounds?.top ?? rootEl.getBoundingClientRect().top;
        const scrolledPastAbove =
          !entry.isIntersecting && entry.boundingClientRect.bottom <= rootTop + 12;
        setShowQuickPeekFab(scrolledPastAbove);
      },
      {
        root: rootEl,
        threshold: 0,
      },
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [hasQuestions, passage.id]);

  // Smoothly scroll evidence mark into center view (Desktop passage pane or Mobile Quick-Peek sheet)
  useEffect(() => {
    if (!isSubmitted || !activeEvidenceQuestionId) return;

    const rafId = window.requestAnimationFrame(() => {
      const isMobileViewport = window.matchMedia('(max-width: 767px)').matches;
      const container = isMobileViewport
        ? isQuickPeekOpen
          ? quickPeekScrollRef.current
          : null
        : desktopPassageScrollRef.current;

      if (!container) return;

      const markEl = container.querySelector<HTMLElement>('[data-evidence-mark="true"]');
      if (markEl) {
        markEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        container.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [isSubmitted, activeEvidenceQuestionId, evidenceScrollTick, isQuickPeekOpen]);

  const handleViewEvidence = (questionId: string) => {
    onSelectEvidenceQuestion(questionId);
    setEvidenceScrollTick((prev) => prev + 1);
    if (window.matchMedia('(max-width: 767px)').matches) {
      openQuickPeek();
    }
  };

  const handleSubmit = async () => {
    await onSubmitAttempt();
    window.requestAnimationFrame(() => {
      summaryCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleReset = () => {
    setIsQuickPeekOpen(false);
    onResetAttempt();
  };

  const renderQuestionCard = (question: ReadingQuestion, qIdx: number) => {
    const selectedIdx = selectedAnswers[question.id];
    const hasSelected = typeof selectedIdx === 'number';
    const isCorrect = isSubmitted && hasSelected && selectedIdx === question.correctIndex;
    const isWrong = isSubmitted && hasSelected && selectedIdx !== question.correctIndex;
    const isActiveEvidence = isSubmitted && activeEvidenceQuestionId === question.id;

    return (
      <article
        key={question.id}
        className={`rounded-2xl bg-surface border p-4 sm:p-5 shadow-[var(--es-shadow-card)] space-y-3.5 transition-colors duration-150 ${
          isActiveEvidence ? 'border-accent/45' : 'border-border-hairline'
        }`}
      >
        {/* Question Meta Header */}
        <div
          data-no-lookup="true"
          className="flex flex-wrap items-center justify-between gap-2 select-none"
        >
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-mono tabular-nums font-bold text-accent">
              Q{qIdx + 1}
            </span>
            <span aria-hidden="true" className="text-ink-subtle opacity-60">
              ·
            </span>
            <span className="font-medium text-ink-subtle">
              {question.type === 'tfng' ? 'True · False · Not Given' : 'Trắc nghiệm'}
            </span>
          </div>

          {isSubmitted && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                isCorrect
                  ? 'bg-pastel-mint text-pastel-mint-fg'
                  : isWrong
                    ? 'bg-pastel-rose text-pastel-rose-fg'
                    : 'bg-pastel-peach text-pastel-peach-fg'
              }`}
            >
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Đúng</span>
                </>
              ) : isWrong ? (
                <>
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Sai</span>
                </>
              ) : (
                <>
                  <MinusCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Bỏ trống</span>
                </>
              )}
            </span>
          )}
        </div>

        {/* Question Prompt */}
        <p className="font-en font-semibold text-[15px] leading-relaxed text-ink select-text">
          {question.prompt}
        </p>

        {/* Answer Options */}
        <div className="space-y-2">
          {question.options.map((optionText, optIdx) => {
            const isSelected = selectedIdx === optIdx;
            const isCorrectOption = optIdx === question.correctIndex;
            const letter =
              question.type === 'mcq'
                ? OPTION_LETTERS[optIdx] ?? String(optIdx + 1)
                : optIdx === 0
                  ? 'T'
                  : optIdx === 1
                    ? 'F'
                    : 'NG';

            if (!isSubmitted) {
              return (
                <button
                  key={`${question.id}-opt-${optIdx}`}
                  type="button"
                  onClick={() => onSelectAnswer(question.id, optIdx)}
                  aria-pressed={isSelected}
                  className={`es-pressable w-full text-left min-h-[44px] px-3.5 py-2.5 rounded-xl border transition-all duration-150 flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    isSelected
                      ? 'bg-pastel-lavender border-accent/40 text-ink font-semibold'
                      : 'bg-surface-inset/70 border-border-hairline text-ink hover:border-accent/35 hover:bg-surface-inset'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-bold w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-accent text-cta-fg'
                        : 'bg-surface border border-border-hairline text-ink-muted'
                    }`}
                  >
                    {letter}
                  </span>
                  <span className="font-en text-sm leading-snug pt-0.5 flex-1 min-w-0">
                    {optionText}
                  </span>
                </button>
              );
            }

            // Post-submit static row with select-text so users can look up English vocabulary in options
            const optionClass = isCorrectOption
              ? 'bg-pastel-mint border-correct/40 text-ink font-semibold'
              : isSelected && !isCorrectOption
                ? 'bg-pastel-rose border-incorrect/40 text-ink font-semibold'
                : 'bg-surface-inset/50 border-border-hairline text-ink-muted opacity-85';

            const badgeClass = isCorrectOption
              ? 'bg-correct text-white'
              : isSelected && !isCorrectOption
                ? 'bg-incorrect text-white'
                : 'bg-surface border border-border-hairline text-ink-subtle';

            return (
              <div
                key={`${question.id}-opt-${optIdx}`}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border flex items-start gap-3 transition-colors ${optionClass}`}
              >
                <span
                  data-no-lookup="true"
                  className={`font-mono text-xs font-bold w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 select-none ${badgeClass}`}
                >
                  {letter}
                </span>

                <span className="font-en text-sm leading-snug pt-0.5 flex-1 min-w-0 select-text">
                  {optionText}
                </span>

                {isCorrectOption && (
                  <Check
                    aria-label="Đáp án đúng"
                    className="w-4 h-4 text-pastel-mint-fg shrink-0 mt-1"
                  />
                )}
                {isSelected && !isCorrectOption && (
                  <X
                    aria-label="Đáp án bạn chọn sai"
                    className="w-4 h-4 text-pastel-rose-fg shrink-0 mt-1"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Post-submit Analysis Block */}
        {isSubmitted && (
          <div className="pt-3.5 border-t border-border-hairline space-y-3">
            {question.explanationVi && (
              <p
                data-no-lookup="true"
                className="text-[13px] sm:text-[13.5px] leading-relaxed text-ink-muted"
              >
                {question.explanationVi}
              </p>
            )}

            {question.keywords.length > 0 && (
              <div className="space-y-1.5">
                <span
                  data-no-lookup="true"
                  className="block text-[11px] font-semibold text-ink-subtle select-none"
                >
                  Từ khóa neo &amp; Paraphrase
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {question.keywords.map((kw, kwIdx) => (
                    <span
                      key={`${question.id}-kw-${kwIdx}`}
                      className="font-en text-xs font-medium text-ink bg-surface-inset/70 border border-border-hairline rounded-lg px-2.5 py-1 select-text"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {question.evidenceQuote.trim() && (
              <button
                type="button"
                onClick={() => handleViewEvidence(question.id)}
                className={`es-pressable min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isActiveEvidence
                    ? 'bg-pastel-lavender text-pastel-lavender-fg border-accent/35'
                    : 'bg-surface-inset/70 text-ink border-border-hairline hover:bg-pastel-lavender/60 hover:text-pastel-lavender-fg'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isActiveEvidence ? 'Đang tô sáng dẫn chứng' : 'Xem dẫn chứng trong bài'}
                </span>
              </button>
            )}
          </div>
        )}
      </article>
    );
  };

  const scoreInfo = getScoreBadgeInfo(scoreCount, totalQuestions);
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-canvas">
      {/* Compact Top Control Bar */}
      <div
        data-no-lookup="true"
        className="shrink-0 bg-canvas border-b border-border-hairline px-3 sm:px-5 py-2 select-none"
      >
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left: Back + Truncated Title */}
          <div className="flex items-center gap-2 min-w-0 flex-1 basis-[200px]">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="es-pressable min-h-[44px] px-3 py-2 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink hover:border-accent/35 inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kho bài</span>
            </button>

            <span
              title={passage.title}
              className="font-en text-xs sm:text-sm font-bold text-ink truncate min-w-0"
            >
              {passage.title}
            </span>
          </div>

          {/* Right: Timer + Mode Switch + Lookup Status Badge */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasQuestions && (
              <div
                aria-label="Thời gian làm bài"
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[44px] rounded-xl bg-surface border border-border-hairline font-mono tabular-nums text-xs font-semibold text-ink"
              >
                <Clock
                  className={`w-3.5 h-3.5 shrink-0 ${
                    practiceMode === 'timed' && !isSubmitted ? 'text-accent' : 'text-ink-subtle'
                  }`}
                />
                <span>{formatDuration(elapsedSec)}</span>
              </div>
            )}

            {hasQuestions && !isSubmitted && (
              <div
                role="group"
                data-tour="reading-timed-mode"
                aria-label="Chế độ luyện tập"
                className="inline-flex items-center p-0.5 rounded-xl bg-surface-inset/70 border border-border-hairline"
              >
                <button
                  type="button"
                  onClick={() => onChangePracticeMode('timed')}
                  aria-pressed={practiceMode === 'timed'}
                  className={`es-pressable min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    practiceMode === 'timed'
                      ? 'bg-surface text-ink shadow-[var(--es-shadow-card)]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  <span>Thi thử bấm giờ</span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangePracticeMode('free')}
                  aria-pressed={practiceMode === 'free'}
                  className={`es-pressable min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    practiceMode === 'free'
                      ? 'bg-surface text-ink shadow-[var(--es-shadow-card)]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>Đọc tự do</span>
                </button>
              </div>
            )}

            {/* AI Reading Coach Trigger (Synchronized with Timed Exam Lock) */}
            <button
              type="button"
              data-tour="reading-coach"
              onClick={handleCoachButtonClick}
              aria-disabled={isLookupLocked}
              title={
                isLookupLocked
                  ? 'Nộp bài hoặc chuyển Đọc tự do để hỏi AI Coach'
                  : 'Mở trợ lý AI Reading Coach'
              }
              className={`es-pressable min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                isLookupLocked
                  ? 'bg-surface-inset/70 border-border-hairline text-ink-subtle cursor-not-allowed opacity-80'
                  : 'bg-pastel-lavender hover:bg-accent border-accent/35 text-pastel-lavender-fg hover:text-cta-fg cursor-pointer shadow-[var(--es-shadow-card)]'
              }`}
            >
              {isLookupLocked ? (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>AI Coach</span>
              {!isLookupLocked && chatMessages.length > 0 && (
                <span className="font-mono tabular-nums text-[10.5px] font-bold opacity-85">
                  ({chatMessages.length})
                </span>
              )}
            </button>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold whitespace-nowrap ${
                isLookupLocked
                  ? 'bg-pastel-peach text-pastel-peach-fg'
                  : 'bg-pastel-mint text-pastel-mint-fg'
              }`}
            >
              {isLookupLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Đang khóa tra từ</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Bôi đen để tra từ</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Brief inline hint when user taps locked AI Coach button during timed exam */}
        {isLookupLocked && showLockedCoachHint && (
          <div
            role="status"
            aria-live="polite"
            className="max-w-[1280px] mx-auto mt-1.5 rounded-xl bg-pastel-peach/75 px-3 py-1.5 text-[11.5px] font-medium text-pastel-peach-fg flex items-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Nộp bài hoặc chuyển Đọc tự do để hỏi AI Coach</span>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {!hasQuestions ? (
        /* Free Reading Single Centered Column */
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3.5 sm:px-6 py-5 sm:py-7 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
          <article
            data-tour="reading-passage"
            className="max-w-3xl mx-auto rounded-3xl bg-surface border border-border-hairline p-5 sm:p-8 shadow-[var(--es-shadow-card)] space-y-5"
          >
            <div
              data-no-lookup="true"
              className="rounded-2xl bg-surface-inset/70 border border-border-hairline px-3.5 py-2.5 flex items-center gap-2 text-xs text-ink-muted select-none"
            >
              <Sparkles className="w-4 h-4 text-accent shrink-0" />
              <span>
                Chế độ đọc tự do — bôi đen từ hoặc cụm từ tiếng Anh bất kỳ để tra nghĩa và lưu vào Kho SRS.
              </span>
            </div>

            <PassageParagraphs
              passage={passage}
              evidenceMatch={null}
              fallbackEvidenceQuote={null}
              activeEvidenceLabel={null}
            />
          </article>
        </div>
      ) : (
        /* Dual-Column Split on iPad/Desktop (>= 768px) & Single-Column Flow on Mobile (< 768px) */
        <div
          ref={mobileScrollRef}
          className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden studio-scroll px-3.5 sm:px-6 py-4 sm:py-5 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-5"
        >
          <div className="max-w-[1280px] mx-auto grid grid-cols-1 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-5 md:h-full md:min-h-0">
            {/* Left Column: Passage */}
            <section
              ref={desktopPassageScrollRef}
              aria-label="Đoạn văn đọc hiểu"
              className="md:h-full md:overflow-y-auto md:studio-scroll md:pr-1"
            >
              <article
                data-tour="reading-passage"
                className="rounded-3xl bg-surface border border-border-hairline p-5 sm:p-7 shadow-[var(--es-shadow-card)]"
              >
                <PassageParagraphs
                  passage={passage}
                  evidenceMatch={evidenceMatch}
                  fallbackEvidenceQuote={fallbackEvidenceQuote}
                  activeEvidenceLabel={activeEvidenceQuestion?.label ?? null}
                  onClearEvidence={() => onSelectEvidenceQuestion(null)}
                />
              </article>

              {/* Mobile IntersectionObserver Sentinel at bottom of passage */}
              <div
                ref={passageEndSentinelRef}
                className="h-px w-full md:hidden"
                aria-hidden="true"
              />
            </section>

            {/* Right Column: Questions & Grading */}
            <section
              aria-label="Danh sách câu hỏi"
              className="md:h-full md:overflow-y-auto md:studio-scroll md:pr-1 space-y-4"
            >
              {/* Post-Submit Summary Card */}
              {isSubmitted && (
                <div
                  ref={summaryCardRef}
                  data-no-lookup="true"
                  className="rounded-3xl bg-surface border border-border-hairline p-4 sm:p-5 shadow-[var(--es-shadow-card)] space-y-3.5 select-none"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-mono tabular-nums text-sm font-bold ${scoreInfo.toneClass}`}
                        >
                          <Check className="w-4 h-4 shrink-0" />
                          <span>
                            {scoreCount}/{totalQuestions} câu đúng
                          </span>
                        </span>
                        <span className="text-xs font-semibold text-ink-muted">
                          {scoreInfo.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-ink-subtle">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Thời gian làm bài:{' '}
                          <span className="font-mono tabular-nums font-semibold text-ink">
                            {formatDuration(elapsedSec)}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleAskAiAnalyzeMistakes}
                        className="es-pressable min-h-[44px] px-3.5 py-2 rounded-2xl bg-pastel-lavender hover:bg-accent border border-accent/35 text-xs font-semibold text-pastel-lavender-fg hover:text-cta-fg inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Hỏi AI phân tích lỗi sai</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleReset}
                        className="es-pressable min-h-[44px] px-3.5 py-2 rounded-2xl bg-surface-inset/70 hover:bg-pastel-lavender/60 border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Làm lại từ đầu</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-pastel-mint/65 px-3.5 py-2.5 flex items-start gap-2 text-xs font-medium text-pastel-mint-fg leading-relaxed">
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Đã mở khóa bôi đen tra từ &amp; AI Coach — chạm giữ từ bất kỳ để lưu vào Kho.
                    </span>
                  </div>
                </div>
              )}

              {/* Questions Section Header */}
              <div
                data-no-lookup="true"
                className="flex items-center justify-between gap-2 px-0.5 select-none"
              >
                <h2 className="text-sm font-bold text-ink">Câu hỏi đọc hiểu</h2>
                <span className="font-mono tabular-nums text-xs font-semibold text-ink-subtle">
                  {isSubmitted
                    ? `${scoreCount}/${totalQuestions} đúng`
                    : `Đã chọn ${answeredCount}/${totalQuestions} câu`}
                </span>
              </div>

              {/* Question Cards */}
              <div className="space-y-3.5">
                {passage.questions.map((question, idx) => renderQuestionCard(question, idx))}
              </div>

              {/* Submit / Retry Footer */}
              <div
                data-no-lookup="true"
                className="pt-1 pb-[env(safe-area-inset-bottom)] select-none"
              >
                {!isSubmitted ? (
                  <div className="rounded-2xl bg-surface border border-border-hairline p-4 shadow-[var(--es-shadow-card)] space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-ink-muted">
                        Tiến độ chọn đáp án
                      </span>
                      <span className="font-mono tabular-nums font-bold text-ink">
                        Đã chọn {answeredCount}/{totalQuestions} câu
                      </span>
                    </div>

                    {unansweredCount > 0 && (
                      <p className="text-[11.5px] text-ink-subtle">
                        Còn {unansweredCount} câu chưa chọn — bạn vẫn có thể nộp bài bất cứ lúc nào.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleSubmit()}
                      className="es-pressable w-full min-h-[48px] px-5 py-3 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Nộp bài &amp; Chấm điểm</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="es-pressable w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface border border-border-hairline hover:border-accent/40 text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Làm lại từ đầu</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Mobile Floating Quick-Peek Button (only on Mobile < 768px when scrolled past passage) */}
      {hasQuestions && showQuickPeekFab && !isQuickPeekOpen && (
        <button
          type="button"
          data-no-lookup="true"
          onClick={openQuickPeek}
          className="md:hidden fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] min-h-[44px] px-4 py-2.5 rounded-full bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-2 shadow-[var(--es-shadow-float)] es-pressable transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <BookOpenText className="w-4 h-4 shrink-0" />
          <span>Xem đoạn văn</span>
        </button>
      )}

      {/* Mobile Quick-Peek Sheet (z-[700] sits above AppModeNav z-40 and below AI drawers z-[800] & WordLookupPopover z-[900]; NO role="dialog" so global text selection works inside!) */}
      {hasQuestions && isQuickPeekOpen && (
        <div className="md:hidden fixed inset-0 z-[700] flex flex-col justify-end">
          {/* Scrim backdrop */}
          <div
            data-no-lookup="true"
            onClick={closeQuickPeek}
            aria-hidden="true"
            className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
          />

          {/* Bottom Sheet ~82% height */}
          <aside
            aria-label="Xem nhanh đoạn văn"
            className="relative h-[82dvh] max-h-[82dvh] flex flex-col rounded-t-3xl bg-surface border-t border-border-hairline shadow-[var(--es-shadow-float)] overflow-hidden"
          >
            {/* Sheet Header */}
            <div
              data-no-lookup="true"
              className="shrink-0 px-4 pt-2.5 pb-3 border-b border-border-hairline space-y-2 select-none"
            >
              <div className="w-10 h-1 rounded-full bg-border-hairline mx-auto" aria-hidden="true" />
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-ink truncate">Đoạn văn đọc hiểu</h2>
                  <p className="text-[11px] text-ink-subtle truncate">
                    {isLookupLocked
                      ? 'Đang khóa tra từ trong chế độ Thi thử bấm giờ'
                      : 'Có thể bôi đen từ bất kỳ để tra nghĩa & lưu vào Kho'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeQuickPeek}
                  className="es-pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-surface-inset/70 border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Đóng</span>
                </button>
              </div>
            </div>

            {/* Scrollable Passage Content inside Quick-Peek */}
            <div
              ref={quickPeekScrollRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain studio-scroll px-4 py-4 pb-[calc(2rem+env(safe-area-inset-bottom))]"
            >
              <PassageParagraphs
                passage={passage}
                evidenceMatch={evidenceMatch}
                fallbackEvidenceQuote={fallbackEvidenceQuote}
                activeEvidenceLabel={activeEvidenceQuestion?.label ?? null}
                onClearEvidence={() => onSelectEvidenceQuestion(null)}
              />
            </div>
          </aside>
        </div>
      )}

      {/* AI Reading Coach Drawer (Locked during timed exam, stays below WordLookupPopover) */}
      <ReadingCoachDrawer
        isOpen={isCoachOpen && !isLookupLocked}
        onClose={() => setIsCoachOpen(false)}
        passageTitle={passage.title}
        cefrLevel={passage.cefrLevel}
        hasQuestions={hasQuestions}
        isSubmitted={isSubmitted}
        messages={chatMessages}
        isLoading={isChatLoading}
        error={chatError}
        onSendMessage={onSendChatMessage}
        onClearChat={onClearChat}
        onOpenApiKeyModal={onOpenApiKeyModal}
      />
    </div>
  );
}
