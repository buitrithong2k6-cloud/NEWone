import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  Headphones,
  KeyRound,
  Loader2,
  Mic,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  Bot,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
import { SpeakingCoachDrawer } from './SpeakingCoachDrawer';
import {
  playUsWord,
  subscribeAudioPlayback,
  type AudioPlaybackState,
} from '../services/pronunciationService';
import type { Segment } from '../types/lesson';
import {
  PASS_SCORE_THRESHOLD,
  type SentencePracticeRecord,
  type WordScoreChip,
} from '../types/pronunciation';

interface SpeakingStudioProps {
  isMobile: boolean;
  segment: Segment;
  segmentIndex: number;
  record?: SentencePracticeRecord;
  practice: PronunciationPracticeController;
  onOpenApiKeyModal: () => void;
  onPauseMedia?: () => void;
}

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.min(30, Math.floor(seconds)));
  return `00:${String(clamped).padStart(2, '0')}`;
}

function formatDurationSec(durationMs: number): string {
  const sec = Math.max(1, Math.round(durationMs / 100) / 10);
  return `${sec.toFixed(1)}s`;
}

function getScoreColorClasses(score: number): {
  text: string;
  badgeBg: string;
  badgeBorder: string;
} {
  if (score >= PASS_SCORE_THRESHOLD) {
    return {
      text: 'text-pastel-mint-fg',
      badgeBg: 'bg-pastel-mint',
      badgeBorder: 'border-correct/30',
    };
  }
  if (score >= 50) {
    return {
      text: 'text-pastel-peach-fg',
      badgeBg: 'bg-pastel-peach',
      badgeBorder: 'border-amber-500/30',
    };
  }
  return {
    text: 'text-pastel-rose-fg',
    badgeBg: 'bg-pastel-rose',
    badgeBorder: 'border-incorrect/30',
  };
}

const WAVE_WEIGHTS: readonly number[] = [0.45, 0.72, 1.0, 0.84, 0.58, 0.92, 0.65, 0.4];

