import { Segment, WordTimestamp } from '../types/lesson';

const MIN_SEGMENT_DURATION = 0.2;

export function roundSeconds(value: number): number {
  return Math.round(value * 100) / 100;
}

export function cleanWordText(raw: string): string {
  return raw.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '').toLowerCase();
}

/**
 * Returns word tokens for rendering. Uses exact `segment.words` when available;
 * otherwise builds character-length-weighted fallback tokens across [startTime, endTime].
 */
export function getSegmentWords(segment: Segment): WordTimestamp[] {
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

  const startTime = Math.max(0, segment.startTime);
  const endTime = Math.max(startTime + MIN_SEGMENT_DURATION, segment.endTime);
  const totalDuration = Math.max(MIN_SEGMENT_DURATION, endTime - startTime);

  const weights = rawWords.map((word) => Math.max(1, cleanWordText(word).length + 1));
  const totalWeight = weights.reduce((acc, weight) => acc + weight, 0);

  let cursor = startTime;
  return rawWords.map((word, index) => {
    const share = (weights[index] / totalWeight) * totalDuration;
    const start = roundSeconds(cursor);
    const end = index === rawWords.length - 1 ? roundSeconds(endTime) : roundSeconds(cursor + share);
    cursor += share;
    return {
      text: word,
      start,
      end,
    };
  });
}

/**
 * 2-tier karaoke word synchronization using exact timestamps from lesson.json:
 * - Tier 1: Exact matching against `segment.words` timestamps (100% precision).
 * - Tier 2: Character-length-weighted fallback estimation when `segment.words` is absent.
 */
export function getActiveWordIndex(segment: Segment, currentTime: number): number {
  const startTime = Math.max(0, segment.startTime);
  const endTime = Math.max(startTime + MIN_SEGMENT_DURATION, segment.endTime);

  if (currentTime < startTime - 0.03 || currentTime > endTime + 0.05) {
    return -1;
  }

  const words = segment.words;

  // Tier 1: Exact word-level timestamps
  if (words && words.length > 0) {
    let lastStartedIndex = -1;

    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      if (currentTime >= word.start && currentTime <= word.end) {
        return i;
      }
      if (currentTime > word.end) {
        lastStartedIndex = i;
      }
    }

    if (lastStartedIndex >= 0 && currentTime <= words[words.length - 1].end + 0.15) {
      return lastStartedIndex;
    }

    return -1;
  }

  // Tier 2: Fallback character-length estimation
  const fallbackWords = getSegmentWords(segment);
  if (fallbackWords.length === 0) {
    return -1;
  }

  const progress = Math.min(
    1,
    Math.max(0, (currentTime - startTime) / Math.max(MIN_SEGMENT_DURATION, endTime - startTime)),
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

export function findSegmentIndexAtTime(segments: Segment[], currentTime: number): number {
  for (let i = 0; i < segments.length; i += 1) {
    const startTime = Math.max(0, segments[i].startTime);
    const endTime = Math.max(startTime + MIN_SEGMENT_DURATION, segments[i].endTime);
    if (currentTime >= startTime && currentTime < endTime) {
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
