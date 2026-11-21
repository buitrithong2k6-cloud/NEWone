import { FolderOpen, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocalLessonModal } from './components/LocalLessonModal';
import { MediaPlayerCard } from './components/MediaPlayerCard';
import { MobileWorkspace } from './components/MobileWorkspace';
import { SentenceList } from './components/SentenceList';
import { SentenceStage } from './components/SentenceStage';
import { SpeakingStudio } from './components/SpeakingStudio';
import { Toolbar } from './components/Toolbar';
import { TopNav } from './components/TopNav';
import { useIsMobile } from './hooks/useIsMobile';
import {
  deleteLocalLessonEntry,
  loadAllLessonEntries,
  resolveLessonEntry,
  upsertLocalLessonEntry,
} from './services/lessonLoader';
import { storageService } from './services/storageService';
import {
  LessonListEntry,
  LoadedLesson,
  MobilePracticeTab,
  PlaybackMode,
  PlaybackSpeed,
  SegmentFeedbackMap,
  SelectedWordInfo,
} from './types/lesson';
import { findSegmentIndexAtTime, getActiveWordIndex } from './utils/syncEngine';

export default function App() {
  const isMobile = useIsMobile();

  // Strictly separated: unified lesson list vs currently selected lesson ID
  const [allLessons, setAllLessons] = useState<LessonListEntry[]>([]);
  const [currentLessonId, setCurrentLessonId] = useState<string>('');
  const [loadedLesson, setLoadedLesson] = useState<LoadedLesson | null>(null);
  const [isLoadingLesson, setIsLoadingLesson] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLocalModalOpen, setIsLocalModalOpen] = useState<boolean>(false);

  // Active segment & mobile tab
  const [activeSegmentId, setActiveSegmentId] = useState<string>('');
  const [mobileTab, setMobileTab] = useState<MobilePracticeTab>('practice');
  const [feedbackMap, setFeedbackMap] = useState<SegmentFeedbackMap>({});

  // Toolbar controls
  const [showIPA, setShowIPA] = useState<boolean>(true);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [isRepeat, setIsRepeat] = useState<boolean>(false);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('stop_at_end');
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);

  // HTML5 media & rAF karaoke sync state
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const allLessonsRef = useRef<LessonListEntry[]>([]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [mediaError, setMediaError] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [activeWordIndex, setActiveWordIndex] = useState<number>(-1);

  // Word selection (Task 3 ready) & Speaking Studio recording timer (Task 4 ready)
  const [selectedWord, setSelectedWord] = useState<SelectedWordInfo | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    allLessonsRef.current = allLessons;
  }, [allLessons]);

  useEffect(() => {
    return () => {
      for (const entry of allLessonsRef.current) {
        const url = entry.localLoaded?.objectUrlToRevoke;
        if (url) {
          URL.revokeObjectURL(url);
        }
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const applyActiveLesson = useCallback((entryId: string, nextLesson: LoadedLesson) => {
    const firstSegment = nextLesson.data.segments[0];

    setCurrentLessonId(entryId);
    setLoadedLesson(nextLesson);
    setActiveSegmentId(firstSegment?.id ?? '');
    setMobileTab('practice');
    setFeedbackMap({});
    setSelectedWord(null);
    setIsPlaying(false);
    setMediaError(false);
    setCurrentTime(firstSegment?.startTime ?? 0);
    setDuration(
      nextLesson.data.segments.length > 0
        ? nextLesson.data.segments[nextLesson.data.segments.length - 1].endTime
        : 0,
    );
    setActiveWordIndex(-1);
    setIsRecording(false);
    setRecordingSeconds(0);

    storageService.saveLastLessonId(entryId);
  }, []);

  const loadInitialLessons = useCallback(async () => {
    setIsLoadingLesson(true);
    setLoadError(null);
    try {
      for (const prev of allLessonsRef.current) {
        const oldUrl = prev.localLoaded?.objectUrlToRevoke;
        if (oldUrl) {
          URL.revokeObjectURL(oldUrl);
        }
      }

      const entries = await loadAllLessonEntries();
      setAllLessons(entries);

      if (entries.length === 0) {
        setCurrentLessonId('');
        setLoadedLesson(null);
        setIsLoadingLesson(false);
        return;
      }

      const lastId = storageService.getLastLessonId();
      const targetEntry = entries.find((item) => item.id === lastId) ?? entries[0];
      const resolved = await resolveLessonEntry(targetEntry);
      applyActiveLesson(targetEntry.id, resolved);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể tải danh sách bài học.';
      setLoadError(message);
    } finally {
      setIsLoadingLesson(false);
    }
  }, [applyActiveLesson]);

  useEffect(() => {
    void loadInitialLessons();
  }, [loadInitialLessons]);

  const handleSelectLessonById = useCallback(
    async (lessonId: string) => {
      if (lessonId === currentLessonId) return;
      const targetEntry = allLessons.find((item) => item.id === lessonId);
      if (!targetEntry) return;

      if (mediaRef.current && isPlaying) {
        mediaRef.current.pause();
      }

      setIsLoadingLesson(true);
      setLoadError(null);
      try {
        const resolved = await resolveLessonEntry(targetEntry);
        applyActiveLesson(targetEntry.id, resolved);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Không thể nạp bài học đã chọn.';
        showToast(message);
      } finally {
        setIsLoadingLesson(false);
      }
    },
    [allLessons, currentLessonId, isPlaying, applyActiveLesson, showToast],
  );

  const handleLocalLessonLoaded = useCallback(
    (newEntry: LessonListEntry) => {
      if (!newEntry.localLoaded) return;
      setAllLessons((prev) => upsertLocalLessonEntry(prev, newEntry));
      applyActiveLesson(newEntry.id, newEntry.localLoaded);
      showToast(`Đã lưu & mở bài học từ máy: ${newEntry.title}`);
    },
    [applyActiveLesson, showToast],
  );

  const handleDeleteCurrentLocalLesson = useCallback(async () => {
    const targetEntry = allLessons.find((item) => item.id === currentLessonId);
    if (!targetEntry || targetEntry.source !== 'local') return;

    if (mediaRef.current && isPlaying) {
      mediaRef.current.pause();
    }

    try {
      await deleteLocalLessonEntry(targetEntry);
      const remaining = allLessons.filter((item) => item.id !== targetEntry.id);
      setAllLessons(remaining);

      if (remaining.length === 0) {
        setCurrentLessonId('');
        setLoadedLesson(null);
        setActiveSegmentId('');
        setIsPlaying(false);
        setActiveWordIndex(-1);
        showToast(`Đã xóa bài học "${targetEntry.title}" khỏi bộ nhớ máy.`);
        return;
      }

      const nextEntry = remaining[0];
      setIsLoadingLesson(true);
      const resolved = await resolveLessonEntry(nextEntry);
      applyActiveLesson(nextEntry.id, resolved);
      showToast(`Đã xóa bài học "${targetEntry.title}" khỏi bộ nhớ máy.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Không thể xóa bài học từ máy.';
      showToast(message);
    } finally {
      setIsLoadingLesson(false);
    }
  }, [allLessons, currentLessonId, isPlaying, applyActiveLesson, showToast]);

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
    if (!isPlaying || !activeSegment) {
      return;
    }

    let rafId = 0;
    let lastTimeSyncMs = 0;
    let lastWordIdx = -2;

    const tick = (timestampMs: number) => {
      const media = mediaRef.current;
      if (!media || media.paused || media.ended) {
        return;
      }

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
          setSelectedWord(null);
        } else if (activeSegmentIndex + 1 < segments.length) {
          const nextSeg = segments[activeSegmentIndex + 1];
          if (now >= nextSeg.startTime - 0.05) {
            setActiveSegmentId(nextSeg.id);
            setSelectedWord(null);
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
  }, [isPlaying, activeSegment, activeSegmentIndex, segments, isRepeat, playbackMode]);

  // Recording timer cap (30s per SPEC)
  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        if (prev >= 29) {
          setIsRecording(false);
          showToast('Đã đạt giới hạn 30 giây thu âm.');
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRecording, showToast]);

  const playFromTime = useCallback(
    (targetTime: number) => {
      const media = mediaRef.current;
      if (!media || mediaError) {
        showToast('Chưa có file media để phát. Hãy thêm file vào thư mục bài học hoặc chọn từ máy.');
        return;
      }

      media.playbackRate = playbackSpeed;
      media.currentTime = Math.max(0, targetTime);
      setCurrentTime(Math.max(0, targetTime));

      const playPromise = media.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          setIsPlaying(false);
          showToast('Trình duyệt chặn tự phát âm thanh. Hãy chạm lại nút Play.');
        });
      }
    },
    [mediaError, playbackSpeed, showToast],
  );

  const handleTogglePlay = useCallback(() => {
    if (!activeSegment) return;
    const media = mediaRef.current;
    if (!media || mediaError) {
      showToast('Chưa có file media hợp lệ. Chọn "Mở từ máy" để nạp file .mp3/.mp4 + .json.');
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
  }, [activeSegment, isPlaying, mediaError, playFromTime, showToast]);

  const handleSelectSegment = useCallback(
    (segmentId: string) => {
      const target = segments.find((s) => s.id === segmentId);
      if (!target) return;

      setActiveSegmentId(segmentId);
      setSelectedWord(null);
      setIsRecording(false);
      setRecordingSeconds(0);
      setActiveWordIndex(-1);
      setCurrentTime(target.startTime);

      if (mediaRef.current && !mediaError) {
        playFromTime(target.startTime);
      }
    },
    [segments, mediaError, playFromTime],
  );

  const handleReplaySegment = useCallback(
    (segmentId: string) => {
      const target = segments.find((s) => s.id === segmentId);
      if (!target) return;
      setActiveSegmentId(segmentId);
      playFromTime(target.startTime);
    },
    [segments, playFromTime],
  );

  const handlePrevSegment = useCallback(() => {
    if (segments.length <= 1 || activeSegmentIndex < 0) return;
    const prevSeg = segments[(activeSegmentIndex - 1 + segments.length) % segments.length];
    handleSelectSegment(prevSeg.id);
  }, [segments, activeSegmentIndex, handleSelectSegment]);

  const handleNextSegment = useCallback(() => {
    if (segments.length <= 1 || activeSegmentIndex < 0) return;
    const nextSeg = segments[(activeSegmentIndex + 1) % segments.length];
    handleSelectSegment(nextSeg.id);
  }, [segments, activeSegmentIndex, handleSelectSegment]);

  const handleSeekToTime = useCallback(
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
          setSelectedWord(null);
        }
        setActiveWordIndex(getActiveWordIndex(matchedSeg, seconds));
      } else if (activeSegment) {
        setActiveWordIndex(getActiveWordIndex(activeSegment, seconds));
      }
    },
    [mediaError, segments, activeSegmentId, activeSegment],
  );

  const handleToggleRecord = useCallback(() => {
    if (mediaRef.current && isPlaying) {
      mediaRef.current.pause();
      setIsPlaying(false);
    }
    setIsRecording((prev) => {
      if (prev) {
        setRecordingSeconds(0);
        showToast('Đã dừng thu âm mẫu (Gemini Audio chấm phát âm sẽ tích hợp ở Task 4).');
        return false;
      }
      setRecordingSeconds(0);
      return true;
    });
  }, [isPlaying, showToast]);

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

  const stats = useMemo(() => {
    const practicedValues = Object.values(feedbackMap);
    const completedCount = practicedValues.length;
    const averageAccuracy =
      completedCount > 0
        ? Math.round(
            practicedValues.reduce((acc, item) => acc + item.accuracy, 0) / completedCount,
          )
        : null;
    return { completedCount, averageAccuracy };
  }, [feedbackMap]);

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-[#0F1115] text-[#F1F5F9]">
      <TopNav
        allLessons={allLessons}
        currentLessonId={currentLessonId}
        activeLessonLevel={loadedLesson?.data.level}
        isLoadingLesson={isLoadingLesson}
        onSelectLesson={(lessonId) => {
          void handleSelectLessonById(lessonId);
        }}
        onDeleteCurrentLocalLesson={() => {
          void handleDeleteCurrentLocalLesson();
        }}
        onOpenLocalModal={() => setIsLocalModalOpen(true)}
      />

      {isLoadingLesson ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="flex items-center gap-3 text-sm text-[#94A3B8]">
            <Loader2 className="w-5 h-5 animate-spin text-[#6366F1]" />
            <span>Đang tải bài học...</span>
          </div>
        </main>
      ) : loadError ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181B22] border border-[#262A34] rounded-2xl p-6 text-center space-y-4">
            <h1 className="text-base font-semibold text-white">Không thể tải bài học</h1>
            <p className="text-xs text-[#FDA4AF] leading-relaxed">{loadError}</p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void loadInitialLessons();
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#12151B] hover:bg-[#262A34] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLocalModalOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Mở từ máy</span>
              </button>
            </div>
          </div>
        </main>
      ) : loadedLesson && activeSegment ? (
        isMobile ? (
          <MobileWorkspace
            loadedLesson={loadedLesson}
            segments={segments}
            activeSegment={activeSegment}
            activeSegmentIndex={activeSegmentIndex}
            activeTab={mobileTab}
            mediaRef={mediaRef}
            feedbackMap={feedbackMap}
            showIPA={showIPA}
            showTranslation={showTranslation}
            isRepeat={isRepeat}
            playbackMode={playbackMode}
            playbackSpeed={playbackSpeed}
            isPlaying={isPlaying}
            isMuted={isMuted}
            mediaError={mediaError}
            currentTime={currentTime}
            duration={duration}
            activeWordIndex={activeWordIndex}
            selectedWord={selectedWord}
            isRecording={isRecording}
            recordingSeconds={recordingSeconds}
            onChangeTab={setMobileTab}
            onToggleIPA={() => setShowIPA((prev) => !prev)}
            onToggleTranslation={() => setShowTranslation((prev) => !prev)}
            onToggleRepeat={() => setIsRepeat((prev) => !prev)}
            onChangePlaybackMode={setPlaybackMode}
            onChangeSpeed={setPlaybackSpeed}
            onSelectWord={setSelectedWord}
            onTogglePlay={handleTogglePlay}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onSeekToTime={handleSeekToTime}
            onMediaLoadedMetadata={handleMediaLoadedMetadata}
            onMediaPlayStateChange={handleMediaPlayStateChange}
            onMediaEnded={handleMediaEnded}
            onMediaError={handleMediaError}
            onSelectSegmentFromList={handleSelectSegment}
            onReplaySegment={handleReplaySegment}
            onPrevSegment={handlePrevSegment}
            onNextSegment={handleNextSegment}
            onToggleRecord={handleToggleRecord}
            onRequestCoachFeedback={() =>
              showToast('Bảng nhận xét 5 mục từ Gemini Audio sẽ được kích hoạt ở Task 4.')
            }
            onOpenLocalModal={() => setIsLocalModalOpen(true)}
          />
        ) : (
          /* Desktop & iPad Landscape (>= 768px): Fixed 2-column layout */
          <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-4 flex flex-row gap-4 lg:gap-5">
            {/* Left Column (35%) */}
            <aside className="w-[35%] min-w-[310px] max-w-[440px] h-full min-h-0 flex flex-col gap-3.5">
              <MediaPlayerCard
                mediaRef={mediaRef}
                mediaType={loadedLesson.data.mediaType}
                mediaUrl={loadedLesson.mediaUrl}
                mediaFileName={loadedLesson.data.mediaFile}
                folderName={loadedLesson.folder}
                isLocalSource={loadedLesson.source === 'local'}
                activeSegmentIndex={activeSegmentIndex + 1}
                totalSegments={segments.length}
                completedCount={stats.completedCount}
                averageAccuracy={stats.averageAccuracy}
                isPlaying={isPlaying}
                isMuted={isMuted}
                mediaError={mediaError}
                currentTime={currentTime}
                duration={duration}
                playbackSpeed={playbackSpeed}
                onTogglePlay={handleTogglePlay}
                onToggleMute={() => setIsMuted((prev) => !prev)}
                onSeekToTime={handleSeekToTime}
                onMediaLoadedMetadata={handleMediaLoadedMetadata}
                onMediaPlayStateChange={handleMediaPlayStateChange}
                onMediaEnded={handleMediaEnded}
                onMediaError={handleMediaError}
                onOpenLocalModal={() => setIsLocalModalOpen(true)}
              />

              <SentenceList
                segments={segments}
                activeSegmentId={activeSegment.id}
                feedbackMap={feedbackMap}
                onSelectSegment={handleSelectSegment}
                onReplaySegment={handleReplaySegment}
                onNextSegment={handleNextSegment}
              />
            </aside>

            {/* Right Column (65%) */}
            <section className="w-[65%] h-full min-h-0 flex flex-col gap-4 overflow-y-auto studio-scroll pr-0.5">
              <Toolbar
                showIPA={showIPA}
                showTranslation={showTranslation}
                isRepeat={isRepeat}
                playbackMode={playbackMode}
                playbackSpeed={playbackSpeed}
                onToggleIPA={() => setShowIPA((prev) => !prev)}
                onToggleTranslation={() => setShowTranslation((prev) => !prev)}
                onToggleRepeat={() => setIsRepeat((prev) => !prev)}
                onChangePlaybackMode={setPlaybackMode}
                onChangeSpeed={setPlaybackSpeed}
              />

              <SentenceStage
                segment={activeSegment}
                segmentIndex={activeSegmentIndex}
                cefrLevel={loadedLesson.data.level}
                feedback={feedbackMap[activeSegment.id]}
                showIPA={showIPA}
                showTranslation={showTranslation}
                isPlaying={isPlaying}
                activeWordIndex={activeWordIndex}
                selectedWord={selectedWord}
                onSelectWord={setSelectedWord}
                onTogglePlay={handleTogglePlay}
              />

              <SpeakingStudio
                segment={activeSegment}
                segmentIndex={activeSegmentIndex}
                feedback={feedbackMap[activeSegment.id]}
                isRecording={isRecording}
                recordingSeconds={recordingSeconds}
                onToggleRecord={handleToggleRecord}
                onRequestCoachFeedback={() =>
                  showToast('Bảng nhận xét 5 mục từ Gemini Audio sẽ được kích hoạt ở Task 4.')
                }
              />
            </section>
          </main>
        )
      ) : (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181B22] border border-[#262A34] rounded-2xl p-6 text-center space-y-4">
            <h1 className="text-base font-semibold text-white">Chưa có bài học nào</h1>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Thêm bài học vào thư mục <span className="font-mono text-[#CBD5E1]">public/lessons/</span>{' '}
              hoặc mở trực tiếp cặp file <span className="font-mono text-[#CBD5E1]">.mp3/.mp4 + .json</span>{' '}
              từ thiết bị.
            </p>
            <button
              type="button"
              onClick={() => setIsLocalModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Mở bài học từ máy</span>
            </button>
          </div>
        </main>
      )}

      <LocalLessonModal
        isOpen={isLocalModalOpen}
        onClose={() => setIsLocalModalOpen(false)}
        onLoaded={handleLocalLessonLoaded}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-4 z-50 max-w-sm rounded-xl bg-[#181B22] border border-[#6366F1]/50 px-4 py-3 text-xs font-medium text-[#E2E8F0] shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
