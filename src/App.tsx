import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { OnboardingGuideModal } from './components/OnboardingGuideModal';
import { SpotlightTourOverlay } from './components/guide/SpotlightTourOverlay';
import { TOUR_SCOPE_LABELS } from './components/guide/guideContent';
import { AppModeNav } from './components/AppModeNav';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { LessonStatusFallback } from './components/LessonStatusFallback';
import { LocalLessonModal } from './components/LocalLessonModal';
import { SharedMediaPlayerProps } from './components/MediaPlayerCore';
import { MobileWorkspace } from './components/MobileWorkspace';
import { ShadowingLessonBar } from './components/ShadowingLessonBar';
import { SyncBackupModal } from './components/SyncBackupModal';
import { VocabWorkspace } from './components/vocab/VocabWorkspace';
import { WordLookupPopover } from './components/WordLookupPopover';
import { SelectionLookupPill } from './components/SelectionLookupPill';
import { GrammarWorkspace } from './components/grammar/GrammarWorkspace';
import { ReadingWorkspace } from './components/reading/ReadingWorkspace';
import { WritingWorkspace } from './components/writing/WritingWorkspace';
import { useAuthSync } from './hooks/useAuthSync';
import { useIsMobile } from './hooks/useIsMobile';
import { useGlobalTextSelection } from './hooks/useGlobalTextSelection';
import { useLessonLibrary } from './hooks/useLessonLibrary';
import { useMediaSync } from './hooks/useMediaSync';
import { useOnboardingGuide } from './hooks/useOnboardingGuide';
import { usePronunciationPractice } from './hooks/usePronunciationPractice';
import { usePwaInstall } from './hooks/usePwaInstall';
import { useReadingStudio } from './hooks/useReadingStudio';
import { useTheme } from './hooks/useTheme';
import { useVocabVault, VocabCardSaveOptions } from './hooks/useVocabVault';
import { useWordLookup } from './hooks/useWordLookup';
import { useWritingStudio } from './hooks/useWritingStudio';
import { hasCustomGeminiApiKey } from './services/geminiDictionary';
import { stopWordPronunciation } from './services/pronunciationService';
import { resolveReadingFolderId } from './services/readingStorage';
import type { SyncMergeSummary } from './services/syncService';
import {
  getAllVocabFolders,
  resolveCardFolderId,
} from './services/vocabStorage';
import type { WordLookupResult } from './types/dictionary';
import { LoadedLesson, MobilePracticeTab } from './types/lesson';
import { AppMode } from './types/vocab';
import type { WritingHintItem } from './types/writing';

function isSelectionInsideEditableField(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea') {
    const inputEl = active as HTMLInputElement | HTMLTextAreaElement;
    if (
      typeof inputEl.selectionStart === 'number' &&
      typeof inputEl.selectionEnd === 'number' &&
      inputEl.selectionStart !== inputEl.selectionEnd
    ) {
      return true;
    }
  }
  return active.getAttribute('contenteditable') === 'true';
}

