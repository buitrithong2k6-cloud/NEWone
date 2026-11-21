import { AudioLines, ChevronDown, FolderOpen, Settings, Trash2 } from 'lucide-react';
import { LessonListEntry } from '../types/lesson';

interface TopNavProps {
  allLessons: LessonListEntry[];
  currentLessonId: string;
  activeLessonLevel?: string;
  isLoadingLesson: boolean;
  hasCustomApiKey: boolean;
  onSelectLesson: (lessonId: string) => void;
  onDeleteCurrentLocalLesson: () => void;
  onOpenLocalModal: () => void;
  onOpenApiKeyModal: () => void;
}

export function TopNav({
  allLessons,
  currentLessonId,
  activeLessonLevel,
  isLoadingLesson,
  hasCustomApiKey,
  onSelectLesson,
  onDeleteCurrentLocalLesson,
  onOpenLocalModal,
  onOpenApiKeyModal,
}: TopNavProps) {
  const currentEntry = allLessons.find((item) => item.id === currentLessonId) ?? null;
  const isLocalSelected = currentEntry?.source === 'local';

  return (
    <header className="h-14 md:h-16 shrink-0 border-b border-[#262A34] bg-[#0F1115] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-4">
      {/* Zone 1: Brand mark */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className="w-9 h-9 rounded-xl bg-[#181B22] border border-[#262A34] flex items-center justify-center shrink-0 text-[#6366F1]"
          aria-hidden="true"
        >
          <AudioLines className="w-5 h-5" />
        </div>
        <span className="hidden sm:inline text-[16px] md:text-[17px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          English Studio
        </span>
      </div>

      {/* Zone 2: Unified lesson selector + optional delete button for local lessons */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 justify-center md:max-w-lg">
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
            className="w-full min-h-[40px] appearance-none rounded-xl bg-[#181B22] border border-[#262A34] hover:border-[#363C4B] pl-3 pr-8 sm:pl-3.5 sm:pr-9 py-2 text-[13px] sm:text-sm font-medium text-[#E2E8F0] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] disabled:opacity-60"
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
            className="w-4 h-4 text-[#94A3B8] pointer-events-none absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2"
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

      {/* Zone 3: Settings (API Key) + Open local lesson */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {activeLessonLevel && (
          <span className="hidden md:inline-block lg:hidden font-mono text-xs text-[#818CF8] whitespace-nowrap shrink-0">
            {activeLessonLevel}
          </span>
        )}

        <button
          type="button"
          onClick={onOpenApiKeyModal}
          aria-label="Cài đặt Gemini API Key"
          title="Cài đặt Gemini API Key"
          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            hasCustomApiKey
              ? 'bg-[#6366F1]/15 border-[#6366F1]/50 text-[#A5B4FC] hover:bg-[#6366F1]/25'
              : 'bg-[#181B22] border-[#262A34] text-[#94A3B8] hover:text-white hover:border-[#363C4B]'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenLocalModal}
          aria-label="Mở bài học từ máy"
          title="Mở bài học từ máy"
          className="w-10 h-10 md:w-auto md:min-h-[40px] md:px-4 md:py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
        >
          <FolderOpen className="w-4 h-4" />
          <span className="hidden md:inline">Mở từ máy</span>
        </button>
      </div>
    </header>
  );
}
