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
    <div className="h-12 shrink-0 border-b border-[#232938] bg-[#0B0E14] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-4">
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
            className="w-full min-h-[36px] appearance-none rounded-lg bg-[#161A23] border border-[#262C3A] hover:border-[#363E52] pl-3 pr-8 py-1.5 text-[13px] font-medium text-[#E2E8F0] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF] disabled:opacity-60"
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
            className="w-4 h-4 text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>

        {isLocalSelected && (
          <button
            type="button"
            onClick={onDeleteCurrentLocalLesson}
            aria-label="Xóa bài học từ máy khỏi bộ nhớ"
            title="Xóa bài học từ máy"
            className="w-9 h-9 rounded-lg bg-[#161A23] hover:bg-[#F43F5E]/15 border border-[#262C3A] hover:border-[#F43F5E]/40 text-[#94A3B8] hover:text-[#F43F5E] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        {activeLessonLevel && (
          <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-[#161A23] border border-[#262C3A] font-mono text-[11px] font-semibold text-[#34D399] whitespace-nowrap shrink-0">
            CEFR {activeLessonLevel}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenLocalModal}
        aria-label="Mở bài học từ máy"
        title="Mở bài học từ máy"
        className="w-9 h-9 md:w-auto md:px-3.5 md:py-1.5 rounded-lg bg-[#6366F1] hover:bg-[#5457E5] active:scale-[0.98] text-white text-[13px] font-semibold transition-all duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF]"
      >
        <FolderOpen className="w-4 h-4" />
        <span className="hidden md:inline">Mở từ máy</span>
      </button>
    </div>
  );
}
