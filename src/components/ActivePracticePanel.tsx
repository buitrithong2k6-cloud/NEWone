import { CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PronunciationPracticeController } from '../hooks/usePronunciationPractice';
import {
  Segment,
  SelectedWordInfo,
} from '../types/lesson';
import type { SentencePracticeRecord } from '../types/pronunciation';
import { SentenceStage } from './SentenceStage';
import { SpeakingStudio } from './SpeakingStudio';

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
  isPlaying: boolean;
  activeWordIndex: number;
  selectedWord: SelectedWordInfo | null;
  onSelectWord: (word: SelectedWordInfo | null) => void;
  onTogglePlay: () => void;
  onPrevSegment: () => void;
  onNextSegment: () => void;
  onOpenApiKeyModal: () => void;
  onPauseMedia?: () => void;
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
  isPlaying,
  activeWordIndex,
  selectedWord,
  onSelectWord,
  onTogglePlay,
  onPrevSegment,
  onNextSegment,
  onOpenApiKeyModal,
  onPauseMedia,
}: ActivePracticePanelProps) {
  const progressPct = totalSegments > 0 ? Math.round((completedCount / totalSegments) * 100) : 0;

  return (
    <div className="space-y-3.5">
      {/* Compact lesson progress bar synced with IndexedDB Best Score (>=75%) */}
      <div
        data-no-lookup="true"
        className="rounded-2xl bg-surface border border-border-hairline px-3.5 py-2.5 space-y-2 shadow-[var(--es-shadow-card)] select-none"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-ink-muted">
            <span className="font-mono font-semibold text-ink tabular-nums">
              {completedCount}/{totalSegments}
            </span>
            <span>câu đã làm</span>
          </div>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${averageAccuracy !== null ? 'text-correct' : 'text-ink-subtle'}`}
            />
            <span
              className={`font-mono font-semibold tabular-nums ${
                averageAccuracy !== null ? 'text-pastel-mint-fg' : 'text-ink-muted'
              }`}
            >
              {averageAccuracy !== null ? `${averageAccuracy}%` : '--%'}
            </span>
            <span className="text-ink-muted">Trung bình</span>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-surface-inset overflow-hidden border border-border-hairline">
          <div
            className="h-full rounded-full bg-correct transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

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
        <div className="grid grid-cols-2 gap-2.5 select-none">
          <button
            type="button"
            onClick={onPrevSegment}
            className="es-pressable min-h-[44px] min-w-[40px] px-4 py-2 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Trước</span>
          </button>

          <button
            type="button"
            onClick={onNextSegment}
            className="es-pressable min-h-[44px] min-w-[40px] px-4 py-2 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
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
        onPauseMedia={onPauseMedia}
      />
    </div>
  );
}
