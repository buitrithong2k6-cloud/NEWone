import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  PlaybackMode,
  PlaybackSpeed,
  PronunciationFeedback,
  Segment,
  SelectedWordInfo,
} from '../types/lesson';
import { SentenceStage } from './SentenceStage';
import { SpeakingStudio } from './SpeakingStudio';
import { Toolbar } from './Toolbar';

interface ActivePracticePanelProps {
  segment: Segment;
  segmentIndex: number;
  totalSegments: number;
  cefrLevel?: string;
  feedback?: PronunciationFeedback;
  showIPA: boolean;
  showTranslation: boolean;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  isPlaying: boolean;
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
  onTogglePlay: () => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onToggleRecord: () => void;
  onRequestCoachFeedback: () => void;
}

export function ActivePracticePanel({
  segment,
  segmentIndex,
  totalSegments,
  cefrLevel,
  feedback,
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  playbackSpeed,
  isPlaying,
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
  onTogglePlay,
  onPrevSegment,
  onNextSegment,
  onToggleRecord,
  onRequestCoachFeedback,
}: ActivePracticePanelProps) {
  return (
    <div className="space-y-3.5">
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
        segment={segment}
        segmentIndex={segmentIndex}
        cefrLevel={cefrLevel}
        feedback={feedback}
        showIPA={showIPA}
        showTranslation={showTranslation}
        isPlaying={isPlaying}
        activeWordIndex={activeWordIndex}
        selectedWord={selectedWord}
        onSelectWord={onSelectWord}
        onTogglePlay={onTogglePlay}
      />

      {/* Quick Prev / Next navigation row for mobile shadowing */}
      {totalSegments > 1 && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onPrevSegment}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#181B22] hover:bg-[#20242E] active:scale-[0.98] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] transition-all flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Trước</span>
          </button>

          <button
            type="button"
            onClick={onNextSegment}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#181B22] hover:bg-[#20242E] active:scale-[0.98] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] transition-all flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
          >
            <span>Sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <SpeakingStudio
        segment={segment}
        segmentIndex={segmentIndex}
        feedback={feedback}
        isRecording={isRecording}
        recordingSeconds={recordingSeconds}
        onToggleRecord={onToggleRecord}
        onRequestCoachFeedback={onRequestCoachFeedback}
      />
    </div>
  );
}
