import type { useReadingStudio } from '../../hooks/useReadingStudio';
import { ReadingLibraryView } from './ReadingLibraryView';
import { ReadingPracticeView } from './ReadingPracticeView';

export type ReadingStudioController = ReturnType<typeof useReadingStudio>;

export interface ReadingWorkspaceProps {
  studio: ReadingStudioController;
  onOpenApiKeyModal: () => void;
}

export function ReadingWorkspace({ studio, onOpenApiKeyModal }: ReadingWorkspaceProps) {
  const {
    passages,
    filteredPassages,
    activePassage,
    isLoadingList,
    isProcessing,
    error,
    clearError,
    selectedFolderId,
    setSelectedFolderId,
    selectedGenre,
    setSelectedGenre,
    allFolders,
    folderSummaries,
    createCustomFolder,
    movePassageToFolder,
    practiceMode,
    elapsedSec,
    selectedAnswers,
    isSubmitted,
    activeEvidenceQuestionId,
    isLookupLocked,
    chatMessages,
    isChatLoading,
    chatError,
    sendChatMessage,
    clearChat,
    processAndSavePassage,
    createAndSaveFreePassage,
    openPassage,
    closePassage,
    deletePassage,
    setPracticeMode,
    selectAnswer,
    submitAttempt,
    resetAttempt,
    setActiveEvidenceQuestionId,
  } = studio;

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-canvas">
      {activePassage ? (
        <ReadingPracticeView
          passage={activePassage}
          practiceMode={practiceMode}
          elapsedSec={elapsedSec}
          selectedAnswers={selectedAnswers}
          isSubmitted={isSubmitted}
          activeEvidenceQuestionId={activeEvidenceQuestionId}
          isLookupLocked={isLookupLocked}
          chatMessages={chatMessages}
          isChatLoading={isChatLoading}
          chatError={chatError}
          onSendChatMessage={sendChatMessage}
          onClearChat={clearChat}
          onOpenApiKeyModal={onOpenApiKeyModal}
          onBackToLibrary={closePassage}
          onChangePracticeMode={setPracticeMode}
          onSelectAnswer={selectAnswer}
          onSubmitAttempt={submitAttempt}
          onResetAttempt={resetAttempt}
          onSelectEvidenceQuestion={setActiveEvidenceQuestionId}
        />
      ) : (
        <ReadingLibraryView
          passages={passages}
          filteredPassages={filteredPassages}
          isLoadingList={isLoadingList}
          isProcessing={isProcessing}
          error={error}
          selectedFolderId={selectedFolderId}
          onSelectFolderId={setSelectedFolderId}
          selectedGenre={selectedGenre}
          onSelectGenre={setSelectedGenre}
          allFolders={allFolders}
          folderSummaries={folderSummaries}
          onCreateCustomFolder={createCustomFolder}
          onMovePassageToFolder={movePassageToFolder}
          onClearError={clearError}
          onProcessWithAi={processAndSavePassage}
          onCreateFreePassage={createAndSaveFreePassage}
          onOpenPassage={openPassage}
          onDeletePassage={deletePassage}
          onOpenApiKeyModal={onOpenApiKeyModal}
        />
      )}
    </div>
  );
}
