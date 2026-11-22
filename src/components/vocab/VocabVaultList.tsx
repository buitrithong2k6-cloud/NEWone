import { useMemo, useState } from 'react';
import { Clock, Loader2, Plus, Search, Sparkles, Trash2, Volume2, X } from 'lucide-react';
import { AudioPlaybackState } from '../../services/pronunciationService';
import { formatDueStatusLabel, isCardDue } from '../../services/vocabStorage';
import { VocabCard, VocabFilterKey } from '../../types/vocab';
import { getCategoryVisualStyle } from './vocabStyleHelpers';

interface VocabVaultListProps {
  cards: VocabCard[];
  activeFilter: VocabFilterKey;
  audioState: AudioPlaybackState;
  onChangeFilter: (filter: VocabFilterKey) => void;
  onPlayUsWord: (card: VocabCard) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenAddModal: () => void;
}

const FILTER_CHIPS: { key: VocabFilterKey; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'due', label: 'Cần ôn' },
  { key: 'phrase', label: 'Cụm từ & Giới từ' },
  { key: 'medical', label: 'Y khoa' },
  { key: 'specialty', label: 'Chuyên ngành khác' },
];

export function VocabVaultList({
  cards,
  activeFilter,
  audioState,
  onChangeFilter,
  onPlayUsWord,
  onDeleteCard,
  onOpenAddModal,
}: VocabVaultListProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const now = Date.now();

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((card) => {
      if (activeFilter === 'due' && !isCardDue(card, now)) return false;
      if (activeFilter === 'medical' && card.category !== 'medical') return false;
      if (activeFilter === 'phrase' && card.category !== 'phrase') return false;
      if (activeFilter === 'specialty' && card.category !== 'specialty') return false;

      if (!q) return true;
      return (
        card.term.toLowerCase().includes(q) ||
        card.contextualMeaning.toLowerCase().includes(q) ||
        card.domainLabel.toLowerCase().includes(q) ||
        card.contextSentence.toLowerCase().includes(q)
      );
    });
  }, [cards, activeFilter, searchQuery, now]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2">
      <div className="max-w-[1040px] mx-auto w-full space-y-4">
        {/* Search Bar + Primary Add Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#64748B] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm từ, cụm từ, nghĩa tiếng Việt hoặc câu ngữ cảnh..."
              aria-label="Tìm kiếm trong kho từ vựng"
              className="w-full min-h-[42px] rounded-xl bg-[#161A23] border border-[#262C3A] focus:border-[#7C83FF] pl-10 pr-9 py-2 text-sm text-white placeholder-[#64748B] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-[#8F99B2] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="min-h-[42px] px-4 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] active:scale-[0.98] text-white text-sm font-semibold shadow-[0_4px_16px_rgba(99,102,241,0.3)] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm từ / cụm từ</span>
          </button>
        </div>

        {/* Horizontal Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {FILTER_CHIPS.map((chip) => {
            const isActive = activeFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onChangeFilter(chip.key)}
                className={`min-h-[34px] px-3.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#6366F1]/20 border-[#7C83FF] text-[#D5D8FF]'
                    : 'bg-[#161A23] border-[#262C3A] text-[#94A3B8] hover:text-white hover:border-[#363E52]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Card Grid or Empty State */}
        {filteredCards.length === 0 ? (
          <div className="rounded-2xl bg-[#161A23] border border-[#262C3A] p-8 text-center">
            <p className="text-sm font-semibold text-white">
              {cards.length === 0
                ? 'Chưa có từ vựng nào được lưu'
                : 'Không tìm thấy thẻ từ phù hợp với bộ lọc hiện tại'}
            </p>
            <p className="mt-1.5 text-xs text-[#8F99B2]">
              {cards.length === 0
                ? 'Hãy bấm "+ Thêm từ / cụm từ" hoặc lưu từ trực tiếp trong lúc luyện Shadowing.'
                : 'Thử đổi từ khóa tìm kiếm hoặc chọn chip lọc "Tất cả".'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredCards.map((card) => {
              const catStyle = getCategoryVisualStyle(card.category);
              const due = isCardDue(card, now);
              const dueLabel = formatDueStatusLabel(card, now);
              const usKey = `${card.id}:us`;
              const isLoadingUs = audioState.key === usKey && audioState.phase === 'loading';
              const isPlayingUs = audioState.key === usKey && audioState.phase === 'playing';

              return (
                <article
                  key={card.id}
                  className="rounded-2xl bg-[#161A23] border border-[#262C3A] hover:border-[#343D52] p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div>
                    {/* Card Top: Domain Badge + Due Status + Delete */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold truncate ${catStyle.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${catStyle.dotClass}`} />
                        <span className="truncate">{card.domainLabel}</span>
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            due
                              ? 'bg-[#10B981]/12 text-[#34D399]'
                              : 'bg-[#1D2230] text-[#8F99B2]'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{dueLabel}</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          aria-label={`Xóa thẻ ${card.term}`}
                          title="Xóa thẻ từ"
                          className="w-8 h-8 rounded-lg bg-[#1B202C] hover:bg-[#F43F5E]/15 text-[#7B8499] hover:text-[#F43F5E] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Term + IPA + POS */}
                    <div className="mt-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-lg font-bold text-white leading-snug break-words">
                          {card.term}
                        </h3>
                        <span className="text-[11px] font-medium text-[#7C83FF] shrink-0">
                          {card.partOfSpeech}
                        </span>
                      </div>
                      {card.ipa && (
                        <p className="mt-0.5 font-mono text-xs text-[#8F99B2]">{card.ipa}</p>
                      )}
                    </div>

                    {/* Meaning */}
                    <p className="mt-2.5 text-[13px] text-[#E2E8F0] leading-relaxed line-clamp-2">
                      {card.contextualMeaning}
                    </p>

                    {/* Optional Medical indicator */}
                    {card.category === 'medical' && card.medicalBreakdown && (
                      <div className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#34D399]">
                        <Sparkles className="w-3 h-3" />
                        <span>Có phân tích thành tố Y khoa</span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer: US Speaker + Context snippet */}
                  <div className="pt-2.5 border-t border-[#212736] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isLoadingUs}
                        onClick={() => onPlayUsWord(card)}
                        className={`min-h-[32px] px-3 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-wait ${
                          isPlayingUs
                            ? 'bg-[#6366F1]/25 border-[#7C83FF] text-white'
                            : isLoadingUs
                              ? 'bg-[#1C212E] border-[#6366F1]/60 text-[#CBD5E1]'
                              : 'bg-[#1C212E] hover:bg-[#242B3B] border-[#2C3447] text-[#CBD5E1]'
                        }`}
                        aria-label={`Nghe giọng Mỹ ${card.term}`}
                      >
                        {isLoadingUs ? (
                          <Loader2 className="w-3 h-3 animate-spin text-[#7C83FF]" />
                        ) : (
                          <Volume2 className="w-3 h-3 text-[#7C83FF]" />
                        )}
                        <span>US</span>
                      </button>
                    </div>

                    {card.contextSentence && (
                      <span
                        className="text-[11px] text-[#64748B] truncate max-w-[160px]"
                        title={card.contextSentence}
                      >
                        “{card.contextSentence}”
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
