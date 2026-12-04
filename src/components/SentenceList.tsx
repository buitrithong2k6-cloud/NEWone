import { AlertCircle, ArrowRight, Check, RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Segment, SegmentPracticeStatus } from '../types/lesson';
import type { SentencePracticeMap, SentencePracticeRecord } from '../types/pronunciation';
import { formatClock } from '../utils/syncEngine';

interface SentenceListProps {
  segments: Segment[];
  activeSegmentId: string;
  practiceMap: SentencePracticeMap;
  autoScrollOnMount?: boolean;
  hideHeader?: boolean;
  hideNextButton?: boolean;
  onSelectSegment: (segmentId: string) => void;
  onReplaySegment: (segmentId: string) => void;
  onNextSegment: () => void;
}

function getSegmentStatus(record?: SentencePracticeRecord): SegmentPracticeStatus {
  if (!record || (!record.lastResult.isSpeechValid && record.bestScore === 0)) {
    return 'upcoming';
  }
  return record.completed ? 'passed' : 'needs_work';
}

export function SentenceList({
  segments,
  activeSegmentId,
  practiceMap,
  autoScrollOnMount = false,
  hideHeader = false,
  hideNextButton = false,
  onSelectSegment,
  onReplaySegment,
  onNextSegment,
}: SentenceListProps) {
  const activeItemRef = useRef<HTMLDivElement | null>(null);
  const activeIdx = segments.findIndex((s) => s.id === activeSegmentId);
  const nextIdx = segments.length > 0 ? (activeIdx + 1) % segments.length : -1;

  useEffect(() => {
    if (!autoScrollOnMount) return;
    const rafId = window.requestAnimationFrame(() => {
      activeItemRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [autoScrollOnMount, activeSegmentId]);

  return (
    <section
      aria-label="Danh sách câu luyện tập"
      className="flex-1 min-h-0 flex flex-col gap-2.5"
    >
      {!hideHeader && (
        <div
          data-no-lookup="true"
          className="flex items-center justify-between gap-2 px-0.5 shrink-0 select-none"
        >
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-bold text-ink">Segment List</h2>
            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {segments.length} câu
            </span>
          </div>
          <span className="text-[11px] text-ink-subtle">Chạm câu để phát</span>
        </div>
      )}

      {/* Scrollable segment items */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll space-y-2.5 pr-1 pb-[env(safe-area-inset-bottom)]">
        {segments.map((segment, idx) => {
          const isActive = segment.id === activeSegmentId;
          const record = practiceMap[String(segment.id)];
          const status = getSegmentStatus(record);
          const isPassed = status === 'passed';
          const needsWork = status === 'needs_work';
          const hasScore = status !== 'upcoming' && Boolean(record);

          return (
            <div
              key={segment.id}
              ref={isActive ? activeItemRef : null}
              onClick={() => {
                if (window.getSelection()?.toString().trim()) return;
                onSelectSegment(segment.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSegment(segment.id);
                }
              }}
              role="button"
              tabIndex={0}
              aria-current={isActive ? 'true' : undefined}
              className={`w-full text-left rounded-2xl p-3.5 border transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent shadow-xs ${
                isActive
                  ? 'bg-pastel-lavender/45 dark:bg-pastel-lavender border-accent/40 shadow-sm'
                  : 'bg-surface border-border-hairline hover:border-accent/40'
              }`}
            >
              <div className="flex items-start gap-3">
                {/* Status badge */}
                <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5 select-none">
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-mono font-bold tabular-nums shadow-xs ${
                      isActive
                        ? 'bg-cta text-cta-fg'
                        : isPassed
                          ? 'bg-pastel-mint text-pastel-mint-fg border border-correct/30'
                          : needsWork
                            ? 'bg-pastel-peach text-pastel-peach-fg border border-amber-500/30'
                            : 'bg-surface-inset border border-border-hairline text-ink-muted'
                    }`}
                  >
                    {isActive ? (
                      idx + 1
                    ) : isPassed ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : needsWork ? (
                      <AlertCircle className="w-3.5 h-3.5" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div
                    data-no-lookup="true"
                    className="flex items-center justify-between gap-2 mb-1.5 select-none"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 text-xs">
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          isActive ? 'text-accent' : 'text-ink-muted'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span aria-hidden="true" className="text-ink-subtle">
                        ·
                      </span>
                      <span className="font-mono text-ink-subtle tabular-nums whitespace-nowrap">
                        {formatClock(segment.startTime)}–{formatClock(segment.endTime)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {hasScore && record ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-xs font-bold tabular-nums shadow-xs ${
                            isPassed
                              ? 'bg-pastel-mint text-pastel-mint-fg'
                              : record.bestScore >= 50
                                ? 'bg-pastel-peach text-pastel-peach-fg'
                                : 'bg-pastel-rose text-pastel-rose-fg'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isPassed
                                ? 'bg-correct'
                                : record.bestScore >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-incorrect'
                            }`}
                            aria-hidden="true"
                          />
                          {record.bestScore}%
                        </span>
                      ) : (
                        <span className="text-xs text-ink-subtle whitespace-nowrap font-medium">
                          {isActive ? 'Đang luyện' : 'Chưa luyện'}
                        </span>
                      )}

                      {isActive && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReplaySegment(segment.id);
                          }}
                          aria-label={`Phát lại câu ${idx + 1}`}
                          className="w-7 h-7 rounded-xl bg-surface border border-border-hairline hover:bg-cta hover:text-cta-fg text-ink-muted flex items-center justify-center transition-all duration-150 cursor-pointer shadow-xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p
                    className={`text-[13.5px] leading-snug line-clamp-2 select-text ${
                      isActive ? 'text-ink font-semibold' : 'text-ink-muted'
                    }`}
                  >
                    {segment.text}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Next segment button */}
      {!hideNextButton && nextIdx >= 0 && segments.length > 1 && (
        <button
          type="button"
          data-no-lookup="true"
          onClick={onNextSegment}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-cta text-cta-fg hover:bg-cta-hover text-xs font-bold transition-all duration-150 flex items-center justify-center gap-2 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent shadow-sm"
        >
          <span>Chuyển sang câu #{nextIdx + 1}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </section>
  );
}
