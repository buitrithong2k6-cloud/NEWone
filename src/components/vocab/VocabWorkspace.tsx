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
      className="flex-1 min-h-0 flex flex-col bg-[#0B0E14]"
    >
      {/* Sub-navigation bar: Ôn tập (SRS) | Kho từ vựng (N) + Quick Domain Dropdown */}
      <div className="shrink-0 border-b border-[#232938]/70 bg-[#0B0E14]">
        <div
          className={`mx-auto w-full px-3.5 sm:px-6 flex items-center justify-between gap-2 ${
            subTab === 'srs' ? 'max-w-[820px]' : 'max-w-[1088px]'
          }`}
        >
          <div className="flex items-center gap-5 sm:gap-6">
            <button
              type="button"
              onClick={() => setSubTab('srs')}
              className={`relative py-3 text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'srs' ? 'text-white' : 'text-[#8F99B2] hover:text-[#CBD5E1]'
              }`}
            >
              <span>Ôn tập (SRS)</span>
              {subTab === 'srs' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#7C83FF]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSubTab('vault')}
              className={`relative py-3 text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
                subTab === 'vault' ? 'text-white' : 'text-[#8F99B2] hover:text-[#CBD5E1]'
              }`}
            >
              <span>Kho từ vựng</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#1A1F2B] border border-[#262C3A] font-mono text-[11px] text-[#94A3B8] tabular-nums">
                {vault.cards.length}
              </span>
              {subTab === 'vault' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#7C83FF]" />
              )}
            </button>
          </div>

          {/* Right Quick Domain Filter Dropdown */}
          <div className="relative shrink-0">
            <label htmlFor="vocab-domain-filter" className="sr-only">
              Lọc nhanh chuyên ngành
            </label>
            <span
              className="pointer-events-none w-2 h-2 rounded-full bg-[#34D399] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <select
              id="vocab-domain-filter"
              value={activeDropdownValue}
              onChange={(e) => handleDropdownChange(e.target.value as VocabFilterKey)}
              className="min-h-[34px] appearance-none rounded-full bg-[#161A23] border border-[#262C3A] hover:border-[#363E52] pl-7 pr-8 py-1 text-xs font-semibold text-[#E2E8F0] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#7C83FF]"
            >
              {DOMAIN_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#8F99B2] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* SRS Progress Bar + Independent Prev/Next Card Controls (shown in SRS tab) */}
      {subTab === 'srs' && (
        <div className="shrink-0 px-3.5 sm:px-6 pt-3 pb-1">
          <div className="max-w-[780px] mx-auto w-full rounded-xl bg-[#161A23] border border-[#262C3A] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-1.5 font-medium text-[#CBD5E1]">
                  <Layers className="w-3.5 h-3.5 text-[#7C83FF]" />
                  <span>
                    Card{' '}
                    <strong className="font-mono text-white tabular-nums">
                      {currentCardNumber}
                    </strong>{' '}
                    /{' '}
                    <span className="font-mono text-[#8F99B2] tabular-nums">
                      {activeQueueCount}
                    </span>
                  </span>
                </div>

                {activeQueueCount > 1 && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={vault.goPrevCard}
                      disabled={!vault.canGoPrev}
                      title="Xem thẻ trước (Phím ←)"
                      className="min-h-[28px] px-2 py-0.5 rounded-lg bg-[#1D2230] hover:bg-[#252C3D] border border-[#2C3448] text-[11px] font-semibold text-[#CBD5E1] inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span className="hidden xs:inline sm:inline">Thẻ trước</span>
                    </button>
                    <button
                      type="button"
                      onClick={vault.goNextCard}
                      disabled={!vault.canGoNext}
                      title="Xem thẻ sau (Phím →)"
                      className="min-h-[28px] px-2 py-0.5 rounded-lg bg-[#1D2230] hover:bg-[#252C3D] border border-[#2C3448] text-[11px] font-semibold text-[#CBD5E1] inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <span className="hidden xs:inline sm:inline">Thẻ sau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <span className="font-mono text-xs font-semibold text-[#34D399] tabular-nums ml-auto">
                {progressPercent}%{' '}
                <span className="font-sans font-normal text-[#8F99B2]">hoàn thành</span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1F2533] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399] transition-all duration-300"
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
