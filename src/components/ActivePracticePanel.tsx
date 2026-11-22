import { CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
import {
  PlaybackMode,
  PlaybackSpeed,
  Segment,
  SelectedWordInfo,
} from '../types/lesson';
import type { SentencePracticeRecord } from '../types/pronunciation';
import { SentenceStage } from './SentenceStage';
import { SpeakingStudio } from './SpeakingStudio';
import { Toolbar } from './Toolbar';

interface ActivePracticePanelProps {
  segment: Segment;
  segmentIndex: number;
  totalSegments: number;
  completedCount: number;
  averageAccuracy: number | null;
  cefrLevel?: string;
  practiceRecord?: SentencePracticeRecord;
  practice: PronunciationPracticeController;
  showIPA: boolean;
  showTranslation: boolean;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  isPlaying: boolean;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onToggleIPA: () => void;
  onToggleTranslation: () => void;
  onToggleRepeat: () => void;
  onChangePlaybackMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onTogglePlay: () => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onOpenApiKeyModal: () => void;
}

export function ActivePracticePanel({
  segment,
  segmentIndex,
  totalSegments,
  completedCount,
  averageAccuracy,
  cefrLevel,
  practiceRecord,
  practice,
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  playbackSpeed,
  isPlaying,
  activeWordIndex,
  selectedWord,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
  onSelectWord,
  onTogglePlay,
  onPrevSegment,
  onNextSegment,
  onOpenApiKeyModal,
}: ActivePracticePanelProps) {
  const progressPct = totalSegments > 0 ? Math.round((completedCount / totalSegments) * 100) : 0;

  return (
    <div className="space-y-3.5">
      {/* Compact lesson progress bar synced with IndexedDB Best Score (>=75%) */}
      <div className="rounded-xl bg-[#181B22] border border-[#262A34] px-3.5 py-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-[#94A3B8]">
            <span className="font-mono font-semibold text-white tabular-nums">
              {completedCount}/{totalSegments}
            </span>
            <span>câu đã làm</span>
          </div>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${averageAccuracy !== null ? 'text-[#10B981]' : 'text-[#64748B]'}`}
            />
            <span
              className={`font-mono font-semibold tabular-nums ${
                averageAccuracy !== null ? 'text-[#34D399]' : 'text-[#94A3B8]'
              }`}
            >
              {averageAccuracy !== null ? `${averageAccuracy}%` : '--%'}
            </span>
            <span className="text-[#94A3B8]">Trung bình</span>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#12151B] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#10B981] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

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
        practiceRecord={practiceRecord}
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
        isMobile
        segment={segment}
        segmentIndex={segmentIndex}
        record={practiceRecord}
        practice={practice}
        onOpenApiKeyModal={onOpenApiKeyModal}
      />
    </div>
  );
}
