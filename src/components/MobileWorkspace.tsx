import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
import {
  MobilePracticeTab,
  PlaybackMode,
  PlaybackSpeed,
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
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onChangeTab: (tab: MobilePracticeTab) => void;
  onToggleIPA: () => void;
  onToggleTranslation: () => void;
  onToggleRepeat: () => void;
  onChangePlaybackMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onSelectSegmentFromList: (segmentId: string) => void;
  onReplaySegment: (segmentId: string) => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onOpenApiKeyModal: () => void;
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
  isRepeat,
  playbackMode,
  playbackSpeed,
  activeWordIndex,
  selectedWord,
  onChangeTab,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
  onSelectWord,
  onSelectSegmentFromList,
  onReplaySegment,
  onPrevSegment,
  onNextSegment,
  onOpenApiKeyModal,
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
            isRepeat={isRepeat}
            playbackMode={playbackMode}
            playbackSpeed={playbackSpeed}
            isPlaying={mediaPlayerProps.isPlaying}
            activeWordIndex={activeWordIndex}
            selectedWord={selectedWord}
            onToggleIPA={onToggleIPA}
            onToggleTranslation={onToggleTranslation}
            onToggleRepeat={onToggleRepeat}
            onChangePlaybackMode={onChangePlaybackMode}
            onChangeSpeed={onChangeSpeed}
            onSelectWord={onSelectWord}
            onTogglePlay={mediaPlayerProps.onTogglePlay}
            onPrevSegment={onPrevSegment}
            onNextSegment={onNextSegment}
            onOpenApiKeyModal={onOpenApiKeyModal}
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
