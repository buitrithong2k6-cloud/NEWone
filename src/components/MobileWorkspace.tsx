import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
import {
  MobilePracticeTab,
  Segment,
  SelectedWordInfo,
} from '../types/lesson';
import { ActivePracticePanel } from './ActivePracticePanel';
import { SharedMediaPlayerProps } from './MediaPlayerCore';
import { MobileTabSwitcher } from './MobileTabSwitcher';
import { SentenceList } from './SentenceList';
import { StickyMediaBar } from './StickyMediaBar';

interface MobileWorkspaceProps {
  mediaPlayerProps: SharedMediaPlayerProps;
  cefrLevel?: string;
  segments: Segment[];
  activeSegment: Segment;
  activeSegmentIndex: number;
  activeTab: MobilePracticeTab;
  practice: PronunciationPracticeController;
  showIPA: boolean;
  showTranslation: boolean;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onChangeTab: (tab: MobilePracticeTab) => void;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onSelectSegmentFromList: (segmentId: string) => void;
  onReplaySegment: (segmentId: string) => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onOpenApiKeyModal: () => void;
  onPauseMedia?: () => void;
}

export function MobileWorkspace({
  mediaPlayerProps,
  cefrLevel,
  segments,
  activeSegment,
  activeSegmentIndex,
  activeTab,
  practice,
  showIPA,
  showTranslation,
  activeWordIndex,
  selectedWord,
  onChangeTab,
  onSelectWord,
  onSelectSegmentFromList,
  onReplaySegment,
  onPrevSegment,
  onNextSegment,
  onOpenApiKeyModal,
  onPauseMedia,
}: MobileWorkspaceProps) {
  const activeRecord = practice.practiceMap[String(activeSegment.id)];

  return (
    <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <StickyMediaBar {...mediaPlayerProps} />

      <MobileTabSwitcher
        activeTab={activeTab}
        totalSegments={segments.length}
        onChangeTab={onChangeTab}
      />

      {activeTab === 'practice' ? (
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <ActivePracticePanel
            segment={activeSegment}
            segmentIndex={activeSegmentIndex}
            totalSegments={segments.length}
            completedCount={practice.completedCount}
            averageAccuracy={practice.averageAccuracy}
            cefrLevel={cefrLevel}
            practiceRecord={activeRecord}
            practice={practice}
            showIPA={showIPA}
            showTranslation={showTranslation}
            isPlaying={mediaPlayerProps.isPlaying}
            activeWordIndex={activeWordIndex}
            selectedWord={selectedWord}
            onSelectWord={onSelectWord}
            onTogglePlay={mediaPlayerProps.onTogglePlay}
            onPrevSegment={onPrevSegment}
            onNextSegment={onNextSegment}
            onOpenApiKeyModal={onOpenApiKeyModal}
            onPauseMedia={onPauseMedia}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-hidden">
          <SentenceList
            segments={segments}
            activeSegmentId={activeSegment.id}
            practiceMap={practice.practiceMap}
            autoScrollOnMount
            hideHeader
            hideNextButton
            onSelectSegment={(segmentId) => {
              onSelectSegmentFromList(segmentId);
              onChangeTab('practice');
            }}
            onReplaySegment={(segmentId) => {
              onReplaySegment(segmentId);
              onChangeTab('practice');
            }}
            onNextSegment={onNextSegment}
          />
        </div>
      )}
    </main>
  );
}
