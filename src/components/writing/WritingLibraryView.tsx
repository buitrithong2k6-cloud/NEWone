import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  KeyRound,
  Loader2,
  PenLine,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { WritingCefrLevel, WritingLesson } from '../../types/writing';

interface WritingLibraryViewProps {
  lessons: WritingLesson[];
  isGenerating: boolean;
  onGenerate: (topic: string, level: WritingCefrLevel) => Promise<void>;
  onSelectLesson: (lessonId: string) => void;
  onDeleteLesson: (lessonId: string) => Promise<void>;
  onOpenApiKeyModal: () => void;
}

const QUICK_TOPICS = [
  'Đời sống hằng ngày',
  'Thói quen & Kỷ luật',
  'Y khoa / Giao tiếp bệnh viện',
  'Công việc & Học tập',
];

const CEFR_LEVELS: Array<{ value: WritingCefrLevel; label: string }> = [
  { value: 'A2', label: 'A2 · Cơ bản' },
  { value: 'B1', label: 'B1 · Trung cấp' },
  { value: 'B2', label: 'B2 · Trên trung cấp' },
  { value: 'C1', label: 'C1 · Cao cấp' },
];

type LibraryFilter = 'all' | 'in_progress' | 'completed';

export function WritingLibraryView({
  lessons,
  isGenerating,
  onGenerate,
  onSelectLesson,
  onDeleteLesson,
  onOpenApiKeyModal,
}: WritingLibraryViewProps) {
  const [topic, setTopic] = useState<string>('');
  const [level, setLevel] = useState<WritingCefrLevel>('B1');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const inProgressCount = lessons.filter((l) => l.status === 'in_progress').length;
  const completedCount = lessons.filter((l) => l.status === 'completed').length;

  const filteredLessons = lessons.filter((l) => {
    if (filter === 'all') return true;
    return l.status === filter;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || isGenerating) return;
    await onGenerate(topic.trim(), level);
  };

  const handleDeleteClick = async (e: React.MouseEvent, lessonId: string) => {
    e.stopPropagation();
    if (confirmDeleteId === lessonId) {
      setConfirmDeleteId(null);
      await onDeleteLesson(lessonId);
    } else {
      setConfirmDeleteId(lessonId);
      window.setTimeout(() => {
        setConfirmDeleteId((prev) => (prev === lessonId ? null : prev));
      }, 3000);
    }
  };

  return (
    <div data-no-lookup="true" className="max-w-[820px] mx-auto px-3 sm:px-5 py-5 sm:py-7 space-y-7 select-none">
      {/* Editorial Hero Header */}
      <header className="text-center space-y-2.5">
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-pastel-lavender border border-accent/30 font-mono text-[11px] tracking-wider text-pastel-lavender-fg uppercase font-bold shadow-xs">
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Translation &amp; Writing Lab</span>
        </div>
        <h1 className="font-editorial text-3xl sm:text-4xl text-ink tracking-tight">
          Luyện Viết &amp; Dịch Việt – Anh
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted max-w-xl mx-auto font-medium">
          AI sinh đoạn văn 3 phần kèm 15 từ gợi ý ẩn, chấm sửa chi tiết từng đoạn.
        </p>
      </header>

      {/* Streamlined Creation Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-surface border border-hairline rounded-3xl p-5 sm:p-6 space-y-4.5 shadow-sm"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="writing-topic-input" className="font-bold text-ink">
              Chủ đề bài viết
            </label>
            <span className="text-ink-subtle font-medium">(Tiếng Việt hoặc Tiếng Anh)</span>
          </div>

          <input
            id="writing-topic-input"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            disabled={isGenerating}
            placeholder="Khám lâm sàng & Chẩn đoán đau ngực cấp..."
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface-inset border border-hairline focus:border-accent focus:outline-none text-[15px] text-ink placeholder:text-ink-subtle disabled:opacity-60 shadow-xs"
          />

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {QUICK_TOPICS.map((preset) => {
              const isSelected = topic.trim() === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setTopic(preset)}
                  className={`min-h-[32px] px-3 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs ${
                    isSelected
                      ? 'bg-pastel-lavender text-pastel-lavender-fg border border-accent/50'
                      : 'bg-surface-inset text-ink-muted border border-hairline hover:text-ink'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-ink">Trình độ mục tiêu (CEFR)</span>
            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="inline-flex items-center gap-1 text-ink-subtle hover:text-ink transition-colors cursor-pointer font-medium"
            >
              <KeyRound className="w-3 h-3" />
              <span>API Key</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CEFR_LEVELS.map((item) => {
              const active = level === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setLevel(item.value)}
                  className={`min-h-[40px] px-3 py-2 rounded-2xl text-xs font-bold transition-colors cursor-pointer shadow-xs ${
                    active
                      ? 'bg-cta text-cta-fg'
                      : 'bg-surface-inset text-ink-muted border border-hairline hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={!topic.trim() || isGenerating}
          className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-50 disabled:cursor-not-allowed text-cta-fg text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tạo đoạn văn 3 phần &amp; 15 từ gợi ý...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Tạo bài dịch (3 đoạn)</span>
            </>
          )}
        </button>
      </form>

      {/* Writing Vault / History Section */}
      <section aria-label="Kho bài viết" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <PenLine className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-bold text-ink">
              Kho bài viết <span className="font-mono text-ink-muted">({lessons.length}/50)</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tất cả (${lessons.length})` },
                { id: 'in_progress', label: `Đang làm (${inProgressCount})` },
                { id: 'completed', label: `Hoàn thành (${completedCount})` },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`min-h-[32px] px-3 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs ${
                  filter === chip.id
                    ? 'bg-cta text-cta-fg'
                    : 'bg-surface text-ink-muted border border-hairline hover:text-ink'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {filteredLessons.length === 0 ? (
          <div className="rounded-3xl bg-surface border border-hairline p-8 text-center text-xs text-ink-subtle shadow-sm">
            Chưa có bài viết nào trong mục này. Hãy nhập chủ đề ở trên để bắt đầu.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredLessons.map((lesson) => {
              const isCompleted = lesson.status === 'completed';
              const stepNumber = lesson.currentSegmentIndex + 1;
              const pct = isCompleted ? 100 : Math.round((stepNumber / 3) * 100);
              const isConfirmingDelete = confirmDeleteId === lesson.id;

              return (
                <article
                  key={lesson.id}
                  onClick={() => onSelectLesson(lesson.id)}
                  className="group rounded-3xl bg-surface hover:border-accent/40 border border-hairline p-4.5 flex flex-col justify-between gap-3.5 transition-all cursor-pointer shadow-sm"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2.5 py-1 rounded-xl bg-surface-inset border border-hairline font-mono text-[11px] font-bold text-ink">
                          {lesson.level}
                        </span>
                        {isCompleted ? (
                          <span className="px-2.5 py-1 rounded-xl bg-pastel-mint border border-correct/30 text-pastel-mint-fg font-mono text-[11px] font-bold">
                            {lesson.overallScore ?? 0}% Điểm AI
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-pastel-peach border border-amber-500/30 text-pastel-peach-fg font-mono text-[11px] font-semibold">
                            <Clock className="w-3 h-3" />
                            <span>Đang làm · Đoạn {stepNumber}/3</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => void handleDeleteClick(e, lesson.id)}
                        aria-label="Xóa bài viết"
                        className={`min-h-[30px] px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-xs ${
                          isConfirmingDelete
                            ? 'bg-incorrect text-cta-fg'
                            : 'text-ink-subtle hover:text-incorrect hover:bg-surface-inset'
                        }`}
                      >
                        {isConfirmingDelete ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Xóa?</span>
                          </>
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <h3 className="text-sm font-bold text-ink line-clamp-1">
                      {lesson.title}
                    </h3>

                    <p className="text-xs text-ink-muted line-clamp-2 leading-relaxed font-medium">
                      {lesson.segments[0]?.vietnamese}
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    {!isCompleted && (
                      <div className="h-1.5 w-full rounded-full bg-surface-inset overflow-hidden border border-hairline">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-ink-subtle font-medium">
                      <span>
                        {new Date(lesson.updatedAt).toLocaleDateString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-accent group-hover:translate-x-0.5 transition-transform">
                        <span>{isCompleted ? 'Xem lại' : 'Tiếp tục'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}