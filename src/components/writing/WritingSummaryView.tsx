import { useMemo, useState } from 'react';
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
  onPlayFullEssay: (speed?: number) => Promise<void>;
  onStopAudio: () => void;
  onPlayHintAudio: (term: string) => void;
  onSaveHintToVocab: (hint: WritingHintItem, contextSentence: string) => void | Promise<void>;
  onIncrementReadAloud: () => Promise<void>;
  onRestartLesson: (lessonId?: string) => Promise<void>;
}

type MistakeFilter = 'all' | WritingMistakeCategory;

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
  const [speed, setSpeed] = useState<0.8 | 1>(1);
  const [savedHintIds, setSavedHintIds] = useState<Record<string, boolean>>({});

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
    <section className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#F1F5F9]">
          Lỗi cần nhớ <span className="font-mono text-[#94A3B8]">({allMistakes.length})</span>
        </h2>

        <div className="flex flex-wrap items-center gap-1">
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
              className={`min-h-[28px] px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                mistakeFilter === chip.id
                  ? 'bg-[#262C3A] text-white'
                  : 'bg-[#0F1219] text-[#94A3B8] hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {filteredMistakes.length === 0 ? (
        <div className="rounded-xl bg-[#0F1219] border border-[#262C3A] p-6 text-center text-xs text-[#94A3B8]">
          Không có lỗi nào trong mục này. Bài dịch rất tốt!
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredMistakes.map((m) => (
            <div
              key={m.id}
              className="rounded-xl bg-[#0F1219] border border-[#262C3A] p-3 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded bg-[#1E2330] text-[#CBD5E1] font-mono text-[10px] font-semibold">
                  Đoạn {m.segmentIndex + 1}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#1E2330] text-[#CBD5E1] font-mono text-[10px]">
                  {m.categoryLabel}
                </span>
              </div>

              <p className="text-xs leading-relaxed">
                <span className="font-mono text-[#FDA4AF] line-through">{m.wrong}</span>
                {' → '}
                <span className="font-mono text-[#34D399] font-semibold">{m.fix}</span>
              </p>

              <p className="text-xs text-[#94A3B8] leading-snug">{m.note}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const modelSection = (
    <section className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 space-y-3.5">
      {/* Sticky Audio & Read-Aloud Control Strip */}
      <div className="rounded-xl bg-[#0F1219] border border-[#262C3A] p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlayEssay}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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

          <div className="flex items-center rounded-lg bg-[#161A23] border border-[#262C3A] p-0.5 font-mono text-[11px]">
            {([0.8, 1] as const).map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setSpeed(rate)}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  speed === rate ? 'bg-[#262C3A] text-white font-semibold' : 'text-[#94A3B8]'
                }`}
              >
                {rate === 1 ? '1.0x' : '0.8x'}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onIncrementReadAloud()}
          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#161A23] hover:bg-[#1E2330] border border-[#262C3A] font-mono text-[11px] text-[#34D399] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <span>Đọc to: {Math.min(lesson.readAloudCount, 3)}/3</span>
          <span className="px-1.5 py-0.5 rounded bg-[#10B981]/15 font-semibold">+1</span>
        </button>
      </div>

      {/* Full Model Answer Paragraphs */}
      <div className="space-y-3">
        {lesson.segments.map((seg, idx) => {
          const modelText = seg.lastEvaluation?.naturalVersion || seg.userDraft;
          const segHints = lesson.hints.filter((h) => h.segmentIndex === idx);
          const isCurrentAudio = playingSegmentIndex === idx;

          return (
            <div
              key={seg.index}
              className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                isCurrentAudio
                  ? 'bg-[#6366F1]/10 border-[#6366F1]/60'
                  : 'bg-[#0F1219] border-[#262C3A]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-[#A5B4FC] uppercase">
                  Đoạn {idx + 1} · {seg.label}
                </span>
                {seg.lastEvaluation && (
                  <span className="font-mono text-[11px] text-[#34D399]">
                    {seg.lastEvaluation.score}%
                  </span>
                )}
              </div>

              <p className="text-sm leading-relaxed text-[#F1F5F9]">{modelText}</p>

              {segHints.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {segHints.map((hint) => {
                    const saved = Boolean(savedHintIds[hint.id]);
                    return (
                      <div
                        key={hint.id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#161A23] border border-[#262C3A] text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayHintAudio(hint.en)}
                          className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-white cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3 text-[#A5B4FC]" />
                          <span>{hint.en}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveHint(hint)}
                          aria-label={`Lưu ${hint.en}`}
                          className={`ml-0.5 p-0.5 rounded cursor-pointer ${
                            saved ? 'text-[#34D399]' : 'text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {saved ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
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
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0F1219] hover:bg-[#1E2330] border border-[#262C3A] text-xs font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Luyện lại bài này</span>
        </button>

        <button
          type="button"
          onClick={onBackToLibrary}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Tạo bài viết mới</span>
        </button>
      </div>
    </section>
  );

  return (
    <div className="max-w-[1120px] mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {/* Minimalist Flat Dark Hero Banner */}
      <header className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#0F1219] border border-[#262C3A] text-[#CBD5E1] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kho bài</span>
            </button>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/15 text-[#34D399] font-mono text-[11px] font-semibold">
              <CheckCircle2 className="w-3 h-3" />
              <span>HOÀN THÀNH 3/3</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#0F1219] border border-[#262C3A] font-mono text-[11px] font-semibold text-[#CBD5E1]">
              {lesson.level}
            </span>
          </div>

          <h1 className="font-editorial text-2xl sm:text-3xl text-white leading-snug">
            {lesson.title}
          </h1>

          <div className="flex flex-wrap items-center gap-1.5">
            {lesson.segments.map((seg, idx) => (
              <span
                key={seg.index}
                className="px-2 py-0.5 rounded-md bg-[#0F1219] border border-[#262C3A] font-mono text-[11px] text-[#94A3B8]"
              >
                Đoạn {idx + 1}:{' '}
                <strong className="text-[#F1F5F9]">{seg.lastEvaluation?.score ?? 0}%</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="px-4 py-3 rounded-2xl bg-[#0F1219] border border-[#262C3A] text-center shrink-0">
          <div className="font-mono text-3xl font-bold text-[#10B981] tabular-nums">
            {lesson.overallScore ?? 0}%
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">Điểm trung bình</div>
        </div>
      </header>

      {/* Mobile Sub-tabs to prevent long vertical scrolling */}
      <div className="md:hidden grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#161A23] border border-[#262C3A]">
        <button
          type="button"
          onClick={() => setMobileTab('model')}
          className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
            mobileTab === 'model' ? 'bg-[#6366F1] text-white' : 'text-[#94A3B8]'
          }`}
        >
          Đáp án &amp; Đọc to
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('mistakes')}
          className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
            mobileTab === 'mistakes' ? 'bg-[#6366F1] text-white' : 'text-[#94A3B8]'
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