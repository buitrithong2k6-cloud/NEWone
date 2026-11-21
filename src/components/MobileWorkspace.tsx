import { RefObject } from 'react';
import {
  LoadedLesson,
  MobilePracticeTab,
  PlaybackMode,
  PlaybackSpeed,
  Segment,
  SegmentFeedbackMap,
  SelectedWordInfo,
} from '../types/lesson';
import { ActivePracticePanel } from './ActivePracticePanel';
import { MobileTabSwitcher } from './MobileTabSwitcher';
import { SentenceList } from './SentenceList';
import { StickyMediaBar } from './StickyMediaBar';

interface MobileWorkspaceProps {
  loadedLesson: LoadedLesson;
  segments: Segment[];
  activeSegment: Segment;
  activeSegmentIndex: number;
  activeTab: MobilePracticeTab;
  mediaRef: RefObject<HTMLMediaElement | null>;
  feedbackMap: SegmentFeedbackMap;
  showIPA: boolean;
  showTranslation: boolean;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  isPlaying: boolean;
  isMuted: boolean;
  mediaError: boolean;
  currentTime: number;
  duration: number;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  isRecording: boolean;
  recordingSeconds: number;
  onChangeTab: (tab: MobilePracticeTab) => void;
  onToggleIPA: () => void;
  onToggleTranslation: () => void;
  onToggleRepeat: () => void;
  onChangePlaybackMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeekToTime: (seconds: number) => void;
  onMediaLoadedMetadata: (durationSeconds: number) => void;
  onMediaPlayStateChange: (playing: boolean) => void;
  onMediaEnded: () => void;
  onMediaError: () => void;
  onSelectSegmentFromList: (segmentId: string) => void;
  onReplaySegment: (segmentId: string) => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onToggleRecord: () => void;
  onRequestCoachFeedback: () => void;
  onOpenLocalModal: () => void;
}

export function MobileWorkspace({
  loadedLesson,
  segments,
  activeSegment,
  activeSegmentIndex,
  activeTab,
  mediaRef,
  feedbackMap,
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  playbackSpeed,
  isPlaying,
  isMuted,
  mediaError,
  currentTime,
  duration,
  activeWordIndex,
  selectedWord,
  isRecording,
  recordingSeconds,
  onChangeTab,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
  onSelectWord,
  onTogglePlay,
  onToggleMute,
  onSeekToTime,
  onMediaLoadedMetadata,
  onMediaPlayStateChange,
  onMediaEnded,
  onMediaError,
  onSelectSegmentFromList,
  onReplaySegment,
  onPrevSegment,
  onNextSegment,
  onToggleRecord,
  onRequestCoachFeedback,
  onOpenLocalModal,
}: MobileWorkspaceProps) {
  return (
    <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <StickyMediaBar
        mediaRef={mediaRef}
        mediaType={loadedLesson.data.mediaType}
        mediaUrl={loadedLesson.mediaUrl}
        mediaFileName={loadedLesson.data.mediaFile}
        folderName={loadedLesson.folder}
        isLocalSource={loadedLesson.source === 'local'}
        activeSegmentIndex={activeSegmentIndex + 1}
        totalSegments={segments.length}
        isPlaying={isPlaying}
        isMuted={isMuted}
        mediaError={mediaError}
        currentTime={currentTime}
        duration={duration}
        playbackSpeed={playbackSpeed}
        onTogglePlay={onTogglePlay}
        onToggleMute={onToggleMute}
        onSeekToTime={onSeekToTime}
        onMediaLoadedMetadata={onMediaLoadedMetadata}
        onMediaPlayStateChange={onMediaPlayStateChange}
        onMediaEnded={onMediaEnded}
        onMediaError={onMediaError}
        onOpenLocalModal={onOpenLocalModal}
      />

      <MobileTabSwitcher
        activeTab={activeTab}
        totalSegments={segments.length}
        onChangeTab={onChangeTab}
      />

      {/* Scrollable active tab viewport with iOS/Android safe-area bottom inset */}
      {activeTab === 'practice' ? (
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <ActivePracticePanel
            segment={activeSegment}
            segmentIndex={activeSegmentIndex}
            totalSegments={segments.length}
            cefrLevel={loadedLesson.data.level}
            feedback={feedbackMap[activeSegment.id]}
            showIPA={showIPA}
            showTranslation={showTranslation}
            isRepeat={isRepeat}
            playbackMode={playbackMode}
            playbackSpeed={playbackSpeed}
            isPlaying={isPlaying}
            activeWordIndex={activeWordIndex}
            selectedWord={selectedWord}
            isRecording={isRecording}
            recordingSeconds={recordingSeconds}
            onToggleIPA={onToggleIPA}
            onToggleTranslation={onToggleTranslation}
            onToggleRepeat={onToggleRepeat}
            onChangePlaybackMode={onChangePlaybackMode}
            onChangeSpeed={onChangeSpeed}
            onSelectWord={onSelectWord}
            onTogglePlay={onTogglePlay}
            onPrevSegment={onPrevSegment}
            onNextSegment={onNextSegment}
            onToggleRecord={onToggleRecord}
            onRequestCoachFeedback={onRequestCoachFeedback}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-hidden">
          <SentenceList
            segments={segments}
            activeSegmentId={activeSegment.id}
            feedbackMap={feedbackMap}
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
