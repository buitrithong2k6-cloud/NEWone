import { FolderPlus, PenLine, Sparkles } from 'lucide-react';
import type { useWritingStudio } from '../../hooks/useWritingStudio';
import type { WritingHintItem } from '../../types/writing';
import { WritingLibraryView } from './WritingLibraryView';
import { WritingPracticeView } from './WritingPracticeView';
import { WritingSummaryView } from './WritingSummaryView';

export type WritingStudioController = ReturnType<typeof useWritingStudio>;

interface WritingWorkspaceProps {
  studio: WritingStudioController;
  onSaveHintToVocab: (hint: WritingHintItem, contextSentence: string) => void | Promise<void>;
  onOpenApiKeyModal: () => void;
}

export function WritingWorkspace({
  studio,
  onSaveHintToVocab,
  onOpenApiKeyModal,
}: WritingWorkspaceProps) {
  const {
    lessons,
    activeLesson,
    subTab,
    setSubTab,
    isGenerating,
    isEvaluating,
    isDraftSaved,
    playingSegmentIndex,
    generateLesson,
    updateDraft,
    evaluateCurrentSegment,
    goToNextSegment,
    retryCurrentSegment,
    restartLesson,
    deleteLesson,
    selectLesson,
    incrementReadAloud,
    playHintAudio,
    playSegmentModel,
    playFullEssay,
    stopAudio,
  } = studio;

  const handleSwitchSubTab = (nextTab: 'practice' | 'library') => {
    if (nextTab === subTab) return;
    stopAudio();
    setSubTab(nextTab);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Secondary Sub-tab Bar */}
      <div className="shrink-0 bg-[#0F1219] border-b border-[#262C3A] px-3 sm:px-5 py-2">
        <div className="max-w-[1120px] mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSwitchSubTab('practice')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'practice'
                ? 'bg-[#6366F1] text-white'
                : 'bg-[#161A23] text-[#94A3B8] border border-[#262C3A] hover:text-white'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Luyện tập</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchSubTab('library')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'library'
                ? 'bg-[#6366F1] text-white'
                : 'bg-[#161A23] text-[#94A3B8] border border-[#262C3A] hover:text-white'
            }`}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Tạo &amp; Kho bài ({lessons.length})</span>
          </button>
        </div>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        {subTab === 'library' ? (
          <WritingLibraryView
            lessons={lessons}
            isGenerating={isGenerating}
            onGenerate={generateLesson}
            onSelectLesson={selectLesson}
            onDeleteLesson={deleteLesson}
            onOpenApiKeyModal={onOpenApiKeyModal}
          />
        ) : !activeLesson ? (
          <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#161A23] border border-[#262C3A] flex items-center justify-center mx-auto text-[#A5B4FC]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#F1F5F9]">Chưa có bài viết đang mở</h2>
              <p className="text-xs text-[#94A3B8]">
                Hãy tạo một chủ đề mới hoặc chọn bài đang làm dở trong Kho bài.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSwitchSubTab('library')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Tạo bài viết mới</span>
            </button>
          </div>
        ) : activeLesson.status === 'completed' ? (
          <WritingSummaryView
            lesson={activeLesson}
            playingSegmentIndex={playingSegmentIndex}
            onBackToLibrary={() => handleSwitchSubTab('library')}
            onPlayFullEssay={playFullEssay}
            onStopAudio={stopAudio}
            onPlayHintAudio={playHintAudio}
            onSaveHintToVocab={onSaveHintToVocab}
            onIncrementReadAloud={incrementReadAloud}
            onRestartLesson={restartLesson}
          />
        ) : (
          <WritingPracticeView
            lesson={activeLesson}
            isEvaluating={isEvaluating}
            isDraftSaved={isDraftSaved}
            isAskingTutor={studio.isAskingTutor}
            onBackToLibrary={() => handleSwitchSubTab('library')}
            onUpdateDraft={updateDraft}
            onEvaluateSegment={evaluateCurrentSegment}
            onGoToNextSegment={goToNextSegment}
            onRetrySegment={retryCurrentSegment}
            onPlayHintAudio={playHintAudio}
            onPlaySegmentModel={playSegmentModel}
            onSaveHintToVocab={onSaveHintToVocab}
            onAskTutor={studio.askTutor}
          />
        )}
      </div>
    </div>
  );
}