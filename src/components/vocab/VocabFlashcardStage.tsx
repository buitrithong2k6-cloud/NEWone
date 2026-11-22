import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  BookOpenText,
  Check,
  CheckCircle2,
  CircleDot,
  Eye,
  EyeOff,
  Loader2,
  MessageSquareQuote,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { AudioPlaybackState, SentencePlaybackRate } from '../../services/pronunciationService';
import { getNextGoodIntervalDays } from '../../services/vocabStorage';
import { SrsRating, VocabCard } from '../../types/vocab';
import {
  getCategoryVisualStyle,
  highlightTermTokens,
  parseMorphemePart,
  splitExampleSentence,
} from './vocabStyleHelpers';

interface VocabFlashcardStageProps {
  isMobile: boolean;
  card: VocabCard | null;
  totalCardsInVault: number;
  isFlipped: boolean;
  showContextSentence: boolean;
  audioState: AudioPlaybackState;
  keyboardDisabled: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  onFlip: () => void;
  onToggleContext: () => void;
  onPrevCard: () => void;
  onNextCard: () => void;
  onRate: (rating: SrsRating) => void;
  onPlayUsWord: (card: VocabCard) => void;
  onPlayExample: (cardId: string, englishSentence: string, rate: SentencePlaybackRate) => void;
  onPracticeAll: () => void;
  onOpenAddModal: () => void;
}

