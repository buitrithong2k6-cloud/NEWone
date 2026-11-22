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
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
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
      text: 'text-[#34D399]',
      badgeBg: 'bg-[#10B981]/12',
      badgeBorder: 'border-[#10B981]/35',
    };
  }
  if (score >= 50) {
    return {
      text: 'text-[#FBBF24]',
      badgeBg: 'bg-[#F59E0B]/12',
      badgeBorder: 'border-[#F59E0B]/35',
    };
  }
  return {
    text: 'text-[#FCA5A5]',
    badgeBg: 'bg-[#F43F5E]/12',
    badgeBorder: 'border-[#F43F5E]/35',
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

  useEffect(() => subscribeAudioPlayback(setAudioPlayback), []);

  // Collapse mobile accordion & clear chip note when switching sentences or receiving a fresh evaluation
  useEffect(() => {
    setSelectedChipNote(null);
    setIsFeedbackExpanded(false);
  }, [segment.id, record?.updatedAt]);

  const handleChipClick = (chip: WordScoreChip, chipKey: string) => {
    if (chip.status === 'good') return;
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
      className="bg-[#181B22] border border-[#262A34] rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-2 h-2 rounded-full bg-[#6366F1] shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-white truncate">Speaking Studio</h2>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            · Câu #{segmentIndex + 1}
          </span>
        </div>

        {record && (record.bestScore > 0 || record.lastResult.isSpeechValid) && (
          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold ${
                record.completed
                  ? 'bg-[#10B981]/12 border-[#10B981]/35 text-[#34D399]'
                  : 'bg-[#12151B] border-[#262A34] text-[#CBD5E1]'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Best: {record.bestScore}%</span>
            </span>
          </div>
        )}
      </div>

      {/* Local recorder error (mic permission, silent, <1s) */}
      {practice.localError && (
        <div
          role="alert"
          className="rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#FDE68A] leading-relaxed"
        >
          <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
          <p className="flex-1 break-words">{practice.localError}</p>
        </div>
      )}

      {/* ==================== STATE 1: IDLE ==================== */}
      {practice.phase === 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#12151B] border border-[#262A34] p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void practice.startRecording()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF]"
            >
              <Mic className="w-4 h-4" />
              <span>{hasSavedResult ? 'Thu âm lại' : 'Thu âm'}</span>
            </button>

            <div className="min-w-0">
              <p className="text-xs font-medium text-[#E2E8F0]">
                {hasSavedResult
                  ? 'Đọc lại để nâng cao điểm Best Score'
                  : 'Nhấn Thu âm và đọc to câu mẫu tiếng Anh'}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">
                Tối đa 30 giây · Bấm Dừng &amp; Chấm ngay hoặc Nghe thử trước khi gửi AI
              </p>
            </div>
          </div>

          {practice.recordedTake && (
            <button
              type="button"
              onClick={() => void practice.submitEvaluation()}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#181B22] hover:bg-[#222733] border border-[#262A34] text-xs font-medium text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chấm lại bản vừa thu
            </button>
          )}
        </div>
      )}

      {/* ==================== STATE 2: RECORDING ==================== */}
      {practice.phase === 'recording' && (
        <div className="rounded-xl bg-[#12151B] border border-[#F43F5E]/40 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#F43F5E] animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-[#FDA4AF]">Đang thu âm giọng nói...</span>
              <span className="font-mono text-sm font-bold text-white tabular-nums px-2 py-0.5 rounded-md bg-[#181B22] border border-[#262A34]">
                {formatCountdown(practice.remainingSeconds)}
              </span>
            </div>

            {/* Live reactive waveform bars */}
            <div
              className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#181B22] border border-[#262A34]"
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
                    className="w-1 rounded-full bg-[#F43F5E] transition-all duration-75"
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Primary 1-tap seamless stop & score */}
            <button
              type="button"
              onClick={() => void practice.stopAndEvaluate()}
              className="min-h-[44px] flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF]"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Dừng &amp; Chấm ngay</span>
            </button>

            {/* Secondary: stop & listen before calling Gemini */}
            <button
              type="button"
              onClick={() => void practice.stopForReview()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#181B22] hover:bg-[#232834] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] hover:text-white transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5 shrink-0" />
              <span>Nghe thử</span>
            </button>

            {/* Secondary: cancel & release hardware */}
            <button
              type="button"
              onClick={practice.cancelRecording}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#181B22] hover:bg-[#232834] border border-[#262A34] text-xs font-semibold text-[#94A3B8] hover:text-white transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Hủy</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== STATE 3: REVIEW (OPTIONAL PRE-LISTEN / ERROR RECOVERY) ==================== */}
      {practice.phase === 'review' && practice.recordedTake && (
        <div className="rounded-xl bg-[#12151B] border border-[#6366F1]/40 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#E2E8F0]">
              Nghe lại giọng mình trước khi chấm AI
            </span>
            <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
              Thời lượng: {formatDurationSec(practice.recordedTake.durationMs)}
            </span>
          </div>

          <audio
            controls
            playsInline
            preload="metadata"
            src={practice.recordedTake.objectUrl}
            className="w-full h-10 rounded-lg"
          />

          {/* Transparent API error banner (keeps recorded audio safe in RAM!) */}
          {practice.evalError && (
            <div
              role="alert"
              className="rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/35 p-3 space-y-2.5"
            >
              <div className="flex items-start gap-2 text-xs text-[#FECDD3] leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
                <p className="flex-1 break-words">{practice.evalError.message}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void practice.submitEvaluation()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử lại</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#181B22] hover:bg-[#232834] border border-[#262A34] text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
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
              onClick={() => void practice.submitEvaluation()}
              className="min-h-[44px] flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Chấm điểm AI</span>
            </button>

            <button
              type="button"
              onClick={() => void practice.startRecording()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#181B22] hover:bg-[#232834] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] hover:text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thu lại</span>
            </button>

            <button
              type="button"
              onClick={practice.discardTake}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-transparent hover:bg-[#181B22] text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] transition-colors cursor-pointer"
            >
              Bỏ qua
            </button>
          </div>
        </div>
      )}

      {/* ==================== STATE 4: EVALUATING ==================== */}
      {practice.phase === 'evaluating' && (
        <div className="rounded-xl bg-[#12151B] border border-[#6366F1]/40 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 text-[#7C83FF] animate-spin" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">
                AI đang nghe và chấm phát âm...
              </p>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Phân tích từng từ, âm cuối, trọng âm và ngữ điệu giọng Mỹ
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EVALUATION RESULT PANEL ==================== */}
      {showResultSection && record && lastResult && (
        <div className="space-y-3.5 pt-1">
          {/* Score summary header + inline RAM replay bar */}
          <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                {(() => {
                  const colors = getScoreColorClasses(lastResult.accuracyPercent);
                  return (
                    <div
                      className={`px-3 py-1.5 rounded-xl border font-mono text-base font-bold tabular-nums ${colors.badgeBg} ${colors.badgeBorder} ${colors.text}`}
                    >
                      {lastResult.accuracyPercent}%
                    </div>
                  );
                })()}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <span>Độ chính xác lần đọc gần nhất</span>
                    {record.completed && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#34D399] shrink-0"
                        aria-label="Đã đạt chuẩn hoàn thành"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    {record.completed
                      ? `Đã đạt chuẩn hoàn thành (≥ ${PASS_SCORE_THRESHOLD}%) · Kỷ lục: ${record.bestScore}%`
                      : `Cần đạt tối thiểu ${PASS_SCORE_THRESHOLD}% để đánh dấu hoàn thành câu này`}
                  </p>
                </div>
              </div>
            </div>

            {/* Inline mini "Nghe lại giọng mình" player (RAM-only for current session) */}
            {practice.recordedTake && practice.phase === 'idle' && (
              <div className="pt-2.5 border-t border-[#262A34]/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#CBD5E1]">
                    <Headphones className="w-3.5 h-3.5 text-[#7C83FF]" />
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
                  className="w-full h-9 rounded-lg"
                />
              </div>
            )}
          </div>

          {/* Invalid / unrelated speech warning */}
          {!lastResult.isSpeechValid ? (
            <div
              role="alert"
              className="rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/35 p-3.5 flex items-start gap-2.5 text-xs text-[#FECDD3] leading-relaxed"
            >
              <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
              <p className="flex-1 break-words">
                {lastResult.warningMessage ||
                  'Không phát hiện giọng đọc tiếng Anh khớp với câu mẫu. Hãy đọc gần micro và thử lại.'}
              </p>
            </div>
          ) : (
            <>
              {/* Word-by-word score chips */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                  <span className="font-medium text-[#CBD5E1]">
                    Đánh giá từng từ (chạm từ màu Hổ phách / Đỏ để nghe phát âm mẫu US)
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                      Chuẩn
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                      Gần đúng
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#F43F5E]" />
                      Cần sửa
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
                    const isInteractive = chip.status !== 'good';

                    if (!isInteractive) {
                      return (
                        <span
                          key={chipKey}
                          className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#10B981]/12 border border-[#10B981]/30 text-[#34D399]"
                        >
                          {chip.word}
                        </span>
                      );
                    }

                    const toneClasses =
                      chip.status === 'fair'
                        ? 'bg-[#F59E0B]/12 border-[#F59E0B]/35 text-[#FBBF24] hover:bg-[#F59E0B]/20'
                        : 'bg-[#F43F5E]/12 border-[#F43F5E]/35 text-[#FCA5A5] hover:bg-[#F43F5E]/20';

                    return (
                      <button
                        key={chipKey}
                        type="button"
                        onClick={() => handleChipClick(chip, chipKey)}
                        title={chip.note ? `${chip.note} — Chạm để nghe US` : 'Chạm để nghe phát âm US'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF] ${toneClasses}`}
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

                {/* Touch-friendly selected word note callout */}
                {selectedChipNote && (
                  <div className="rounded-lg bg-[#12151B] border border-[#262A34] px-3 py-2 text-xs text-[#CBD5E1] flex items-center justify-between gap-2">
                    <p className="min-w-0">
                      <span className="font-semibold text-white">{selectedChipNote.word}:</span>{' '}
                      {selectedChipNote.note}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedChipNote(null)}
                      aria-label="Đóng ghi chú từ"
                      className="text-[#64748B] hover:text-[#CBD5E1] p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* 5-Item Feedback Panel: Compact list on Desktop/iPad, Accordion on Mobile */}
              <div className="rounded-xl bg-[#12151B] border border-[#262A34] overflow-hidden">
                {isMobile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsFeedbackExpanded((prev) => !prev)}
                      aria-expanded={isFeedbackExpanded}
                      className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#E2E8F0] hover:bg-[#181B22] transition-colors cursor-pointer"
                    >
                      <span>Nhận xét chi tiết từ AI Coach (5 mục)</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#94A3B8] transition-transform duration-150 ${
                          isFeedbackExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isFeedbackExpanded && (
                      <div className="border-t border-[#262A34] divide-y divide-[#262A34]/70">
                        {lastResult.feedbackItems.map((item) => {
                          const isPriority = item.key === 'top_priority_fix';
                          return (
                            <div
                              key={item.key}
                              className={`px-3.5 py-3 space-y-1 ${
                                isPriority ? 'bg-[#6366F1]/8' : ''
                              }`}
                            >
                              <p
                                className={`text-[11px] font-semibold ${
                                  isPriority ? 'text-[#A5B4FC]' : 'text-[#94A3B8]'
                                }`}
                              >
                                {item.label}
                              </p>
                              <p className="text-xs leading-relaxed text-[#E2E8F0]">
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
                    <div className="px-3.5 py-2.5 border-b border-[#262A34] flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#E2E8F0]">
                        Bảng nhận xét phát âm (5 mục)
                      </span>
                      <span className="text-[11px] text-[#64748B]">Chuẩn giọng Mỹ (US)</span>
                    </div>
                    <div className="divide-y divide-[#262A34]/70">
                      {lastResult.feedbackItems.map((item) => {
                        const isPriority = item.key === 'top_priority_fix';
                        return (
                          <div
                            key={item.key}
                            className={`px-3.5 py-2.5 grid grid-cols-12 gap-3 items-start ${
                              isPriority ? 'bg-[#6366F1]/8' : ''
                            }`}
                          >
                            <p
                              className={`col-span-4 text-xs font-semibold leading-snug ${
                                isPriority ? 'text-[#A5B4FC]' : 'text-[#94A3B8]'
                              }`}
                            >
                              {item.label}
                            </p>
                            <p className="col-span-8 text-xs leading-relaxed text-[#E2E8F0]">
                              {item.comment}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
