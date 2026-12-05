import { Languages, Pause, Play } from 'lucide-react';
import { KeyboardEvent, MouseEvent, useCallback, useEffect, useMemo, useRef } from 'react';
import { Segment, SelectedWordInfo } from '../types/lesson';
import type { SentencePracticeRecord } from '../types/pronunciation';
import { cleanWordText, getSegmentWords } from '../utils/syncEngine';

interface SentenceStageProps {
  segment: Segment;
  segmentIndex: number;
  cefrLevel?: string;
  practiceRecord?: SentencePracticeRecord;
  showIPA: boolean;
  showTranslation: boolean;
  isPlaying: boolean;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onTogglePlay: () => void;
}

const USER_SCROLL_RESUME_MS = 2500;

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let parent = el?.parentElement ?? null;
  while (parent) {
    const overflowY = window.getComputedStyle(parent).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') return parent;
    parent = parent.parentElement;
  }
  return null;
}

export function SentenceStage({
  segment,
  segmentIndex,
  cefrLevel,
  practiceRecord,
  showIPA,
  showTranslation,
  isPlaying,
  activeWordIndex,
  selectedWord,
  onSelectWord,
  onTogglePlay,
}: SentenceStageProps) {
  const words = useMemo(() => getSegmentWords(segment), [segment]);
  const hasExactWordTimestamps = Boolean(segment.words && segment.words.length > 0);

  const sectionRef = useRef<HTMLElement | null>(null);
  const wordRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const isUserInteractingRef = useRef<boolean>(false);
  const resumeTimerRef = useRef<number | null>(null);
  const prevIsPlayingRef = useRef<boolean>(isPlaying);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const pauseAutoScroll = useCallback(() => {
    isUserInteractingRef.current = true;
    clearResumeTimer();
  }, [clearResumeTimer]);

  const scheduleResumeAutoScroll = useCallback(() => {
    clearResumeTimer();
    resumeTimerRef.current = window.setTimeout(() => {
      isUserInteractingRef.current = false;
      resumeTimerRef.current = null;
    }, USER_SCROLL_RESUME_MS);
  }, [clearResumeTimer]);

  const handleWheelInteraction = useCallback(() => {
    pauseAutoScroll();
    scheduleResumeAutoScroll();
  }, [pauseAutoScroll, scheduleResumeAutoScroll]);

  useEffect(() => {
    window.addEventListener('touchstart', pauseAutoScroll, { passive: true });
    window.addEventListener('touchmove', pauseAutoScroll, { passive: true });
    window.addEventListener('touchend', scheduleResumeAutoScroll, { passive: true });
    window.addEventListener('touchcancel', scheduleResumeAutoScroll, { passive: true });
    window.addEventListener('wheel', handleWheelInteraction, { passive: true });

    return () => {
      window.removeEventListener('touchstart', pauseAutoScroll);
      window.removeEventListener('touchmove', pauseAutoScroll);
      window.removeEventListener('touchend', scheduleResumeAutoScroll);
      window.removeEventListener('touchcancel', scheduleResumeAutoScroll);
      window.removeEventListener('wheel', handleWheelInteraction);
      clearResumeTimer();
    };
  }, [pauseAutoScroll, scheduleResumeAutoScroll, handleWheelInteraction, clearResumeTimer]);

  useEffect(() => {
    clearResumeTimer();
    isUserInteractingRef.current = false;
  }, [segment.id, clearResumeTimer]);

  useEffect(() => {
    if (!prevIsPlayingRef.current && isPlaying) {
      clearResumeTimer();
      isUserInteractingRef.current = false;
    }
    prevIsPlayingRef.current = isPlaying;
  }, [isPlaying, clearResumeTimer]);

  useEffect(() => {
    if (!isPlaying || activeWordIndex < 0 || isUserInteractingRef.current) return;
    const el = wordRefs.current.get(activeWordIndex);
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const scrollContainer = findScrollContainer(sectionRef.current);
    const containerRect = scrollContainer?.getBoundingClientRect();
    const visibleTop = containerRect ? Math.max(0, containerRect.top) : 0;
    const visibleBottom = containerRect
      ? Math.min(window.innerHeight, containerRect.bottom)
      : window.innerHeight;
    const edgeBuffer = Math.min(48, Math.max(16, (visibleBottom - visibleTop) * 0.16));

    const isOutOrNearEdge =
      rect.top < visibleTop + edgeBuffer || rect.bottom > visibleBottom - edgeBuffer;
    if (isOutOrNearEdge) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
  }, [isPlaying, activeWordIndex, segment.id]);

  const { poorWordSet, fairWordSet } = useMemo(() => {
    const poor = new Set<string>();
    const fair = new Set<string>();
    const chips = practiceRecord?.lastResult.isSpeechValid
      ? practiceRecord.lastResult.wordChips
      : [];
    for (const chip of chips) {
      const cleaned = cleanWordText(chip.word);
      if (!cleaned) continue;
      if (chip.status === 'poor') poor.add(cleaned);
      else if (chip.status === 'fair') fair.add(cleaned);
    }
    return { poorWordSet: poor, fairWordSet: fair };
  }, [practiceRecord]);

  const handleWordClick = (
    e: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>,
    wordIndex: number,
    text: string,
    clean: string,
    ipa?: string,
  ) => {
    const isSameSelected =
      selectedWord !== null &&
      selectedWord.segmentId === segment.id &&
      selectedWord.wordIndex === wordIndex;

    if (isSameSelected) {
      onSelectWord(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    onSelectWord({
      segmentId: segment.id,
      wordIndex,
      text,
      cleanWord: clean || text,
      ipa,
      contextSentence: segment.text,
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      },
    });
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Khung câu trọng tâm"
      onTouchStart={pauseAutoScroll}
      onTouchMove={pauseAutoScroll}
      onTouchEnd={scheduleResumeAutoScroll}
      onTouchCancel={scheduleResumeAutoScroll}
      onWheel={handleWheelInteraction}
      className="bg-surface border border-border-hairline rounded-2xl sm:rounded-3xl p-3 sm:p-6 lg:p-7 shadow-[var(--es-shadow-card)] select-text"
    >
      {/* Header metadata + Play button */}
      <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-6 select-none" data-no-lookup="true">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="sm:hidden px-2.5 py-1 rounded-full bg-pastel-lavender text-pastel-lavender-fg font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap truncate">
            Câu #{segmentIndex + 1}
            {cefrLevel ? ` · ${cefrLevel}` : ''}
          </span>
          <span className="hidden sm:inline-flex px-3 py-1 rounded-full bg-pastel-lavender text-pastel-lavender-fg font-mono text-xs font-semibold tabular-nums">
            Câu #{segmentIndex + 1}
          </span>
          {cefrLevel && (
            <span className="hidden sm:inline-flex px-3 py-1 rounded-full bg-pastel-lavender text-pastel-lavender-fg font-mono text-xs font-semibold">
              CEFR {cefrLevel}
            </span>
          )}
          <span className="hidden sm:inline text-xs text-ink-subtle font-medium ml-1">
            {hasExactWordTimestamps ? 'Khớp từng từ' : 'Ước lượng theo từ'}
          </span>
        </div>

        <button
          type="button"
          onClick={onTogglePlay}
          className={`es-pressable relative min-h-[36px] sm:min-h-[44px] min-w-[40px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl border text-xs font-semibold transition-all duration-150 flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)] ${
            isPlaying
              ? 'bg-accent/15 border-accent text-accent ring-2 ring-[var(--es-accent)]/25'
              : 'bg-cta text-cta-fg hover:bg-cta-hover border-transparent'
          }`}
        >
          {isPlaying && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-xl sm:rounded-2xl ring-2 ring-[var(--es-accent)]/40 animate-pulse"
            />
          )}
          {isPlaying ? <Pause className="w-3.5 h-3.5 relative z-10" /> : <Play className="w-3.5 h-3.5 relative z-10" />}
          <span className="relative z-10">{isPlaying ? 'Đang phát' : 'Nghe câu này'}</span>
        </button>
      </div>

      {/* Interactive word-by-word karaoke highlight + IPA */}
      <div className="flex flex-wrap items-start gap-x-1 sm:gap-x-2.5 gap-y-1.5 sm:gap-y-3.5 py-0.5 sm:py-1">
        {words.map((word, wordIndex) => {
          const clean = cleanWordText(word.text);
          const isSelected =
            selectedWord !== null &&
            selectedWord.segmentId === segment.id &&
            selectedWord.wordIndex === wordIndex;
          const isKaraokeActive = isPlaying && activeWordIndex === wordIndex;
          const isKaraokePassed = isPlaying && activeWordIndex > wordIndex;
          const isPoor = poorWordSet.has(clean);
          const isFair = !isPoor && fairWordSet.has(clean);

          return (
            <div
              key={`${segment.id}-w-${wordIndex}`}
              ref={(el) => {
                if (el) wordRefs.current.set(wordIndex, el);
                else wordRefs.current.delete(wordIndex);
              }}
              role="button"
              tabIndex={0}
              onClick={(e) => {
                if (window.getSelection()?.toString().trim()) return;
                handleWordClick(e, wordIndex, word.text, clean, word.ipa);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleWordClick(e, wordIndex, word.text, clean, word.ipa);
                }
              }}
              className={`group flex flex-col items-center rounded-xl px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[36px] sm:min-h-[46px] transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                isSelected
                  ? 'bg-cta text-cta-fg'
                  : isKaraokeActive
                    ? 'bg-pastel-lavender text-pastel-lavender-fg ring-1 ring-accent/40 font-bold'
                    : isKaraokePassed
                      ? 'text-ink hover:bg-surface-inset'
                      : 'text-ink hover:bg-surface-inset'
              }`}
            >
              <span className="font-en text-[17px] sm:text-xl lg:text-[26px] font-semibold leading-snug select-text">
                {word.text}
              </span>
              {showIPA && word.ipa && (
                <span
                  className={`mt-0.5 sm:mt-1 font-mono text-[11px] sm:text-[13px] leading-tight select-none ${
                    isSelected
                      ? 'text-cta-fg/80'
                      : isKaraokeActive
                        ? 'text-pastel-lavender-fg font-semibold'
                        : isPoor
                          ? 'text-pastel-rose-fg'
                          : isFair
                            ? 'text-pastel-peach-fg'
                            : 'text-ink-subtle group-hover:text-ink-muted'
                  }`}
                >
                  {word.ipa}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Vietnamese contextual translation */}
      {showTranslation && (
        <div data-no-lookup="true" className="mt-2.5 sm:mt-6 rounded-xl sm:rounded-2xl bg-surface-inset/70 border border-border-hairline p-2.5 sm:p-5 flex items-start gap-2.5 sm:gap-3.5 select-none">
          <div
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-surface border border-border-hairline flex items-center justify-center text-ink-subtle shrink-0 mt-0.5 shadow-[var(--es-shadow-card)]"
            aria-hidden="true"
          >
            <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-ink-muted mb-0.5 sm:mb-1">
              Bản dịch tiếng Việt chuẩn ngữ cảnh
            </p>
            <p className="text-[13.5px] sm:text-[15.5px] leading-snug sm:leading-relaxed text-ink font-medium">
              {segment.translation || 'Chưa có bản dịch cho câu này.'}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
