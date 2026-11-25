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
  Volume2,
} from 'lucide-react';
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
  onPlaySegmentModel: (text: string, speed?: number) => void;
  onSaveHintToVocab: (hint: WritingHintItem, contextSentence: string) => void | Promise<void>;
  onAskTutor: (question: string) => Promise<void>;
}

const STEP_LABELS = ['1. Mở đầu', '2. Triển khai', '3. Kết luận'];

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

  // Auto close tutor drawer when lesson or segment changes
  useEffect(() => {
    setIsTutorOpen(false);
  }, [lesson.id, segIdx]);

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

  return (
    <div className="max-w-[1120px] mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {/* Header & 3-Step Stepper */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#161A23] border border-[#262C3A] text-[#CBD5E1] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kho bài</span>
            </button>
            <span className="px-2 py-0.5 rounded-md bg-[#161A23] border border-[#262C3A] font-mono font-semibold text-[#A5B4FC]">
              {lesson.level}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#F59E0B]/15 text-[#FBBF24] font-mono">
              Đoạn {segIdx + 1}/3
            </span>
          </div>

          <span className="font-mono text-[11px] text-[#64748B]">
            {isDraftSaved ? '✓ Đã lưu nháp' : 'Đang lưu...'}
          </span>
        </div>

        <h1 className="font-editorial text-2xl sm:text-3xl text-white leading-snug">
          {lesson.title}
        </h1>

        <div className="grid grid-cols-3 gap-2">
          {STEP_LABELS.map((label, idx) => {
            const isCurrent = idx === segIdx;
            const isDone = Boolean(lesson.segments[idx]?.lastEvaluation);
            return (
              <div
                key={label}
                className={`px-2.5 py-1.5 rounded-xl border text-center font-mono text-[11px] font-semibold ${
                  isCurrent
                    ? 'bg-[#6366F1] border-[#6366F1] text-white'
                    : isDone
                      ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]'
                      : 'bg-[#161A23] border-[#262C3A] text-[#64748B]'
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
        <div className="lg:col-span-5 space-y-3">
          <section data-no-lookup="true" className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 space-y-2 select-none">
            <div className="font-mono text-[11px] font-semibold text-[#A5B4FC] uppercase tracking-wider">
              Đoạn {segIdx + 1} / 3 · Tiếng Việt
            </div>
            <p className="text-[15px] sm:text-base leading-relaxed text-[#F1F5F9]">
              {segment.vietnamese}
            </p>
          </section>

          {/* Collapsible Vocabulary Hints (Default Collapsed) */}
          <section className="rounded-2xl bg-[#161A23] border border-[#262C3A] overflow-hidden">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsHintsOpen((prev) => !prev)}
                className="flex-1 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#E2E8F0] cursor-pointer"
              >
                <span>
                  Gợi ý từ vựng {showAllHints ? `(${lesson.hints.length})` : `đoạn này (${visibleHints.length})`}
                </span>
                {isHintsOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
                )}
              </button>

              {isHintsOpen && (
                <button
                  type="button"
                  onClick={() => setShowAllHints((prev) => !prev)}
                  className="px-2 py-1 rounded-lg bg-[#0F1219] border border-[#262C3A] text-[11px] text-[#A5B4FC] hover:text-white whitespace-nowrap cursor-pointer"
                >
                  {showAllHints ? 'Chỉ đoạn này' : 'Cả 15 từ'}
                </button>
              )}
            </div>

            {isHintsOpen && (
              <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 border-t border-[#262C3A]/70">
                {visibleHints.map((hint) => {
                  const isSaved = Boolean(savedHintIds[hint.id]);
                  return (
                    <div
                      key={hint.id}
                      className="rounded-xl bg-[#0F1219] border border-[#262C3A] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#94A3B8] truncate">{hint.vi}</p>
                        <p className="text-xs font-semibold text-[#E2E8F0] truncate">{hint.en}</p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPlayHintAudio(hint.en)}
                          aria-label={`Nghe phát âm Mỹ ${hint.en}`}
                          className="w-7 h-7 rounded-lg bg-[#161A23] hover:bg-[#262C3A] text-[#A5B4FC] flex items-center justify-center cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveHint(hint)}
                          aria-label={`Lưu ${hint.en} vào kho từ vựng`}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                            isSaved
                              ? 'bg-[#10B981]/20 text-[#34D399]'
                              : 'bg-[#161A23] hover:bg-[#262C3A] text-[#CBD5E1]'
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
        <div className="lg:col-span-7 space-y-3.5">
          <section className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="writing-draft-textarea" className="font-semibold text-[#F1F5F9]">
                Bản dịch tiếng Anh của bạn
              </label>
              <span className="font-mono text-[#94A3B8] tabular-nums">{wordCount} từ</span>
            </div>

            <textarea
              id="writing-draft-textarea"
              rows={5}
              value={segment.userDraft}
              onChange={(e) => onUpdateDraft(segIdx, e.target.value)}
              disabled={isEvaluating}
              placeholder="Gõ bản dịch tiếng Anh cho đoạn văn bên cạnh..."
              className="w-full rounded-xl bg-[#0F1219] border border-[#262C3A] focus:border-[#6366F1] focus:outline-none p-3.5 text-[15px] leading-relaxed text-[#F1F5F9] placeholder:text-[#64748B] resize-y"
            />

            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={!segment.userDraft || isEvaluating}
                onClick={() => onUpdateDraft(segIdx, '')}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0F1219] border border-[#262C3A] text-xs font-semibold text-[#94A3B8] hover:text-white disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Xóa nháp</span>
              </button>

              <button
                type="button"
                disabled={!segment.userDraft.trim() || isEvaluating}
                onClick={() => void onEvaluateSegment()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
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
              className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#10B981]/15 text-[#34D399] font-mono text-xs font-semibold">
                  {evaluation.score}% Điểm AI · {evaluation.verdict}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#1E2330] text-[#CBD5E1] font-mono text-[11px]">
                  Đã lưu {segment.mistakeLog.length} lỗi vào Tổng kết
                </span>
              </div>

              {/* Tense Analysis Box */}
              {evaluation.tenseAnalysis && (
                <div className="rounded-xl bg-[#0F1219] border border-[#262C3A] px-3.5 py-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#A5B4FC] uppercase tracking-wider">
                    Phân tích thì &amp; mạch văn
                  </div>
                  <p className="text-xs sm:text-[13px] leading-relaxed text-[#CBD5E1]">
                    {evaluation.tenseAnalysis}
                  </p>
                </div>
              )}

              {/* Inline Diff & Mistakes */}
              <div className="rounded-xl bg-[#0F1219] border border-[#262C3A] p-3.5 space-y-2.5">
                <p className="text-[11px] font-semibold text-[#94A3B8] uppercase">
                  Đối chiếu sửa lỗi trực tiếp
                </p>
                <p className="text-sm leading-relaxed text-[#E2E8F0]">
                  {evaluation.diffParts.map((part, idx) => {
                    if (part.type === 'removed') {
                      return (
                        <del
                          key={idx}
                          className="bg-[#F43F5E]/15 text-[#FDA4AF] px-1 rounded mx-0.5"
                        >
                          {part.text}
                        </del>
                      );
                    }
                    if (part.type === 'added') {
                      return (
                        <ins
                          key={idx}
                          className="no-underline bg-[#10B981]/15 text-[#34D399] font-medium px-1 rounded mx-0.5"
                        >
                          {part.text}
                        </ins>
                      );
                    }
                    return <span key={idx}>{part.text}</span>;
                  })}
                </p>

                {evaluation.mistakes.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#262C3A]/70">
                    <p className="text-[11px] font-semibold text-[#94A3B8] uppercase">Chi tiết lỗi &amp; sửa chữa</p>
                    <div className="space-y-2">
                      {evaluation.mistakes.map((m) => {
                        const hasThreeTier = Boolean(m.grammarRule || m.l1Trap || m.pattern);
                        return (
                          <div
                            key={m.id}
                            className="bg-[#141821] border border-[#262C3A] rounded-xl p-3 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[#FDA4AF] line-through">{m.wrong}</span>
                              <span className="text-[#64748B]">→</span>
                              <span className="font-mono text-[#34D399] font-semibold">{m.fix}</span>
                              <span className="ml-auto px-2 py-0.5 rounded bg-[#1E2330] text-[#94A3B8] text-[10px] font-mono">
                                {m.categoryLabel || m.category}
                              </span>
                            </div>

                            {hasThreeTier ? (
                              <div className="space-y-1 pt-1 text-[11.5px] leading-relaxed">
                                {m.grammarRule && (
                                  <div className="text-[#CBD5E1]">
                                    <span className="font-mono text-[#A5B4FC] mr-1.5">Ngữ pháp:</span>
                                    {m.grammarRule}
                                  </div>
                                )}
                                {m.l1Trap && (
                                  <div className="text-[#CBD5E1]">
                                    <span className="font-mono text-[#F43F5E] mr-1.5">Bẫy Việt–Anh:</span>
                                    {m.l1Trap}
                                  </div>
                                )}
                                {m.pattern && (
                                  <div className="text-[#CBD5E1]">
                                    <span className="font-mono text-[#34D399] mr-1.5">Mẫu câu:</span>
                                    <span className="font-mono bg-[#0F1219] px-1 py-0.5 rounded text-[11px]">{m.pattern}</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-[#94A3B8] text-[11.5px] leading-relaxed">{m.note}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Natural Model Box */}
              <div className="rounded-xl bg-[#0F1219] border border-[#262C3A] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#A5B4FC] uppercase">
                    Bản tự nhiên chuẩn
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlaySegmentModel(evaluation.naturalVersion, 1)}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#161A23] hover:bg-[#262C3A] border border-[#262C3A] text-xs font-medium text-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#A5B4FC]" />
                    <span>Nghe mẫu (US)</span>
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-[#F1F5F9]">
                  {evaluation.naturalVersion}
                </p>
              </div>

              {/* Bottom Navigation Actions */}
              <div className="flex items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void onRetrySegment()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0F1219] hover:bg-[#1E2330] border border-[#262C3A] text-xs font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử lại đoạn này</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTutorOpen(true)}
                    title="Hỏi AI Tutor về đoạn này"
                    className="w-11 h-[42px] rounded-xl bg-[#161A23] hover:bg-[#1E2330] border border-[#6366F1]/60 text-[#A5B4FC] inline-flex items-center justify-center relative cursor-pointer shadow-sm transition-colors"
                  >
                    <Bot className="w-4 h-4" />
                    {(segment.tutorMessages?.length ?? 0) > 0 && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#6366F1] ring-2 ring-[#161A23]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onGoToNextSegment()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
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