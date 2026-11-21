import { RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LoadedLesson, PlaybackMode, PlaybackSpeed, Segment } from '../types/lesson';
import { findSegmentIndexAtTime, getActiveWordIndex } from '../utils/syncEngine';

interface UseMediaSyncOptions {
  loadedLesson: LoadedLesson | null;
  isMobile: boolean;
  onSegmentChanged?: () => void;
  onNotify: (message: string) => void;
}

export interface UseMediaSyncReturn {
  mediaRef: RefObject<HTMLMediaElement | null>;
  segments: Segment[];
  activeSegment: Segment | null;
  activeSegmentIndex: number;
  activeWordIndex: number;
  isPlaying: boolean;
  isMuted: boolean;
  mediaError: boolean;
  currentTime: number;
  duration: number;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  toggleRepeat: () => void;
  setPlaybackMode: (mode: PlaybackMode) => void;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;
  togglePlay: () => void;
  toggleMute: () => void;
  pauseMedia: () => void;
  resetForLesson: (lesson: LoadedLesson | null) => void;
  selectSegment: (segmentId: string) => void;
  replaySegment: (segmentId: string) => void;
  prevSegment: () => void;
  nextSegment: () => void;
  seekToTime: (seconds: number) => void;
  handleMediaLoadedMetadata: (durationSeconds: number) => void;
  handleMediaPlayStateChange: (playing: boolean) => void;
  handleMediaEnded: () => void;
  handleMediaError: () => void;
}

