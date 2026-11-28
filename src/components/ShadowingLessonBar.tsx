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
    <div className="h-12 shrink-0 border-b border-hairline bg-canvas px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-4 select-none">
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
            className="w-full min-h-[38px] appearance-none rounded-xl bg-surface border border-hairline hover:border-accent/60 pl-3 pr-8 py-1.5 text-[13px] font-semibold text-ink truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 shadow-xs"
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
            className="w-9 h-9 rounded-xl bg-surface hover:bg-incorrect/15 border border-hairline hover:border-incorrect/40 text-ink-subtle hover:text-incorrect flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        {activeLessonLevel && (
          <span className="hidden sm:inline-block px-2.5 py-1 rounded-xl bg-surface border border-hairline font-mono text-[11px] font-bold text-pastel-mint-fg whitespace-nowrap shrink-0 shadow-xs">
            CEFR {activeLessonLevel}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenLocalModal}
        aria-label="Mở bài học từ máy"
        title="Mở bài học từ máy"
        className="w-9 h-9 md:w-auto md:px-4 md:py-2 rounded-xl bg-cta text-cta-fg hover:bg-cta-hover active:scale-[0.98] text-[13px] font-semibold transition-all duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent shadow-sm"
      >
        <FolderOpen className="w-4 h-4" />
        <span className="hidden md:inline">Mở từ máy</span>
      </button>
    </div>
  );
}
