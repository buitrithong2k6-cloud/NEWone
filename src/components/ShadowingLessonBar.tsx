import { ChevronDown, FolderOpen, Trash2 } from 'lucide-react';
import { LessonListEntry } from '../types/lesson';

interface ShadowingLessonBarProps {
  allLessons: LessonListEntry[];
  currentLessonId: string;
  activeLessonLevel?: string;
  isLoadingLesson: boolean;
  onSelectLesson: (lessonId: string) => void;
  onDeleteCurrentLocalLesson: () => void;
  onOpenLocalModal: () => void;
}

export function ShadowingLessonBar({
  allLessons,
  currentLessonId,
  activeLessonLevel,
  isLoadingLesson,
  onSelectLesson,
  onDeleteCurrentLocalLesson,
  onOpenLocalModal,
}: ShadowingLessonBarProps) {
  const currentEntry = allLessons.find((item) => item.id === currentLessonId) ?? null;
  const isLocalSelected = currentEntry?.source === 'local';

  return (
    <div
      data-tour="shadowing-picker"
      className="min-h-14 py-1.5 [@media(max-height:500px)]:min-h-10 [@media(max-height:500px)]:py-0.5 shrink-0 border-b border-border-hairline bg-canvas px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-4 select-none transition-all duration-150"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xl">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="lesson-selector" className="sr-only">
            Chọn bài học
          </label>
          <select
            id="lesson-selector"
            disabled={isLoadingLesson || allLessons.length === 0}
            value={currentLessonId}
            onChange={(e) => {
              if (e.target.value) {
                onSelectLesson(e.target.value);
              }
            }}
            className="w-full min-h-[40px] [@media(max-height:500px)]:min-h-[34px] appearance-none rounded-xl bg-surface border border-border-hairline hover:border-accent/60 pl-3 pr-8 py-1.5 [@media(max-height:500px)]:py-1 text-[13px] font-semibold text-ink truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-60 shadow-[var(--es-shadow-card)] transition-all duration-150"
          >
            {allLessons.length === 0 && <option value="">Chưa có bài học nào</option>}
            {allLessons.map((item) => (
              <option key={item.id} value={item.id}>
                {item.source === 'local' ? `[Từ máy] ${item.title}` : item.title}
                {item.level ? ` (${item.level})` : ''}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-4 h-4 text-ink-subtle pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>

        {isLocalSelected && (
          <button
            type="button"
            onClick={onDeleteCurrentLocalLesson}
            aria-label="Xóa bài học từ máy khỏi bộ nhớ"
            title="Xóa bài học từ máy"
            className="es-pressable min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:w-8.5 [@media(max-height:500px)]:h-8.5 min-w-[40px] w-10 h-10 rounded-xl bg-surface hover:bg-incorrect/15 border border-border-hairline hover:border-incorrect/40 text-ink-subtle hover:text-incorrect flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        {activeLessonLevel && (
          <span className="hidden sm:inline-block px-2.5 py-1 rounded-xl bg-surface border border-border-hairline font-mono text-[11px] font-bold text-pastel-mint-fg whitespace-nowrap shrink-0 shadow-[var(--es-shadow-card)]">
            CEFR {activeLessonLevel}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenLocalModal}
        aria-label="Mở bài học từ máy"
        title="Mở bài học từ máy"
        className="es-pressable min-h-[44px] [@media(max-height:500px)]:min-h-[34px] min-w-[44px] px-3 md:px-4 py-2 [@media(max-height:500px)]:py-1 rounded-xl bg-cta text-cta-fg hover:bg-cta-hover text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
      >
        <FolderOpen className="w-4 h-4 shrink-0" />
        <span className="hidden md:inline">Mở từ máy</span>
      </button>
    </div>
  );
}
