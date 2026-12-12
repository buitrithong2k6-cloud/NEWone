import {
  useGrammarStudio,
  type UseGrammarStudioOptions,
} from '../../hooks/useGrammarStudio';
import { GrammarLibraryView } from './GrammarLibraryView';
import { GrammarPracticeView } from './GrammarPracticeView';

export type GrammarStudioController = ReturnType<typeof useGrammarStudio>;

export interface GrammarWorkspaceProps extends UseGrammarStudioOptions {
  studio?: GrammarStudioController;
}

function GrammarWorkspaceContent({ studio }: { studio: GrammarStudioController }) {
  const {
    topicPacks,
    filteredTopicPacks,
    customFolders,
    activeTopic,
    activeTopicAttempts,
    selectedFolderId,
    setSelectedFolderId,
    filterMode,
    setFilterMode,
    currentQuestionIndex,
    setCurrentQuestionIndex,
    filteredQuestions,
    currentQuestion,
    draftAnswers,
    setDraftAnswer,
    isLoading,
    topicStatsById,
    overallStats,
    translationsByKey,
    diagnosesByKey,
    summariesByTopicId,
    openTopic,
    closeTopic,
    importTopicPackJson,
    deleteTopicPack,
    createCustomFolder,
    renameCustomFolder,
    deleteCustomFolder,
    moveTopicPackToFolder,
    submitAnswer,
    toggleBookmark,
    resetWrongAttempts,
    resetAllAttempts,
    requestTranslation,
    retryTranslation,
    requestDiagnosis,
    retryDiagnosis,
    requestTopicSummary,
    retryTopicSummary,
  } = studio;

  const activeStats = activeTopic
    ? topicStatsById[activeTopic.id] ?? {
        total: activeTopic.questions.length,
        answered: 0,
        correct: 0,
        wrong: 0,
        bookmarked: 0,
        progressPercent: 0,
        wrongPercent: 0,
      }
    : null;

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-canvas">
      {activeTopic && activeStats ? (
        <GrammarPracticeView
          topic={activeTopic}
          topicAttempts={activeTopicAttempts}
          topicStats={activeStats}
          filterMode={filterMode}
          onChangeFilterMode={setFilterMode}
          filteredQuestions={filteredQuestions}
          currentQuestionIndex={currentQuestionIndex}
          currentQuestion={currentQuestion}
          onSelectQuestionIndex={setCurrentQuestionIndex}
          draftAnswers={draftAnswers}
          onSetDraftAnswer={setDraftAnswer}
          onSubmitAnswer={submitAnswer}
          onToggleBookmark={toggleBookmark}
          onResetWrongAttempts={resetWrongAttempts}
          onResetAllAttempts={resetAllAttempts}
          translationsByKey={translationsByKey}
          diagnosesByKey={diagnosesByKey}
          summaryState={summariesByTopicId[activeTopic.id]}
          onRequestTranslation={requestTranslation}
          onRetryTranslation={retryTranslation}
          onRequestDiagnosis={requestDiagnosis}
          onRetryDiagnosis={retryDiagnosis}
          onRequestTopicSummary={requestTopicSummary}
          onRetryTopicSummary={retryTopicSummary}
          onBackToLibrary={closeTopic}
        />
      ) : (
        <GrammarLibraryView
          topicPacks={topicPacks}
          filteredTopicPacks={filteredTopicPacks}
          customFolders={customFolders}
          selectedFolderId={selectedFolderId}
          onSelectFolderId={setSelectedFolderId}
          topicStatsById={topicStatsById}
          overallStats={overallStats}
          isLoading={isLoading}
          onOpenTopic={openTopic}
          onImportTopicPackJson={importTopicPackJson}
          onDeleteTopicPack={deleteTopicPack}
          onCreateCustomFolder={createCustomFolder}
          onRenameCustomFolder={renameCustomFolder}
          onDeleteCustomFolder={deleteCustomFolder}
          onMoveTopicPackToFolder={moveTopicPackToFolder}
        />
      )}
    </div>
  );
}

function GrammarWorkspaceStandalone({
  onMutated,
  onNotify,
}: UseGrammarStudioOptions) {
  const studio = useGrammarStudio({ onMutated, onNotify });
  return <GrammarWorkspaceContent studio={studio} />;
}

export function GrammarWorkspace({
  studio,
  onMutated,
  onNotify,
}: GrammarWorkspaceProps) {
  if (studio) {
    return <GrammarWorkspaceContent studio={studio} />;
  }
  return <GrammarWorkspaceStandalone onMutated={onMutated} onNotify={onNotify} />;
}