export function useMediaSync({
  loadedLesson,
  isMobile,
  onSegmentChanged,
  onNotify,
}: UseMediaSyncOptions): UseMediaSyncReturn {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [activeSegmentId, setActiveSegmentId] = useState<string>('');
  const [activeWordIndex, setActiveWordIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [mediaError, setMediaError] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isRepeat, setIsRepeat] = useState<boolean>(false);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('stop_at_end');
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);

  const segments = loadedLesson?.data.segments ?? [];

  const activeSegmentIndex = useMemo(() => {
    if (segments.length === 0) return -1;
    const found = segments.findIndex((s) => s.id === activeSegmentId);
    return found >= 0 ? found : 0;
  }, [segments, activeSegmentId]);

  const activeSegment = activeSegmentIndex >= 0 ? segments[activeSegmentIndex] : null;

  // Sync HTML5 playbackRate when speed, lesson, or layout viewport changes
  useEffect(() => {
    const media = mediaRef.current;
    if (media) {
      media.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, loadedLesson, isMobile]);

  // Smooth 60fps requestAnimationFrame loop for karaoke highlight & segment boundaries
  useEffect(() => {
    if (!isPlaying || !activeSegment) return;

    let rafId = 0;
    let lastTimeSyncMs = 0;
    let lastWordIdx = -2;

    const tick = (timestampMs: number) => {
      const media = mediaRef.current;
      if (!media || media.paused || media.ended) return;

      const now = media.currentTime;

      if (now >= activeSegment.endTime - 0.025) {
        if (isRepeat) {
          media.currentTime = activeSegment.startTime;
          setCurrentTime(activeSegment.startTime);
          const resetWord = getActiveWordIndex(activeSegment, activeSegment.startTime);
          lastWordIdx = resetWord;
          setActiveWordIndex(resetWord);
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        if (playbackMode === 'stop_at_end') {
          media.pause();
          media.currentTime = activeSegment.endTime;
          setCurrentTime(activeSegment.endTime);
          setIsPlaying(false);
          setActiveWordIndex(-1);
          return;
        }

        const matchedIdx = findSegmentIndexAtTime(segments, now);
        if (matchedIdx >= 0 && segments[matchedIdx].id !== activeSegment.id) {
          setActiveSegmentId(segments[matchedIdx].id);
          onSegmentChanged?.();
        } else if (activeSegmentIndex + 1 < segments.length) {
          const nextSeg = segments[activeSegmentIndex + 1];
          if (now >= nextSeg.startTime - 0.05) {
            setActiveSegmentId(nextSeg.id);
            onSegmentChanged?.();
          }
        }
      }

      const nextWordIdx = getActiveWordIndex(activeSegment, now);
      if (nextWordIdx !== lastWordIdx) {
        lastWordIdx = nextWordIdx;
        setActiveWordIndex(nextWordIdx);
      }

      if (timestampMs - lastTimeSyncMs >= 50) {
        lastTimeSyncMs = timestampMs;
        setCurrentTime(now);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    isPlaying,
    activeSegment,
    activeSegmentIndex,
    segments,
    isRepeat,
    playbackMode,
    onSegmentChanged,
  ]);

  const pauseMedia = useCallback(() => {
    const media = mediaRef.current;
    if (media && !media.paused) {
      media.pause();
    }
    setIsPlaying(false);
    setActiveWordIndex(-1);
  }, []);

  const resetForLesson = useCallback((lesson: LoadedLesson | null) => {
    const firstSeg = lesson?.data.segments[0];
    const lastSeg = lesson?.data.segments[lesson.data.segments.length - 1];
    setActiveSegmentId(firstSeg?.id ?? '');
    setIsPlaying(false);
    setMediaError(false);
    setCurrentTime(firstSeg?.startTime ?? 0);
    setDuration(lastSeg?.endTime ?? 0);
    setActiveWordIndex(-1);
  }, []);

  const playFromTime = useCallback(
    (targetTime: number) => {
      const media = mediaRef.current;
      if (!media || mediaError) {
        onNotify('Chưa có file media để phát. Hãy thêm file vào thư mục bài học hoặc chọn từ máy.');
        return;
      }

      media.playbackRate = playbackSpeed;
      media.currentTime = Math.max(0, targetTime);
      setCurrentTime(Math.max(0, targetTime));

      const playPromise = media.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          setIsPlaying(false);
          onNotify('Trình duyệt chặn tự phát âm thanh. Hãy chạm lại nút Play.');
        });
      }
    },
    [mediaError, playbackSpeed, onNotify],
  );

  const togglePlay = useCallback(() => {
    if (!activeSegment) return;
    const media = mediaRef.current;
    if (!media || mediaError) {
      onNotify('Chưa có file media hợp lệ. Chọn "Mở từ máy" để nạp file .mp3/.mp4 + .json.');
      return;
    }

    if (isPlaying) {
      media.pause();
      setIsPlaying(false);
      return;
    }

    const shouldRestartSegment =
      media.currentTime < activeSegment.startTime - 0.05 ||
      media.currentTime >= activeSegment.endTime - 0.08;

    playFromTime(shouldRestartSegment ? activeSegment.startTime : media.currentTime);
  }, [activeSegment, isPlaying, mediaError, playFromTime, onNotify]);

  const selectSegment = useCallback(
    (segmentId: string) => {
      const target = segments.find((s) => s.id === segmentId);
      if (!target) return;

      setActiveSegmentId(segmentId);
      setActiveWordIndex(-1);
      setCurrentTime(target.startTime);
      onSegmentChanged?.();

      if (mediaRef.current && !mediaError) {
        playFromTime(target.startTime);
      }
    },
    [segments, mediaError, playFromTime, onSegmentChanged],
  );

  const replaySegment = useCallback(
    (segmentId: string) => {
      const target = segments.find((s) => s.id === segmentId);
      if (!target) return;
      setActiveSegmentId(segmentId);
      playFromTime(target.startTime);
    },
    [segments, playFromTime],
  );

  const prevSegment = useCallback(() => {
    if (segments.length <= 1 || activeSegmentIndex < 0) return;
    const prev = segments[(activeSegmentIndex - 1 + segments.length) % segments.length];
    selectSegment(prev.id);
  }, [segments, activeSegmentIndex, selectSegment]);

  const nextSegment = useCallback(() => {
    if (segments.length <= 1 || activeSegmentIndex < 0) return;
    const next = segments[(activeSegmentIndex + 1) % segments.length];
    selectSegment(next.id);
  }, [segments, activeSegmentIndex, selectSegment]);

  const seekToTime = useCallback(
    (seconds: number) => {
      const media = mediaRef.current;
      if (media && !mediaError) {
        media.currentTime = seconds;
      }
      setCurrentTime(seconds);

      const matchedIdx = findSegmentIndexAtTime(segments, seconds);
      if (matchedIdx >= 0) {
        const matchedSeg = segments[matchedIdx];
        if (matchedSeg.id !== activeSegmentId) {
          setActiveSegmentId(matchedSeg.id);
          onSegmentChanged?.();
        }
        setActiveWordIndex(getActiveWordIndex(matchedSeg, seconds));
      } else if (activeSegment) {
        setActiveWordIndex(getActiveWordIndex(activeSegment, seconds));
      }
    },
    [mediaError, segments, activeSegmentId, activeSegment, onSegmentChanged],
  );

  const handleMediaLoadedMetadata = useCallback(
    (dur: number) => {
      setDuration(dur);
      setMediaError(false);
      if (mediaRef.current) {
        mediaRef.current.playbackRate = playbackSpeed;
      }
    },
    [playbackSpeed],
  );

  const handleMediaPlayStateChange = useCallback((playing: boolean) => {
    setIsPlaying(playing);
    if (!playing) {
      setActiveWordIndex(-1);
    }
  }, []);

  const handleMediaEnded = useCallback(() => {
    setIsPlaying(false);
    setActiveWordIndex(-1);
  }, []);

  const handleMediaError = useCallback(() => {
    setMediaError(true);
    setIsPlaying(false);
    setActiveWordIndex(-1);
  }, []);

  return {
    mediaRef,
    segments,
    activeSegment,
    activeSegmentIndex,
    activeWordIndex,
    isPlaying,
    isMuted,
    mediaError,
    currentTime,
    duration,
    isRepeat,
    playbackMode,
    playbackSpeed,
    toggleRepeat: useCallback(() => setIsRepeat((prev) => !prev), []),
    setPlaybackMode,
    setPlaybackSpeed,
    togglePlay,
    toggleMute: useCallback(() => setIsMuted((prev) => !prev), []),
    pauseMedia,
    resetForLesson,
    selectSegment,
    replaySegment,
    prevSegment,
    nextSegment,
    seekToTime,
    handleMediaLoadedMetadata,
    handleMediaPlayStateChange,
    handleMediaEnded,
    handleMediaError,
  };
}
