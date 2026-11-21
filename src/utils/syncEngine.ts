import {
  LessonAdjustmentsMap,
  Segment,
  SegmentAdjustment,
  WordTimestamp,
} from '../types/lesson';

export interface EffectiveSegmentBounds {
  effectiveStart: number;
  effectiveEnd: number;
}

const MIN_SEGMENT_DURATION = 0.2;

export function roundSeconds(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getEffectiveBounds(
  segment: Segment,
  adjustment?: SegmentAdjustment,
): EffectiveSegmentBounds {
  const startDelta = adjustment?.startDelta ?? 0;
  const endDelta = adjustment?.endDelta ?? 0;

  const effectiveStart = Math.max(0, roundSeconds(segment.startTime + startDelta));
  const rawEnd = roundSeconds(segment.endTime + endDelta);
  const effectiveEnd = Math.max(roundSeconds(effectiveStart + MIN_SEGMENT_DURATION), rawEnd);

  return { effectiveStart, effectiveEnd };
}

export function cleanWordText(raw: string): string {
  return raw.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '').toLowerCase();
}

/**
 * Returns word tokens for rendering. Uses exact `segment.words` when available;
 * otherwise builds character-length-weighted fallback tokens across the segment.
 */
export function getSegmentWords(
  segment: Segment,
  adjustment?: SegmentAdjustment,
): WordTimestamp[] {
  if (segment.words && segment.words.length > 0) {
    return segment.words;
  }

  const rawWords = segment.text
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  if (rawWords.length === 0) {
    return [];
  }

  const { effectiveStart, effectiveEnd } = getEffectiveBounds(segment, adjustment);
  const totalDuration = Math.max(MIN_SEGMENT_DURATION, effectiveEnd - effectiveStart);

  const weights = rawWords.map((word) => Math.max(1, cleanWordText(word).length + 1));
  const totalWeight = weights.reduce((acc, weight) => acc + weight, 0);

  let cursor = effectiveStart;
  return rawWords.map((word, index) => {
    const share = (weights[index] / totalWeight) * totalDuration;
    const start = roundSeconds(cursor);
    const end = index === rawWords.length - 1 ? effectiveEnd : roundSeconds(cursor + share);
    cursor += share;
    return {
      text: word,
      start,
      end,
    };
  });
}

/**
 * 2-tier karaoke word synchronization:
 * - Tier 1: Exact matching against `segment.words` timestamps (with affine mapping when local adjustments exist).
 * - Tier 2: Character-length-weighted fallback estimation when `segment.words` is absent.
 */
export function getActiveWordIndex(
  segment: Segment,
  currentTime: number,
  adjustment?: SegmentAdjustment,
): number {
  const { effectiveStart, effectiveEnd } = getEffectiveBounds(segment, adjustment);

  if (currentTime < effectiveStart - 0.03 || currentTime > effectiveEnd + 0.05) {
    return -1;
  }

  const words = segment.words;

  // Tier 1: Exact word-level timestamps
  if (words && words.length > 0) {
    const origStart = segment.startTime;
    const origDuration = Math.max(MIN_SEGMENT_DURATION, segment.endTime - segment.startTime);
    const effDuration = Math.max(MIN_SEGMENT_DURATION, effectiveEnd - effectiveStart);

    // Map currentTime into original timestamp space when local adjustment is non-zero;
    // when startDelta === 0 && endDelta === 0, mappedTime === currentTime (100% exact).
    const hasAdjustment =
      (adjustment?.startDelta ?? 0) !== 0 || (adjustment?.endDelta ?? 0) !== 0;

    const mappedTime = hasAdjustment
      ? origStart + ((currentTime - effectiveStart) / effDuration) * origDuration
      : currentTime;

    let lastStartedIndex = -1;

    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      if (mappedTime >= word.start && mappedTime <= word.end) {
        return i;
      }
      if (mappedTime > word.end) {
        lastStartedIndex = i;
      }
    }

    // Smoothly keep the latest spoken word active during micro-pauses between words
    if (lastStartedIndex >= 0 && mappedTime <= words[words.length - 1].end + 0.15) {
      return lastStartedIndex;
    }

    return -1;
  }

  // Tier 2: Fallback character-length estimation
  const fallbackWords = getSegmentWords(segment, adjustment);
  if (fallbackWords.length === 0) {
    return -1;
  }

  const progress = Math.min(
    1,
    Math.max(0, (currentTime - effectiveStart) / Math.max(MIN_SEGMENT_DURATION, effectiveEnd - effectiveStart)),
  );

  const weights = fallbackWords.map((w) => Math.max(1, cleanWordText(w.text).length + 1));
  const totalWeight = weights.reduce((acc, weight) => acc + weight, 0);
  const targetWeight = progress * totalWeight;

  let accumulated = 0;
  for (let i = 0; i < fallbackWords.length; i += 1) {
    accumulated += weights[i];
    if (targetWeight <= accumulated) {
      return i;
    }
  }

  return fallbackWords.length - 1;
}

export function findSegmentIndexAtTime(
  segments: Segment[],
  currentTime: number,
  adjustments: LessonAdjustmentsMap,
): number {
  for (let i = 0; i < segments.length; i += 1) {
    const { effectiveStart, effectiveEnd } = getEffectiveBounds(
      segments[i],
      adjustments[segments[i].id],
    );
    if (currentTime >= effectiveStart && currentTime < effectiveEnd) {
      return i;
    }
  }
  return -1;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPreciseTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
}

export function formatDelta(delta: number): string {
  const rounded = roundSeconds(delta);
  if (rounded === 0) return '0.0s';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}s`;
}
