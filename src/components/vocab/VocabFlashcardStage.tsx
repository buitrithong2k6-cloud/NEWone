import { useEffect, useRef, useState } from 'react';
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
import {
  type AudioPlaybackState,
  cycleTtsRate,
  getStoredTtsRate,
  setStoredTtsRate,
  stopWordPronunciation,
  TTS_RATE_OPTIONS,
  type TtsSpeechRate,
} from '../../services/pronunciationService';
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
  onPlayExample: (cardId: string, englishSentence: string, rate?: TtsSpeechRate) => void;
  onPracticeAll: () => void;
  onOpenAddModal: () => void;
}

function formatTtsRateLabel(rate: TtsSpeechRate): string {
  return rate === 1 ? '1.0x' : `${rate}x`;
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
  const [ttsRate, setTtsRate] = useState<TtsSpeechRate>(() => getStoredTtsRate());
  const touchStartYRef = useRef<number | null>(null);
  const pointerStartYRef = useRef<number | null>(null);
  const suppressFlipRef = useRef<boolean>(false);

  useEffect(() => {
    const handleRateChange = (event: Event) => {
      const customEvent = event as CustomEvent<TtsSpeechRate>;
      if (
        customEvent.detail === 1 ||
        customEvent.detail === 0.75 ||
        customEvent.detail === 0.6
      ) {
        setTtsRate(customEvent.detail);
      } else {
        setTtsRate(getStoredTtsRate());
      }
    };
    window.addEventListener('es:tts-rate-changed', handleRateChange);
    return () => {
      window.removeEventListener('es:tts-rate-changed', handleRateChange);
    };
  }, []);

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
      <div className="flex-1 flex items-center justify-center px-4 py-8 select-none">
        <div className="w-full max-w-md rounded-3xl bg-surface border border-border-hairline p-6 sm:p-8 text-center shadow-[var(--es-shadow-card)]">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-pastel-mint border border-correct/35 text-pastel-mint-fg flex items-center justify-center mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-ink">
            {totalCardsInVault === 0
              ? 'Kho từ vựng đang trống'
              : 'Tuyệt vời! Bạn đã hoàn thành các thẻ đến hạn'}
          </h2>
          <p className="mt-2 text-sm text-ink-muted leading-relaxed font-medium">
            {totalCardsInVault === 0
              ? 'Chạm vào bất kỳ từ nào trong màn hình Shadowing để lưu lại, hoặc tự thêm từ/cụm từ mới bằng AI.'
              : 'Tất cả thẻ trong mục lọc hiện tại đã được lên lịch ôn tập theo chu kỳ ghi nhớ SRS.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {totalCardsInVault > 0 && (
              <button
                type="button"
                onClick={onPracticeAll}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-sm font-bold text-ink flex items-center gap-2 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <RotateCcw className="w-4 h-4 text-accent" />
                <span>Ôn tự do tất cả ({totalCardsInVault})</span>
              </button>
            )}
            <button
              type="button"
              data-tour="vocab-add"
              onClick={onOpenAddModal}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-sm font-bold text-cta-fg flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)] es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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

  const wordAudioKey = card ? `${card.id}:${card.term}` : null;
  const exampleAudioKey = card ? `${card.id}:example` : null;
  const isLoadingUs = wordAudioKey ? audioState.key === wordAudioKey && audioState.phase === 'loading' : false;
  const isPlayingUs = wordAudioKey ? audioState.key === wordAudioKey && audioState.phase === 'playing' : false;
  const isLoadingExample = exampleAudioKey ? audioState.key === exampleAudioKey && audioState.phase === 'loading' : false;
  const isPlayingExample = exampleAudioKey ? audioState.key === exampleAudioKey && audioState.phase === 'playing' : false;

  const applyTtsRateChange = (nextRate: TtsSpeechRate) => {
    setTtsRate(nextRate);
    setStoredTtsRate(nextRate);

    if ((isPlayingExample || isLoadingExample) && exampleEnglish) {
      stopWordPronunciation();
      onPlayExample(card.id, exampleEnglish, nextRate);
    } else if (isPlayingUs || isLoadingUs) {
      stopWordPronunciation();
      onPlayUsWord(card);
    }
  };

  const renderMedicalBreakdown = () => {
    if (medicalParts.length === 0) return null;
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative mt-3.5 sm:mt-4 rounded-2xl bg-surface-inset/70 border border-border-hairline p-3 sm:p-4 text-center sm:text-left"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5 select-none">
            <Sparkles className="w-3.5 h-3.5 text-pastel-mint-fg" />
            Chiết tự Y khoa
          </span>
          <span className="text-[10px] sm:text-[11px] text-ink-subtle font-medium select-none">Thành tố</span>
        </div>
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2">
          {medicalParts.map((part, idx) => (
            <div key={idx} className="flex items-center gap-1.5 sm:gap-2">
              <div className="inline-flex flex-col items-center rounded-xl bg-surface border border-border-hairline px-3 py-1.5 shadow-2xs">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle leading-none select-none">
                  {part.role}
                </span>
                <div className="mt-1 flex items-center gap-1 font-mono text-xs sm:text-[13px] font-bold text-accent">
                  <span>{part.parsed.token}</span>
                  <span className="text-ink-subtle">·</span>
                  <span className="text-xs font-medium text-ink font-sans">{part.parsed.meaning || part.role}</span>
                </div>
              </div>
              {idx < medicalParts.length - 1 && (
                <span className="text-xs font-bold text-ink-subtle select-none">+</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const handleCardTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    suppressFlipRef.current = false;
  };

  const handleCardTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY;
    if (typeof currentY === 'number' && Math.abs(currentY - touchStartYRef.current) > 10) {
      suppressFlipRef.current = true;
    }
  };

  const handleCardTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current !== null) {
      const endY = e.changedTouches[0]?.clientY;
      if (typeof endY === 'number' && Math.abs(endY - touchStartYRef.current) > 10) {
        suppressFlipRef.current = true;
      }
    }
    touchStartYRef.current = null;
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartYRef.current = e.clientY;
    suppressFlipRef.current = false;
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartYRef.current === null) return;
    if (Math.abs(e.clientY - pointerStartYRef.current) > 10) {
      suppressFlipRef.current = true;
    }
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartYRef.current !== null && Math.abs(e.clientY - pointerStartYRef.current) > 10) {
      suppressFlipRef.current = true;
    }
    pointerStartYRef.current = null;
  };

  const handleCardClick = () => {
    if (suppressFlipRef.current) {
      suppressFlipRef.current = false;
      return;
    }
    if (window.getSelection()?.toString().trim()) return;
    onFlip();
  };

  const renderUsAudioButton = () => (
    <div data-tour="vocab-tts" className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        disabled={isLoadingUs}
        onClick={(e) => {
          e.stopPropagation();
          onPlayUsWord(card);
        }}
        className={`min-h-[36px] px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-wait es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
          isPlayingUs
            ? 'bg-cta border-transparent text-cta-fg'
            : isLoadingUs
              ? 'bg-surface-inset/70 border-accent/60 text-ink'
              : 'bg-surface-inset/70 hover:bg-surface border-border-hairline text-ink'
        }`}
        aria-label={`Nghe phát âm chuẩn Mỹ của ${card.term}`}
      >
        {isLoadingUs ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-accent" />
        )}
        <span>US</span>
      </button>
    </div>
  );

  const renderDomainBadge = () => (
    <div className="flex items-center gap-2 min-w-0">
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold truncate ${categoryStyle.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${categoryStyle.dotClass}`} />
        <span className="truncate">{card.domainLabel}</span>
      </span>
      {card.cefrLevel && (
        <span className="px-2.5 py-0.5 rounded-xl bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold text-ink shrink-0">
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
        className="mt-3 rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 text-left"
      >
        <p data-no-lookup="true" className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1 select-none">
          Câu ngữ cảnh gốc
        </p>
        {card.contextSentence ? (
          <p className="text-[13.5px] text-ink leading-relaxed font-medium select-text">
            “
            {contextTokens.map((tok, i) =>
              tok.isMatch ? (
                <span
                  key={i}
                  className="px-1.5 py-0.5 rounded bg-pastel-lavender text-pastel-lavender-fg font-bold"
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
          <p data-no-lookup="true" className="text-xs text-ink-subtle italic select-none">
            Thẻ này chưa gắn câu ngữ cảnh gốc.
          </p>
        )}
      </div>
    );
  };

  // ==================== MOBILE LAYOUT (< 768px) ====================
  if (isMobile) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden select-none">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] px-3.5 pt-3 pb-6 flex flex-col studio-scroll">
          {!isFlipped ? (
            /* Mobile Front Face */
            <div className="w-full my-auto py-2 [@media(max-height:520px)]:py-1 shrink-0">
              <div
                role="button"
                tabIndex={0}
                onTouchStart={handleCardTouchStart}
                onTouchMove={handleCardTouchMove}
                onTouchEnd={handleCardTouchEnd}
                onTouchCancel={() => {
                  touchStartYRef.current = null;
                }}
                onPointerDown={handleCardPointerDown}
                onPointerMove={handleCardPointerMove}
                onPointerUp={handleCardPointerUp}
                onPointerCancel={() => {
                  pointerStartYRef.current = null;
                }}
                onClick={handleCardClick}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onFlip();
                  }
                }}
                className="relative w-full rounded-3xl bg-surface border border-border-hairline p-5 overflow-hidden shadow-[var(--es-shadow-card)] cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.08),transparent_70%)]"
                  aria-hidden="true"
                />

                <div className="relative flex items-center justify-between gap-2">
                  {renderDomainBadge()}
                  {renderUsAudioButton()}
                </div>

                <div className="relative py-10 [@media(max-height:520px)]:py-4 text-center">
                  <h2 className="font-en text-[30px] font-bold tracking-tight text-ink break-words select-text">
                    {card.term}
                  </h2>
                  {card.ipa && (
                    <p className="mt-2 font-mono text-sm text-ink-subtle font-medium select-none">{card.ipa}</p>
                  )}

                  <div className="mt-5 [@media(max-height:520px)]:mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleContext();
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-full bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      {showContextSentence ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-accent" />
                          <span>Ẩn câu ngữ cảnh gốc</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-accent" />
                          <span>Hiện câu ngữ cảnh gốc</span>
                        </>
                      )}
                    </button>
                  </div>

                  {renderContextRevealBox()}
                </div>

                <div className="relative pt-3 border-t border-border-hairline flex items-center justify-center gap-1.5 text-xs text-ink-subtle font-medium">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Chạm vào thẻ để xem nghĩa &amp; phân tích</span>
                </div>
              </div>
            </div>
          ) : (
            /* Mobile Back Face */
            <div
              role="button"
              tabIndex={0}
              onTouchStart={handleCardTouchStart}
              onTouchMove={handleCardTouchMove}
              onTouchEnd={handleCardTouchEnd}
              onTouchCancel={() => {
                touchStartYRef.current = null;
              }}
              onPointerDown={handleCardPointerDown}
              onPointerMove={handleCardPointerMove}
              onPointerUp={handleCardPointerUp}
              onPointerCancel={() => {
                pointerStartYRef.current = null;
              }}
              onClick={handleCardClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onFlip();
                }
              }}
              className="relative w-full shrink-0 mb-2 rounded-3xl bg-surface border border-border-hairline p-4 pb-5 overflow-visible shadow-[var(--es-shadow-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden rounded-t-3xl"
                aria-hidden="true"
              >
                <div className="h-full w-full bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.08),transparent_70%)]" />
              </div>

              <div className="relative flex items-center justify-between gap-2">
                {renderDomainBadge()}
                {renderUsAudioButton()}
              </div>

              <div className="relative mt-4 text-center">
                <h2 className="font-en text-[28px] font-bold tracking-tight text-ink break-words select-text">
                  {card.term}
                </h2>
                {card.ipa && (
                  <span className="mt-2 inline-block px-3.5 py-1 rounded-xl bg-surface-inset/70 border border-border-hairline font-mono text-xs font-medium text-ink-subtle select-none">
                    {card.ipa}
                  </span>
                )}
              </div>

              {/* Medical Etymology Breakdown */}
              {renderMedicalBreakdown()}

              {/* Contextual Meaning */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative mt-4 rounded-2xl bg-surface-inset/70 border border-border-hairline p-4"
              >
                <div data-no-lookup="true" className="select-none">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      Định nghĩa ngữ cảnh
                    </span>
                    <span className="text-xs font-bold text-accent">{card.partOfSpeech}</span>
                  </div>
                  <p className="text-[17px] font-bold text-ink leading-snug">
                    {card.contextualMeaning}
                  </p>
                  {card.nuance && (
                    <p className="mt-1.5 text-[13px] text-ink-muted leading-relaxed font-medium">
                      {card.nuance}
                    </p>
                  )}
                  {card.medicalBreakdown?.explanation && (
                    <p className="mt-1.5 text-[13px] text-ink-muted leading-relaxed font-medium">
                      {card.medicalBreakdown.explanation}
                    </p>
                  )}
                </div>
                {card.collocations && card.collocations.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-border-hairline">
                    <p data-no-lookup="true" className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1.5 select-none">
                      Cụm đi kèm (Collocations)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {card.collocations.map((col, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink select-text"
                        >
                          {col}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Example Sentence Box */}
              {exampleEnglish && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative mt-4 rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 pb-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                      <MessageSquareQuote className="w-3.5 h-3.5 text-accent" />
                      Câu ví dụ thực tế
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isLoadingExample}
                        onClick={() => onPlayExample(card.id, exampleEnglish)}
                        className={`min-h-[30px] px-3 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-wait es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                          isPlayingExample
                            ? 'bg-cta border-transparent text-cta-fg'
                            : isLoadingExample
                              ? 'bg-surface border-accent/60 text-ink'
                              : 'bg-surface border-border-hairline text-ink hover:border-accent/60'
                        }`}
                      >
                        {isLoadingExample ? (
                          <Loader2 className="w-3 h-3 animate-spin text-accent" />
                        ) : (
                          <Play className="w-3 h-3 text-accent" />
                        )}
                        <span>Nghe câu mẫu (US)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTtsRateChange(cycleTtsRate(ttsRate))}
                        title="Đổi tốc độ đọc (1.0x / 0.75x / 0.6x)"
                        aria-label={`Đổi tốc độ đọc câu mẫu, hiện tại ${formatTtsRateLabel(ttsRate)}`}
                        className={`min-h-[30px] px-2.5 py-1 rounded-xl border font-mono tabular-nums text-[11px] font-bold cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                          ttsRate !== 1
                            ? 'bg-[var(--es-pastel-lavender)] border-accent/30 text-[var(--es-pastel-lavender-fg)]'
                            : 'bg-surface border-border-hairline text-ink-muted hover:text-ink'
                        }`}
                      >
                        {formatTtsRateLabel(ttsRate)}
                      </button>
                    </div>
                  </div>
                  <div className="border-l-2 border-accent pl-3.5">
                    <p className="text-[14px] text-ink leading-relaxed italic font-medium select-text">
                      “
                      {exampleTokens.map((tok, i) =>
                        tok.isMatch ? (
                          <span
                            key={i}
                            className="not-italic px-1.5 py-0.5 rounded-lg bg-pastel-lavender text-pastel-lavender-fg font-bold"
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
                    <p data-no-lookup="true" className="mt-2 pb-1 text-[13px] text-ink-muted leading-relaxed font-medium select-none">
                      {exampleVietnamese}
                    </p>
                  )}
                </div>
              )}

              {/* Context toggle */}
              <div className="relative mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleContext();
                  }}
                  className="min-h-[36px] px-4 py-1.5 rounded-full bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {showContextSentence ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-accent" />
                      <span>Ẩn câu ngữ cảnh gốc</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-accent" />
                      <span>Hiện câu ngữ cảnh gốc</span>
                    </>
                  )}
                </button>
              </div>

              {renderContextRevealBox()}
            </div>
          )}
        </div>

        {/* Pinned Bottom 3-Button SRS Bar */}
        <div className="shrink-0 border-t border-border-hairline bg-canvas/95 backdrop-blur-xs px-3.5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-[calc(0.375rem+env(safe-area-inset-bottom))] select-none">
          <div data-tour="vocab-srs-actions" className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onRate('forgot')}
              className="min-h-[48px] [@media(max-height:520px)]:min-h-[38px] px-2 rounded-2xl bg-pastel-rose hover:bg-pastel-rose/80 border border-incorrect/35 text-pastel-rose-fg text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Quên</span>
            </button>

            <button
              type="button"
              onClick={() => onRate('hard')}
              className="min-h-[48px] [@media(max-height:520px)]:min-h-[38px] px-2 rounded-2xl bg-pastel-peach hover:bg-pastel-peach/80 border border-amber-500/35 text-pastel-peach-fg text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <CircleDot className="w-4 h-4 shrink-0" />
              <span>Khó</span>
            </button>

            <button
              type="button"
              onClick={() => onRate('good')}
              className="min-h-[48px] [@media(max-height:520px)]:min-h-[38px] px-2 rounded-2xl bg-pastel-mint hover:bg-pastel-mint/80 border border-correct/35 text-pastel-mint-fg text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden select-none">
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col items-center studio-scroll">
        <div className="w-full max-w-[780px] my-auto">
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              if (window.getSelection()?.toString().trim()) return;
              onFlip();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onFlip();
              }
            }}
            className={`relative w-full rounded-3xl bg-surface border border-border-hairline px-7 py-6 overflow-hidden shadow-[var(--es-shadow-card)] cursor-pointer transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
              !isFlipped ? 'es-pressable' : ''
            }`}
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.08),transparent_70%)]"
              aria-hidden="true"
            />
            {isFlipped && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[radial-gradient(ellipse_at_bottom,rgba(16,185,129,0.06),transparent_70%)]"
                aria-hidden="true"
              />
            )}

            {/* Card Header */}
            <div className="relative flex items-center justify-between gap-3">
              {renderDomainBadge()}
              {renderUsAudioButton()}
            </div>

            {/* Center Term + IPA */}
            <div className={`relative text-center ${isFlipped ? 'mt-3' : 'py-12'}`}>
              <h2 className="font-en text-[34px] lg:text-[38px] font-bold tracking-tight text-ink leading-tight break-words select-text">
                {card.term}
              </h2>
              {card.ipa && (
                <div className="mt-2.5 flex justify-center select-none">
                  <span className="px-4 py-1 rounded-xl bg-surface-inset/70 border border-border-hairline font-mono text-[13px] font-medium text-ink-subtle">
                    {card.ipa}
                  </span>
                </div>
              )}

              {!isFlipped && (
                <div className="mt-6 flex flex-col items-center gap-4">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleContext();
                    }}
                    className="min-h-[40px] px-5 py-2 rounded-full bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-2 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {showContextSentence ? (
                      <>
                        <EyeOff className="w-4 h-4 text-accent" />
                        <span>Ẩn câu ngữ cảnh gốc</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4 text-accent" />
                        <span>Hiện câu ngữ cảnh gốc</span>
                      </>
                    )}
                  </button>
                  <div className="w-full max-w-lg">{renderContextRevealBox()}</div>
                  <p className="text-xs text-ink-subtle font-medium flex items-center gap-1.5 mt-2">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Chạm vào thẻ hoặc bấm [Space] để lật xem nghĩa &amp; phân tích</span>
                  </p>
                </div>
              )}

              {/* Back-face horizontal morpheme breakdown */}
              {isFlipped && renderMedicalBreakdown()}
            </div>

            {/* Back-face 2-Column Parallel Body */}
            {isFlipped && (
              <div onClick={(e) => e.stopPropagation()} className="relative mt-6">
                <div className="grid grid-cols-2 gap-4">
                  {/* Left Recessed Box: Contextual Meaning */}
                  <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-5 flex flex-col justify-between">
                    <div>
                      <div data-no-lookup="true" className="select-none">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                            <BookOpenText className="w-3.5 h-3.5 text-accent" />
                            Định nghĩa ngữ cảnh
                          </span>
                          <span className="px-2.5 py-1 rounded-xl bg-pastel-lavender text-[11px] font-bold text-pastel-lavender-fg">
                            {card.partOfSpeech}
                          </span>
                        </div>
                        <p className="text-[19px] font-bold text-ink leading-snug">
                          {card.contextualMeaning}
                        </p>
                        {card.nuance && (
                          <p className="mt-2 text-[13px] text-ink-muted leading-relaxed font-medium">
                            {card.nuance}
                          </p>
                        )}
                        {card.medicalBreakdown?.explanation && (
                          <p className="mt-2.5 text-[13px] text-ink-muted leading-relaxed font-medium">
                            {card.medicalBreakdown.explanation}
                          </p>
                        )}
                      </div>
                      {card.collocations && card.collocations.length > 0 && (
                        <div className="mt-3.5 pt-3 border-t border-border-hairline">
                          <p data-no-lookup="true" className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1.5 select-none">
                            Cụm đi kèm (Collocations)
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {card.collocations.map((col, idx) => (
                              <span
                                key={idx}
                                className="px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink select-text"
                              >
                                {col}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div data-no-lookup="true" className="mt-4 pt-3 border-t border-border-hairline flex items-center justify-between text-[11px] text-ink-subtle font-medium select-none">
                      <span>Phân loại: {card.domainLabel}</span>
                      {card.repetitions > 0 && (
                        <span className="font-mono text-pastel-mint-fg font-bold">
                          Đã ôn {card.repetitions} lần
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Recessed Box: Real Example Sentence */}
                  <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-5 flex flex-col justify-between">
                    <div>
                      <div data-no-lookup="true" className="flex items-center justify-between gap-2 mb-3 select-none">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                          <MessageSquareQuote className="w-3.5 h-3.5 text-accent" />
                          Câu ví dụ thực tế
                        </span>
                      </div>
                      {exampleEnglish ? (
                        <>
                          <p className="text-[15px] text-ink leading-relaxed font-semibold select-text">
                            “
                            {exampleTokens.map((tok, i) =>
                              tok.isMatch ? (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 rounded-lg bg-pastel-lavender text-pastel-lavender-fg font-bold"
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
                            <p data-no-lookup="true" className="mt-2.5 text-[13px] text-ink-muted leading-relaxed font-medium select-none">
                              {exampleVietnamese}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-ink-subtle italic">
                          Chưa có câu ví dụ cho thẻ này.
                        </p>
                      )}
                    </div>

                    {exampleEnglish && (
                      <div className="mt-4 pt-3 border-t border-border-hairline flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={isLoadingExample}
                          onClick={() => onPlayExample(card.id, exampleEnglish)}
                          className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-wait es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            isPlayingExample
                              ? 'bg-cta border-transparent text-cta-fg'
                              : isLoadingExample
                                ? 'bg-surface border-accent/60 text-ink'
                                : 'bg-surface hover:bg-surface-inset/70 border-border-hairline text-ink'
                          }`}
                        >
                          {isLoadingExample ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-accent" />
                          )}
                          <span>Nghe câu mẫu (US)</span>
                        </button>

                        <div
                          role="group"
                          aria-label="Tốc độ đọc giọng Mỹ"
                          className="inline-flex rounded-xl bg-surface border border-border-hairline p-0.5"
                        >
                          {TTS_RATE_OPTIONS.map((rateOpt) => {
                            const active = ttsRate === rateOpt;
                            return (
                              <button
                                key={rateOpt}
                                type="button"
                                aria-pressed={active}
                                onClick={() => applyTtsRateChange(rateOpt)}
                                className={`px-2.5 py-1 rounded-lg font-mono tabular-nums text-xs font-bold cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                                  active
                                    ? rateOpt !== 1
                                      ? 'bg-[var(--es-pastel-lavender)] text-[var(--es-pastel-lavender-fg)]'
                                      : 'bg-[var(--es-cta-bg)] text-[var(--es-cta-fg)]'
                                    : 'text-ink-subtle hover:text-ink'
                                }`}
                              >
                                {formatTtsRateLabel(rateOpt)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-col items-center">
                  <button
                    type="button"
                    onClick={onToggleContext}
                    className="min-h-[36px] px-4 py-1.5 rounded-full bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {showContextSentence ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-accent" />
                        <span>Ẩn câu ngữ cảnh gốc</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-accent" />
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

      {/* Pinned Bottom SRS Rating Footer */}
      <div className="shrink-0 border-t border-border-hairline bg-canvas/95 backdrop-blur-xs px-6 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))] [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-[calc(0.375rem+env(safe-area-inset-bottom))] select-none">
        <div className="w-full max-w-[780px] mx-auto space-y-2.5 [@media(max-height:520px)]:space-y-0">
          <div data-tour="vocab-srs-actions" className="grid grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => onRate('forgot')}
              className="rounded-2xl bg-pastel-rose hover:bg-pastel-rose/80 border border-incorrect/35 px-4 py-3 [@media(max-height:520px)]:py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer shadow-xs es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-pastel-rose-fg">
                  <X className="w-4 h-4" />
                  <span>Quên</span>
                </div>
                <div className="mt-0.5 text-xs text-pastel-rose-fg/80 font-medium [@media(max-height:520px)]:hidden">Ôn lại ngay</div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-surface border border-incorrect/35 font-mono text-xs font-bold text-pastel-rose-fg">
                [1]
              </span>
            </button>

            <button
              type="button"
              onClick={() => onRate('hard')}
              className="rounded-2xl bg-pastel-peach hover:bg-pastel-peach/80 border border-amber-500/35 px-4 py-3 [@media(max-height:520px)]:py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer shadow-xs es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-pastel-peach-fg">
                  <CircleDot className="w-4 h-4" />
                  <span>Khó</span>
                </div>
                <div className="mt-0.5 text-xs text-pastel-peach-fg/80 font-medium [@media(max-height:520px)]:hidden">1 ngày sau</div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-surface border border-amber-500/35 font-mono text-xs font-bold text-pastel-peach-fg">
                [2]
              </span>
            </button>

            <button
              type="button"
              onClick={() => onRate('good')}
              className="rounded-2xl bg-pastel-mint hover:bg-pastel-mint/80 border border-correct/35 px-4 py-3 [@media(max-height:520px)]:py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer shadow-xs es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-pastel-mint-fg">
                  <Check className="w-4 h-4" />
                  <span>Thuộc</span>
                </div>
                <div className="mt-0.5 text-xs text-pastel-mint-fg/80 font-medium [@media(max-height:520px)]:hidden">{nextGoodDays} ngày sau</div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-surface border border-correct/35 font-mono text-xs font-bold text-pastel-mint-fg">
                [3]
              </span>
            </button>
          </div>

          <p className="text-center text-xs text-ink-subtle font-medium [@media(max-height:520px)]:hidden">
            Phím tắt: <span className="font-mono text-ink font-semibold">[Space]</span> lật thẻ ·{' '}
            <span className="font-mono text-ink font-semibold">[←/→]</span> chuyển thẻ ·{' '}
            <span className="font-mono text-ink font-semibold">[1/2/3]</span> đánh giá SRS.
          </p>
        </div>
      </div>
    </div>
  );
}
