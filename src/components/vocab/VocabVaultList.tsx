import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Clock,
  FolderInput,
  FolderOpen,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AudioPlaybackState } from '../../services/pronunciationService';
import {
  formatDueStatusLabel,
  getFolderGroupById,
  isCardDue,
  resolveCardFolderId,
} from '../../services/vocabStorage';
import { VocabCard, VocabFilterKey, VocabFolder } from '../../types/vocab';
import { getCategoryVisualStyle } from './vocabStyleHelpers';

interface VocabVaultListProps {
  cards: VocabCard[];
  activeFilter: VocabFilterKey;
  selectedFolderId: string;
  selectedFolderLabel?: string;
  customFolders: VocabFolder[];
  allFolders: VocabFolder[];
  audioState: AudioPlaybackState;
  onChangeFilter: (filter: VocabFilterKey) => void;
  onResetFolderFilter?: () => void;
  onMoveCardToFolder: (cardId: string, folderId: string) => void | Promise<unknown>;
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
  selectedFolderId,
  selectedFolderLabel,
  customFolders,
  allFolders,
  audioState,
  onChangeFilter,
  onResetFolderFilter,
  onMoveCardToFolder,
  onPlayUsWord,
  onDeleteCard,
  onOpenAddModal,
}: VocabVaultListProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const folderById = useMemo(() => {
    const map = new Map<string, VocabFolder>();
    for (const folder of allFolders) {
      map.set(folder.id, folder);
    }
    return map;
  }, [allFolders]);

  const medicalFolders = useMemo(
    () => allFolders.filter((folder) => folder.group === 'medical'),
    [allFolders],
  );

  const generalFolders = useMemo(
    () => allFolders.filter((folder) => folder.group === 'general'),
    [allFolders],
  );

  const filteredCards = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (selectedFolderId && selectedFolderId !== 'all') {
          const cardFolderId = resolveCardFolderId(card);
          if (selectedFolderId === 'group:medical') {
            if (getFolderGroupById(cardFolderId, customFolders) !== 'medical') return false;
          } else if (selectedFolderId === 'group:general') {
            if (getFolderGroupById(cardFolderId, customFolders) !== 'general') return false;
          } else if (cardFolderId !== selectedFolderId) {
            return false;
          }
        }

        if (activeFilter === 'due' && !isCardDue(card, now)) return false;
        if (activeFilter === 'medical' && card.category !== 'medical') return false;
        if (activeFilter === 'phrase' && card.category !== 'phrase') return false;
        if (activeFilter === 'specialty' && card.category !== 'specialty') return false;

        if (!q) return true;
        return (
          card.term.toLowerCase().includes(q) ||
          card.contextualMeaning.toLowerCase().includes(q) ||
          card.domainLabel.toLowerCase().includes(q) ||
          card.contextSentence.toLowerCase().includes(q) ||
          (card.sourceLessonTitle?.toLowerCase().includes(q) ?? false)
        );
      })
      .map((card) => ({
        card,
        due: isCardDue(card, now),
        dueLabel: formatDueStatusLabel(card, now),
      }));
  }, [cards, activeFilter, selectedFolderId, customFolders, searchQuery]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2 studio-scroll select-none">
      <div className="max-w-[1040px] mx-auto w-full space-y-4">
        {/* Search Bar + Primary Add Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-ink-subtle pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm từ, cụm từ, nghĩa tiếng Việt hoặc câu ngữ cảnh..."
              aria-label="Tìm kiếm trong kho từ vựng"
              className="w-full min-h-[44px] rounded-2xl bg-surface-inset/70 border border-border-hairline focus:bg-surface focus:border-accent pl-10 pr-9 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-xl text-ink-subtle hover:text-ink flex items-center justify-center cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            data-tour="vocab-add"
            onClick={onOpenAddModal}
            className="min-h-[44px] px-5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-sm font-bold shadow-[var(--es-shadow-card)] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
                className={`min-h-[36px] px-4 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isActive
                    ? 'bg-pastel-lavender border-accent/60 text-pastel-lavender-fg'
                    : 'bg-surface border-border-hairline text-ink-muted hover:text-ink hover:border-accent/40'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Card Grid or Empty State */}
        {filteredCards.length === 0 ? (
          <div className="rounded-3xl bg-surface border border-border-hairline p-8 text-center shadow-[var(--es-shadow-card)]">
            <p className="text-sm font-bold text-ink">
              {cards.length === 0
                ? 'Chưa có từ vựng nào được lưu'
                : selectedFolderId !== 'all'
                  ? `Không có thẻ phù hợp trong "${selectedFolderLabel || selectedFolderId}"`
                  : 'Không tìm thấy thẻ từ phù hợp với bộ lọc hiện tại'}
            </p>
            <p className="mt-1.5 text-xs text-ink-subtle font-medium">
              {cards.length === 0
                ? 'Hãy bấm "+ Thêm từ / cụm từ" hoặc lưu từ trực tiếp trong lúc luyện Shadowing.'
                : 'Thử đổi từ khóa tìm kiếm, chọn chip lọc "Tất cả" hoặc quay về Tất cả thư mục.'}
            </p>
            {cards.length > 0 && selectedFolderId !== 'all' && onResetFolderFilter && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={onResetFolderFilter}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-accent" />
                  <span>Quay về Tất cả thư mục</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredCards.map(({ card, due, dueLabel }) => {
              const catStyle = getCategoryVisualStyle(card.category);
              const cardFolderId = resolveCardFolderId(card);
              const cardFolder = folderById.get(cardFolderId);
              const cardFolderName = cardFolder?.name ?? cardFolderId;
              const isUnknownFolder = !cardFolder;
              const usKey = `${card.id}:us`;
              const isLoadingUs = audioState.key === usKey && audioState.phase === 'loading';
              const isPlayingUs = audioState.key === usKey && audioState.phase === 'playing';
              const isConfirmingDelete = confirmDeleteId === card.id;

              return (
                <article
                  key={card.id}
                  className="rounded-3xl bg-surface border border-border-hairline hover:border-accent/40 p-4.5 flex flex-col justify-between gap-3.5 transition-colors shadow-[var(--es-shadow-card)]"
                >
                  <div>
                    {/* Card Top: Domain Badge + Due Status + 2-Step Delete */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold truncate min-w-0 ${catStyle.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${catStyle.dotClass}`} />
                        <span className="truncate">{card.domainLabel}</span>
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                                onDeleteCard(card.id);
                              }}
                              aria-label={`Xác nhận xóa thẻ ${card.term}`}
                              className="min-h-[36px] px-2.5 rounded-xl bg-pastel-rose hover:bg-incorrect/20 border border-incorrect/35 text-pastel-rose-fg text-xs font-bold inline-flex items-center justify-center cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                            >
                              Xóa?
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Hủy xóa thẻ ${card.term}`}
                              className="min-h-[36px] px-2.5 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-ink-muted hover:text-ink text-xs font-semibold inline-flex items-center justify-center cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                            >
                              Hủy
                            </button>
                          </>
                        ) : (
                          <>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold ${
                                due
                                  ? 'bg-pastel-mint border border-correct/30 text-pastel-mint-fg'
                                  : 'bg-surface-inset/70 border border-border-hairline text-ink-muted'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              <span>{dueLabel}</span>
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(card.id);
                              }}
                              aria-label={`Xóa thẻ ${card.term}`}
                              title="Xóa thẻ từ"
                              className="min-h-[36px] min-w-[36px] rounded-xl bg-surface-inset/70 hover:bg-incorrect/15 border border-border-hairline hover:border-incorrect/40 text-ink-subtle hover:text-incorrect flex items-center justify-center cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Term + IPA + POS */}
                    <div className="mt-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-en text-lg font-bold text-ink leading-snug break-words select-text">
                          {card.term}
                        </h3>
                        <span
                          data-no-lookup="true"
                          className="text-xs font-bold text-accent shrink-0 select-none"
                        >
                          {card.partOfSpeech}
                        </span>
                      </div>
                      {card.ipa && (
                        <p className="mt-1 font-mono text-xs text-ink-subtle font-medium select-none">
                          {card.ipa}
                        </p>
                      )}
                    </div>

                    {/* Meaning */}
                    <p
                      data-no-lookup="true"
                      className="mt-2.5 text-[13.5px] text-ink leading-relaxed line-clamp-2 font-medium select-none"
                    >
                      {card.contextualMeaning}
                    </p>

                    {/* Optional Medical indicator */}
                    {card.category === 'medical' && card.medicalBreakdown && (
                      <div
                        data-no-lookup="true"
                        className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-pastel-mint-fg font-semibold select-none"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Có phân tích thành tố Y khoa</span>
                      </div>
                    )}

                    {/* Folder Badge & Source Lesson Badge */}
                    <div
                      data-no-lookup="true"
                      className="mt-3 flex flex-wrap items-center gap-1.5 select-none"
                    >
                      <span
                        title={cardFolderName}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-inset/70 border border-border-hairline text-[11px] font-semibold text-ink-muted max-w-full"
                      >
                        <FolderOpen className="w-3 h-3 text-accent shrink-0" />
                        <span className="truncate max-w-[190px]">{cardFolderName}</span>
                      </span>

                      {card.sourceLessonTitle && (
                        <span
                          title={`Nguồn: ${card.sourceLessonTitle}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-inset/70 border border-border-hairline text-[11px] font-medium text-ink-subtle max-w-full"
                        >
                          <BookOpen className="w-3 h-3 text-accent shrink-0" />
                          <span className="truncate max-w-[180px]">{card.sourceLessonTitle}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick Move-to-Folder Control + Card Footer */}
                  <div className="space-y-2.5">
                    <div className="relative">
                      <label htmlFor={`move-folder-${card.id}`} className="sr-only">
                        Chuyển thư mục cho {card.term}
                      </label>
                      <FolderInput
                        className="w-3.5 h-3.5 text-ink-subtle pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <select
                        id={`move-folder-${card.id}`}
                        value={cardFolderId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          if (nextId && nextId !== cardFolderId) {
                            void onMoveCardToFolder(card.id, nextId);
                          }
                        }}
                        className="w-full min-h-[40px] appearance-none rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline hover:border-accent/50 pl-8 pr-8 py-1.5 text-xs font-semibold text-ink cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        {isUnknownFolder && (
                          <option value={cardFolderId}>{cardFolderName}</option>
                        )}
                        <optgroup label="Y khoa">
                          {medicalFolders.map((folder) => (
                            <option key={folder.id} value={folder.id}>
                              {folder.name}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Giao tiếp & Đời sống">
                          {generalFolders.map((folder) => (
                            <option key={folder.id} value={folder.id}>
                              {folder.name}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-ink-subtle pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Card Footer: US Speaker + Context snippet */}
                    <div className="pt-2.5 border-t border-border-hairline flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isLoadingUs}
                          onClick={() => onPlayUsWord(card)}
                          className={`min-h-[36px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-wait es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            isPlayingUs
                              ? 'bg-cta border-transparent text-cta-fg'
                              : isLoadingUs
                                ? 'bg-surface-inset/70 border-accent/60 text-ink'
                                : 'bg-surface-inset/70 hover:bg-surface border-border-hairline text-ink'
                          }`}
                          aria-label={`Nghe giọng Mỹ ${card.term}`}
                        >
                          {isLoadingUs ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-accent" />
                          )}
                          <span>US</span>
                        </button>
                      </div>

                      {card.contextSentence && (
                        <span
                          className="text-[11px] text-ink-subtle truncate min-w-0 flex-1 text-right font-medium select-text"
                          title={card.contextSentence}
                        >
                          “{card.contextSentence}”
                        </span>
                      )}
                    </div>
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
