import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  getStoredTtsRate,
  setStoredTtsRate,
  TTS_RATE_OPTIONS,
  type TtsSpeechRate,
} from '../../services/pronunciationService';
import type {
  WritingHintItem,
  WritingLesson,
  WritingMistakeCategory,
  WritingMistakeItem,
} from '../../types/writing';

interface WritingSummaryViewProps {
  lesson: WritingLesson;
  playingSegmentIndex: number | null;
  onBackToLibrary: () => void;
  onPlayFullEssay: (rate?: TtsSpeechRate) => Promise<void>;
  onStopAudio: () => void;
  onPlayHintAudio: (term: string) => void;
  onSaveHintToVocab: (hint: WritingHintItem, contextSentence: string) => void | Promise<void>;
  onIncrementReadAloud: () => Promise<void>;
  onRestartLesson: (lessonId?: string) => Promise<void>;
}

type MistakeFilter = 'all' | WritingMistakeCategory;

function formatTtsRateLabel(rate: TtsSpeechRate): string {
  return rate === 1 ? '1.0x' : `${rate}x`;
}

export function WritingSummaryView({
  lesson,
  playingSegmentIndex,
  onBackToLibrary,
  onPlayFullEssay,
  onStopAudio,
  onPlayHintAudio,
  onSaveHintToVocab,
  onIncrementReadAloud,
  onRestartLesson,
}: WritingSummaryViewProps) {
  const [mobileTab, setMobileTab] = useState<'model' | 'mistakes'>('model');
  const [mistakeFilter, setMistakeFilter] = useState<MistakeFilter>('all');
  const [speed, setSpeed] = useState<TtsSpeechRate>(() => getStoredTtsRate());
  const [savedHintIds, setSavedHintIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const handleRateChange = (event: Event) => {
      const customEvent = event as CustomEvent<TtsSpeechRate>;
      if (
        customEvent.detail === 1 ||
        customEvent.detail === 0.75 ||
        customEvent.detail === 0.6
      ) {
        setSpeed(customEvent.detail);
      } else {
        setSpeed(getStoredTtsRate());
      }
    };
    window.addEventListener('es:tts-rate-changed', handleRateChange);
    return () => {
      window.removeEventListener('es:tts-rate-changed', handleRateChange);
    };
  }, []);

  const allMistakes = useMemo<WritingMistakeItem[]>(() => {
    return lesson.segments.flatMap((seg) => seg.mistakeLog);
  }, [lesson.segments]);

  const filteredMistakes = useMemo(() => {
    if (mistakeFilter === 'all') return allMistakes;
    return allMistakes.filter((m) => m.category === mistakeFilter);
  }, [allMistakes, mistakeFilter]);

  const isPlayingEssay = playingSegmentIndex !== null;

  const handleTogglePlayEssay = () => {
    if (isPlayingEssay) {
      onStopAudio();
    } else {
      void onPlayFullEssay(speed);
    }
  };

  const handleSelectSpeed = (nextRate: TtsSpeechRate) => {
    setSpeed(nextRate);
    setStoredTtsRate(nextRate);
    if (isPlayingEssay) {
      onStopAudio();
      void onPlayFullEssay(nextRate);
    }
  };

  const handleSaveHint = async (hint: WritingHintItem) => {
    if (savedHintIds[hint.id]) return;
    const context =
      lesson.segments[hint.segmentIndex]?.lastEvaluation?.naturalVersion ||
      lesson.segments[hint.segmentIndex]?.vietnamese ||
      '';
    await onSaveHintToVocab(hint, context);
    setSavedHintIds((prev) => ({ ...prev, [hint.id]: true }));
  };

  const mistakesSection = (
    <section className="rounded-2xl bg-surface border border-border-hairline p-5 space-y-3.5 shadow-[var(--es-shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">
          Lỗi cần nhớ <span className="font-mono text-ink-muted">({allMistakes.length})</span>
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'grammar', label: 'Ngữ pháp' },
              { id: 'word_choice', label: 'Dùng từ' },
              { id: 'naturalness', label: 'Tự nhiên' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setMistakeFilter(chip.id)}
              className={`es-pressable min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-semibold cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                mistakeFilter === chip.id
                  ? 'bg-cta text-cta-fg border border-transparent'
                  : 'bg-surface-inset/70 text-ink-muted border border-border-hairline hover:text-ink'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {filteredMistakes.length === 0 ? (
        <div className="rounded-xl bg-pastel-mint/70 border border-border-hairline p-6 text-center text-xs font-medium text-pastel-mint-fg shadow-xs">
          Không có lỗi nào trong mục này. Bài dịch rất tốt!
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMistakes.map((m) => (
            <div
              key={m.id}
              className="rounded-xl bg-surface-inset/70 border border-border-hairline p-3.5 space-y-2 shadow-xs"
            >
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-lg bg-surface border border-border-hairline text-ink font-mono text-[10px] font-bold">
                  Đoạn {m.segmentIndex + 1}
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-pastel-lavender border border-border-hairline text-pastel-lavender-fg text-[10px] font-semibold">
                  {m.categoryLabel}
                </span>
              </div>

              <p className="text-xs leading-relaxed font-medium flex flex-wrap items-center gap-1.5">
                <span className="font-en px-1.5 py-0.5 rounded-md bg-pastel-rose text-pastel-rose-fg line-through font-semibold select-text">
                  {m.wrong}
                </span>
                <span className="select-none text-ink-subtle">{'→'}</span>
                <span className="font-en px-1.5 py-0.5 rounded-md bg-pastel-mint text-pastel-mint-fg font-semibold select-text">
                  {m.fix}
                </span>
              </p>

              <p data-no-lookup="true" className="text-xs text-ink-muted leading-relaxed font-medium select-none">{m.note}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const modelSection = (
    <section className="rounded-2xl bg-surface border border-border-hairline p-5 space-y-4 shadow-[var(--es-shadow-card)]">
      {/* Sticky Audio & Read-Aloud Control Strip */}
      <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div data-tour="writing-tts" className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlayEssay}
            className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {isPlayingEssay ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Dừng phát</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Nghe toàn bài (US)</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Tốc độ đọc giọng Mỹ"
            className="flex items-center rounded-xl bg-surface border border-border-hairline p-0.5 font-mono tabular-nums text-xs shadow-xs"
          >
            {TTS_RATE_OPTIONS.map((rate) => {
              const active = speed === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectSpeed(rate)}
                  className={`es-pressable min-h-[34px] px-2.5 py-1 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    active
                      ? rate !== 1
                        ? 'bg-[var(--es-pastel-lavender)] text-[var(--es-pastel-lavender-fg)] font-bold'
                        : 'bg-[var(--es-cta-bg)] text-[var(--es-cta-fg)] font-bold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {formatTtsRateLabel(rate)}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onIncrementReadAloud()}
          className="es-pressable min-h-[40px] px-3 py-1 rounded-xl bg-surface border border-border-hairline font-mono text-xs font-bold text-pastel-mint-fg inline-flex items-center gap-2 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <span>Đọc to: {Math.min(lesson.readAloudCount, 3)}/3</span>
          <span className="px-1.5 py-0.5 rounded-lg bg-pastel-mint text-pastel-mint-fg font-bold">+1</span>
        </button>
      </div>

      {/* Full Model Answer Paragraphs */}
      <div className="space-y-3.5">
        {lesson.segments.map((seg, idx) => {
          const modelText = seg.lastEvaluation?.naturalVersion || seg.userDraft;
          const segHints = lesson.hints.filter((h) => h.segmentIndex === idx);
          const isCurrentAudio = playingSegmentIndex === idx;
          const segScore = seg.lastEvaluation?.score;

          return (
            <div
              key={seg.index}
              className={`rounded-xl border p-4 space-y-3 transition-colors shadow-xs ${
                isCurrentAudio
                  ? 'bg-pastel-lavender border-border-hairline'
                  : 'bg-surface-inset/70 border-border-hairline'
              }`}
            >
              <div data-no-lookup="true" className="flex items-center justify-between gap-2 select-none">
                <span className="px-2 py-0.5 rounded-md bg-pastel-lavender text-pastel-lavender-fg text-[11px] font-bold tracking-wide">
                  Đoạn {idx + 1} · {seg.label}
                </span>
                {segScore !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-lg font-mono text-xs font-bold tabular-nums border border-border-hairline ${
                      segScore >= 80
                        ? 'bg-pastel-mint text-pastel-mint-fg'
                        : segScore >= 60
                          ? 'bg-pastel-peach text-pastel-peach-fg'
                          : 'bg-pastel-rose text-pastel-rose-fg'
                    }`}
                  >
                    {segScore}%
                  </span>
                )}
              </div>

              <p className="font-en text-[15px] leading-relaxed text-ink font-medium select-text">{modelText}</p>

              {segHints.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {segHints.map((hint) => {
                    const saved = Boolean(savedHintIds[hint.id]);
                    return (
                      <div
                        key={hint.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayHintAudio(hint.en)}
                          className="es-pressable min-h-[32px] font-en inline-flex items-center gap-1.5 text-ink hover:text-accent font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-lg px-1"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-accent shrink-0" />
                          <span>{hint.en}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveHint(hint)}
                          aria-label={`Lưu ${hint.en}`}
                          className={`es-pressable min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            saved
                              ? 'text-pastel-mint-fg bg-pastel-mint'
                              : 'text-ink-muted hover:text-ink hover:bg-surface-inset/70'
                          }`}
                        >
                          {saved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Actions */}
      <div className="flex items-center justify-between gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => void onRestartLesson(lesson.id)}
          className="es-pressable min-h-[44px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Luyện lại bài này</span>
        </button>

        <button
          type="button"
          onClick={onBackToLibrary}
          className="es-pressable min-h-[44px] px-5 py-2.5 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <Sparkles className="w-4 h-4" />
          <span>Tạo bài viết mới</span>
        </button>
      </div>
    </section>
  );

  return (
    <div className="max-w-[1120px] mx-auto px-3 sm:px-5 py-4 sm:py-6 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-4 select-none">
      {/* Minimalist Hero Banner */}
      <header className="rounded-2xl bg-surface border border-border-hairline p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[var(--es-shadow-card)]">
        <div className="space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="es-pressable min-h-[40px] px-3 py-1.5 rounded-xl bg-surface-inset/70 border border-border-hairline text-ink hover:bg-surface inline-flex items-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kho bài</span>
            </button>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-pastel-mint border border-border-hairline text-pastel-mint-fg font-mono text-xs font-bold shadow-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>HOÀN THÀNH 3/3</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-pastel-lavender border border-border-hairline font-mono text-xs font-bold text-pastel-lavender-fg shadow-xs">
              {lesson.level}
            </span>
          </div>

          <h1 className="font-editorial text-2xl sm:text-3xl text-ink leading-snug">
            {lesson.title}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {lesson.segments.map((seg, idx) => {
              const s = seg.lastEvaluation?.score ?? 0;
              return (
                <span
                  key={seg.index}
                  className="px-2.5 py-1 rounded-xl bg-surface-inset/70 border border-border-hairline font-mono text-xs font-medium text-ink-muted shadow-xs"
                >
                  Đoạn {idx + 1}:{' '}
                  <strong
                    className={`font-bold ${
                      s >= 80
                        ? 'text-pastel-mint-fg'
                        : s >= 60
                          ? 'text-pastel-peach-fg'
                          : 'text-pastel-rose-fg'
                    }`}
                  >
                    {s}%
                  </strong>
                </span>
              );
            })}
          </div>
        </div>

        <div
          className={`px-5 py-4 rounded-xl border border-border-hairline text-center shrink-0 shadow-xs ${
            (lesson.overallScore ?? 0) >= 80
              ? 'bg-pastel-mint text-pastel-mint-fg'
              : (lesson.overallScore ?? 0) >= 60
                ? 'bg-pastel-peach text-pastel-peach-fg'
                : 'bg-pastel-rose text-pastel-rose-fg'
          }`}
        >
          <div className="font-mono text-3xl font-bold tabular-nums">
            {lesson.overallScore ?? 0}%
          </div>
          <div className="text-[11px] opacity-80 mt-0.5 font-semibold">Điểm trung bình</div>
        </div>
      </header>

      {/* Mobile Sub-tabs */}
      <div className="md:hidden grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-surface border border-border-hairline shadow-[var(--es-shadow-card)]">
        <button
          type="button"
          onClick={() => setMobileTab('model')}
          className={`es-pressable min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
            mobileTab === 'model' ? 'bg-cta text-cta-fg shadow-sm' : 'text-ink-muted hover:text-ink'
          }`}
        >
          Đáp án &amp; Đọc to
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('mistakes')}
          className={`es-pressable min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
            mobileTab === 'mistakes' ? 'bg-cta text-cta-fg shadow-sm' : 'text-ink-muted hover:text-ink'
          }`}
        >
          Lỗi cần nhớ ({allMistakes.length})
        </button>
      </div>

      {/* Desktop 2-Column vs Mobile Tabbed Content */}
      <div className="hidden md:grid md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-5">{mistakesSection}</div>
        <div className="md:col-span-7">{modelSection}</div>
      </div>

      <div className="md:hidden">{mobileTab === 'model' ? modelSection : mistakesSection}</div>
    </div>
  );
}