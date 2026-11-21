import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { LessonStatusFallback } from './components/LessonStatusFallback';
import { LocalLessonModal } from './components/LocalLessonModal';
import { SharedMediaPlayerProps } from './components/MediaPlayerCore';
import { MobileWorkspace } from './components/MobileWorkspace';
import { TopNav } from './components/TopNav';
import { WordLookupPopover } from './components/WordLookupPopover';
import { useIsMobile } from './hooks/useIsMobile';
import { useLessonLibrary } from './hooks/useLessonLibrary';
import { useMediaSync } from './hooks/useMediaSync';
import { useWordLookup } from './hooks/useWordLookup';
import { hasCustomGeminiApiKey } from './services/geminiDictionary';
import { LoadedLesson, MobilePracticeTab, SegmentFeedbackMap } from './types/lesson';

export default function App() {
  const isMobile = useIsMobile();

  const [isLocalModalOpen, setIsLocalModalOpen] = useState<boolean>(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [hasCustomApiKey, setHasCustomApiKey] = useState<boolean>(() => hasCustomGeminiApiKey());
  const [mobileTab, setMobileTab] = useState<MobilePracticeTab>('practice');
  const [showIPA, setShowIPA] = useState<boolean>(true);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [feedbackMap, setFeedbackMap] = useState<SegmentFeedbackMap>({});
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => setToastMessage(message), []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const mediaControlsRef = useRef<{
    pauseMedia: () => void;
    resetForLesson: (lesson: LoadedLesson | null) => void;
  }>({ pauseMedia: () => {}, resetForLesson: () => {} });

  const wordLookup = useWordLookup({
    onBeforeOpen: () => mediaControlsRef.current.pauseMedia(),
    onNotify: showToast,
  });

  const resetPracticeUi = useCallback(
    (lesson: LoadedLesson | null) => {
      mediaControlsRef.current.resetForLesson(lesson);
      wordLookup.closeLookup();
      setMobileTab('practice');
      setFeedbackMap({});
      setIsRecording(false);
      setRecordingSeconds(0);
    },
    [wordLookup.closeLookup],
  );

  const library = useLessonLibrary({
    onBeforeSwitch: () => mediaControlsRef.current.pauseMedia(),
    onLessonActivated: (lesson) => resetPracticeUi(lesson),
    onLessonCleared: () => resetPracticeUi(null),
    onNotify: showToast,
  });

  const handleSegmentChanged = useCallback(() => {
    wordLookup.closeLookup();
    setIsRecording(false);
    setRecordingSeconds(0);
  }, [wordLookup.closeLookup]);

  const media = useMediaSync({
    loadedLesson: library.loadedLesson,
    isMobile,
    onSegmentChanged: handleSegmentChanged,
    onNotify: showToast,
  });

  mediaControlsRef.current = { pauseMedia: media.pauseMedia, resetForLesson: media.resetForLesson };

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

  const handleToggleRecord = useCallback(() => {
    if (media.isPlaying) media.pauseMedia();
    setIsRecording((prev) => {
      setRecordingSeconds(0);
      if (prev) {
        showToast('Đã dừng thu âm mẫu (Gemini Audio chấm phát âm sẽ tích hợp ở Task 4).');
        return false;
      }
      return true;
    });
  }, [media, showToast]);

  const stats = useMemo(() => {
    const practiced = Object.values(feedbackMap);
    const completedCount = practiced.length;
    const averageAccuracy =
      completedCount > 0
        ? Math.round(practiced.reduce((acc, item) => acc + item.accuracy, 0) / completedCount)
        : null;
    return { completedCount, averageAccuracy };
  }, [feedbackMap]);

  const mediaPlayerProps: SharedMediaPlayerProps | null =
    library.loadedLesson && media.activeSegment
      ? {
          mediaRef: media.mediaRef,
          mediaType: library.loadedLesson.data.mediaType,
          mediaUrl: library.loadedLesson.mediaUrl,
          mediaFileName: library.loadedLesson.data.mediaFile,
          folderName: library.loadedLesson.folder,
          isLocalSource: library.loadedLesson.source === 'local',
          activeSegmentIndex: media.activeSegmentIndex + 1,
          totalSegments: media.segments.length,
          isPlaying: media.isPlaying,
          isMuted: media.isMuted,
          mediaError: media.mediaError,
          currentTime: media.currentTime,
          duration: media.duration,
          playbackSpeed: media.playbackSpeed,
          onTogglePlay: media.togglePlay,
          onToggleMute: media.toggleMute,
          onSeekToTime: media.seekToTime,
          onMediaLoadedMetadata: media.handleMediaLoadedMetadata,
          onMediaPlayStateChange: media.handleMediaPlayStateChange,
          onMediaEnded: media.handleMediaEnded,
          onMediaError: media.handleMediaError,
          onOpenLocalModal: () => setIsLocalModalOpen(true),
        }
      : null;

  const sharedPracticeProps =
    library.loadedLesson && media.activeSegment && mediaPlayerProps
      ? {
          mediaPlayerProps,
          cefrLevel: library.loadedLesson.data.level,
          segments: media.segments,
          activeSegment: media.activeSegment,
          activeSegmentIndex: media.activeSegmentIndex,
          feedbackMap,
          showIPA,
          showTranslation,
          isRepeat: media.isRepeat,
          playbackMode: media.playbackMode,
          playbackSpeed: media.playbackSpeed,
          activeWordIndex: media.activeWordIndex,
          selectedWord: wordLookup.selectedWord,
          isRecording,
          recordingSeconds,
          onToggleIPA: () => setShowIPA((prev) => !prev),
          onToggleTranslation: () => setShowTranslation((prev) => !prev),
          onToggleRepeat: media.toggleRepeat,
          onChangePlaybackMode: media.setPlaybackMode,
          onChangeSpeed: media.setPlaybackSpeed,
          onSelectWord: wordLookup.selectWord,
          onReplaySegment: media.replaySegment,
          onNextSegment: media.nextSegment,
          onToggleRecord: handleToggleRecord,
          onRequestCoachFeedback: () =>
            showToast('Bảng nhận xét 5 mục từ Gemini Audio sẽ được kích hoạt ở Task 4.'),
        }
      : null;

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-[#0F1115] text-[#F1F5F9]">
      <TopNav
        allLessons={library.allLessons}
        currentLessonId={library.currentLessonId}
        activeLessonLevel={library.loadedLesson?.data.level}
        isLoadingLesson={library.isLoadingLesson}
        hasCustomApiKey={hasCustomApiKey}
        onSelectLesson={(id) => void library.selectLessonById(id)}
        onDeleteCurrentLocalLesson={() => void library.deleteCurrentLocalLesson()}
        onOpenLocalModal={() => setIsLocalModalOpen(true)}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
      />

      {library.isLoadingLesson ? (
        <LessonStatusFallback
          mode="loading"
          onRetry={() => void library.reloadLibrary()}
          onOpenLocalModal={() => setIsLocalModalOpen(true)}
        />
      ) : library.loadError ? (
        <LessonStatusFallback
          mode="error"
          errorMessage={library.loadError}
          onRetry={() => void library.reloadLibrary()}
          onOpenLocalModal={() => setIsLocalModalOpen(true)}
        />
      ) : sharedPracticeProps ? (
        isMobile ? (
          <MobileWorkspace
            {...sharedPracticeProps}
            activeTab={mobileTab}
            onChangeTab={setMobileTab}
            onSelectSegmentFromList={media.selectSegment}
            onPrevSegment={media.prevSegment}
          />
        ) : (
          <DesktopWorkspace
            {...sharedPracticeProps}
            completedCount={stats.completedCount}
            averageAccuracy={stats.averageAccuracy}
            onSelectSegment={media.selectSegment}
          />
        )
      ) : (
        <LessonStatusFallback
          mode="empty"
          onRetry={() => void library.reloadLibrary()}
          onOpenLocalModal={() => setIsLocalModalOpen(true)}
        />
      )}

      <WordLookupPopover
        isMobile={isMobile}
        selectedWord={wordLookup.selectedWord}
        result={wordLookup.result}
        isLoading={wordLookup.isLoading}
        error={wordLookup.error}
        playingAccent={wordLookup.playingAccent}
        isSaved={wordLookup.isSaved}
        onClose={wordLookup.closeLookup}
        onRetry={wordLookup.retryLookup}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onPlayAccent={(accent) => void wordLookup.playAccent(accent)}
        onToggleSave={wordLookup.toggleSaveWord}
      />

      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onSaved={(hasKey) => {
          setHasCustomApiKey(hasKey);
          showToast(hasKey ? 'Đã lưu Gemini API Key cá nhân.' : 'Đã xóa API Key cá nhân.');
        }}
      />

      <LocalLessonModal
        isOpen={isLocalModalOpen}
        onClose={() => setIsLocalModalOpen(false)}
        onLoaded={library.addOrUpdateLocalLesson}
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
