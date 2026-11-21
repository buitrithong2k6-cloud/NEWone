import { AudioLines, ChevronDown, FolderOpen, Trash2 } from 'lucide-react';
import { LessonListEntry } from '../types/lesson';

interface TopNavProps {
  allLessons: LessonListEntry[];
  currentLessonId: string;
  activeLessonLevel?: string;
  isLoadingLesson: boolean;
  onSelectLesson: (lessonId: string) => void;
  onDeleteCurrentLocalLesson: () => void;
  onOpenLocalModal: () => void;
}

export function TopNav({
  allLessons,
  currentLessonId,
  activeLessonLevel,
  isLoadingLesson,
  onSelectLesson,
  onDeleteCurrentLocalLesson,
  onOpenLocalModal,
}: TopNavProps) {
  const currentEntry = allLessons.find((item) => item.id === currentLessonId) ?? null;
  const isLocalSelected = currentEntry?.source === 'local';

  return (
    <header className="h-16 shrink-0 border-b border-[#262A34] bg-[#0F1115] px-4 lg:px-6 flex items-center justify-between gap-4">
      {/* Zone 1: Brand mark */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className="w-9 h-9 rounded-xl bg-[#181B22] border border-[#262A34] flex items-center justify-center shrink-0 text-[#6366F1]"
          aria-hidden="true"
        >
          <AudioLines className="w-5 h-5" />
        </div>
        <span className="text-[17px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          English Studio
        </span>
      </div>

      {/* Zone 2: Unified lesson selector (IndexedDB local + public/lessons manifest) + optional delete button */}
      <div className="flex items-center gap-2 min-w-0 flex-1 justify-center max-w-lg">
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
            className="w-full min-h-[40px] appearance-none rounded-xl bg-[#181B22] border border-[#262A34] hover:border-[#363C4B] pl-3.5 pr-9 py-2 text-xs sm:text-sm font-medium text-[#E2E8F0] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] disabled:opacity-60"
          >
            {allLessons.length === 0 && (
              <option value="">Chưa có bài học nào</option>
            )}
            {allLessons.map((item) => (
              <option key={item.id} value={item.id}>
                {item.source === 'local' ? `[Từ máy] ${item.title}` : item.title}
                {item.level ? ` (${item.level})` : ''}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-4 h-4 text-[#94A3B8] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>

        {isLocalSelected && (
          <button
            type="button"
            onClick={onDeleteCurrentLocalLesson}
            aria-label="Xóa bài học từ máy khỏi bộ nhớ"
            title="Xóa bài học từ máy"
            className="w-10 h-10 rounded-xl bg-[#181B22] hover:bg-[#F43F5E]/15 border border-[#262A34] hover:border-[#F43F5E]/40 text-[#94A3B8] hover:text-[#F43F5E] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F43F5E]"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        {activeLessonLevel && (
          <span className="hidden lg:inline-block font-mono text-xs text-[#818CF8] whitespace-nowrap shrink-0 pl-1">
            CEFR {activeLessonLevel}
          </span>
        )}
      </div>

      {/* Zone 3: Open local lesson from device */}
      <div className="flex items-center gap-2.5 shrink-0">
        {activeLessonLevel && (
          <span className="lg:hidden font-mono text-xs text-[#818CF8] whitespace-nowrap shrink-0">
            {activeLessonLevel}
          </span>
        )}
        <button
          type="button"
          onClick={onOpenLocalModal}
          className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold transition-all duration-150 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
        >
          <FolderOpen className="w-4 h-4" />
          <span>Mở từ máy</span>
        </button>
      </div>
    </header>
  );
}
