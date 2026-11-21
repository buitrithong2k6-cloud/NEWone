import {
  PlaybackMode,
  PlaybackSpeed,
  Segment,
  SegmentFeedbackMap,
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
  completedCount: number;
  averageAccuracy: number | null;
  feedbackMap: SegmentFeedbackMap;
  showIPA: boolean;
  showTranslation: boolean;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  isRecording: boolean;
  recordingSeconds: number;
  onToggleIPA: () => void;
  onToggleTranslation: () => void;
  onToggleRepeat: () => void;
  onChangePlaybackMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onSelectSegment: (segmentId: string) => void;
  onReplaySegment: (segmentId: string) => void;
  onNextSegment: () => void;
  onToggleRecord: () => void;
  onRequestCoachFeedback: () => void;
}

export function DesktopWorkspace({
  mediaPlayerProps,
  cefrLevel,
  segments,
  activeSegment,
  activeSegmentIndex,
  completedCount,
  averageAccuracy,
  feedbackMap,
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  playbackSpeed,
  activeWordIndex,
  selectedWord,
  isRecording,
  recordingSeconds,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
  onSelectWord,
  onSelectSegment,
  onReplaySegment,
  onNextSegment,
  onToggleRecord,
  onRequestCoachFeedback,
}: DesktopWorkspaceProps) {
  return (
    <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-4 flex flex-row gap-4 lg:gap-5">
      <aside className="w-[35%] min-w-[310px] max-w-[440px] h-full min-h-0 flex flex-col gap-3.5">
        <MediaPlayerCard
          {...mediaPlayerProps}
          completedCount={completedCount}
          averageAccuracy={averageAccuracy}
        />
        <SentenceList
          segments={segments}
          activeSegmentId={activeSegment.id}
          feedbackMap={feedbackMap}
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
          feedback={feedbackMap[activeSegment.id]}
          showIPA={showIPA}
          showTranslation={showTranslation}
          isPlaying={mediaPlayerProps.isPlaying}
          activeWordIndex={activeWordIndex}
          selectedWord={selectedWord}
          onSelectWord={onSelectWord}
          onTogglePlay={mediaPlayerProps.onTogglePlay}
        />
        <SpeakingStudio
          segment={activeSegment}
          segmentIndex={activeSegmentIndex}
          feedback={feedbackMap[activeSegment.id]}
          isRecording={isRecording}
          recordingSeconds={recordingSeconds}
          onToggleRecord={onToggleRecord}
          onRequestCoachFeedback={onRequestCoachFeedback}
        />
      </section>
    </main>
  );
}