export function SpeakingStudio({
  isMobile,
  segment,
  segmentIndex,
  record,
  practice,
  onOpenApiKeyModal,
  onPauseMedia = () => {},
}: SpeakingStudioProps) {
  const [audioPlayback, setAudioPlayback] = useState<AudioPlaybackState>({
    key: null,
    phase: 'idle',
  });
  const [selectedChipNote, setSelectedChipNote] = useState<{
    word: string;
    note: string;
  } | null>(null);
  const [isFeedbackExpanded, setIsFeedbackExpanded] = useState<boolean>(false);
  const [isCoachOpen, setIsCoachOpen] = useState<boolean>(false);

  useEffect(() => subscribeAudioPlayback(setAudioPlayback), []);

  useEffect(() => {
    setSelectedChipNote(null);
    setIsFeedbackExpanded(false);
    setIsCoachOpen(false);
  }, [segment.id, record?.updatedAt]);

  const handleOpenCoach = () => {
    onPauseMedia();
    practice.cancelRecording?.();
    setIsCoachOpen(true);
  };

  const handleChipClick = (chip: WordScoreChip, chipKey: string) => {
    if (window.getSelection()?.toString().trim()) return;
    if (chip.note) {
      setSelectedChipNote({ word: chip.word, note: chip.note });
    } else {
      setSelectedChipNote(null);
    }
    void playUsWord(chip.word, chipKey);
  };

  const lastResult = record?.lastResult;
  const hasSavedResult = Boolean(record && lastResult);
  const showResultSection =
    hasSavedResult && practice.phase !== 'recording' && practice.phase !== 'evaluating';

  return (
    <section
      aria-label="Phòng luyện phát âm Speaking Studio"
      className="bg-surface border border-border-hairline rounded-3xl p-4 sm:p-6 shadow-[var(--es-shadow-card)] space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-2.5 h-2.5 rounded-full bg-accent shrink-0 shadow-xs" aria-hidden="true" />
          <h2 className="text-sm font-bold text-ink truncate">Speaking Studio</h2>
          <span className="text-xs text-ink-subtle font-mono tabular-nums">
            · Câu #{segmentIndex + 1}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* AI Coach Button */}
          <button
            type="button"
            data-tour="shadowing-coach"
            onClick={handleOpenCoach}
            className="es-pressable min-h-[40px] min-w-[40px] px-3 py-1.5 rounded-2xl bg-pastel-lavender border border-accent/40 text-xs font-semibold text-pastel-lavender-fg hover:bg-pastel-lavender/80 flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            title="Mở AI Coach hướng dẫn phát âm"
          >
            <Bot className="w-3.5 h-3.5 text-accent" />
            <span>AI Coach</span>
          </button>

          {record && (record.bestScore > 0 || record.lastResult.isSpeechValid) && (
            <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl border font-bold ${
                  record.completed
                    ? 'bg-pastel-mint border-correct/30 text-pastel-mint-fg'
                    : 'bg-surface-inset border-border-hairline text-ink'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>Best: {record.bestScore}%</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Local recorder error */}
      {practice.localError && (
        <div
          role="alert"
          className="rounded-2xl bg-pastel-peach border border-amber-500/35 px-4 py-3 flex items-start gap-2.5 text-xs text-pastel-peach-fg leading-relaxed font-medium"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="flex-1 break-words">{practice.localError}</p>
        </div>
      )}

      {/* ==================== STATE 1: IDLE ==================== */}
      {practice.phase === 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-inset border border-border-hairline p-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-tour="shadowing-record"
              onClick={() => void practice.startRecording()}
              className="es-pressable min-h-[44px] min-w-[44px] px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>{hasSavedResult ? 'Thu âm lại' : 'Thu âm'}</span>
            </button>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">
                {hasSavedResult
                  ? 'Đọc lại để nâng cao điểm Best Score'
                  : 'Nhấn Thu âm và đọc to câu mẫu tiếng Anh'}
              </p>
              <p className="text-[11px] text-ink-subtle mt-0.5">
                Tối đa 30 giây · Bấm Dừng &amp; Chấm ngay hoặc Nghe thử trước khi gửi AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {practice.recordedTake && (
              <button
                type="button"
                onClick={() => void practice.submitEvaluation()}
                className="es-pressable min-h-[40px] min-w-[40px] px-3.5 py-2 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
              >
                Chấm lại bản vừa thu
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================== STATE 2: RECORDING ==================== */}
      {practice.phase === 'recording' && (
        <div className="rounded-2xl bg-surface-inset border border-[var(--es-accent)]/40 ring-2 ring-[var(--es-accent)]/15 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[var(--es-accent)] animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs font-bold text-pastel-rose-fg">Đang thu âm giọng nói...</span>
              <span className="font-mono text-sm font-bold text-ink tabular-nums px-2.5 py-1 rounded-xl bg-surface border border-border-hairline shadow-[var(--es-shadow-card)]">
                {formatCountdown(practice.remainingSeconds)}
              </span>
            </div>

            {/* Live reactive waveform bars */}
            <div
              className="flex items-center gap-1 h-7 px-3 rounded-xl bg-surface border border-border-hairline shadow-[var(--es-shadow-card)]"
              aria-hidden="true"
            >
              {WAVE_WEIGHTS.map((weight, idx) => {
                const heightPct = Math.max(
                  18,
                  Math.min(100, Math.round((0.18 + practice.liveLevel * weight) * 100)),
                );
                return (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-incorrect transition-all duration-75"
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-tour="shadowing-record"
              onClick={() => void practice.stopAndEvaluate()}
              className="es-pressable relative min-h-[44px] min-w-[44px] flex-1 sm:flex-none px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)] ring-2 ring-[var(--es-accent)]/35"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1 rounded-2xl ring-2 ring-[var(--es-accent)]/45 animate-pulse"
              />
              <Sparkles className="w-4 h-4 shrink-0 relative z-10" />
              <span className="relative z-10">Dừng &amp; Chấm ngay</span>
            </button>

            <button
              type="button"
              onClick={() => void practice.stopForReview()}
              className="es-pressable min-h-[44px] min-w-[40px] px-4 py-2.5 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              <Headphones className="w-3.5 h-3.5 shrink-0" />
              <span>Nghe thử</span>
            </button>

            <button
              type="button"
              onClick={practice.cancelRecording}
              className="es-pressable min-h-[44px] min-w-[40px] px-3.5 py-2.5 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Hủy</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== STATE 3: REVIEW ==================== */}
      {practice.phase === 'review' && practice.recordedTake && (
        <div className="rounded-2xl bg-surface-inset border border-accent/40 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              Nghe lại giọng mình trước khi chấm AI
            </span>
            <span className="text-[11px] font-mono text-ink-subtle tabular-nums">
              Thời lượng: {formatDurationSec(practice.recordedTake.durationMs)}
            </span>
          </div>

          <audio
            controls
            playsInline
            preload="metadata"
            src={practice.recordedTake.objectUrl}
            className="w-full h-10 rounded-xl"
          />

          {practice.evalError && (
            <div
              role="alert"
              className="rounded-2xl bg-pastel-rose border border-incorrect/35 p-3.5 space-y-2.5 font-medium"
            >
              <div className="flex items-start gap-2 text-xs text-pastel-rose-fg leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-incorrect shrink-0 mt-0.5" />
                <p className="flex-1 break-words">{practice.evalError.message}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void practice.submitEvaluation()}
                  className="es-pressable min-h-[40px] min-w-[40px] px-3.5 py-2 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử lại</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="es-pressable min-h-[40px] min-w-[40px] px-3.5 py-2 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Cài đặt API Key</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-tour="shadowing-record"
              onClick={() => void practice.submitEvaluation()}
              className="es-pressable min-h-[44px] min-w-[44px] flex-1 sm:flex-none px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-sm font-bold flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Chấm điểm AI</span>
            </button>

            <button
              type="button"
              onClick={() => void practice.startRecording()}
              className="es-pressable min-h-[44px] min-w-[40px] px-4 py-2.5 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thu lại</span>
            </button>

            <button
              type="button"
              onClick={practice.discardTake}
              className="es-pressable min-h-[44px] min-w-[40px] px-3 py-2.5 rounded-2xl bg-transparent hover:bg-surface-inset text-xs font-medium text-ink-subtle hover:text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Bỏ qua
            </button>
          </div>
        </div>
      )}

      {/* ==================== STATE 4: EVALUATING ==================== */}
      {practice.phase === 'evaluating' && (
        <div className="rounded-2xl bg-surface-inset border border-accent/40 p-4 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-pastel-lavender border border-accent/30 flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 text-accent animate-spin" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">
                AI đang nghe và chấm phát âm...
              </p>
              <p className="text-xs text-ink-subtle mt-0.5">
                Phân tích từng từ, âm cuối, trọng âm và ngữ điệu giọng Mỹ
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EVALUATION RESULT PANEL ==================== */}
      {showResultSection && record && lastResult && (
        <div className="space-y-4 pt-1">
          {/* Score summary header */}
          <div className="rounded-2xl bg-surface-inset border border-border-hairline p-4 space-y-3 shadow-[var(--es-shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-3">
                {(() => {
                  const colors = getScoreColorClasses(lastResult.accuracyPercent);
                  return (
                    <div
                      className={`px-3.5 py-1.5 rounded-2xl border font-mono text-lg font-bold tabular-nums shadow-[var(--es-shadow-card)] ${colors.badgeBg} ${colors.badgeBorder} ${colors.text}`}
                    >
                      {lastResult.accuracyPercent}%
                    </div>
                  );
                })()}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <span>Độ chính xác lần đọc gần nhất</span>
                    {record.completed && (
                      <CheckCircle2
                        className="w-4 h-4 text-correct shrink-0"
                        aria-label="Đã đạt chuẩn hoàn thành"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-ink-subtle mt-0.5 font-medium">
                    {record.completed
                      ? `Đã đạt chuẩn hoàn thành (≥ ${PASS_SCORE_THRESHOLD}%) · Kỷ lục: ${record.bestScore}%`
                      : `Cần đạt tối thiểu ${PASS_SCORE_THRESHOLD}% để đánh dấu hoàn thành câu này`}
                  </p>
                </div>
              </div>
            </div>

            {/* Inline mini "Nghe lại giọng mình" player */}
            {practice.recordedTake && practice.phase === 'idle' && (
              <div className="pt-3 border-t border-border-hairline space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-ink-subtle">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <Headphones className="w-3.5 h-3.5 text-accent" />
                    <span>Nghe lại giọng mình để đối chiếu</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatDurationSec(practice.recordedTake.durationMs)}
                  </span>
                </div>
                <audio
                  controls
                  playsInline
                  preload="metadata"
                  src={practice.recordedTake.objectUrl}
                  className="w-full h-9 rounded-xl"
                />
              </div>
            )}
          </div>

          {/* Hard Guard Banner: Insufficient Audio */}
          {lastResult.isInsufficientAudio && (
            <div
              role="alert"
              className="rounded-2xl bg-pastel-peach border border-amber-500/35 p-4 flex items-start gap-2.5 text-xs text-pastel-peach-fg leading-relaxed font-medium shadow-xs"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p className="font-bold">Bản ghi âm quá ngắn hoặc chưa trọn câu</p>
                <p className="text-[11px] opacity-90">
                  Vui lòng đọc to và trọn vẹn cả câu mẫu. Điểm Best Score trước đó vẫn được bảo lưu an toàn.
                </p>
              </div>
            </div>
          )}

          {/* Invalid / unrelated speech warning */}
          {!lastResult.isSpeechValid && !lastResult.isInsufficientAudio ? (
            <div
              role="alert"
              className="rounded-2xl bg-pastel-rose border border-incorrect/35 p-4 flex items-start gap-2.5 text-xs text-pastel-rose-fg leading-relaxed font-medium shadow-xs"
            >
              <AlertTriangle className="w-4 h-4 text-incorrect shrink-0 mt-0.5" />
              <p className="flex-1 break-words">
                {lastResult.warningMessage ||
                  'Không phát hiện giọng đọc tiếng Anh khớp với câu mẫu. Hãy đọc gần micro và thử lại.'}
              </p>
            </div>
          ) : (
            <>
              {/* Word-by-word score chips */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-subtle">
                  <span className="font-semibold text-ink">
                    Đánh giá từng từ (chạm từ cần sửa để nghe phát âm mẫu US)
                  </span>
                  <div className="flex items-center gap-2 text-[11px] font-semibold flex-wrap">
                    <span className="inline-flex items-center gap-1 text-pastel-mint-fg">
                      <span className="w-1.5 h-1.5 rounded-full bg-correct" />
                      Chuẩn
                    </span>
                    <span className="text-ink-subtle">·</span>
                    <span className="inline-flex items-center gap-1 text-pastel-peach-fg">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Gần đúng
                    </span>
                    <span className="text-ink-subtle">·</span>
                    <span className="inline-flex items-center gap-1 text-pastel-rose-fg">
                      <span className="w-1.5 h-1.5 rounded-full bg-incorrect" />
                      Sai
                    </span>
                    <span className="text-ink-subtle">·</span>
                    <span className="inline-flex items-center gap-1 text-ink-subtle line-through">
                      <span className="w-1.5 h-1.5 rounded-full bg-ink-subtle" />
                      Bỏ sót
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {lastResult.wordChips.map((chip, idx) => {
                    const chipKey = `chip:${segment.id}:${idx}:${chip.word.toLowerCase()}`;
                    const isLoadingThis =
                      audioPlayback.key === chipKey && audioPlayback.phase === 'loading';
                    const isPlayingThis =
                      audioPlayback.key === chipKey && audioPlayback.phase === 'playing';

                    const st = (chip.status || '').toLowerCase();

                    if (st === 'omitted') {
                      return (
                        <button
                          key={chipKey}
                          type="button"
                          onClick={() => handleChipClick(chip, chipKey)}
                          title={chip.note ? `${chip.note} — Chạm để nghe US` : 'Chạm để nghe phát âm US'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-subtle line-through decoration-ink-subtle/70 bg-surface-inset border border-dashed border-border-hairline hover:bg-surface transition-colors cursor-pointer shadow-[var(--es-shadow-card)]"
                        >
                          <span>{chip.word}</span>
                          {isLoadingThis ? (
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          ) : (
                            <Volume2
                              className={`w-3 h-3 shrink-0 ${isPlayingThis ? 'animate-pulse' : 'opacity-70'}`}
                            />
                          )}
                        </button>
                      );
                    }

                    if (st === 'correct' || st === 'good' || st === 'accurate') {
                      return (
                        <span
                          key={chipKey}
                          className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-bold bg-pastel-mint border border-correct/30 text-pastel-mint-fg shadow-xs"
                          title={chip.note || 'Phát âm chuẩn'}
                        >
                          {chip.word}
                        </span>
                      );
                    }

                    const isClose = st === 'close' || st === 'fair' || st === 'near' || st === 'partial';
                    const toneClasses = isClose
                      ? 'bg-pastel-peach border-amber-500/30 text-pastel-peach-fg hover:bg-amber-500/25'
                      : 'bg-pastel-rose border-incorrect/30 text-pastel-rose-fg hover:bg-rose-500/25';

                    return (
                      <button
                        key={chipKey}
                        type="button"
                        onClick={() => handleChipClick(chip, chipKey)}
                        title={chip.note ? `${chip.note} — Chạm để nghe US` : 'Chạm để nghe phát âm US'}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent shadow-xs ${toneClasses}`}
                      >
                        <span>{chip.word}</span>
                        {isLoadingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        ) : (
                          <Volume2
                            className={`w-3 h-3 shrink-0 ${isPlayingThis ? 'animate-pulse' : 'opacity-80'}`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedChipNote && (
                  <div className="rounded-2xl bg-surface-inset border border-border-hairline px-3.5 py-2.5 text-xs text-ink flex items-center justify-between gap-2 shadow-[var(--es-shadow-card)]">
                    <p className="min-w-0">
                      <span className="font-bold text-ink">{selectedChipNote.word}:</span>{' '}
                      {selectedChipNote.note}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedChipNote(null)}
                      aria-label="Đóng ghi chú từ"
                      className="text-ink-subtle hover:text-ink p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Compact "AI nghe được" transcript line */}
              {lastResult.heardTranscript && (
                <div className="bg-surface-inset border border-border-hairline rounded-2xl px-3.5 py-2.5 text-xs text-ink-muted flex items-start gap-2 shadow-[var(--es-shadow-card)]">
                  <span data-no-lookup="true" className="font-bold text-ink shrink-0 select-none">
                    AI nghe được:
                  </span>
                  <span className="italic whitespace-normal break-words leading-relaxed text-ink select-text">
                    "{lastResult.heardTranscript}"
                  </span>
                </div>
              )}

              {/* 3-Tier Pronunciation Issue Analysis Cards (`wordIssues`) */}
              {lastResult.wordIssues && lastResult.wordIssues.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink">
                      Phân tích lỗi phát âm chi tiết (3 tầng)
                    </span>
                    <span className="text-[11px] text-ink-subtle font-medium">Bẫy Việt–Anh &amp; Khẩu hình</span>
                  </div>
                  <div className="space-y-2">
                    {lastResult.wordIssues.map((issue, issueIdx) => (
                      <div
                        key={issueIdx}
                        className="bg-surface border border-border-hairline rounded-2xl p-3.5 space-y-1.5 shadow-[var(--es-shadow-card)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-ink select-text">{issue.word}</span>
                            {issue.ipa && (
                              <span className="text-xs font-mono text-accent select-none">/{issue.ipa}/</span>
                            )}
                          </div>
                          {issue.heardAs && (
                            <span className="text-[11px] font-mono text-pastel-rose-fg bg-pastel-rose px-2 py-0.5 rounded-lg border border-incorrect/30 font-bold">
                              <span data-no-lookup="true" className="select-none">Nghe thành: </span>
                              <span className="select-text">"{issue.heardAs}"</span>
                            </span>
                          )}
                        </div>
                        {issue.l1Trap && (
                          <div data-no-lookup="true" className="text-xs text-ink-muted leading-relaxed select-none">
                            <span className="font-bold text-pastel-peach-fg">Bẫy Việt–Anh:</span> {issue.l1Trap}
                          </div>
                        )}
                        {issue.articulationTip && (
                          <div data-no-lookup="true" className="text-xs text-ink-muted leading-relaxed select-none">
                            <span className="font-bold text-pastel-lavender-fg">Khẩu hình:</span> {issue.articulationTip}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* Fallback Feedback Panel (5 items) */
                <div data-no-lookup="true" className="rounded-2xl bg-surface border border-border-hairline overflow-hidden shadow-[var(--es-shadow-card)] select-none">
                  {isMobile ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsFeedbackExpanded((prev) => !prev)}
                        aria-expanded={isFeedbackExpanded}
                        className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-left text-xs font-bold text-ink hover:bg-surface-inset transition-colors cursor-pointer"
                      >
                        <span>Nhận xét chi tiết từ AI Coach (5 mục)</span>
                        <ChevronDown
                          className={`w-4 h-4 text-ink-subtle transition-transform duration-150 ${
                            isFeedbackExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isFeedbackExpanded && (
                        <div className="border-t border-border-hairline divide-y divide-border-hairline">
                          {lastResult.feedbackItems.map((item) => {
                            const isPriority = item.key === 'top_priority_fix';
                            return (
                              <div
                                key={item.key}
                                className={`px-4 py-3 space-y-1 ${
                                  isPriority ? 'bg-pastel-lavender/50' : ''
                                }`}
                              >
                                <p
                                  className={`text-[11px] font-bold ${
                                    isPriority ? 'text-pastel-lavender-fg' : 'text-ink-muted'
                                  }`}
                                >
                                  {item.label}
                                </p>
                                <p className="text-xs leading-relaxed text-ink font-medium">
                                  {item.comment}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="px-4 py-3 border-b border-border-hairline flex items-center justify-between">
                        <span className="text-xs font-bold text-ink">
                          Bảng nhận xét phát âm (5 mục)
                        </span>
                        <span className="text-[11px] text-ink-subtle font-medium">Chuẩn giọng Mỹ (US)</span>
                      </div>
                      <div className="divide-y divide-border-hairline">
                        {lastResult.feedbackItems.map((item) => {
                          const isPriority = item.key === 'top_priority_fix';
                          return (
                            <div
                              key={item.key}
                              className={`px-4 py-3 grid grid-cols-12 gap-3 items-start ${
                                isPriority ? 'bg-pastel-lavender/50' : ''
                              }`}
                            >
                              <p
                                className={`col-span-4 text-xs font-bold leading-snug ${
                                  isPriority ? 'text-pastel-lavender-fg' : 'text-ink-muted'
                                }`}
                              >
                                {item.label}
                              </p>
                              <p className="col-span-8 text-xs leading-relaxed text-ink font-medium">
                                {item.comment}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Speaking Coach Drawer */}
      <SpeakingCoachDrawer
        isOpen={isCoachOpen}
        onClose={() => setIsCoachOpen(false)}
        targetText={segment.text}
        score={record?.bestScore}
        evaluation={record?.lastResult ?? null}
      />
    </section>
  );
}
