import { Languages, Minus, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import { useMemo } from 'react';
import {
  PronunciationFeedback,
  Segment,
  SegmentAdjustment,
  SelectedWordInfo,
} from '../types/lesson';
import {
  cleanWordText,
  formatDelta,
  formatPreciseTime,
  getEffectiveBounds,
  getSegmentWords,
} from '../utils/syncEngine';

interface SentenceStageProps {
  segment: Segment;
  segmentIndex: number;
  cefrLevel?: string;
  adjustment?: SegmentAdjustment;
  feedback?: PronunciationFeedback;
  showIPA: boolean;
  showTranslation: boolean;
  isPlaying: boolean;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onTogglePlay: () => void;
  onAdjustStart: (deltaStep: number) => void;
  onAdjustEnd: (deltaStep: number) => void;
  onResetAdjustment: () => void;
}

export function SentenceStage({
  segment,
  segmentIndex,
  cefrLevel,
  adjustment,
  feedback,
  showIPA,
  showTranslation,
  isPlaying,
  activeWordIndex,
  selectedWord,
  onSelectWord,
  onTogglePlay,
  onAdjustStart,
  onAdjustEnd,
  onResetAdjustment,
}: SentenceStageProps) {
  const words = useMemo(() => getSegmentWords(segment, adjustment), [segment, adjustment]);
  const { effectiveStart, effectiveEnd } = useMemo(
    () => getEffectiveBounds(segment, adjustment),
    [segment, adjustment],
  );

  const startDelta = adjustment?.startDelta ?? 0;
  const endDelta = adjustment?.endDelta ?? 0;
  const hasAdjustment = startDelta !== 0 || endDelta !== 0;
  const hasExactWordTimestamps = Boolean(segment.words && segment.words.length > 0);

  const incorrectWordSet = useMemo(
    () =>
      new Set(
        (feedback?.wordScores ?? [])
          .filter((item) => item.status === 'incorrect')
          .map((item) => item.word.toLowerCase()),
      ),
    [feedback],
  );

  return (
    <section
      aria-label="Khung câu trọng tâm"
      className="bg-[#181B22] border border-[#262A34] rounded-2xl p-5 lg:p-6"
    >
      {/* Header metadata + Play button */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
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
      <div className="flex flex-wrap items-start gap-x-2 gap-y-4 py-1">
        {words.map((word, wordIndex) => {
          const clean = cleanWordText(word.text);
          const isSelected =
            selectedWord !== null &&
            selectedWord.segmentId === segment.id &&
            selectedWord.wordIndex === wordIndex;
          const isKaraokeActive = isPlaying && activeWordIndex === wordIndex;
          const isKaraokePassed = isPlaying && activeWordIndex > wordIndex;
          const isIncorrect = incorrectWordSet.has(clean);

          return (
            <button
              key={`${segment.id}-w-${wordIndex}`}
              type="button"
              onClick={() =>
                onSelectWord(
                  isSelected
                    ? null
                    : {
                        segmentId: segment.id,
                        wordIndex,
                        text: word.text,
                        cleanWord: clean || word.text,
                        ipa: word.ipa,
                      },
                )
              }
              className={`group flex flex-col items-center rounded-xl px-2 py-1.5 min-h-[44px] transition-colors duration-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
                isSelected
                  ? 'bg-[#6366F1] text-white'
                  : isKaraokeActive
                    ? 'bg-[#6366F1]/25 text-white ring-1 ring-[#6366F1]/70'
                    : isKaraokePassed
                      ? 'text-[#E2E8F0] hover:bg-[#262A34]/70'
                      : 'text-[#F8FAFC] hover:bg-[#262A34]/70'
              }`}
            >
              <span className="text-[24px] lg:text-[28px] font-semibold tracking-[0.01em] leading-tight">
                {word.text}
              </span>
              {showIPA && word.ipa && (
                <span
                  className={`mt-1.5 font-mono text-[13px] leading-none ${
                    isSelected || isKaraokeActive
                      ? 'text-[#E0E7FF]'
                      : isIncorrect
                        ? 'text-[#F43F5E]'
                        : 'text-[#8B95A7] group-hover:text-[#CBD5E1]'
                  }`}
                >
                  {word.ipa}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected word inline indicator (ready for Task 3 Popover) */}
      {selectedWord && selectedWord.segmentId === segment.id && (
        <div className="mt-4 px-4 py-2.5 rounded-xl bg-[#6366F1]/10 border border-[#6366F1]/35 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-white">{selectedWord.cleanWord}</span>
            {selectedWord.ipa && (
              <span className="font-mono text-xs text-[#A5B4FC]">{selectedWord.ipa}</span>
            )}
            <span aria-hidden="true" className="text-[#475569]">
              ·
            </span>
            <span className="text-xs text-[#CBD5E1]">
              Đã chọn từ (Popover tra cứu AI & y khoa sẽ mở tại đây ở Task 3)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectWord(null)}
            aria-label="Bỏ chọn từ"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#262A34]/70 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Per-Segment Local Timing Adjustment Controls (Start ±0.2s / End ±0.2s / Reset) */}
      <div className="mt-5 pt-4 border-t border-[#262A34] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Start adjustment */}
          <div className="flex items-center gap-1.5 bg-[#12151B] border border-[#262A34] rounded-xl px-2 py-1">
            <span className="text-[11px] font-medium text-[#94A3B8] pl-1">Start</span>
            <button
              type="button"
              onClick={() => onAdjustStart(-0.2)}
              aria-label="Giảm thời điểm bắt đầu câu 0.2 giây"
              className="w-8 h-8 rounded-lg bg-[#181B22] hover:bg-[#262A34] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-xs text-[#F1F5F9] tabular-nums px-1 min-w-[54px] text-center">
              {formatPreciseTime(effectiveStart)}
            </span>
            <button
              type="button"
              onClick={() => onAdjustStart(0.2)}
              aria-label="Tăng thời điểm bắt đầu câu 0.2 giây"
              className="w-8 h-8 rounded-lg bg-[#181B22] hover:bg-[#262A34] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {startDelta !== 0 && (
              <span className="font-mono text-[11px] text-[#818CF8] tabular-nums pr-1">
                {formatDelta(startDelta)}
              </span>
            )}
          </div>

          {/* End adjustment */}
          <div className="flex items-center gap-1.5 bg-[#12151B] border border-[#262A34] rounded-xl px-2 py-1">
            <span className="text-[11px] font-medium text-[#94A3B8] pl-1">End</span>
            <button
              type="button"
              onClick={() => onAdjustEnd(-0.2)}
              aria-label="Giảm thời điểm kết thúc câu 0.2 giây"
              className="w-8 h-8 rounded-lg bg-[#181B22] hover:bg-[#262A34] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-xs text-[#F1F5F9] tabular-nums px-1 min-w-[54px] text-center">
              {formatPreciseTime(effectiveEnd)}
            </span>
            <button
              type="button"
              onClick={() => onAdjustEnd(0.2)}
              aria-label="Tăng thời điểm kết thúc câu 0.2 giây"
              className="w-8 h-8 rounded-lg bg-[#181B22] hover:bg-[#262A34] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {endDelta !== 0 && (
              <span className="font-mono text-[11px] text-[#818CF8] tabular-nums pr-1">
                {formatDelta(endDelta)}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!hasAdjustment}
          onClick={onResetAdjustment}
          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#12151B] hover:bg-[#262A34] border border-[#262A34] text-xs font-medium text-[#CBD5E1] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Vietnamese contextual translation */}
      {showTranslation && (
        <div className="mt-5 rounded-xl bg-[#12151B] border border-[#262A34] p-4 flex items-start gap-3">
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
            <p className="text-[15px] leading-relaxed text-[#E2E8F0]">
              {segment.translation || 'Chưa có bản dịch cho câu này.'}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