export default function App() {
  const isMobile = useIsMobile();
  const pwa = usePwaInstall();
  const { theme, toggleTheme } = useTheme();
  const [appMode, setAppMode] = useState<AppMode>('shadowing');
  const [isLocalModalOpen, setIsLocalModalOpen] = useState<boolean>(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const guide = useOnboardingGuide(appMode);
  const isGuideOverlayActive = guide.isQuickHelpOpen || guide.isTourActive;
  const hasModalOpen =
    isApiKeyModalOpen || isLocalModalOpen || isSyncModalOpen || isGuideOverlayActive;
  const [hasCustomApiKey, setHasCustomApiKey] = useState<boolean>(() => hasCustomGeminiApiKey());
  const [mobileTab, setMobileTab] = useState<MobilePracticeTab>('practice');
  const [showIPA, setShowIPA] = useState<boolean>(true);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => setToastMessage(message), []);

  const isApplyingCloudRef = useRef<boolean>(false);
  const triggerSyncRef = useRef<() => void>(() => {});
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const scheduleCloudSync = useCallback(() => {
    if (!isApplyingCloudRef.current) {
      triggerSyncRef.current();
    }
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const vocabVault = useVocabVault({
    onNotify: showToast,
    onMutated: scheduleCloudSync,
  });

  const handleSaveWritingHintToVocab = useCallback(
    async (hint: WritingHintItem, contextSentence: string) => {
      await vocabVault.saveGeneratedCards([
        {
          term: hint.en,
          ipa: '',
          partOfSpeech: hint.en.trim().includes(' ') ? 'phrase' : 'vocabulary',
          contextualMeaning: hint.vi,
          contextSentence: contextSentence || hint.vi,
          example: contextSentence || hint.en,
          category: hint.en.trim().includes(' ') ? 'phrase' : 'specialty',
          domainLabel: 'Writing Lab',
          isMedicalTerm: false,
        },
      ]);
    },
    [vocabVault.saveGeneratedCards],
  );

  const writing = useWritingStudio({
    onNotify: showToast,
    onSaveHintToVocab: handleSaveWritingHintToVocab,
    onMutated: scheduleCloudSync,
  });

  const readingStudio = useReadingStudio({
    isActive: appMode === 'reading',
    onNotify: showToast,
    onMutated: scheduleCloudSync,
  });

  const isReadingLookupLocked = appMode === 'reading' && readingStudio.isLookupLocked;
  const isGlobalLookupAllowed =
    !hasModalOpen &&
    !isReadingLookupLocked &&
    (appMode === 'shadowing' ||
      appMode === 'vocab' ||
      appMode === 'writing' ||
      appMode === 'reading' ||
      appMode === 'grammar');

  const globalSelection = useGlobalTextSelection(isGlobalLookupAllowed);

  const mediaControlsRef = useRef<{
    pauseMedia: () => void;
    resetForLesson: (lesson: LoadedLesson | null) => void;
  }>({ pauseMedia: () => {}, resetForLesson: () => {} });

  const lookupSaveOptionsRef = useRef<VocabCardSaveOptions>({ sourceType: 'lookup' });

  const handleToggleVocabFromLookup = useCallback(
    async (result: WordLookupResult, contextSentence: string, fallbackIpa?: string) => {
      return vocabVault.toggleSaveFromLookup(
        result,
        contextSentence,
        fallbackIpa,
        lookupSaveOptionsRef.current,
      );
    },
    [vocabVault.toggleSaveFromLookup],
  );

  const findSavedCard = useCallback(
    (term: string) => {
      const normalized = term.trim().toLowerCase();
      if (!normalized) return undefined;
      return vocabVault.cards.find(
        (card) => card.term.trim().toLowerCase() === normalized,
      );
    },
    [vocabVault.cards],
  );

  const wordLookup = useWordLookup({
    onBeforeOpen: () => mediaControlsRef.current.pauseMedia(),
    onNotify: showToast,
    savedCards: vocabVault.cards,
    findSavedCard,
    isTermInContextSaved: vocabVault.isTermInContextSaved,
    onToggleVocabCard: handleToggleVocabFromLookup,
  });

  useEffect(() => {
    if (isReadingLookupLocked || isGuideOverlayActive) {
      wordLookup.closeLookup();
      globalSelection.clearSelection();
    }
  }, [
    isReadingLookupLocked,
    isGuideOverlayActive,
    wordLookup.closeLookup,
    globalSelection.clearSelection,
  ]);

  const resetPracticeUi = useCallback(
    (lesson: LoadedLesson | null) => {
      mediaControlsRef.current.resetForLesson(lesson);
      wordLookup.closeLookup();
      setMobileTab('practice');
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
  }, [wordLookup.closeLookup]);

  const media = useMediaSync({
    loadedLesson: library.loadedLesson,
    lessonId: library.currentLessonId,
    isMobile,
    onSegmentChanged: handleSegmentChanged,
    onNotify: showToast,
  });

  mediaControlsRef.current = { pauseMedia: media.pauseMedia, resetForLesson: media.resetForLesson };

  const practice = usePronunciationPractice({
    lessonId: library.currentLessonId,
    segments: media.segments,
    activeSegment: media.activeSegment,
    isActive: appMode === 'shadowing',
    onBeforeRecord: () => {
      mediaControlsRef.current.pauseMedia();
      wordLookup.closeLookup();
    },
    onNotify: showToast,
    onMutated: scheduleCloudSync,
  });

  const handleCloudMerged = useCallback(
    async (summary: SyncMergeSummary) => {
      isApplyingCloudRef.current = true;
      try {
        await Promise.all([
          vocabVault.reload(),
          practice.reload(),
          writing.reload(),
          readingStudio.reload(),
        ]);
        setHasCustomApiKey(hasCustomGeminiApiKey());
        const totalChanges =
          summary.vocabAdded +
          summary.vocabUpdated +
          summary.practiceAdded +
          summary.practiceUpdated +
          summary.writingAdded +
          summary.writingUpdated +
          summary.readingAdded +
          summary.readingUpdated +
          summary.vocabFoldersAdded +
          summary.vocabFoldersUpdated +
          summary.readingFoldersAdded +
          summary.readingFoldersUpdated +
          summary.grammarPacksAdded +
          summary.grammarPacksUpdated +
          summary.grammarAttemptsAdded +
          summary.grammarAttemptsUpdated +
          summary.grammarFoldersAdded +
          summary.grammarFoldersUpdated;
        if (totalChanges > 0) {
          showToast(
            `Đã đồng bộ Cloud: +${summary.vocabAdded} mới / ${summary.vocabUpdated} cập nhật từ vựng · +${summary.practiceAdded} mới / ${summary.practiceUpdated} câu nói · +${summary.writingAdded} mới / ${summary.writingUpdated} bài viết · +${summary.readingAdded} mới / ${summary.readingUpdated} bài đọc · +${summary.grammarPacksAdded} mới / ${summary.grammarPacksUpdated} đề ngữ pháp.`,
          );
        }
      } finally {
        isApplyingCloudRef.current = false;
      }
    },
    [vocabVault.reload, practice.reload, writing.reload, readingStudio.reload, showToast],
  );

  const handleCloudThemeApplied = useCallback(
    (cloudTheme: 'light' | 'dark') => {
      if (cloudTheme !== themeRef.current) {
        isApplyingCloudRef.current = true;
        toggleTheme();
        window.setTimeout(() => {
          isApplyingCloudRef.current = false;
        }, 0);
      }
    },
    [toggleTheme],
  );

  const authSync = useAuthSync({
    theme,
    onDataMerged: handleCloudMerged,
    onThemeApplied: handleCloudThemeApplied,
    onNotify: showToast,
  });

  triggerSyncRef.current = authSync.triggerDebouncedSync;

  const handleToggleTheme = useCallback(() => {
    toggleTheme();
    if (!isApplyingCloudRef.current) {
      authSync.triggerDebouncedSync();
    }
  }, [toggleTheme, authSync.triggerDebouncedSync]);

  const handleChangeAppMode = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === appMode) return;
      stopWordPronunciation();
      if (appMode === 'shadowing') {
        mediaControlsRef.current.pauseMedia();
        wordLookup.closeLookup();
        practice.abortAndCleanup();
      }
      if (appMode === 'writing') {
        writing.stopAudio();
      }
      if (appMode === 'reading' || appMode === 'grammar') {
        wordLookup.closeLookup();
      }
      setAppMode(nextMode);
    },
    [appMode, wordLookup.closeLookup, practice.abortAndCleanup, writing.stopAudio],
  );


  const handleSyncDataMerged = useCallback(
    async (summary: SyncMergeSummary, sourceLabel: string) => {
      await Promise.all([
        vocabVault.reload(),
        practice.reload(),
        writing.reload(),
        readingStudio.reload(),
      ]);
      showToast(
        `Đã gộp từ ${sourceLabel}: +${summary.vocabAdded} mới / ${summary.vocabUpdated} cập nhật từ vựng · +${summary.practiceAdded} mới / ${summary.practiceUpdated} câu nói · +${summary.writingAdded} mới / ${summary.writingUpdated} bài viết · +${summary.readingAdded} mới / ${summary.readingUpdated} bài đọc · +${summary.grammarPacksAdded} mới / ${summary.grammarPacksUpdated} đề ngữ pháp.`,
      );
      authSync.triggerDebouncedSync();
    },
    [
      vocabVault.reload,
      practice.reload,
      writing.reload,
      readingStudio.reload,
      showToast,
      authSync.triggerDebouncedSync,
    ],
  );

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
          showIPA,
          showTranslation,
          isRepeat: media.isRepeat,
          playbackMode: media.playbackMode,
          onToggleIPA: () => setShowIPA((prev) => !prev),
          onToggleTranslation: () => setShowTranslation((prev) => !prev),
          onToggleRepeat: media.toggleRepeat,
          onChangePlaybackMode: media.setPlaybackMode,
          onChangeSpeed: media.setPlaybackSpeed,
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
          practice,
          showIPA,
          showTranslation,
          activeWordIndex: media.activeWordIndex,
          selectedWord: wordLookup.selectedWord,
          onSelectWord: wordLookup.selectWord,
          onReplaySegment: media.replaySegment,
          onNextSegment: media.nextSegment,
          onOpenApiKeyModal: () => setIsApiKeyModalOpen(true),
          onPauseMedia: media.pauseMedia,
        }
      : null;

  const allVocabFolders = useMemo(
    () => getAllVocabFolders(vocabVault.customFolders),
    [vocabVault.customFolders],
  );

  const currentSourceLessonTitle =
    appMode === 'shadowing'
      ? library.loadedLesson?.data.title
      : appMode === 'writing'
        ? writing.activeLesson?.title
        : appMode === 'reading'
          ? readingStudio.activePassage?.title
          : undefined;

  const savedLookupCard = useMemo(() => {
    if (!wordLookup.selectedWord) return undefined;
    const term =
      wordLookup.phraseResult?.phrase ||
      wordLookup.result?.word ||
      wordLookup.selectedWord.cleanWord;
    return (
      findSavedCard(term) ??
      findSavedCard(wordLookup.selectedWord.cleanWord)
    );
  }, [
    wordLookup.selectedWord,
    wordLookup.phraseResult,
    wordLookup.result,
    findSavedCard,
  ]);

  const savedLookupCardFolderId = useMemo(
    () => (savedLookupCard ? resolveCardFolderId(savedLookupCard) : undefined),
    [savedLookupCard],
  );

  const preferredVocabFolderId = useMemo(() => {
    if (appMode !== 'reading' || !readingStudio.activePassage) return undefined;
    const resolvedId = resolveReadingFolderId(readingStudio.activePassage);
    return allVocabFolders.some((folder) => folder.id === resolvedId)
      ? resolvedId
      : undefined;
  }, [appMode, readingStudio.activePassage, allVocabFolders]);

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink">
      <AppModeNav
        activeMode={appMode}
        dueCount={vocabVault.dueCount}
        hasCustomApiKey={hasCustomApiKey}
        theme={theme}
        user={authSync.user}
        syncStatus={authSync.syncStatus}
        onChangeMode={handleChangeAppMode}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenOnboarding={guide.openQuickHelp}
        onToggleTheme={handleToggleTheme}
      />

      {/* Shadowing Workspace: kept mounted via CSS hidden to preserve media & sentence state */}
      <div className={appMode === 'shadowing' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
        <ShadowingLessonBar
          allLessons={library.allLessons}
          currentLessonId={library.currentLessonId}
          activeLessonLevel={library.loadedLesson?.data.level}
          isLoadingLesson={library.isLoadingLesson}
          onSelectLesson={(id) => void library.selectLessonById(id)}
          onDeleteCurrentLocalLesson={() => void library.deleteCurrentLocalLesson()}
          onOpenLocalModal={() => setIsLocalModalOpen(true)}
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
      </div>

      {/* Vocabulary & SRS Flashcard Workspace */}
      {appMode === 'vocab' && (
        <VocabWorkspace
          isMobile={isMobile}
          isActive={appMode === 'vocab' && !hasModalOpen}
          vault={vocabVault}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        />
      )}

      {/* Vietnamese-to-English 3-Segment Writing Workspace */}
      {appMode === 'writing' && (
        <WritingWorkspace
          studio={writing}
          onSaveHintToVocab={handleSaveWritingHintToVocab}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        />
      )}

      {/* Reading Comprehension Workspace */}
      {appMode === 'reading' && (
        <ReadingWorkspace
          studio={readingStudio}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        />
      )}

      {/* Grammar Practice & AI Tutor Workspace */}
      {appMode === 'grammar' && (
        <GrammarWorkspace
          onMutated={scheduleCloudSync}
          onNotify={showToast}
        />
      )}

      <WordLookupPopover
        isMobile={isMobile}
        selectedWord={
          isReadingLookupLocked || isGuideOverlayActive ? null : wordLookup.selectedWord
        }
        result={wordLookup.result}
        phraseResult={wordLookup.phraseResult}
        isLoading={wordLookup.isLoading}
        error={wordLookup.error}
        audioStatus={wordLookup.audioStatus}
        isSaved={wordLookup.isSaved}
        folders={allVocabFolders}
        savedCard={wordLookup.savedCard ?? savedLookupCard}
        savedCardFolderId={savedLookupCardFolderId}
        preferredFolderId={preferredVocabFolderId}
        sourceLessonTitle={currentSourceLessonTitle}
        onClose={wordLookup.closeLookup}
        onRetry={wordLookup.retryLookup}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onPlayUs={() => void wordLookup.playUs()}
        onMoveCardToFolder={vocabVault.moveCardToFolder}
        onToggleSave={(targetFolderId) => {
          lookupSaveOptionsRef.current = {
            folderId: targetFolderId,
            sourceType: 'lookup',
            sourceLessonTitle: currentSourceLessonTitle,
          };
          wordLookup.toggleSaveWord();
        }}
      />

      {isGlobalLookupAllowed &&
        globalSelection.selectedText &&
        !wordLookup.selectedWord &&
        !isSelectionInsideEditableField() && (
        <SelectionLookupPill
          selectedText={globalSelection.selectedText}
          onLookup={() => {
            if (globalSelection.selectedText && !isSelectionInsideEditableField()) {
              wordLookup.selectWord({
                segmentId: 'global-selection',
                wordIndex: 0,
                text: globalSelection.selectedText,
                cleanWord: globalSelection.selectedText,
                contextSentence:
                  globalSelection.contextSentence || globalSelection.selectedText,
              });
              globalSelection.clearSelection();
            }
          }}
          onDismiss={globalSelection.clearSelection}
        />
      )}

      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onSaved={(hasKey) => {
          setHasCustomApiKey(hasKey);
          showToast(hasKey ? 'Đã lưu Gemini API Key cá nhân.' : 'Đã xóa API Key cá nhân.');
          if (authSync.syncApiKeyEnabled) {
            authSync.triggerDebouncedSync();
          }
        }}
      />

      <SyncBackupModal
        isOpen={isSyncModalOpen}
        pwa={pwa}
        authSync={authSync}
        onClose={() => setIsSyncModalOpen(false)}
        onDataMerged={handleSyncDataMerged}
        onNotify={showToast}
      />

      <LocalLessonModal
        isOpen={isLocalModalOpen}
        onClose={() => setIsLocalModalOpen(false)}
        onLoaded={library.addOrUpdateLocalLesson}
      />

      <OnboardingGuideModal
        isOpen={guide.isQuickHelpOpen}
        currentMode={appMode}
        autoToursEnabled={guide.autoToursEnabled}
        onClose={guide.closeQuickHelp}
        onStartCurrentScreenTour={guide.startCurrentScreenTour}
        onStartHeaderTour={() => guide.startTour('header')}
        onToggleAutoTours={guide.toggleAutoTours}
        onResetAllTours={guide.resetAllTours}
      />

      <SpotlightTourOverlay
        isOpen={guide.isTourActive}
        scopeLabel={TOUR_SCOPE_LABELS[guide.tourScope]}
        steps={guide.activeTourSteps}
        stepIndex={guide.tourStepIndex}
        autoToursEnabled={guide.autoToursEnabled}
        onNext={guide.nextTourStep}
        onPrev={guide.prevTourStep}
        onSkip={guide.skipTour}
        onFinish={guide.finishTour}
        onDisableAutoTours={guide.disableAutoTours}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-4 z-[1010] max-w-sm rounded-2xl bg-surface border border-hairline px-4 py-3 text-xs font-medium text-ink shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}