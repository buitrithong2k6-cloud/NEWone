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

  // Smoothly scroll to the currently active sentence when requested (e.g. switching to Mobile Danh sách tab)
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
        <div className="flex items-center justify-between gap-2 px-0.5 shrink-0">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-white">Segment List</h2>
            <span className="text-xs text-[#94A3B8] font-mono tabular-nums">
              {segments.length} câu
            </span>
          </div>
          <span className="text-[11px] text-[#64748B]">Chạm câu để phát</span>
        </div>
      )}

      {/* Scrollable segment items */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll space-y-2 pr-0.5">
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
              className={`w-full text-left rounded-xl p-3 border transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
                isActive
                  ? 'bg-[#6366F1]/12 border-[#6366F1]'
                  : 'bg-[#181B22] border-[#262A34] hover:border-[#363C4B]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {/* Status badge */}
                <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5 select-none">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[#6366F1] text-white'
                        : isPassed
                          ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                          : needsWork
                            ? 'bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/30'
                            : 'bg-[#262A34] text-[#94A3B8]'
                    }`}
                  >
                    {isActive ? (
                      idx + 1
                    ) : isPassed ? (
                      <Check className="w-3 h-3" />
                    ) : needsWork ? (
                      <AlertCircle className="w-3 h-3" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1 select-none">
                    <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          isActive ? 'text-[#A5B4FC]' : 'text-[#94A3B8]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                      <span className="font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatClock(segment.startTime)}–{formatClock(segment.endTime)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasScore && record ? (
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums ${
                            isPassed
                              ? 'text-[#34D399]'
                              : record.bestScore >= 50
                                ? 'text-[#FBBF24]'
                                : 'text-[#FCA5A5]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isPassed
                                ? 'bg-[#10B981]'
                                : record.bestScore >= 50
                                  ? 'bg-[#F59E0B]'
                                  : 'bg-[#F43F5E]'
                            }`}
                            aria-hidden="true"
                          />
                          {record.bestScore}%
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#64748B] whitespace-nowrap">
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
                          className="w-7 h-7 rounded-lg bg-[#262A34]/80 hover:bg-[#6366F1] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p
                    className={`text-[13px] leading-snug line-clamp-2 select-text ${
                      isActive ? 'text-white font-medium' : 'text-[#CBD5E1]'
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

      {/* Next segment button (used on Desktop left column) */}
      {!hideNextButton && nextIdx >= 0 && segments.length > 1 && (
        <button
          type="button"
          onClick={onNextSegment}
          className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#181B22] hover:bg-[#20242E] border border-[#262A34] text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
        >
          <span>Chuyển sang câu #{nextIdx + 1}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </section>
  );
}
