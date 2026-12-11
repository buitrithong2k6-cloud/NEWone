import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Eraser,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  type AudioPlaybackPhase,
  cycleTtsRate,
  getAudioPlaybackState,
  getStoredTtsRate,
  setStoredTtsRate,
  stopWordPronunciation,
  subscribeAudioPlayback,
  type TtsSpeechRate,
} from '../../services/pronunciationService';
import type {
  WritingHintItem,
  WritingLesson,
  WritingSegmentIndex,
} from '../../types/writing';
import { WritingTutorDrawer } from './WritingTutorDrawer';

interface WritingPracticeViewProps {
  lesson: WritingLesson;
  isEvaluating: boolean;
  isDraftSaved: boolean;
  isAskingTutor: boolean;
  onBackToLibrary: () => void;
  onUpdateDraft: (segmentIndex: WritingSegmentIndex, text: string) => void;
  onEvaluateSegment: () => Promise<void>;
  onGoToNextSegment: () => Promise<void>;
  onRetrySegment: () => Promise<void>;
  onPlayHintAudio: (term: string) => void;
  onPlaySegmentModel: (text: string, rate?: TtsSpeechRate, playbackKey?: string) => void;
  onSaveHintToVocab: (hint: WritingHintItem, contextSentence: string) => void | Promise<void>;
  onAskTutor: (question: string) => Promise<void>;
}

const STEP_LABELS = ['1. Mở đầu', '2. Triển khai', '3. Kết luận'];

function formatTtsRateLabel(rate: TtsSpeechRate): string {
  return rate === 1 ? '1.0x' : `${rate}x`;
}

