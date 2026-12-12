import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CornerDownRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GrammarFolderCreateResult,
  GrammarFolderFilterId,
} from '../../hooks/useGrammarStudio';
import type { GrammarFolder, GrammarTopicPack } from '../../modules/grammar/grammarTypes';

export interface FolderPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customFolders: GrammarFolder[];
  topicPacks: GrammarTopicPack[];
  selectedFolderId: GrammarFolderFilterId;
  onSelectFolderId: (folderId: GrammarFolderFilterId) => void;
  onCreateCustomFolder: (
    name: string,
    parentId?: string | null,
  ) => GrammarFolderCreateResult;
  onRenameCustomFolder: (
    folderId: string,
    newName: string,
  ) => GrammarFolderCreateResult;
  onDeleteCustomFolder: (folderId: string) => Promise<void>;
}

interface FolderTreeNode {
  root: GrammarFolder;
  children: GrammarFolder[];
  totalCount: number;
}

export function FolderPickerModal({
  isOpen,
  onClose,
  customFolders,
  topicPacks,
  selectedFolderId,
  onSelectFolderId,
  onCreateCustomFolder,
  onRenameCustomFolder,
  onDeleteCustomFolder,
}: FolderPickerModalProps) {
  const [isCreatingRoot, setIsCreatingRoot] = useState(false);
  const [newRootName, setNewRootName] = useState('');
  const [createSubForId, setCreateSubForId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<GrammarFolder | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const rootInputRef = useRef<HTMLInputElement | null>(null);
  const subInputRef = useRef<HTMLInputElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  const { tree, uncategorizedCount, directCounts } = useMemo(() => {
    const folderById = new Map<string, GrammarFolder>();
    for (const folder of customFolders) {
      folderById.set(folder.id, folder);
    }

    const counts = new Map<string, number>();
    let uncategorized = 0;

    for (const pack of topicPacks) {
      if (pack.folderId && folderById.has(pack.folderId)) {
        counts.set(pack.folderId, (counts.get(pack.folderId) ?? 0) + 1);
      } else {
        uncategorized += 1;
      }
    }

    const roots: GrammarFolder[] = [];
    const childrenByParent = new Map<string, GrammarFolder[]>();

    for (const folder of customFolders) {
      const parentId =
        typeof folder.parentId === 'string' && folder.parentId.trim()
          ? folder.parentId.trim()
          : null;
      if (parentId && parentId !== folder.id && folderById.has(parentId)) {
        const list = childrenByParent.get(parentId) ?? [];
        list.push(folder);
        childrenByParent.set(parentId, list);
      } else {
        roots.push(folder);
      }
    }

    const nodes: FolderTreeNode[] = roots.map((root) => {
      const children = childrenByParent.get(root.id) ?? [];
      let totalCount = counts.get(root.id) ?? 0;
      for (const child of children) {
        totalCount += counts.get(child.id) ?? 0;
      }
      return { root, children, totalCount };
    });

    return {
      tree: nodes,
      uncategorizedCount: uncategorized,
      directCounts: counts,
    };
  }, [customFolders, topicPacks]);

  useEffect(() => {
    if (!isOpen) {
      setIsCreatingRoot(false);
      setNewRootName('');
      setCreateSubForId(null);
      setNewSubName('');
      setEditingFolderId(null);
      setEditingName('');
      setConfirmDeleteFolder(null);
      setActionError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteFolder) {
          setConfirmDeleteFolder(null);
          return;
        }
        if (editingFolderId) {
          setEditingFolderId(null);
          setActionError(null);
          return;
        }
        if (createSubForId) {
          setCreateSubForId(null);
          setActionError(null);
          return;
        }
        if (isCreatingRoot) {
          setIsCreatingRoot(false);
          setActionError(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirmDeleteFolder, editingFolderId, createSubForId, isCreatingRoot, onClose]);

  useEffect(() => {
    if (isCreatingRoot) rootInputRef.current?.focus();
  }, [isCreatingRoot]);

  useEffect(() => {
    if (createSubForId) subInputRef.current?.focus();
  }, [createSubForId]);

  useEffect(() => {
    if (editingFolderId) editInputRef.current?.focus();
  }, [editingFolderId]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const handleSelectAndClose = (folderId: GrammarFolderFilterId) => {
    onSelectFolderId(folderId);
    onClose();
  };

  const handleCreateRootSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const trimmed = newRootName.trim();
    if (!trimmed) {
      setActionError('Vui lòng nhập tên thư mục gốc.');
      return;
    }
    const result = onCreateCustomFolder(trimmed, null);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setNewRootName('');
    setIsCreatingRoot(false);
  };

  const handleCreateSubSubmit = (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    setActionError(null);
    const trimmed = newSubName.trim();
    if (!trimmed) {
      setActionError('Vui lòng nhập tên thư mục con.');
      return;
    }
    const result = onCreateCustomFolder(trimmed, parentId);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setNewSubName('');
    setCreateSubForId(null);
  };

  const handleRenameSubmit = (e: React.FormEvent, folderId: string) => {
    e.preventDefault();
    setActionError(null);
    const trimmed = editingName.trim();
    if (!trimmed) {
      setActionError('Tên thư mục không được để trống.');
      return;
    }
    const result = onRenameCustomFolder(folderId, trimmed);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setEditingFolderId(null);
    setEditingName('');
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteFolder || isDeleting) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await onDeleteCustomFolder(confirmDeleteFolder.id);
      setConfirmDeleteFolder(null);
    } catch {
      setActionError('Không thể xóa thư mục. Vui lòng thử lại.');
    } finally {
      setIsDeleting(false);
    }
  };

  return createPortal(
    <div
      data-no-lookup="true"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý & chọn thư mục Ngữ pháp"
      onClick={onClose}
      className="fixed inset-0 z-[1000] bg-ink/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[86dvh] flex flex-col rounded-3xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] overflow-hidden"
      >
        {/* Header */}
        <header className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-border-hairline flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
              <FolderOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-ink truncate">
                Thư mục Ngữ pháp
              </h2>
              <p className="text-[11px] text-ink-subtle truncate">
                Chọn để lọc hoặc quản lý cây thư mục 2 cấp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại thư mục"
            className="es-pressable min-h-[40px] min-w-[40px] rounded-xl bg-surface-inset border border-border-hairline text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 sm:px-5 py-3.5 space-y-3">
          {actionError && (
            <div
              role="alert"
              className="rounded-2xl bg-pastel-rose border border-incorrect/25 px-3.5 py-2.5 text-xs font-medium text-pastel-rose-fg flex items-center justify-between gap-2"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-xs font-bold underline shrink-0 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {/* Delete Confirmation Panel */}
          {confirmDeleteFolder && (
            <div
              role="alertdialog"
              aria-label="Xác nhận xóa thư mục"
              className="rounded-2xl bg-pastel-rose/70 border border-incorrect/30 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-incorrect shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-xs sm:text-[13px] font-bold text-ink break-words">
                    Xóa thư mục "{confirmDeleteFolder.name}"?
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Chỉ xóa thư mục, các chuyên đề bên trong sẽ được giữ lại ở mục{' '}
                    <strong className="text-ink">Chưa phân loại</strong>.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmDeleteFolder(null)}
                  className="es-pressable min-h-[38px] px-3.5 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="es-pressable min-h-[38px] px-3.5 py-1.5 rounded-xl bg-incorrect text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Xác nhận xóa</span>
                </button>
              </div>
            </div>
          )}

          {/* Quick Filters: All & Uncategorized */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelectAndClose('all')}
              className={`es-pressable min-h-[44px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                selectedFolderId === 'all'
                  ? 'bg-cta text-cta-fg border-transparent shadow-[var(--es-shadow-card)]'
                  : 'bg-surface-inset text-ink border-border-hairline hover:border-accent/40'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-[13px] font-bold truncate">
                  Tất cả chuyên đề
                </span>
              </span>
              <span
                className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                  selectedFolderId === 'all'
                    ? 'bg-surface/20 text-cta-fg'
                    : 'bg-surface text-ink-muted'
                }`}
              >
                {topicPacks.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectAndClose('uncategorized')}
              className={`es-pressable min-h-[44px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                selectedFolderId === 'uncategorized'
                  ? 'bg-cta text-cta-fg border-transparent shadow-[var(--es-shadow-card)]'
                  : 'bg-surface-inset text-ink border-border-hairline hover:border-accent/40'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Folder className="w-4 h-4 shrink-0 opacity-75" />
                <span className="text-xs sm:text-[13px] font-bold truncate">
                  Chưa phân loại
                </span>
              </span>
              <span
                className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                  selectedFolderId === 'uncategorized'
                    ? 'bg-surface/20 text-cta-fg'
                    : 'bg-surface text-ink-muted'
                }`}
              >
                {uncategorizedCount}
              </span>
            </button>
          </div>

          {/* Root Folder Creation Row */}
          <div className="pt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              Cây thư mục ({tree.length} thư mục gốc)
            </span>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setCreateSubForId(null);
                setEditingFolderId(null);
                setIsCreatingRoot((prev) => !prev);
              }}
              className="es-pressable min-h-[36px] px-3 py-1.5 rounded-xl bg-pastel-lavender/70 hover:bg-pastel-lavender text-pastel-lavender-fg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo thư mục gốc</span>
            </button>
          </div>

          {isCreatingRoot && (
            <form
              onSubmit={handleCreateRootSubmit}
              className="rounded-2xl bg-surface-inset border border-border-hairline p-2.5 flex items-center gap-2"
            >
              <input
                ref={rootInputRef}
                type="text"
                value={newRootName}
                onChange={(e) => setNewRootName(e.target.value)}
                placeholder="Tên thư mục gốc mới..."
                className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-surface border border-border-hairline focus:border-accent focus:outline-none text-xs font-medium text-ink placeholder:text-ink-subtle"
              />
              <button
                type="submit"
                className="es-pressable min-h-[38px] px-3.5 py-1.5 rounded-xl bg-cta text-cta-fg text-xs font-bold cursor-pointer shrink-0"
              >
                Tạo
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCreatingRoot(false);
                  setNewRootName('');
                }}
                className="es-pressable min-h-[38px] px-2.5 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink-muted cursor-pointer shrink-0"
              >
                Hủy
              </button>
            </form>
          )}

          {/* 2-Level Folder Tree */}
          {tree.length === 0 ? (
            <div className="rounded-2xl bg-surface-inset border border-border-hairline px-4 py-6 text-center text-xs text-ink-subtle">
              Chưa có thư mục tùy chỉnh nào. Nhấn <strong>+ Tạo thư mục gốc</strong> để bắt đầu phân nhóm bài tập.
            </div>
          ) : (
            <div className="space-y-2">
              {tree.map(({ root, children, totalCount }) => {
                const isRootSelected = selectedFolderId === root.id;
                const isEditingRoot = editingFolderId === root.id;
                const isAddingSub = createSubForId === root.id;

                return (
                  <div
                    key={root.id}
                    className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-2 space-y-1.5"
                  >
                    {/* Level 1: Root Folder Row */}
                    {isEditingRoot ? (
                      <form
                        onSubmit={(e) => handleRenameSubmit(e, root.id)}
                        className="flex items-center gap-1.5 p-1"
                      >
                        <input
                          ref={editInputRef}
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-surface border border-accent focus:outline-none text-xs font-bold text-ink"
                        />
                        <button
                          type="submit"
                          aria-label="Lưu tên thư mục"
                          className="es-pressable min-h-[38px] min-w-[38px] rounded-xl bg-cta text-cta-fg flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderId(null);
                            setActionError(null);
                          }}
                          aria-label="Hủy đổi tên"
                          className="es-pressable min-h-[38px] min-w-[38px] rounded-xl bg-surface border border-border-hairline text-ink-muted flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectAndClose(root.id)}
                          className={`es-pressable flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isRootSelected
                              ? 'bg-cta text-cta-fg shadow-[var(--es-shadow-card)]'
                              : 'bg-surface text-ink hover:border-accent/40 border border-border-hairline'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Folder
                              className={`w-4 h-4 shrink-0 ${
                                isRootSelected ? 'text-cta-fg' : 'text-accent'
                              }`}
                            />
                            <span className="text-xs sm:text-[13px] font-bold leading-snug break-words">
                              {root.name}
                            </span>
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                              isRootSelected
                                ? 'bg-surface/20 text-cta-fg'
                                : 'bg-surface-inset text-ink-muted'
                            }`}
                          >
                            {totalCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setIsCreatingRoot(false);
                            setEditingFolderId(null);
                            setNewSubName('');
                            setCreateSubForId((prev) => (prev === root.id ? null : root.id));
                          }}
                          title="Thêm thư mục con"
                          aria-label={`Thêm thư mục con cho ${root.name}`}
                          className="es-pressable min-h-[40px] min-w-[40px] rounded-xl bg-surface border border-border-hairline text-ink-muted hover:text-accent flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <FolderPlus className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setCreateSubForId(null);
                            setEditingFolderId(root.id);
                            setEditingName(root.name);
                          }}
                          title="Đổi tên thư mục"
                          aria-label={`Đổi tên ${root.name}`}
                          className="es-pressable min-h-[40px] min-w-[40px] rounded-xl bg-surface border border-border-hairline text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setConfirmDeleteFolder(root);
                          }}
                          title="Xóa thư mục"
                          aria-label={`Xóa ${root.name}`}
                          className="es-pressable min-h-[40px] min-w-[40px] rounded-xl bg-surface border border-border-hairline text-ink-muted hover:text-incorrect flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Inline Create Sub-folder Form */}
                    {isAddingSub && (
                      <form
                        onSubmit={(e) => handleCreateSubSubmit(e, root.id)}
                        className="ml-4 pl-3 border-l-2 border-accent/35 flex items-center gap-1.5 py-1"
                      >
                        <input
                          ref={subInputRef}
                          type="text"
                          value={newSubName}
                          onChange={(e) => setNewSubName(e.target.value)}
                          placeholder={`Thư mục con trong "${root.name}"...`}
                          className="flex-1 min-w-0 min-h-[36px] px-3 py-1 rounded-xl bg-surface border border-border-hairline focus:border-accent focus:outline-none text-xs font-medium text-ink placeholder:text-ink-subtle"
                        />
                        <button
                          type="submit"
                          className="es-pressable min-h-[36px] px-3 py-1 rounded-xl bg-cta text-cta-fg text-xs font-bold cursor-pointer shrink-0"
                        >
                          Thêm
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCreateSubForId(null);
                            setNewSubName('');
                          }}
                          className="es-pressable min-h-[36px] px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink-muted cursor-pointer shrink-0"
                        >
                          Hủy
                        </button>
                      </form>
                    )}

                    {/* Level 2: Child Folders */}
                    {children.length > 0 && (
                      <div className="ml-4 pl-3 border-l-2 border-border-hairline space-y-1.5 pt-0.5">
                        {children.map((child) => {
                          const isChildSelected = selectedFolderId === child.id;
                          const isEditingChild = editingFolderId === child.id;
                          const childCount = directCounts.get(child.id) ?? 0;

                          if (isEditingChild) {
                            return (
                              <form
                                key={child.id}
                                onSubmit={(e) => handleRenameSubmit(e, child.id)}
                                className="flex items-center gap-1.5"
                              >
                                <input
                                  ref={editInputRef}
                                  type="text"
                                  value={editingName}
                                  onChange={(e) => setEditingName(e.target.value)}
                                  className="flex-1 min-w-0 min-h-[36px] px-3 py-1 rounded-xl bg-surface border border-accent focus:outline-none text-xs font-semibold text-ink"
                                />
                                <button
                                  type="submit"
                                  aria-label="Lưu tên thư mục con"
                                  className="es-pressable min-h-[36px] min-w-[36px] rounded-xl bg-cta text-cta-fg flex items-center justify-center cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFolderId(null);
                                    setActionError(null);
                                  }}
                                  aria-label="Hủy đổi tên"
                                  className="es-pressable min-h-[36px] min-w-[36px] rounded-xl bg-surface border border-border-hairline text-ink-muted flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            );
                          }

                          return (
                            <div key={child.id} className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSelectAndClose(child.id)}
                                className={`es-pressable flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isChildSelected
                                    ? 'bg-cta text-cta-fg shadow-[var(--es-shadow-card)]'
                                    : 'bg-surface text-ink hover:border-accent/40 border border-border-hairline'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <CornerDownRight
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isChildSelected ? 'text-cta-fg/90' : 'text-ink-subtle'
                                    }`}
                                  />
                                  <span className="text-xs font-medium leading-snug break-words">
                                    {child.name}
                                  </span>
                                </span>
                                <span
                                  className={`font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                                    isChildSelected
                                      ? 'bg-surface/20 text-cta-fg'
                                      : 'bg-surface-inset text-ink-subtle'
                                  }`}
                                >
                                  {childCount}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setActionError(null);
                                  setCreateSubForId(null);
                                  setEditingFolderId(child.id);
                                  setEditingName(child.name);
                                }}
                                title="Đổi tên thư mục con"
                                aria-label={`Đổi tên ${child.name}`}
                                className="es-pressable min-h-[38px] min-w-[38px] rounded-xl bg-surface border border-border-hairline text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setActionError(null);
                                  setConfirmDeleteFolder(child);
                                }}
                                title="Xóa thư mục con"
                                aria-label={`Xóa ${child.name}`}
                                className="es-pressable min-h-[38px] min-w-[38px] rounded-xl bg-surface border border-border-hairline text-ink-muted hover:text-incorrect flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
