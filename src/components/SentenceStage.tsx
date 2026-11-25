import { Languages, Pause, Play } from 'lucide-react';
import { MouseEvent, useCallback, useEffect, useMemo, useRef } from 'react';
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
    e: MouseEvent<HTMLButtonElement>,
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
      className="bg-[#181B22] border border-[#262A34] rounded-2xl p-3 sm:p-5 lg:p-6 select-text"
    >
      {/* Header metadata + Play button */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5 sm:mb-5 select-none" data-no-lookup="true">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
          <span className="font-mono font-semibold text-[#A5B4FC] tabular-nums">
            Câu #{segmentIndex + 1}
          </span>
          {cefrLevel && (
            <>
              <span aria-hidden="true" className="text-[#475569]">
                ·
              </span>
              <span>CEFR {cefrLevel}</span>
            </>
          )}
          <span aria-hidden="true" className="text-[#475569]">
            ·
          </span>
          <span>{hasExactWordTimestamps ? 'Khớp từng từ' : 'Ước lượng theo từ'}</span>
        </div>

        <button
          type="button"
          onClick={onTogglePlay}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            isPlaying
              ? 'bg-[#6366F1]/15 border-[#6366F1] text-[#A5B4FC]'
              : 'bg-[#12151B] border-[#262A34] text-[#E2E8F0] hover:border-[#3A4152] hover:text-white'
          }`}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{isPlaying ? 'Đang phát' : 'Nghe câu này'}</span>
        </button>
      </div>

      {/* Interactive word-by-word karaoke highlight + IPA */}
      <div className="flex flex-wrap items-start gap-x-1 sm:gap-x-2 gap-y-2 sm:gap-y-4 py-0.5">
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
                handleWordClick(e as any, wordIndex, word.text, clean, word.ipa);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleWordClick(e as any, wordIndex, word.text, clean, word.ipa);
                }
              }}
              className={`group flex flex-col items-center rounded-lg sm:rounded-xl px-1.5 sm:px-2 py-1 sm:py-1.5 min-h-[36px] sm:min-h-[44px] transition-colors duration-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
                isSelected
                  ? 'bg-[#6366F1] text-white'
                  : isKaraokeActive
                    ? 'bg-[#6366F1]/25 text-white ring-1 ring-[#6366F1]/70'
                    : isKaraokePassed
                      ? 'text-[#E2E8F0] hover:bg-[#262A34]/70'
                      : 'text-[#F8FAFC] hover:bg-[#262A34]/70'
              }`}
            >
              <span className="text-[17px] sm:text-[24px] lg:text-[28px] font-semibold tracking-[0.01em] leading-snug sm:leading-tight select-text">
                {word.text}
              </span>
              {showIPA && word.ipa && (
                <span
                  className={`mt-0.5 sm:mt-1.5 font-mono text-[10.5px] sm:text-[13px] leading-none select-none ${
                    isSelected || isKaraokeActive
                      ? 'text-[#E0E7FF]'
                      : isPoor
                        ? 'text-[#FCA5A5]'
                        : isFair
                          ? 'text-[#FBBF24]'
                          : 'text-[#8B95A7] group-hover:text-[#CBD5E1]'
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
        <div data-no-lookup="true" className="mt-3 sm:mt-5 rounded-xl bg-[#12151B] border border-[#262A34] p-3 sm:p-4 flex items-start gap-3 select-none">
          <div
            className="w-8 h-8 rounded-lg bg-[#181B22] border border-[#262A34] flex items-center justify-center text-[#94A3B8] shrink-0 mt-0.5"
            aria-hidden="true"
          >
            <Languages className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#94A3B8] mb-1">
              Bản dịch tiếng Việt chuẩn ngữ cảnh
            </p>
            <p className="text-[13.5px] sm:text-[15px] leading-relaxed text-[#E2E8F0]">
              {segment.translation || 'Chưa có bản dịch cho câu này.'}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