export function WritingPracticeView({
  lesson,
  isEvaluating,
  isDraftSaved,
  isAskingTutor,
  onBackToLibrary,
  onUpdateDraft,
  onEvaluateSegment,
  onGoToNextSegment,
  onRetrySegment,
  onPlayHintAudio,
  onPlaySegmentModel,
  onSaveHintToVocab,
  onAskTutor,
}: WritingPracticeViewProps) {
  const [isHintsOpen, setIsHintsOpen] = useState<boolean>(false);
  const [showAllHints, setShowAllHints] = useState<boolean>(false);
  const [savedHintIds, setSavedHintIds] = useState<Record<string, boolean>>({});
  const [isTutorOpen, setIsTutorOpen] = useState<boolean>(false);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const prevEvalTimestampRef = useRef<number | undefined>(undefined);

  const segIdx = lesson.currentSegmentIndex;
  const segment = lesson.segments[segIdx];
  const evaluation = segment.lastEvaluation;

  const modelPlaybackKey = `writing-model:${lesson.id}:${segIdx}`;
  const [speechRate, setSpeechRate] = useState<TtsSpeechRate>(() => getStoredTtsRate());
  const [modelAudioPhase, setModelAudioPhase] = useState<AudioPlaybackPhase>(() => {
    const state = getAudioPlaybackState();
    return state.key === modelPlaybackKey ? state.phase : 'idle';
  });
  const isPlayingModel = modelAudioPhase !== 'idle';

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('es:tour-screen-enter', { detail: 'writing-practice' }));
  }, []);

  useEffect(() => {
    setIsTutorOpen(false);
    stopWordPronunciation();
    setModelAudioPhase('idle');
  }, [lesson.id, segIdx]);

  useEffect(() => {
    return subscribeAudioPlayback((state) => {
      if (state.key === modelPlaybackKey) {
        setModelAudioPhase(state.phase);
      } else {
        setModelAudioPhase('idle');
      }
    });
  }, [modelPlaybackKey]);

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

  const visibleHints = useMemo(() => {
    if (showAllHints) return lesson.hints;
    return lesson.hints.filter((h) => h.segmentIndex === segIdx);
  }, [lesson.hints, segIdx, showAllHints]);

  const wordCount = useMemo(() => {
    const trimmed = segment.userDraft.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [segment.userDraft]);

  useEffect(() => {
    const evalTime = evaluation?.evaluatedAt;
    if (evalTime && evalTime !== prevEvalTimestampRef.current) {
      prevEvalTimestampRef.current = evalTime;
      feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [evaluation?.evaluatedAt]);

  const handleSaveHint = async (hint: WritingHintItem) => {
    if (savedHintIds[hint.id]) return;
    const context =
      lesson.segments[hint.segmentIndex]?.lastEvaluation?.naturalVersion ||
      lesson.segments[hint.segmentIndex]?.vietnamese ||
      segment.vietnamese;
    await onSaveHintToVocab(hint, context);
    setSavedHintIds((prev) => ({ ...prev, [hint.id]: true }));
  };

  const handleToggleModelAudio = () => {
    if (!evaluation?.naturalVersion) return;
    if (isPlayingModel) {
      stopWordPronunciation();
      setModelAudioPhase('idle');
      return;
    }
    onPlaySegmentModel(evaluation.naturalVersion, speechRate, modelPlaybackKey);
  };

  const handleCycleSpeechRate = () => {
    const nextRate = cycleTtsRate(speechRate);
    setSpeechRate(nextRate);
    setStoredTtsRate(nextRate);
    if (isPlayingModel && evaluation?.naturalVersion) {
      stopWordPronunciation();
      onPlaySegmentModel(evaluation.naturalVersion, nextRate, modelPlaybackKey);
    }
  };

  return (
    <div className="max-w-[1120px] mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-4 select-none">
      {/* Header & 3-Step Stepper */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="es-pressable min-h-[32px] px-3 py-1.5 rounded-xl bg-surface border border-border-hairline text-ink hover:text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kho bài</span>
            </button>
            <span className="px-2.5 py-1 rounded-xl bg-surface border border-border-hairline font-mono font-bold text-accent shadow-[var(--es-shadow-card)]">
              {lesson.level}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-pastel-peach text-pastel-peach-fg font-mono font-bold shadow-xs">
              Đoạn {segIdx + 1}/3
            </span>
          </div>

          <span className="font-mono text-[11px] text-ink-subtle font-medium">
            {isDraftSaved ? '✓ Đã lưu nháp' : 'Đang lưu...'}
          </span>
        </div>

        <h1 className="font-editorial text-2xl sm:text-3xl text-ink leading-snug">
          {lesson.title}
        </h1>

        <div className="grid grid-cols-3 gap-2">
          {STEP_LABELS.map((label, idx) => {
            const isCurrent = idx === segIdx;
            const isDone = Boolean(lesson.segments[idx]?.lastEvaluation);
            return (
              <div
                key={label}
                className={`px-3 py-2 rounded-2xl border text-center font-mono text-xs font-bold shadow-[var(--es-shadow-card)] ${
                  isCurrent
                    ? 'bg-cta border-transparent text-cta-fg'
                    : isDone
                      ? 'bg-pastel-mint border-correct/30 text-pastel-mint-fg'
                      : 'bg-surface border-border-hairline text-ink-subtle'
                }`}
              >
                {label}
              </div>
            );
          })}
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Source Vietnamese + Collapsible Hints */}
        <div className="lg:col-span-5 space-y-3.5">
          <section data-no-lookup="true" className="rounded-3xl bg-surface border border-border-hairline p-5 space-y-3 shadow-[var(--es-shadow-card)] select-none">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-pastel-peach text-pastel-peach-fg font-mono text-xs font-bold uppercase tracking-wider shadow-xs">
                Đoạn {segIdx + 1} / 3 · Tiếng Việt
              </span>
            </div>
            <p className="text-[15px] sm:text-base leading-relaxed text-ink font-medium">
              {segment.vietnamese}
            </p>
          </section>

          {/* Collapsible Vocabulary Hints */}
          <section
            data-tour="writing-hints"
            className="rounded-2xl bg-surface border border-border-hairline overflow-hidden shadow-[var(--es-shadow-card)]"
          >
            <div className="px-4 py-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsHintsOpen((prev) => !prev)}
                className="flex-1 flex items-center justify-between gap-2 text-left text-xs font-bold text-ink cursor-pointer"
              >
                <span>
                  Gợi ý từ vựng {showAllHints ? `(${lesson.hints.length})` : `đoạn này (${visibleHints.length})`}
                </span>
                {isHintsOpen ? (
                  <ChevronUp className="w-4 h-4 text-ink-subtle" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-ink-subtle" />
                )}
              </button>

              {isHintsOpen && (
                <button
                  type="button"
                  onClick={() => setShowAllHints((prev) => !prev)}
                  className="es-pressable px-2.5 py-1 rounded-xl bg-surface-inset/70 border border-border-hairline text-[11px] font-semibold text-accent hover:underline whitespace-nowrap cursor-pointer shadow-xs"
                >
                  {showAllHints ? 'Chỉ đoạn này' : 'Cả 15 từ'}
                </button>
              )}
            </div>

            {isHintsOpen && (
              <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 border-t border-border-hairline">
                {visibleHints.map((hint) => {
                  const isSaved = Boolean(savedHintIds[hint.id]);
                  return (
                    <div
                      key={hint.id}
                      className="rounded-xl bg-surface-inset/70 border border-border-hairline px-3 py-2.5 flex items-center justify-between gap-2 shadow-xs"
                    >
                      <div className="min-w-0">
                        <p data-no-lookup="true" className="text-[11px] text-ink-subtle font-medium truncate select-none">
                          {hint.vi}
                        </p>
                        <p className="text-xs font-bold text-ink truncate select-text">{hint.en}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPlayHintAudio(hint.en)}
                          aria-label={`Nghe phát âm Mỹ ${hint.en}`}
                          className="es-pressable w-7 h-7 rounded-xl bg-surface hover:bg-surface-inset border border-border-hairline text-accent flex items-center justify-center cursor-pointer shadow-xs"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveHint(hint)}
                          aria-label={`Lưu ${hint.en} vào kho từ vựng`}
                          className={`es-pressable w-7 h-7 rounded-xl border flex items-center justify-center cursor-pointer shadow-xs ${
                            isSaved
                              ? 'bg-pastel-mint border-correct/30 text-pastel-mint-fg'
                              : 'bg-surface border-border-hairline text-ink-muted hover:text-ink'
                          }`}
                        >
                          {isSaved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: English Editor & Instant AI Feedback */}
        <div className="lg:col-span-7 space-y-4">
          <section className="rounded-3xl bg-surface border border-border-hairline p-5 space-y-3.5 shadow-[var(--es-shadow-card)]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="writing-draft-textarea" className="font-bold text-ink">
                Bản dịch tiếng Anh của bạn
              </label>
              <span className="font-mono text-ink-muted tabular-nums font-semibold">{wordCount} từ</span>
            </div>

            <textarea
              id="writing-draft-textarea"
              rows={5}
              value={segment.userDraft}
              onChange={(e) => onUpdateDraft(segIdx, e.target.value)}
              disabled={isEvaluating}
              placeholder="Gõ bản dịch tiếng Anh cho đoạn văn bên cạnh..."
              className="w-full rounded-2xl bg-surface-inset/70 border border-border-hairline focus:border-accent focus:outline-none p-4 text-[15px] leading-relaxed text-ink placeholder:text-ink-subtle resize-y shadow-xs"
            />

            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={!segment.userDraft || isEvaluating}
                onClick={() => onUpdateDraft(segIdx, '')}
                className="es-pressable min-h-[40px] px-3.5 py-2 rounded-2xl bg-surface-inset/70 border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Xóa nháp</span>
              </button>

              <button
                type="button"
                data-tour="writing-submit"
                disabled={!segment.userDraft.trim() || isEvaluating}
                onClick={() => void onEvaluateSegment()}
                className="es-pressable min-h-[44px] px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-50 text-cta-fg text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)]"
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>AI đang chấm đoạn {segIdx + 1}...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Chấm điểm đoạn {segIdx + 1}</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Instant AI Feedback Card */}
          {evaluation && (
            <section
              ref={feedbackRef}
              className="rounded-3xl bg-surface border border-border-hairline p-5 space-y-4 shadow-[var(--es-shadow-card)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-xl bg-pastel-mint border border-correct/30 text-pastel-mint-fg font-mono text-xs font-bold shadow-xs">
                  {evaluation.score}% Điểm AI · {evaluation.verdict}
                </span>
                <span className="px-3 py-1 rounded-xl bg-surface-inset/70 border border-border-hairline text-ink-muted font-mono text-xs font-semibold shadow-xs">
                  Đã lưu {segment.mistakeLog.length} lỗi vào Tổng kết
                </span>
              </div>

              {/* Tense Analysis Box */}
              {evaluation.tenseAnalysis && (
                <div data-no-lookup="true" className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 space-y-1.5 shadow-xs select-none">
                  <div className="text-[11px] font-bold text-accent uppercase tracking-wider">
                    Phân tích thì &amp; mạch văn
                  </div>
                  <p className="text-xs sm:text-[13.5px] leading-relaxed text-ink font-medium">
                    {evaluation.tenseAnalysis}
                  </p>
                </div>
              )}

              {/* Inline Diff & Mistakes */}
              <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 space-y-3 shadow-xs">
                <p data-no-lookup="true" className="text-[11px] font-bold text-ink-muted uppercase tracking-wider select-none">
                  Đối chiếu sửa lỗi trực tiếp
                </p>
                <p className="text-sm leading-relaxed text-ink font-medium select-text">
                  {evaluation.diffParts.map((part, idx) => {
                    if (part.type === 'removed') {
                      return (
                        <del
                          key={idx}
                          className="bg-pastel-rose text-pastel-rose-fg px-1.5 py-0.5 rounded font-mono mx-0.5 border border-incorrect/30 font-semibold"
                        >
                          {part.text}
                        </del>
                      );
                    }
                    if (part.type === 'added') {
                      return (
                        <ins
                          key={idx}
                          className="no-underline bg-pastel-mint text-pastel-mint-fg font-mono font-bold px-1.5 py-0.5 rounded mx-0.5 border border-correct/30"
                        >
                          {part.text}
                        </ins>
                      );
                    }
                    return <span key={idx}>{part.text}</span>;
                  })}
                </p>

                {evaluation.mistakes.length > 0 && (
                  <div className="space-y-2.5 pt-2.5 border-t border-border-hairline">
                    <p className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">Chi tiết lỗi &amp; sửa chữa</p>
                    <div className="space-y-2.5">
                      {evaluation.mistakes.map((m) => {
                        const hasThreeTier = Boolean(m.grammarRule || m.l1Trap || m.pattern);
                        return (
                          <div
                            key={m.id}
                            className="bg-surface border border-border-hairline rounded-2xl p-3.5 space-y-2 text-xs shadow-xs"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-pastel-rose-fg line-through font-semibold select-text">{m.wrong}</span>
                              <span className="text-ink-subtle select-none">→</span>
                              <span className="font-mono text-pastel-mint-fg font-bold select-text">{m.fix}</span>
                              <span data-no-lookup="true" className="ml-auto px-2.5 py-0.5 rounded-lg bg-surface-inset border border-border-hairline text-ink-muted text-[10px] font-mono font-bold select-none">
                                {m.categoryLabel || m.category}
                              </span>
                            </div>

                            {hasThreeTier ? (
                              <div data-no-lookup="true" className="space-y-1.5 pt-1 text-[12px] leading-relaxed font-medium select-none">
                                {m.grammarRule && (
                                  <div className="text-ink">
                                    <span className="font-mono text-accent font-bold mr-1.5">Ngữ pháp:</span>
                                    {m.grammarRule}
                                  </div>
                                )}
                                {m.l1Trap && (
                                  <div className="text-ink">
                                    <span className="font-mono text-incorrect font-bold mr-1.5">Bẫy Việt–Anh:</span>
                                    {m.l1Trap}
                                  </div>
                                )}
                                {m.pattern && (
                                  <div className="text-ink">
                                    <span className="font-mono text-correct font-bold mr-1.5">Mẫu câu:</span>
                                    <span className="font-mono bg-surface-inset border border-border-hairline px-1.5 py-0.5 rounded text-[11px] select-text">{m.pattern}</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p data-no-lookup="true" className="text-ink-muted text-[12px] leading-relaxed select-none">{m.note}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Natural Model Box */}
              <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 space-y-2.5 shadow-xs">
                <div data-no-lookup="true" className="flex flex-wrap items-center justify-between gap-2 select-none">
                  <span className="text-[11px] font-bold text-accent uppercase tracking-wider">
                    Bản tự nhiên chuẩn
                  </span>
                  <div
                    data-tour="writing-tts"
                    role="group"
                    aria-label="Phát âm và tốc độ đọc bản tự nhiên chuẩn"
                    className={`inline-flex items-stretch overflow-hidden rounded-full border border-[var(--es-border)] transition-shadow ${
                      isPlayingModel
                        ? 'bg-[var(--es-surface)] shadow-[var(--es-shadow-card)]'
                        : 'bg-[var(--es-surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleToggleModelAudio}
                      aria-pressed={isPlayingModel}
                      className={`es-pressable min-h-[36px] px-3 py-1 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        isPlayingModel
                          ? 'bg-[var(--es-pastel-mint)] text-[var(--es-pastel-mint-fg)]'
                          : 'text-[var(--es-ink)] hover:bg-[var(--es-surface-inset)]'
                      }`}
                    >
                      {modelAudioPhase === 'loading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--es-accent)] shrink-0" />
                      ) : isPlayingModel ? (
                        <Square className="w-3 h-3 fill-current shrink-0" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[var(--es-accent)] shrink-0" />
                      )}
                      <span>{isPlayingModel ? 'Dừng' : 'Nghe mẫu (US)'}</span>
                    </button>

                    <span
                      aria-hidden="true"
                      className="w-px self-stretch bg-[var(--es-border)] shrink-0"
                    />

                    <button
                      type="button"
                      onClick={handleCycleSpeechRate}
                      title="Đổi tốc độ đọc (1.0x / 0.75x / 0.6x)"
                      aria-label={`Đổi tốc độ đọc bản tự nhiên, hiện tại ${formatTtsRateLabel(speechRate)}`}
                      className={`es-pressable min-h-[36px] px-2.5 py-1 text-xs font-bold font-mono tabular-nums whitespace-nowrap inline-flex items-center justify-center cursor-pointer transition-colors ${
                        speechRate !== 1
                          ? 'bg-[var(--es-pastel-lavender)] text-[var(--es-pastel-lavender-fg)]'
                          : 'text-[var(--es-ink-muted)] hover:text-[var(--es-ink)] hover:bg-[var(--es-surface-inset)]'
                      }`}
                    >
                      {formatTtsRateLabel(speechRate)}
                    </button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-ink font-semibold select-text">
                  {evaluation.naturalVersion}
                </p>
              </div>

              {/* Bottom Navigation Actions */}
              <div className="flex items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void onRetrySegment()}
                  className="es-pressable min-h-[44px] px-4 py-2 rounded-2xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử lại đoạn này</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTutorOpen(true)}
                    title="Hỏi AI Tutor về đoạn này"
                    className="es-pressable w-11 h-[44px] rounded-2xl bg-pastel-lavender hover:bg-pastel-lavender/80 border border-accent/40 text-accent inline-flex items-center justify-center relative cursor-pointer shadow-xs transition-colors"
                  >
                    <Bot className="w-4 h-4" />
                    {(segment.tutorMessages?.length ?? 0) > 0 && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-surface" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onGoToNextSegment()}
                    className="es-pressable min-h-[44px] px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)]"
                  >
                    <span>{segIdx < 2 ? `Sang đoạn ${segIdx + 2} →` : 'Hoàn thành & Tổng kết'}</span>
                    {segIdx >= 2 && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* AI Tutor Drawer */}
          <WritingTutorDrawer
            isOpen={isTutorOpen}
            onClose={() => setIsTutorOpen(false)}
            segmentIndex={segIdx}
            lessonLevel={lesson.level}
            messages={segment.tutorMessages ?? []}
            isAsking={isAskingTutor}
            onSendQuestion={onAskTutor}
          />
        </div>
      </div>
    </div>
  );
}