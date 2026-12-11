import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  FolderPlus,
  Layers,
  MessageCircle,
  RotateCcw,
  Stethoscope,
} from 'lucide-react';
import { UseVocabVaultReturn } from '../../hooks/useVocabVault';
import { getAllVocabFolders } from '../../services/vocabStorage';
import { VocabFilterKey, VocabFolderGroup, VocabSubTab } from '../../types/vocab';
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

  const [isFolderMenuOpen, setIsFolderMenuOpen] = useState<boolean>(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [newFolderGroup, setNewFolderGroup] = useState<VocabFolderGroup>('medical');
  const [folderNameError, setFolderNameError] = useState<string | null>(null);
  const folderMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isFolderMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (folderMenuRef.current && !folderMenuRef.current.contains(event.target as Node)) {
        setIsFolderMenuOpen(false);
        setIsCreatingFolder(false);
        setFolderNameError(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFolderMenuOpen(false);
        setIsCreatingFolder(false);
        setFolderNameError(null);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFolderMenuOpen]);

  const allFolders = useMemo(
    () => getAllVocabFolders(vault.customFolders),
    [vault.customFolders],
  );

  const medicalSummaries = useMemo(
    () => vault.folderSummaries.filter((folder) => folder.group === 'medical'),
    [vault.folderSummaries],
  );

  const generalSummaries = useMemo(
    () => vault.folderSummaries.filter((folder) => folder.group === 'general'),
    [vault.folderSummaries],
  );

  const medicalGroupCounts = useMemo(
    () =>
      medicalSummaries.reduce(
        (acc, folder) => ({
          dueCount: acc.dueCount + folder.dueCount,
          totalCount: acc.totalCount + folder.totalCount,
        }),
        { dueCount: 0, totalCount: 0 },
      ),
    [medicalSummaries],
  );

  const generalGroupCounts = useMemo(
    () =>
      generalSummaries.reduce(
        (acc, folder) => ({
          dueCount: acc.dueCount + folder.dueCount,
          totalCount: acc.totalCount + folder.totalCount,
        }),
        { dueCount: 0, totalCount: 0 },
      ),
    [generalSummaries],
  );

  const activeScope = useMemo(() => {
    const id = vault.selectedFolderId;
    if (!id || id === 'all') {
      return {
        label: 'Tất cả thư mục',
        dueCount: vault.dueCount,
        totalCount: vault.cards.length,
      };
    }
    if (id === 'group:medical') {
      return {
        label: 'Nhóm: Y khoa',
        dueCount: medicalGroupCounts.dueCount,
        totalCount: medicalGroupCounts.totalCount,
      };
    }
    if (id === 'group:general') {
      return {
        label: 'Nhóm: Giao tiếp & Đời sống',
        dueCount: generalGroupCounts.dueCount,
        totalCount: generalGroupCounts.totalCount,
      };
    }
    const foundSummary = vault.folderSummaries.find((folder) => folder.id === id);
    if (foundSummary) {
      return {
        label: foundSummary.name,
        dueCount: foundSummary.dueCount,
        totalCount: foundSummary.totalCount,
      };
    }
    const foundFallback = allFolders.find((folder) => folder.id === id);
    return {
      label: foundFallback?.name ?? id,
      dueCount: vault.selectedFolderDueCount,
      totalCount: 0,
    };
  }, [
    vault.selectedFolderId,
    vault.dueCount,
    vault.cards.length,
    vault.folderSummaries,
    vault.selectedFolderDueCount,
    medicalGroupCounts,
    generalGroupCounts,
    allFolders,
  ]);

  const handleSelectFolder = (folderId: string) => {
    vault.setSelectedFolderId(folderId);
    setIsFolderMenuOpen(false);
    setIsCreatingFolder(false);
    setFolderNameError(null);
  };

  const handleSubmitCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setFolderNameError('Vui lòng nhập tên thư mục.');
      return;
    }
    const created = vault.createCustomFolder(trimmed, newFolderGroup);
    if (created) {
      vault.setSelectedFolderId(created.id);
      setNewFolderName('');
      setFolderNameError(null);
      setIsCreatingFolder(false);
      setIsFolderMenuOpen(false);
    }
  };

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

  const folderDropdownPanel = isFolderMenuOpen ? (
    <div
      role="listbox"
      aria-label="Chọn thư mục hoặc chương ôn tập"
      className="absolute left-0 top-full mt-2 w-[min(calc(100vw-1.75rem),420px)] bg-surface rounded-2xl border border-border-hairline shadow-[var(--es-shadow-float)] max-h-[65dvh] overflow-y-auto studio-scroll p-2 space-y-2"
    >
      {/* Root: All Folders */}
      <button
        type="button"
        role="option"
        aria-selected={vault.selectedFolderId === 'all'}
        onClick={() => handleSelectFolder('all')}
        className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
          vault.selectedFolderId === 'all'
            ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
            : 'bg-surface-inset/40 border-transparent hover:bg-surface-inset/70 text-ink'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 text-xs font-bold">
          <Layers className="w-4 h-4 text-accent shrink-0" />
          <span className="truncate">Tất cả thư mục</span>
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="px-2 py-0.5 rounded-lg bg-surface border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
            {vault.dueCount}/{vault.cards.length}
          </span>
          {vault.selectedFolderId === 'all' && (
            <Check className="w-3.5 h-3.5 text-accent shrink-0" />
          )}
        </span>
      </button>

      {/* Group: Medical */}
      <div className="space-y-1 pt-1">
        <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <Stethoscope className="w-3.5 h-3.5 text-correct shrink-0" />
          <span>Y khoa</span>
        </div>

        <button
          type="button"
          role="option"
          aria-selected={vault.selectedFolderId === 'group:medical'}
          onClick={() => handleSelectFolder('group:medical')}
          className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
            vault.selectedFolderId === 'group:medical'
              ? 'bg-pastel-mint border-correct/35 text-pastel-mint-fg'
              : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
          }`}
        >
          <span className="text-xs font-bold truncate">Tất cả nhóm Y khoa</span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
              {medicalGroupCounts.dueCount}/{medicalGroupCounts.totalCount}
            </span>
            {vault.selectedFolderId === 'group:medical' && (
              <Check className="w-3.5 h-3.5 text-correct shrink-0" />
            )}
          </span>
        </button>

        <div className="pl-3 space-y-1">
          {medicalSummaries.map((folder) => {
            const isSelected = vault.selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelectFolder(folder.id)}
                className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isSelected
                    ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                    : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
                }`}
              >
                <span className="text-xs font-semibold truncate">{folder.name}</span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                    {folder.dueCount}/{folder.totalCount}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Group: General / Daily Life */}
      <div className="space-y-1 pt-1">
        <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          <MessageCircle className="w-3.5 h-3.5 text-accent shrink-0" />
          <span>Giao tiếp &amp; Đời sống</span>
        </div>

        <button
          type="button"
          role="option"
          aria-selected={vault.selectedFolderId === 'group:general'}
          onClick={() => handleSelectFolder('group:general')}
          className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
            vault.selectedFolderId === 'group:general'
              ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
              : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
          }`}
        >
          <span className="text-xs font-bold truncate">
            Tất cả Giao tiếp &amp; Đời sống
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
              {generalGroupCounts.dueCount}/{generalGroupCounts.totalCount}
            </span>
            {vault.selectedFolderId === 'group:general' && (
              <Check className="w-3.5 h-3.5 text-accent shrink-0" />
            )}
          </span>
        </button>

        <div className="pl-3 space-y-1">
          {generalSummaries.map((folder) => {
            const isSelected = vault.selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelectFolder(folder.id)}
                className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isSelected
                    ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                    : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
                }`}
              >
                <span className="text-xs font-semibold truncate">{folder.name}</span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                    {folder.dueCount}/{folder.totalCount}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Create Folder Section */}
      <div className="pt-2 border-t border-border-hairline">
        {!isCreatingFolder ? (
          <button
            type="button"
            onClick={() => {
              setIsCreatingFolder(true);
              setFolderNameError(null);
            }}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline hover:border-accent/50 text-xs font-bold text-accent flex items-center gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <FolderPlus className="w-4 h-4 shrink-0" />
            <span>+ Tạo thư mục mới</span>
          </button>
        ) : (
          <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-2.5 space-y-2.5">
            <div>
              <label htmlFor="new-vocab-folder-name" className="sr-only">
                Tên thư mục mới
              </label>
              <input
                id="new-vocab-folder-name"
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => {
                  setNewFolderName(e.target.value);
                  if (folderNameError) setFolderNameError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmitCreateFolder();
                  }
                }}
                placeholder="Nhập tên thư mục (VD: Ch.03 Suffixes)..."
                className={`w-full min-h-[40px] rounded-xl bg-surface border px-3 py-1.5 text-xs font-medium text-ink placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors ${
                  folderNameError ? 'border-incorrect' : 'border-border-hairline'
                }`}
              />
              {folderNameError && (
                <p className="mt-1 text-[11px] font-semibold text-incorrect">
                  {folderNameError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setNewFolderGroup('medical')}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  newFolderGroup === 'medical'
                    ? 'bg-pastel-mint border-correct/35 text-pastel-mint-fg'
                    : 'bg-surface border-border-hairline text-ink-muted hover:text-ink'
                }`}
              >
                Y khoa
              </button>
              <button
                type="button"
                onClick={() => setNewFolderGroup('general')}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  newFolderGroup === 'general'
                    ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                    : 'bg-surface border-border-hairline text-ink-muted hover:text-ink'
                }`}
              >
                Đời sống
              </button>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsCreatingFolder(false);
                  setNewFolderName('');
                  setFolderNameError(null);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSubmitCreateFolder}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Lưu thư mục
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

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
          <div data-tour="vocab-tabs" className="flex items-center gap-5 sm:gap-6">
            <button
              type="button"
              onClick={() => setSubTab('srs')}
              className={`relative py-2.5 sm:py-3 [@media(max-height:520px)]:py-1.5 text-[13px] sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-md ${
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
              className={`relative py-2.5 sm:py-3 [@media(max-height:520px)]:py-1.5 text-[13px] sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded-md ${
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
          <div data-tour="vocab-domain-filter" className="relative shrink-0">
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
              className="min-h-[34px] sm:min-h-[36px] [@media(max-height:520px)]:min-h-[30px] appearance-none rounded-full bg-surface border border-border-hairline hover:border-accent/60 pl-8 pr-9 py-1 text-xs font-bold text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs transition-colors"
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

      {isMobile ? (
        /* Unified Compact Mobile Bar: Folder Scope + SRS Progress */
        <div className="shrink-0 border-b border-border-hairline bg-surface-inset/40 relative z-30">
          <div
            className={`mx-auto w-full px-3 py-1.5 [@media(max-height:520px)]:py-1 space-y-1.5 [@media(max-height:520px)]:space-y-0 ${
              subTab === 'srs' ? 'max-w-[820px]' : 'max-w-[1088px]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div ref={folderMenuRef} className="relative flex items-center gap-1.5 min-w-0 flex-1">
                <button
                  type="button"
                  data-tour="vocab-folder"
                  aria-expanded={isFolderMenuOpen}
                  aria-haspopup="listbox"
                  onClick={() => {
                    setIsFolderMenuOpen((prev) => !prev);
                    setFolderNameError(null);
                  }}
                  className={`min-h-[34px] [@media(max-height:520px)]:min-h-[30px] px-2.5 py-1 rounded-xl bg-surface border hover:border-accent/50 shadow-xs inline-flex items-center justify-between gap-1.5 min-w-0 max-w-full cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    isFolderMenuOpen ? 'border-accent/60' : 'border-border-hairline'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <FolderOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="text-xs font-bold text-ink truncate">
                      {activeScope.label}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1 shrink-0">
                    <span
                      title={`${activeScope.dueCount} cần ôn / ${activeScope.totalCount} tổng thẻ`}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-surface-inset/70 border border-border-hairline font-mono text-[10px] font-bold tabular-nums"
                    >
                      <span
                        className={
                          activeScope.dueCount > 0 ? 'text-pastel-mint-fg' : 'text-ink-muted'
                        }
                      >
                        {activeScope.dueCount}
                      </span>
                      <span className="text-ink-subtle">/</span>
                      <span className="text-ink-muted">{activeScope.totalCount}</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-ink-subtle transition-transform duration-150 ${
                        isFolderMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {vault.selectedFolderId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectFolder('all')}
                    title="Quay về Tất cả thư mục"
                    aria-label="Quay về Tất cả thư mục"
                    className="min-h-[34px] [@media(max-height:520px)]:min-h-[30px] px-2 py-1 rounded-xl bg-surface border border-border-hairline hover:border-accent/50 text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center shrink-0 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-accent" />
                  </button>
                )}

                {folderDropdownPanel}
              </div>

              {subTab === 'srs' && (
                <div className="inline-flex items-center gap-1 shrink-0">
                  <span className="text-[11px] font-bold text-ink-muted whitespace-nowrap px-1">
                    <span className="hidden [@media(min-width:420px)]:inline">Card </span>
                    <strong className="font-mono text-ink tabular-nums font-bold">
                      {currentCardNumber}
                    </strong>
                    /
                    <span className="font-mono text-ink-muted tabular-nums font-semibold">
                      {activeQueueCount}
                    </span>
                    <span className="hidden [@media(max-height:500px)]:inline font-mono text-pastel-mint-fg ml-1.5">
                      · {progressPercent}%
                    </span>
                  </span>

                  {activeQueueCount > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={vault.goPrevCard}
                        disabled={!vault.canGoPrev}
                        title="Xem thẻ trước (Phím ←)"
                        aria-label="Thẻ trước"
                        className="min-h-[34px] min-w-[34px] [@media(max-height:520px)]:min-h-[30px] [@media(max-height:520px)]:min-w-[30px] rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-ink inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={vault.goNextCard}
                        disabled={!vault.canGoNext}
                        title="Xem thẻ sau (Phím →)"
                        aria-label="Thẻ sau"
                        className="min-h-[34px] min-w-[34px] [@media(max-height:520px)]:min-h-[30px] [@media(max-height:520px)]:min-w-[30px] rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-ink inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {subTab === 'srs' && (
              <div className="flex items-center gap-2.5 [@media(max-height:500px)]:hidden">
                <div className="flex-1 h-1.5 rounded-full bg-surface overflow-hidden border border-border-hairline">
                  <div
                    className="h-full rounded-full bg-correct transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-bold text-pastel-mint-fg tabular-nums shrink-0">
                  {progressPercent}%{' '}
                  <span className="font-sans font-medium text-ink-muted">hoàn thành</span>
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Folder Scope Bar (synced for both SRS & Vault tabs) */}
          <div className="shrink-0 border-b border-border-hairline bg-surface-inset/40 relative z-30">
            <div
              className={`mx-auto w-full px-3.5 sm:px-6 py-2 [@media(max-height:520px)]:py-1 flex items-center justify-between gap-2 ${
                subTab === 'srs' ? 'max-w-[820px]' : 'max-w-[1088px]'
              }`}
            >
              <div ref={folderMenuRef} className="relative flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  data-tour="vocab-folder"
                  aria-expanded={isFolderMenuOpen}
                  aria-haspopup="listbox"
                  onClick={() => {
                    setIsFolderMenuOpen((prev) => !prev);
                    setFolderNameError(null);
                  }}
                  className={`min-h-[40px] [@media(max-height:520px)]:min-h-[32px] px-3.5 py-1.5 [@media(max-height:520px)]:py-1 rounded-2xl bg-surface border hover:border-accent/50 shadow-[var(--es-shadow-card)] inline-flex items-center justify-between gap-2.5 min-w-0 max-w-full cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    isFolderMenuOpen ? 'border-accent/60' : 'border-border-hairline'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FolderOpen className="w-4 h-4 text-accent shrink-0" />
                    <span className="text-xs font-bold text-ink truncate">
                      {activeScope.label}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <span
                      title={`${activeScope.dueCount} cần ôn / ${activeScope.totalCount} tổng thẻ`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums"
                    >
                      <span
                        className={
                          activeScope.dueCount > 0 ? 'text-pastel-mint-fg' : 'text-ink-muted'
                        }
                      >
                        {activeScope.dueCount}
                      </span>
                      <span className="text-ink-subtle">/</span>
                      <span className="text-ink-muted">{activeScope.totalCount}</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-ink-subtle transition-transform duration-150 ${
                        isFolderMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {vault.selectedFolderId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectFolder('all')}
                    title="Quay về Tất cả thư mục"
                    className="min-h-[40px] [@media(max-height:520px)]:min-h-[32px] px-3 py-1.5 [@media(max-height:520px)]:py-1 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1.5 shrink-0 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-accent" />
                    <span className="hidden sm:inline">Tất cả thư mục</span>
                  </button>
                )}

                {folderDropdownPanel}
              </div>
            </div>
          </div>

          {/* SRS Progress Bar + Independent Prev/Next Card Controls */}
          {subTab === 'srs' && (
            <div className="shrink-0 px-3.5 sm:px-6 pt-3 pb-1 [@media(max-height:520px)]:py-1 [@media(max-height:500px)]:hidden">
              <div className="max-w-[780px] mx-auto w-full rounded-2xl bg-surface border border-border-hairline px-4 py-3 [@media(max-height:520px)]:py-1.5 shadow-[var(--es-shadow-card)]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2.5 [@media(max-height:520px)]:mb-1.5">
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
        </>
      )}

      {/* Explicit Scope Notice when filtering a specific folder/chapter with 0 due cards */}
      {subTab === 'srs' && vault.selectedFolderId !== 'all' && !vault.currentCard && (
        <div className="shrink-0 px-3.5 sm:px-6 pt-2.5">
          <div className="max-w-[780px] mx-auto w-full rounded-2xl bg-surface border border-border-hairline px-4 py-3 shadow-[var(--es-shadow-card)] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink truncate">
                Đang lọc: <span className="text-accent">{activeScope.label}</span>
              </p>
              <p className="text-[11px] text-ink-muted font-medium mt-0.5">
                {activeScope.totalCount === 0
                  ? 'Thư mục này chưa có thẻ từ vựng nào.'
                  : `Không còn thẻ đến hạn ôn trong phạm vi này (${activeScope.totalCount} thẻ đã lên lịch).`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSelectFolder('all')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-accent" />
              <span>Quay về Tất cả thư mục</span>
            </button>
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
          keyboardDisabled={!isActive || isAddModalOpen || isFolderMenuOpen}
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
          selectedFolderId={vault.selectedFolderId}
          selectedFolderLabel={activeScope.label}
          customFolders={vault.customFolders}
          allFolders={allFolders}
          audioState={vault.audioState}
          onChangeFilter={setVaultFilter}
          onResetFolderFilter={() => handleSelectFolder('all')}
          onMoveCardToFolder={(cardId, folderId) => vault.moveCardToFolder(cardId, folderId)}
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
        folders={allFolders}
        selectedFolderId={vault.selectedFolderId}
        onImportCardsToFolder={vault.importCardsToFolder}
        onSelectFolderAndClose={(folderId) => {
          vault.setSelectedFolderId(folderId);
          setSubTab('srs');
          setIsAddModalOpen(false);
        }}
      />
    </section>
  );
}

