import { Check, MessageSquareText, Mic, RotateCcw, Square, X } from 'lucide-react';
import { PronunciationFeedback, Segment } from '../types/lesson';

interface SpeakingStudioProps {
  segment: Segment;
  segmentIndex: number;
  feedback?: PronunciationFeedback;
  isRecording: boolean;
  recordingSeconds: number;
  onToggleRecord: () => void;
  onRequestCoachFeedback: () => void;
}

const METER_BARS = [32, 60, 88, 52, 74, 40, 66, 82, 46, 30];

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SpeakingStudio({
  segment,
  segmentIndex,
  feedback,
  isRecording,
  recordingSeconds,
  onToggleRecord,
  onRequestCoachFeedback,
}: SpeakingStudioProps) {
  return (
    <section
      aria-label="Khung thu âm và chấm phát âm"
      className="bg-[#181B22] border border-[#262A34] rounded-2xl p-5 lg:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-white">Speaking Studio</h2>
          <span aria-hidden="true" className="text-[#475569]">
            ·
          </span>
          <span className="text-xs text-[#94A3B8] font-mono tabular-nums">
            {feedback ? `Lần thử ${feedback.attempts}` : `Câu #${segmentIndex + 1}`}
          </span>
        </div>

        {feedback && (
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              feedback.accuracy >= 85 ? 'text-[#10B981]' : 'text-[#F43F5E]'
            }`}
          >
            Độ chính xác {feedback.accuracy}%
          </span>
        )}
      </div>

      {/* Tap to Record control bar */}
      <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onToggleRecord}
            aria-label={isRecording ? 'Dừng thu âm' : 'Bắt đầu thu âm'}
            className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
              isRecording
                ? 'bg-[#F43F5E] text-white ring-4 ring-[#F43F5E]/25'
                : 'bg-[#6366F1] hover:bg-[#5457E5] text-white ring-4 ring-[#6366F1]/20'
            }`}
          >
            {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-6 h-6" />}
          </button>

          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-white truncate">
              {isRecording
                ? `Đang thu âm · ${formatSeconds(recordingSeconds)} / 00:30`
                : 'Chạm để thu âm'}
            </p>
            <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
              {isRecording
                ? 'Nhấn lại nút đỏ để dừng và gửi chấm phát âm'
                : 'Đang sẵn sàng · Luyện đọc Shadowing theo câu trên'}
            </p>
          </div>
        </div>

        {/* Acoustic level meter */}
        <div className="hidden sm:flex items-center gap-1 h-9 shrink-0" aria-hidden="true">
          {METER_BARS.map((height, idx) => {
            const activeHeight = isRecording
              ? Math.max(25, ((height + recordingSeconds * 19 + idx * 17) % 85) + 15)
              : Math.round(height * 0.35);

            return (
              <span
                key={idx}
                className={`w-1 rounded-full transition-all duration-200 ${
                  isRecording ? 'bg-[#F43F5E]' : 'bg-[#262A34]'
                }`}
                style={{ height: `${activeHeight}%` }}
              />
            );
          })}
        </div>
      </div>

      {/* Word-by-word pronunciation chips */}
      {feedback ? (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#94A3B8]">
              Kết quả phân tích phát âm từng từ
            </p>
            <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 flex flex-wrap gap-2">
              {feedback.wordScores.map((item, idx) => {
                const isCorrect = item.status === 'correct';
                return (
                  <span
                    key={`${segment.id}-${item.word}-${idx}`}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      isCorrect
                        ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#10B981]'
                        : 'bg-[#F43F5E]/12 border-[#F43F5E]/35 text-[#F43F5E]'
                    }`}
                  >
                    <span>{item.word}</span>
                    {isCorrect ? (
                      <Check className="w-3.5 h-3.5" aria-label="Đúng" />
                    ) : item.score !== undefined ? (
                      <span className="font-mono tabular-nums font-semibold">{item.score}%</span>
                    ) : (
                      <X className="w-3.5 h-3.5" aria-label="Cần sửa" />
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 text-[#818CF8] flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                <MessageSquareText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Nhận xét phát âm</p>
                <p className="text-xs text-[#CBD5E1] leading-relaxed mt-1">
                  {feedback.summary}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRequestCoachFeedback}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
              >
                Nhờ AI nhận xét
              </button>
              <button
                type="button"
                onClick={onToggleRecord}
                aria-label="Thu âm lại"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#181B22] hover:bg-[#262A34] border border-[#262A34] text-[#CBD5E1] hover:text-white text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-5 text-center">
          <p className="text-sm font-medium text-[#CBD5E1]">
            Chưa có bản thu âm cho câu #{segmentIndex + 1}
          </p>
          <p className="text-xs text-[#94A3B8] mt-1">
            Nghe giọng mẫu ở khung trên rồi nhấn nút micro để bắt đầu luyện Shadowing.
          </p>
        </div>
      )}
    </section>
  );
}
