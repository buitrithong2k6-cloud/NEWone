import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
import {
  PlaybackMode,
  PlaybackSpeed,
  Segment,
  SelectedWordInfo,
} from '../types/lesson';
import { MediaPlayerCard } from './MediaPlayerCard';
import { SharedMediaPlayerProps } from './MediaPlayerCore';
import { SentenceList } from './SentenceList';
import { SentenceStage } from './SentenceStage';
import { SpeakingStudio } from './SpeakingStudio';
import { Toolbar } from './Toolbar';

interface DesktopWorkspaceProps {
  mediaPlayerProps: SharedMediaPlayerProps;
  cefrLevel?: string;
  segments: Segment[];
  activeSegment: Segment;
  activeSegmentIndex: number;
  practice: PronunciationPracticeController;
  showIPA: boolean;
  showTranslation: boolean;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onToggleIPA: () => void;
  onToggleTranslation: () => void;
  onToggleRepeat: () => void;
  onChangePlaybackMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onSelectSegment: (segmentId: string) => void;
  onReplaySegment: (segmentId: string) => void;
  onNextSegment: () => void;
  onOpenApiKeyModal: () => void;
}

export function DesktopWorkspace({
  mediaPlayerProps,
  cefrLevel,
  segments,
  activeSegment,
  activeSegmentIndex,
  practice,
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  playbackSpeed,
  activeWordIndex,
  selectedWord,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
  onSelectWord,
  onSelectSegment,
  onReplaySegment,
  onNextSegment,
  onOpenApiKeyModal,
}: DesktopWorkspaceProps) {
  const activeRecord = practice.practiceMap[String(activeSegment.id)];

  return (
    <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-4 flex flex-row gap-4 lg:gap-5">
      <aside className="w-[35%] min-w-[310px] max-w-[440px] h-full min-h-0 flex flex-col gap-3.5">
        <MediaPlayerCard
          {...mediaPlayerProps}
          completedCount={practice.completedCount}
          averageAccuracy={practice.averageAccuracy}
        />
        <SentenceList
          segments={segments}
          activeSegmentId={activeSegment.id}
          practiceMap={practice.practiceMap}
          onSelectSegment={onSelectSegment}
          onReplaySegment={onReplaySegment}
          onNextSegment={onNextSegment}
        />
      </aside>

      <section className="w-[65%] h-full min-h-0 flex flex-col gap-4 overflow-y-auto studio-scroll pr-0.5">
        <Toolbar
          showIPA={showIPA}
          showTranslation={showTranslation}
          isRepeat={isRepeat}
          playbackMode={playbackMode}
          playbackSpeed={playbackSpeed}
          onToggleIPA={onToggleIPA}
          onToggleTranslation={onToggleTranslation}
          onToggleRepeat={onToggleRepeat}
          onChangePlaybackMode={onChangePlaybackMode}
          onChangeSpeed={onChangeSpeed}
        />
        <SentenceStage
          segment={activeSegment}
          segmentIndex={activeSegmentIndex}
          cefrLevel={cefrLevel}
          practiceRecord={activeRecord}
          showIPA={showIPA}
          showTranslation={showTranslation}
          isPlaying={mediaPlayerProps.isPlaying}
          activeWordIndex={activeWordIndex}
          selectedWord={selectedWord}
          onSelectWord={onSelectWord}
          onTogglePlay={mediaPlayerProps.onTogglePlay}
        />
        <SpeakingStudio
          isMobile={false}
          segment={activeSegment}
          segmentIndex={activeSegmentIndex}
          record={activeRecord}
          practice={practice}
          onOpenApiKeyModal={onOpenApiKeyModal}
        />
      </section>
    </main>
  );
}