export function VocabFlashcardStage({
  isMobile,
  card,
  totalCardsInVault,
  isFlipped,
  showContextSentence,
  audioState,
  keyboardDisabled,
  canGoPrev,
  canGoNext,
  onFlip,
  onToggleContext,
  onPrevCard,
  onNextCard,
  onRate,
  onPlayUsWord,
  onPlayExample,
  onPracticeAll,
  onOpenAddModal,
}: VocabFlashcardStageProps) {
  const [exampleRate, setExampleRate] = useState<SentencePlaybackRate>(1.0);

  // Desktop keyboard shortcuts: Space to flip, ArrowLeft/ArrowRight to browse, 1/2/3 to rate
  useEffect(() => {
    if (isMobile || !card || keyboardDisabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        onFlip();
      } else if (event.key === 'ArrowLeft') {
        if (canGoPrev) {
          event.preventDefault();
          onPrevCard();
        }
      } else if (event.key === 'ArrowRight') {
        if (canGoNext) {
          event.preventDefault();
          onNextCard();
        }
      } else if (event.key === '1') {
        event.preventDefault();
        onRate('forgot');
      } else if (event.key === '2') {
        event.preventDefault();
        onRate('hard');
      } else if (event.key === '3') {
        event.preventDefault();
        onRate('good');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isMobile,
    card,
    keyboardDisabled,
    canGoPrev,
    canGoNext,
    onFlip,
    onPrevCard,
    onNextCard,
    onRate,
  ]);

  if (!card) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl bg-[#161A23] border border-[#262C3A] p-6 sm:p-8 text-center shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] flex items-center justify-center mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-white">
            {totalCardsInVault === 0
              ? 'Kho từ vựng đang trống'
              : 'Tuyệt vời! Bạn đã hoàn thành các thẻ đến hạn'}
          </h2>
          <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
            {totalCardsInVault === 0
              ? 'Chạm vào bất kỳ từ nào trong màn hình Shadowing để lưu lại, hoặc tự thêm từ/cụm từ mới bằng AI.'
              : 'Tất cả thẻ trong mục lọc hiện tại đã được lên lịch ôn tập theo chu kỳ ghi nhớ SRS.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {totalCardsInVault > 0 && (
              <button
                type="button"
                onClick={onPracticeAll}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1A1F2B] hover:bg-[#23293A] border border-[#2E3548] text-sm font-semibold text-[#E2E8F0] flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4 text-[#7C83FF]" />
                <span>Ôn tự do tất cả ({totalCardsInVault})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddModal}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-sm font-semibold text-white flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm từ / cụm từ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const categoryStyle = getCategoryVisualStyle(card.category);
  const nextGoodDays = getNextGoodIntervalDays(card);
  const splitExample = splitExampleSentence(card.example);
  const exampleEnglish = splitExample.english || card.contextSentence;
  const exampleVietnamese = splitExample.vietnamese;
  const exampleTokens = highlightTermTokens(exampleEnglish, card.term);
  const contextTokens = highlightTermTokens(card.contextSentence, card.term);

  const medicalParts =
    card.category === 'medical' && card.medicalBreakdown
      ? [
          {
            role: 'Tiền tố',
            parsed: parseMorphemePart(card.medicalBreakdown.prefix),
          },
          {
            role: 'Gốc từ',
            parsed: parseMorphemePart(card.medicalBreakdown.root),
          },
          {
            role: 'Hậu tố',
            parsed: parseMorphemePart(card.medicalBreakdown.suffix),
          },
        ].filter((item): item is { role: string; parsed: { token: string; meaning: string } } =>
          Boolean(item.parsed),
        )
      : [];

  const wordAudioKey = `${card.id}:us`;
  const exampleAudioKey = `${card.id}:example`;
  const isLoadingUs = audioState.key === wordAudioKey && audioState.phase === 'loading';
  const isPlayingUs = audioState.key === wordAudioKey && audioState.phase === 'playing';
  const isLoadingExample = audioState.key === exampleAudioKey && audioState.phase === 'loading';
  const isPlayingExample = audioState.key === exampleAudioKey && audioState.phase === 'playing';

  const toggleExampleRate = () => {
    setExampleRate((prev) => (prev === 1.0 ? 0.8 : 1.0));
  };

  const renderUsAudioButton = () => (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        disabled={isLoadingUs}
        onClick={(e) => {
          e.stopPropagation();
          onPlayUsWord(card);
        }}
        className={`min-h-[34px] px-3.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-wait ${
          isPlayingUs
            ? 'bg-[#6366F1]/25 border-[#7C83FF] text-white'
            : isLoadingUs
              ? 'bg-[#1D2230] border-[#6366F1]/60 text-[#CBD5E1]'
              : 'bg-[#1D2230] hover:bg-[#252C3D] border-[#2E3548] text-[#CBD5E1]'
        }`}
        aria-label={`Nghe phát âm chuẩn Mỹ của ${card.term}`}
      >
        {isLoadingUs ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C83FF]" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-[#7C83FF]" />
        )}
        <span>US</span>
      </button>
    </div>
  );

  const renderDomainBadge = () => (
    <div className="flex items-center gap-1.5 min-w-0">
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold truncate ${categoryStyle.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${categoryStyle.dotClass}`} />
        <span className="truncate">{card.domainLabel}</span>
      </span>
      {card.cefrLevel && (
        <span className="px-2 py-0.5 rounded-md bg-[#1E2332] border border-[#2E364A] font-mono text-[11px] font-semibold text-[#CBD5E1] shrink-0">
          {card.cefrLevel}
        </span>
      )}
    </div>
  );

  const renderContextRevealBox = () => {
    if (!showContextSentence) return null;
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-3 rounded-xl bg-[#0F1219] border border-[#262C3A] px-3.5 py-2.5 text-left"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7B8499] mb-1">
          Câu ngữ cảnh gốc
        </p>
        {card.contextSentence ? (
          <p className="text-[13px] text-[#E2E8F0] leading-relaxed">
            “
            {contextTokens.map((tok, i) =>
              tok.isMatch ? (
                <span
                  key={i}
                  className="px-1 py-0.5 rounded bg-[#7C83FF]/20 text-[#C7CBFF] font-semibold"
                >
                  {tok.text}
                </span>
              ) : (
                <span key={i}>{tok.text}</span>
              ),
            )}
            ”
          </p>
        ) : (
          <p className="text-xs text-[#64748B] italic">Thẻ này chưa gắn câu ngữ cảnh gốc.</p>
        )}
      </div>
    );
  };

  // ==================== MOBILE LAYOUT (< 768px) ====================
  if (isMobile) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 flex flex-col">
          {!isFlipped ? (
            /* Mobile Front Face */
            <div className="flex-1 flex items-center justify-center py-4">
              <div
                role="button"
                tabIndex={0}
                onClick={onFlip}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onFlip();
                  }
                }}
                className="relative w-full rounded-2xl bg-[#161A23] border border-[#262C3A] p-5 overflow-hidden shadow-[0_12px_36px_rgba(0,0,0,0.45)] cursor-pointer active:scale-[0.995] transition-transform"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,rgba(124,131,255,0.14),transparent_70%)]"
                  aria-hidden="true"
                />

                <div className="relative flex items-center justify-between gap-2">
                  {renderDomainBadge()}
                  {renderUsAudioButton()}
                </div>

                <div className="relative py-12 text-center">
                  <h2 className="text-[30px] font-bold tracking-tight text-white break-words">
                    {card.term}
                  </h2>
                  {card.ipa && (
                    <p className="mt-2 font-mono text-sm text-[#8F99B2]">{card.ipa}</p>
                  )}

                  <div className="mt-5 flex justify-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleContext();
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#1C212E] hover:bg-[#242B3B] border border-[#2D3548] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {showContextSentence ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-[#7C83FF]" />
                          <span>Ẩn câu ngữ cảnh gốc</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-[#7C83FF]" />
                          <span>Hiện câu ngữ cảnh gốc</span>
                        </>
                      )}
                    </button>
                  </div>

                  {renderContextRevealBox()}
                </div>

                <div className="relative pt-3 border-t border-[#232938]/80 flex items-center justify-center gap-1.5 text-xs text-[#7B8499]">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Chạm vào thẻ để xem nghĩa &amp; phân tích</span>
                </div>
              </div>
            </div>
          ) : (
            /* Mobile Back Face (1-column vertical, internal scroll) */
            <div
              role="button"
              tabIndex={0}
              onClick={onFlip}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onFlip();
                }
              }}
              className="relative w-full rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 overflow-hidden shadow-[0_12px_36px_rgba(0,0,0,0.45)] cursor-pointer"
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_top,rgba(124,131,255,0.13),transparent_70%)]"
                aria-hidden="true"
              />

              <div className="relative flex items-center justify-between gap-2">
                {renderDomainBadge()}
                {renderUsAudioButton()}
              </div>

              <div className="relative mt-4 text-center">
                <h2 className="text-[28px] font-bold tracking-tight text-white break-words">
                  {card.term}
                </h2>
                {card.ipa && (
                  <span className="mt-2 inline-block px-3 py-1 rounded-lg bg-[#0F1219] border border-[#242A38] font-mono text-xs text-[#A5B4FC]">
                    {card.ipa}
                  </span>
                )}
              </div>

              {/* Medical Etymology Breakdown (ONLY when medical term) */}
              {medicalParts.length > 0 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative mt-4 rounded-xl bg-[#10141D] border border-[#252C3D] p-3"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#34D399]" />
                      Thành tố
                    </span>
                    <span className="text-[11px] text-[#64748B]">Chiết tự Y khoa</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {medicalParts.map((part, index) => (
                      <div
                        key={index}
                        className="rounded-lg bg-[#181D2B] border border-[#2B3347] px-2 py-2 text-center"
                      >
                        <div className="font-mono text-xs font-bold text-[#A5B4FC] truncate">
                          {part.parsed.token}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#94A3B8] leading-tight">
                          {part.parsed.meaning || part.role}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Contextual Meaning */}
              <div className="relative mt-4 pt-3 border-t border-[#232938]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#7B8499]">
                    Định nghĩa ngữ cảnh
                  </span>
                  <span className="text-xs font-medium text-[#7C83FF]">{card.partOfSpeech}</span>
                </div>
                <p className="text-[17px] font-bold text-white leading-snug">
                  {card.contextualMeaning}
                </p>
                {card.nuance && (
                  <p className="mt-1.5 text-[13px] text-[#A8B3C9] leading-relaxed">
                    {card.nuance}
                  </p>
                )}
                {card.medicalBreakdown?.explanation && (
                  <p className="mt-1.5 text-[13px] text-[#94A3B8] leading-relaxed">
                    {card.medicalBreakdown.explanation}
                  </p>
                )}
                {card.collocations && card.collocations.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 pt-2.5 border-t border-[#1D2331]"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#7B8499] mb-1.5">
                      Cụm đi kèm (Collocations)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {card.collocations.map((col, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-[#0F1219] border border-[#262E42] text-xs text-[#CBD5E1]"
                        >
                          {col}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Example Sentence Box with Shadowing US Audio & 0.8x/1.0x Speed Toggle */}
              {exampleEnglish && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative mt-4 rounded-xl bg-[#0F1219] border border-[#232938] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#7B8499] flex items-center gap-1.5">
                      <MessageSquareQuote className="w-3.5 h-3.5 text-[#7C83FF]" />
                      Câu ví dụ thực tế
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isLoadingExample}
                        onClick={() => onPlayExample(card.id, exampleEnglish, exampleRate)}
                        className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-wait ${
                          isPlayingExample
                            ? 'bg-[#6366F1]/25 border-[#7C83FF] text-white'
                            : isLoadingExample
                              ? 'bg-[#181D2B] border-[#6366F1]/60 text-[#CBD5E1]'
                              : 'bg-[#181D2B] border-[#283044] text-[#CBD5E1] hover:text-white'
                        }`}
                      >
                        {isLoadingExample ? (
                          <Loader2 className="w-3 h-3 animate-spin text-[#7C83FF]" />
                        ) : (
                          <Play className="w-3 h-3 text-[#7C83FF]" />
                        )}
                        <span>Nghe câu mẫu (US)</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleExampleRate}
                        title="Đổi tốc độ Shadowing 0.8x / 1.0x"
                        className={`min-h-[28px] px-2 py-1 rounded-lg border font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                          exampleRate === 0.8
                            ? 'bg-[#10B981]/20 border-[#34D399]/50 text-[#34D399]'
                            : 'bg-[#181D2B] border-[#283044] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {exampleRate === 0.8 ? '0.8x' : '1.0x'}
                      </button>
                    </div>
                  </div>
                  <div className="border-l-2 border-[#7C83FF] pl-3">
                    <p className="text-[14px] text-[#E2E8F0] leading-relaxed italic">
                      “
                      {exampleTokens.map((tok, i) =>
                        tok.isMatch ? (
                          <span
                            key={i}
                            className="not-italic px-1.5 py-0.5 rounded bg-[#7C83FF]/25 text-[#D5D8FF] font-semibold"
                          >
                            {tok.text}
                          </span>
                        ) : (
                          <span key={i}>{tok.text}</span>
                        ),
                      )}
                      ”
                    </p>
                  </div>
                  {exampleVietnamese && (
                    <p className="mt-2 text-[13px] text-[#8F99B2] leading-relaxed">
                      {exampleVietnamese}
                    </p>
                  )}
                </div>
              )}

              {/* Context toggle */}
              <div className="relative mt-3.5 flex justify-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleContext();
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium text-[#7B8499] hover:text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {showContextSentence ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ẩn câu ngữ cảnh gốc</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Hiện câu ngữ cảnh gốc</span>
                    </>
                  )}
                </button>
              </div>

              {renderContextRevealBox()}
            </div>
          )}
        </div>

        {/* Pinned Bottom 3-Button SRS Bar with safe-area-inset-bottom */}
        <div className="shrink-0 border-t border-[#232938] bg-[#0F1219]/95 backdrop-blur-xs px-3.5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onRate('forgot')}
              className="min-h-[48px] px-2 rounded-xl bg-[#2A161C] hover:bg-[#381B24] active:scale-[0.98] border border-[#5B2531] text-[#FCA5A5] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Quên</span>
            </button>

            <button
              type="button"
              onClick={() => onRate('hard')}
              className="min-h-[48px] px-2 rounded-xl bg-[#181D31] hover:bg-[#202742] active:scale-[0.98] border border-[#313B61] text-[#A5B4FC] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <CircleDot className="w-4 h-4 shrink-0" />
              <span>Khó</span>
            </button>

            <button
              type="button"
              onClick={() => onRate('good')}
              className="min-h-[48px] px-2 rounded-xl bg-[#102620] hover:bg-[#14332A] active:scale-[0.98] border border-[#1D4D3F] text-[#34D399] text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>Thuộc</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== DESKTOP / IPAD WIDESCREEN LAYOUT (>= 768px) ====================
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Scrollable Card Area — prevents tall card backs from ever pushing SRS buttons off-screen */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col items-center">
        <div className="w-full max-w-[780px] my-auto">
          <div
            role="button"
            tabIndex={0}
            onClick={onFlip}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onFlip();
              }
            }}
            className="relative w-full rounded-2xl bg-[#161A23] border border-[#262C3A] px-7 py-6 overflow-hidden shadow-[0_18px_48px_rgba(0,0,0,0.45)] cursor-pointer transition-colors hover:border-[#323A4E]"
          >
            {/* Subtle top & bottom ambient glow */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,rgba(124,131,255,0.12),transparent_70%)]"
              aria-hidden="true"
            />
            {isFlipped && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[radial-gradient(ellipse_at_bottom,rgba(16,185,129,0.08),transparent_70%)]"
                aria-hidden="true"
              />
            )}

            {/* Card Header: Domain Badge + CEFR left + single US pill right */}
            <div className="relative flex items-center justify-between gap-3">
              {renderDomainBadge()}
              {renderUsAudioButton()}
            </div>

            {/* Center Term + IPA + Optional Medical Morphemes Row */}
            <div className={`relative text-center ${isFlipped ? 'mt-3' : 'py-12'}`}>
              <h2 className="text-[34px] lg:text-[38px] font-bold tracking-tight text-white leading-tight break-words">
                {card.term}
              </h2>
              {card.ipa && (
                <div className="mt-2.5 flex justify-center">
                  <span className="px-3.5 py-1 rounded-lg bg-[#0F1219] border border-[#252B3B] font-mono text-[13px] text-[#CBD5E1]">
                    {card.ipa}
                  </span>
                </div>
              )}

              {/* Front-face context reveal button & hint */}
              {!isFlipped && (
                <div className="mt-6 flex flex-col items-center gap-4">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleContext();
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#1C212E] hover:bg-[#242B3B] border border-[#2E364A] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    {showContextSentence ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-[#7C83FF]" />
                        <span>Ẩn câu ngữ cảnh gốc</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#7C83FF]" />
                        <span>Hiện câu ngữ cảnh gốc</span>
                      </>
                    )}
                  </button>
                  <div className="w-full max-w-lg">{renderContextRevealBox()}</div>
                  <p className="text-xs text-[#7B8499] flex items-center gap-1.5 mt-2">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Chạm vào thẻ hoặc bấm [Space] để lật xem nghĩa &amp; phân tích</span>
                  </p>
                </div>
              )}

              {/* Back-face horizontal morpheme breakdown (ONLY for medical terms) */}
              {isFlipped && medicalParts.length > 0 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-4 flex flex-col items-center gap-2"
                >
                  <span className="px-3 py-1 rounded-full bg-[#1C212E] border border-[#2A3245] text-[11px] font-semibold text-[#94A3B8] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#34D399]" />
                    <span>Chiết tự Y khoa (Thành tố)</span>
                  </span>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {medicalParts.map((part, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="px-3 py-1.5 rounded-lg bg-[#0F1219] border border-[#252B3B] text-xs">
                          <span className="font-mono font-bold text-[#A5B4FC]">
                            {part.parsed.token}
                          </span>
                          <span className="mx-1.5 text-[#475569]">·</span>
                          <span className="text-[#CBD5E1]">{part.parsed.meaning || part.role}</span>
                        </span>
                        {idx < medicalParts.length - 1 && (
                          <span className="text-xs font-bold text-[#64748B]">+</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Back-face 2-Column Parallel Body */}
            {isFlipped && (
              <div onClick={(e) => e.stopPropagation()} className="relative mt-6">
                <div className="grid grid-cols-2 gap-4">
                  {/* Left Recessed Box: Contextual Meaning */}
                  <div className="rounded-xl bg-[#0F1219] border border-[#232938] p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#7B8499] flex items-center gap-1.5">
                          <BookOpenText className="w-3.5 h-3.5 text-[#7C83FF]" />
                          Định nghĩa ngữ cảnh
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#7C83FF]/15 text-[11px] font-semibold text-[#A5B4FC]">
                          {card.partOfSpeech}
                        </span>
                      </div>
                      <p className="text-[19px] font-bold text-white leading-snug">
                        {card.contextualMeaning}
                      </p>
                      {card.nuance && (
                        <p className="mt-2 text-[13px] text-[#A8B3C9] leading-relaxed">
                          {card.nuance}
                        </p>
                      )}
                      {card.medicalBreakdown?.explanation && (
                        <p className="mt-2.5 text-[13px] text-[#94A3B8] leading-relaxed">
                          {card.medicalBreakdown.explanation}
                        </p>
                      )}
                      {card.collocations && card.collocations.length > 0 && (
                        <div className="mt-3.5 pt-3 border-t border-[#1D2331]">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#7B8499] mb-1.5">
                            Cụm đi kèm (Collocations)
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {card.collocations.map((col, idx) => (
                              <span
                                key={idx}
                                className="px-2.5 py-0.5 rounded-md bg-[#161A23] border border-[#262E42] text-xs text-[#CBD5E1]"
                              >
                                {col}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#1D2331] flex items-center justify-between text-[11px] text-[#7B8499]">
                      <span>Phân loại: {card.domainLabel}</span>
                      {card.repetitions > 0 && (
                        <span className="font-mono text-[#34D399]">
                          Đã ôn {card.repetitions} lần
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Recessed Box: Real Example Sentence + Shadowing US Audio & 0.8x/1.0x Toggle */}
                  <div className="rounded-xl bg-[#0F1219] border border-[#232938] p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#7B8499] flex items-center gap-1.5">
                          <MessageSquareQuote className="w-3.5 h-3.5 text-[#7C83FF]" />
                          Câu ví dụ thực tế
                        </span>
                      </div>
                      {exampleEnglish ? (
                        <>
                          <p className="text-[15px] text-[#E2E8F0] leading-relaxed">
                            “
                            {exampleTokens.map((tok, i) =>
                              tok.isMatch ? (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 rounded-md bg-[#7C83FF]/25 text-[#D5D8FF] font-semibold"
                                >
                                  {tok.text}
                                </span>
                              ) : (
                                <span key={i}>{tok.text}</span>
                              ),
                            )}
                            ”
                          </p>
                          {exampleVietnamese && (
                            <p className="mt-2.5 text-[13px] text-[#8F99B2] leading-relaxed">
                              {exampleVietnamese}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-[#64748B] italic">
                          Chưa có câu ví dụ cho thẻ này.
                        </p>
                      )}
                    </div>

                    {exampleEnglish && (
                      <div className="mt-4 pt-3 border-t border-[#1D2331] flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={isLoadingExample}
                          onClick={() => onPlayExample(card.id, exampleEnglish, exampleRate)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-wait ${
                            isPlayingExample
                              ? 'bg-[#6366F1]/25 border-[#7C83FF] text-white'
                              : isLoadingExample
                                ? 'bg-[#161A23] border-[#6366F1]/60 text-[#CBD5E1]'
                                : 'bg-[#161A23] hover:bg-[#1E2433] border-[#283044] text-[#CBD5E1]'
                          }`}
                        >
                          {isLoadingExample ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C83FF]" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-[#7C83FF]" />
                          )}
                          <span>Nghe câu mẫu (US)</span>
                        </button>

                        <div
                          role="group"
                          aria-label="Tốc độ đọc câu mẫu Shadowing"
                          className="inline-flex rounded-lg bg-[#161A23] border border-[#262C3A] p-0.5"
                        >
                          <button
                            type="button"
                            onClick={() => setExampleRate(0.8)}
                            className={`px-2 py-1 rounded-md font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                              exampleRate === 0.8
                                ? 'bg-[#10B981]/20 text-[#34D399]'
                                : 'text-[#7B8499] hover:text-white'
                            }`}
                          >
                            0.8x
                          </button>
                          <button
                            type="button"
                            onClick={() => setExampleRate(1.0)}
                            className={`px-2 py-1 rounded-md font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                              exampleRate === 1.0
                                ? 'bg-[#6366F1]/25 text-[#D5D8FF]'
                                : 'text-[#7B8499] hover:text-white'
                            }`}
                          >
                            1.0x
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Context Sentence Toggle at bottom of flipped Widescreen card */}
                <div className="mt-4 flex flex-col items-center">
                  <button
                    type="button"
                    onClick={onToggleContext}
                    className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium text-[#7B8499] hover:text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {showContextSentence ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Ẩn câu ngữ cảnh gốc</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Hiện câu ngữ cảnh gốc</span>
                      </>
                    )}
                  </button>
                  <div className="w-full">{renderContextRevealBox()}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pinned Bottom SRS Rating Footer (Desktop & iPad — always visible regardless of card height) */}
      <div className="shrink-0 border-t border-[#232938]/90 bg-[#0B0E14]/95 backdrop-blur-xs px-6 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))]">
        <div className="w-full max-w-[780px] mx-auto space-y-2.5">
          <div className="grid grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => onRate('forgot')}
              className="rounded-2xl bg-[#2A161C] hover:bg-[#361B23] active:scale-[0.99] border border-[#5B2531] px-4 py-3 flex items-center justify-between gap-2 text-left transition-all cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-[#FCA5A5]">
                  <X className="w-4 h-4" />
                  <span>Quên</span>
                </div>
                <div className="mt-0.5 text-xs text-[#FCA5A5]/70">Ôn lại ngay</div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#1B0E12] border border-[#5B2531] font-mono text-xs font-semibold text-[#FCA5A5]">
                [1]
              </span>
            </button>

            <button
              type="button"
              onClick={() => onRate('hard')}
              className="rounded-2xl bg-[#181D31] hover:bg-[#202742] active:scale-[0.99] border border-[#313B61] px-4 py-3 flex items-center justify-between gap-2 text-left transition-all cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-[#A5B4FC]">
                  <CircleDot className="w-4 h-4" />
                  <span>Khó</span>
                </div>
                <div className="mt-0.5 text-xs text-[#A5B4FC]/70">1 ngày sau</div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#101423] border border-[#313B61] font-mono text-xs font-semibold text-[#A5B4FC]">
                [2]
              </span>
            </button>

            <button
              type="button"
              onClick={() => onRate('good')}
              className="rounded-2xl bg-[#102620] hover:bg-[#14332A] active:scale-[0.99] border border-[#1D4D3F] px-4 py-3 flex items-center justify-between gap-2 text-left transition-all cursor-pointer"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-[#34D399]">
                  <Check className="w-4 h-4" />
                  <span>Thuộc</span>
                </div>
                <div className="mt-0.5 text-xs text-[#34D399]/75">{nextGoodDays} ngày sau</div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#0A1A16] border border-[#1D4D3F] font-mono text-xs font-semibold text-[#34D399]">
                [3]
              </span>
            </button>
          </div>

          <p className="text-center text-xs text-[#64748B]">
            Phím tắt: <span className="font-mono text-[#94A3B8]">[Space]</span> lật thẻ ·{' '}
            <span className="font-mono text-[#94A3B8]">[←/→]</span> chuyển thẻ ·{' '}
            <span className="font-mono text-[#94A3B8]">[1/2/3]</span> đánh giá SRS.
          </p>
        </div>
      </div>
    </div>
  );
}
