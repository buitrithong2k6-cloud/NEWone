import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { UseVocabVaultReturn } from '../../hooks/useVocabVault';
import { VocabFilterKey, VocabSubTab } from '../../types/vocab';
import { AiVocabGeneratorModal } from '../AiVocabGeneratorModal';
import { VocabFlashcardStage } from './VocabFlashcardStage';
import { VocabVaultList } from './VocabVaultList';

interface VocabWorkspaceProps {
  isMobile: boolean;
  isActive: boolean;
  vault: UseVocabVaultReturn;
  onOpenApiKeyModal: () => void;
}

const DOMAIN_OPTIONS: { value: VocabFilterKey; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'due', label: 'Cần ôn' },
  { value: 'medical', label: 'Y khoa' },
  { value: 'phrase', label: 'Cụm từ & Giới từ' },
  { value: 'specialty', label: 'Chuyên ngành khác' },
];

export function VocabWorkspace({
  isMobile,
  isActive,
  vault,
  onOpenApiKeyModal,
}: VocabWorkspaceProps) {
  const [subTab, setSubTab] = useState<VocabSubTab>('srs');
  const [vaultFilter, setVaultFilter] = useState<VocabFilterKey>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  const activeDropdownValue = subTab === 'srs' ? vault.srsFilter : vaultFilter;

  const handleDropdownChange = (next: VocabFilterKey) => {
    if (subTab === 'srs') {
      vault.setSrsFilter(next);
    } else {
      setVaultFilter(next);
    }
  };

  const totalSession = vault.sessionTotal;
  const activeQueueCount = vault.sessionQueue.length;
  const currentCardNumber = activeQueueCount > 0 ? vault.currentCardIndex + 1 : 0;
  const progressPercent =
    totalSession > 0 ? Math.min(100, Math.round((vault.sessionCompleted / totalSession) * 100)) : 0;

  return (
    <section
      aria-label="Không gian Từ vựng và Flashcard SRS"
      className="flex-1 min-h-0 flex flex-col bg-canvas select-none"
    >
      {/* Sub-navigation bar */}
      <div className="shrink-0 border-b border-border-hairline bg-canvas">
        <div
          className={`mx-auto w-full px-3.5 sm:px-6 flex items-center justify-between gap-2 ${
            subTab === 'srs' ? 'max-w-[820px]' : 'max-w-[1088px]'
          }`}
        >
          <div className="flex items-center gap-5 sm:gap-6">
            <button
              type="button"
              onClick={() => setSubTab('srs')}
              className={`relative py-3 text-[13px] sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-md ${
                subTab === 'srs' ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span>Ôn tập (SRS)</span>
              {subTab === 'srs' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-accent" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSubTab('vault')}
              className={`relative py-3 text-[13px] sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-md ${
                subTab === 'vault' ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span>Kho từ vựng</span>
              <span className="px-2 py-0.5 rounded-xl bg-surface border border-border-hairline font-mono text-[11px] font-bold text-ink-muted tabular-nums shadow-xs">
                {vault.cards.length}
              </span>
              {subTab === 'vault' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-accent" />
              )}
            </button>
          </div>

          {/* Right Quick Domain Filter Dropdown */}
          <div className="relative shrink-0">
            <label htmlFor="vocab-domain-filter" className="sr-only">
              Lọc nhanh chuyên ngành
            </label>
            <span
              className="pointer-events-none w-2 h-2 rounded-full bg-correct absolute left-3.5 top-1/2 -translate-y-1/2 shadow-xs"
              aria-hidden="true"
            />
            <select
              id="vocab-domain-filter"
              value={activeDropdownValue}
              onChange={(e) => handleDropdownChange(e.target.value as VocabFilterKey)}
              className="min-h-[36px] appearance-none rounded-full bg-surface border border-border-hairline hover:border-accent/60 pl-8 pr-9 py-1 text-xs font-bold text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs transition-colors"
            >
              {DOMAIN_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-ink-subtle pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* SRS Progress Bar + Independent Prev/Next Card Controls */}
      {subTab === 'srs' && (
        <div className="shrink-0 px-3.5 sm:px-6 pt-3 pb-1">
          <div className="max-w-[780px] mx-auto w-full rounded-2xl bg-surface border border-border-hairline px-4 py-3 shadow-[var(--es-shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2.5">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-1.5 font-bold text-ink">
                  <Layers className="w-4 h-4 text-accent" />
                  <span>
                    Card{' '}
                    <strong className="font-mono text-ink tabular-nums font-bold">
                      {currentCardNumber}
                    </strong>{' '}
                    /{' '}
                    <span className="font-mono text-ink-muted tabular-nums font-semibold">
                      {activeQueueCount}
                    </span>
                  </span>
                </div>

                {activeQueueCount > 1 && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={vault.goPrevCard}
                      disabled={!vault.canGoPrev}
                      title="Xem thẻ trước (Phím ←)"
                      className="min-h-[30px] px-2.5 py-1 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span className="hidden xs:inline sm:inline">Thẻ trước</span>
                    </button>
                    <button
                      type="button"
                      onClick={vault.goNextCard}
                      disabled={!vault.canGoNext}
                      title="Xem thẻ sau (Phím →)"
                      className="min-h-[30px] px-2.5 py-1 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <span className="hidden xs:inline sm:inline">Thẻ sau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <span className="font-mono text-xs font-bold text-pastel-mint-fg tabular-nums ml-auto">
                {progressPercent}%{' '}
                <span className="font-sans font-medium text-ink-muted">hoàn thành</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-inset/70 overflow-hidden border border-border-hairline">
              <div
                className="h-full rounded-full bg-correct transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {subTab === 'srs' ? (
        <VocabFlashcardStage
          isMobile={isMobile}
          card={vault.currentCard}
          totalCardsInVault={vault.cards.length}
          isFlipped={vault.isFlipped}
          showContextSentence={vault.showContextSentence}
          audioState={vault.audioState}
          keyboardDisabled={!isActive || isAddModalOpen}
          canGoPrev={vault.canGoPrev}
          canGoNext={vault.canGoNext}
          onFlip={vault.flipCard}
          onToggleContext={vault.toggleContextSentence}
          onPrevCard={vault.goPrevCard}
          onNextCard={vault.goNextCard}
          onRate={(rating) => void vault.rateCurrentCard(rating)}
          onPlayUsWord={(card) => void vault.playCardUsAudio(card)}
          onPlayExample={(cardId, sentence, rate) =>
            void vault.playExampleUsAudio(cardId, sentence, rate)
          }
          onPracticeAll={vault.practiceAllCards}
          onOpenAddModal={() => setIsAddModalOpen(true)}
        />
      ) : (
        <VocabVaultList
          cards={vault.cards}
          activeFilter={vaultFilter}
          audioState={vault.audioState}
          onChangeFilter={setVaultFilter}
          onPlayUsWord={(card) => void vault.playCardUsAudio(card)}
          onDeleteCard={(id) => void vault.removeCard(id)}
          onOpenAddModal={() => setIsAddModalOpen(true)}
        />
      )}

      <AiVocabGeneratorModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSaveCards={vault.saveGeneratedCards}
        onOpenApiKeyModal={onOpenApiKeyModal}
      />
    </section>
  );
}
