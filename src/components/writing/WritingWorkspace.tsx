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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden select-none">
      {/* Secondary Sub-tab Bar */}
      <div className="shrink-0 bg-canvas border-b border-border-hairline px-3 sm:px-5 py-2">
        <div className="max-w-[1120px] mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSwitchSubTab('practice')}
            className={`es-pressable min-h-[38px] px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shadow-[var(--es-shadow-card)] ${
              subTab === 'practice'
                ? 'bg-cta text-cta-fg border border-transparent'
                : 'bg-surface text-ink-muted border border-border-hairline hover:text-ink'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Luyện tập</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchSubTab('library')}
            className={`es-pressable min-h-[38px] px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shadow-[var(--es-shadow-card)] ${
              subTab === 'library'
                ? 'bg-cta text-cta-fg border border-transparent'
                : 'bg-surface text-ink-muted border border-border-hairline hover:text-ink'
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
            <div className="w-14 h-14 rounded-3xl bg-surface border border-border-hairline flex items-center justify-center mx-auto text-accent shadow-[var(--es-shadow-card)]">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-ink">Chưa có bài viết đang mở</h2>
              <p className="text-xs text-ink-muted font-medium">
                Hãy tạo một chủ đề mới hoặc chọn bài đang làm dở trong Kho bài.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSwitchSubTab('library')}
              className="es-pressable min-h-[44px] px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)]"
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