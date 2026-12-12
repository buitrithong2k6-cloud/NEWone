import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  FileJson,
  Folder,
  FolderInput,
  FolderPlus,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  GrammarFolderCreateResult,
  GrammarFolderFilterId,
  GrammarImportResult,
  GrammarOverallStats,
  GrammarTopicStats,
} from '../../hooks/useGrammarStudio';
import type { GrammarFolder, GrammarTopicPack } from '../../modules/grammar/grammarTypes';
import { FolderPickerModal } from './FolderPickerModal';

export interface GrammarLibraryViewProps {
  topicPacks: GrammarTopicPack[];
  filteredTopicPacks: GrammarTopicPack[];
  customFolders: GrammarFolder[];
  selectedFolderId: GrammarFolderFilterId;
  onSelectFolderId: (folderId: GrammarFolderFilterId) => void;
  topicStatsById: Record<string, GrammarTopicStats>;
  overallStats: GrammarOverallStats;
  isLoading: boolean;
  onOpenTopic: (topicId: string) => void;
  onImportTopicPackJson: (
    rawJsonText: string,
    targetFolderId?: string,
  ) => Promise<GrammarImportResult>;
  onDeleteTopicPack: (topicId: string) => Promise<void>;
  onCreateCustomFolder: (
    name: string,
    parentId?: string | null,
  ) => GrammarFolderCreateResult;
  onRenameCustomFolder: (
    folderId: string,
    newName: string,
  ) => GrammarFolderCreateResult;
  onDeleteCustomFolder: (folderId: string) => Promise<void>;
  onMoveTopicPackToFolder: (
    topicId: string,
    folderId?: string,
  ) => Promise<GrammarTopicPack | null>;
}

const JSON_PLACEHOLDER = `{
  "title": "Present Perfect vs Past Simple",
  "subtitle": "20 câu trọng tâm B1–B2",
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "prompt": "She ___ in Hanoi since 2020.",
      "options": ["lived", "has lived", "lives", "is living"],
      "correctOptionIndex": 1,
      "explanation": "Dùng Hiện tại hoàn thành với mốc 'since 2020'."
    }
  ]
}`;

export function GrammarLibraryView({
  topicPacks,
  filteredTopicPacks,
  customFolders,
  selectedFolderId,
  onSelectFolderId,
  topicStatsById,
  overallStats,
  isLoading,
  onOpenTopic,
  onImportTopicPackJson,
  onDeleteTopicPack,
  onCreateCustomFolder,
  onRenameCustomFolder,
  onDeleteCustomFolder,
  onMoveTopicPackToFolder,
}: GrammarLibraryViewProps) {
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [rawJsonInput, setRawJsonInput] = useState<string>('');
  const [importFolderId, setImportFolderId] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);

  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [isFolderPickerOpen, setIsFolderPickerOpen] = useState<boolean>(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const folder of customFolders) {
      map.set(folder.id, folder.name);
    }
    return map;
  }, [customFolders]);

  const folderTree = useMemo(() => {
    const folderById = new Map<string, GrammarFolder>();
    for (const folder of customFolders) {
      folderById.set(folder.id, folder);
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

    return roots.map((root) => ({
      root,
      children: childrenByParent.get(root.id) ?? [],
    }));
  }, [customFolders]);

  const selectedFolderLabel = useMemo(() => {
    if (!selectedFolderId || selectedFolderId === 'all') {
      return 'Tất cả chuyên đề';
    }
    if (selectedFolderId === 'uncategorized') {
      return 'Chưa phân loại';
    }
    const found = customFolders.find((folder) => folder.id === selectedFolderId);
    if (!found) {
      return 'Tất cả chuyên đề';
    }
    if (found.parentId) {
      const parentName = folderNameById.get(found.parentId);
      if (parentName) {
        return `${parentName} › ${found.name}`;
      }
    }
    return found.name;
  }, [selectedFolderId, customFolders, folderNameById]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isCreatingFolder) {
      folderInputRef.current?.focus();
    }
  }, [isCreatingFolder]);

  const openImportPanel = () => {
    setImportError(null);
    setImportFolderId(
      selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? selectedFolderId
        : '',
    );
    setIsImportOpen(true);
    window.setTimeout(() => {
      jsonTextareaRef.current?.focus();
    }, 40);
  };

  const handleToggleImportPanel = () => {
    if (isImportOpen) {
      setIsImportOpen(false);
      setImportError(null);
      return;
    }
    openImportPanel();
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isImporting) return;

    setImportError(null);
    setIsImporting(true);
    try {
      const targetFolder = importFolderId.trim() || undefined;
      const result = await onImportTopicPackJson(rawJsonInput, targetFolder);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }

      setRawJsonInput('');
      setImportError(null);
      setIsImportOpen(false);
      if (targetFolder && selectedFolderId !== 'all' && selectedFolderId !== targetFolder) {
        onSelectFolderId(targetFolder);
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so the same file can be re-selected after editing
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    if (!file.name.toLowerCase().endsWith('.json') && file.type && !file.type.includes('json')) {
      setImportError('Vui lòng chọn tệp có định dạng .json hợp lệ.');
      return;
    }

    setIsImporting(true);
    try {
      const content = await file.text();
      setRawJsonInput(content);
      const targetFolder = importFolderId.trim() || undefined;
      const result = await onImportTopicPackJson(content, targetFolder);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }

      setRawJsonInput('');
      setImportError(null);
      setIsImportOpen(false);
      if (targetFolder && selectedFolderId !== 'all' && selectedFolderId !== targetFolder) {
        onSelectFolderId(targetFolder);
      }
    } catch {
      setImportError('Không thể đọc tệp JSON từ thiết bị. Vui lòng thử lại.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setFolderError('Vui lòng nhập tên thư mục.');
      return;
    }
    const result = onCreateCustomFolder(trimmed);
    if (!result.ok) {
      setFolderError(result.error);
      return;
    }
    setNewFolderName('');
    setFolderError(null);
    setIsCreatingFolder(false);
    onSelectFolderId(result.folder.id);
  };

  const clearConfirmTimer = () => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const handleDeleteClick = async (e: React.MouseEvent, topicId: string) => {
    e.stopPropagation();
    if (deletingId) return;

    if (confirmDeleteId === topicId) {
      clearConfirmTimer();
      setConfirmDeleteId(null);
      setDeletingId(topicId);
      try {
        await onDeleteTopicPack(topicId);
      } finally {
        setDeletingId(null);
      }
      return;
    }

    setConfirmDeleteId(topicId);
    clearConfirmTimer();
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmDeleteId((prev) => (prev === topicId ? null : prev));
      confirmTimerRef.current = null;
    }, 3500);
  };

  const handleCancelDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearConfirmTimer();
    setConfirmDeleteId(null);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent, topicId: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenTopic(topicId);
    }
  };

  return (
    <div
      data-no-lookup="true"
      className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3.5 sm:px-6 py-5 sm:py-7 pb-[calc(1.75rem+env(safe-area-inset-bottom))] select-none"
    >
      <div className="max-w-[980px] mx-auto space-y-5 sm:space-y-6">
        {/* Header Row */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
              Ngữ pháp
            </h1>
            <p className="text-xs sm:text-[13px] text-ink-subtle">
              Thư viện chuyên đề luyện tập trắc nghiệm, điền từ &amp; viết lại câu
            </p>
          </div>

          <div data-tour="grammar-import" className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setFolderError(null);
                setIsCreatingFolder((prev) => !prev);
              }}
              className="es-pressable min-h-[42px] px-3.5 py-2 rounded-2xl bg-surface border border-border-hairline text-xs font-semibold text-ink hover:text-accent inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <FolderPlus className="w-4 h-4 text-accent shrink-0" />
              <span>+ Thư mục</span>
            </button>

            <button
              type="button"
              onClick={handleToggleImportPanel}
              className="es-pressable min-h-[42px] px-4 py-2 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {isImportOpen ? <X className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0" />}
              <span>{isImportOpen ? 'Đóng bộ nạp' : '+ Nạp chuyên đề JSON'}</span>
            </button>
          </div>
        </header>

        {/* Compact 4-Metric Overview Bar */}
        <section
          aria-label="Thống kê tổng quan Ngữ pháp"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3"
        >
          <div className="rounded-2xl bg-surface border border-border-hairline p-3.5 shadow-[var(--es-shadow-card)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-subtle truncate">Tổng câu</p>
              <p className="text-lg sm:text-xl font-bold text-ink font-mono tabular-nums leading-tight">
                {overallStats.totalQuestions}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-surface border border-border-hairline p-3.5 shadow-[var(--es-shadow-card)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-pastel-mint text-pastel-mint-fg flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-subtle truncate">Đã đúng</p>
              <p className="text-lg sm:text-xl font-bold text-pastel-mint-fg font-mono tabular-nums leading-tight">
                {overallStats.correctCount}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-surface border border-border-hairline p-3.5 shadow-[var(--es-shadow-card)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-pastel-rose text-pastel-rose-fg flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-subtle truncate">Cần ôn</p>
              <p className="text-lg sm:text-xl font-bold text-pastel-rose-fg font-mono tabular-nums leading-tight">
                {overallStats.wrongCount}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-surface border border-border-hairline p-3.5 shadow-[var(--es-shadow-card)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-pastel-peach text-pastel-peach-fg flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-subtle truncate">Tiến độ</p>
              <p className="text-lg sm:text-xl font-bold text-ink font-mono tabular-nums leading-tight">
                {overallStats.progressPercent}%
              </p>
            </div>
          </div>
        </section>

        {/* Inline New Folder Form */}
        {isCreatingFolder && (
          <form
            onSubmit={handleCreateFolderSubmit}
            className="rounded-2xl bg-surface border border-border-hairline p-3.5 sm:p-4 shadow-[var(--es-shadow-card)] space-y-2.5"
          >
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Folder className="w-4 h-4 text-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={folderInputRef}
                  type="text"
                  value={newFolderName}
                  maxLength={60}
                  onChange={(e) => {
                    setNewFolderName(e.target.value);
                    if (folderError) setFolderError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsCreatingFolder(false);
                      setFolderError(null);
                    }
                  }}
                  placeholder="Nhập tên thư mục mới (VD: Các thì, Câu điều kiện, IELTS)..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl bg-surface-inset border border-border-hairline focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm text-ink placeholder:text-ink-subtle"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  className="es-pressable min-h-[42px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold cursor-pointer"
                >
                  Tạo thư mục
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingFolder(false);
                    setFolderError(null);
                  }}
                  className="es-pressable min-h-[42px] px-3 py-2 rounded-xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>

            {folderError && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-pastel-rose-fg"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{folderError}</span>
              </p>
            )}
          </form>
        )}

        {/* Inline JSON Topic Pack Importer */}
        {isImportOpen && (
          <section
            aria-label="Nạp chuyên đề Ngữ pháp JSON"
            className="rounded-3xl bg-surface border border-border-hairline p-4 sm:p-5 shadow-[var(--es-shadow-card)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
                  <FileJson className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-ink">Nạp chuyên đề từ JSON</h2>
                  <p className="text-xs text-ink-subtle">
                    Chọn tệp .json từ máy hoặc dán trực tiếp chuỗi JSON bên dưới
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="es-pressable min-h-[40px] px-3.5 py-2 rounded-xl bg-pastel-lavender text-pastel-lavender-fg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Chọn tệp .json</span>
                </button>
              </div>
            </div>

            <form onSubmit={(e) => void handleImportSubmit(e)} className="space-y-3">
              {customFolders.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label
                    htmlFor="grammar-import-folder"
                    className="text-xs font-semibold text-ink-muted shrink-0"
                  >
                    Lưu vào thư mục:
                  </label>
                  <div className="relative sm:w-64">
                    <select
                      id="grammar-import-folder"
                      value={importFolderId}
                      disabled={isImporting}
                      onChange={(e) => setImportFolderId(e.target.value)}
                      className="w-full min-h-[40px] appearance-none rounded-xl bg-surface-inset border border-border-hairline focus:border-accent focus:outline-none pl-3.5 pr-8 py-1.5 text-xs font-semibold text-ink cursor-pointer"
                    >
                      <option value="">Chưa phân loại</option>
                      {folderTree.map(({ root, children }) => (
                        <Fragment key={root.id}>
                          <option value={root.id}>{root.name}</option>
                          {children.map((child) => (
                            <option key={child.id} value={child.id}>
                              ↳ {child.name}
                            </option>
                          ))}
                        </Fragment>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-ink-subtle pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              )}

              <textarea
                ref={jsonTextareaRef}
                rows={7}
                value={rawJsonInput}
                disabled={isImporting}
                onChange={(e) => {
                  setRawJsonInput(e.target.value);
                  if (importError) setImportError(null);
                }}
                placeholder={JSON_PLACEHOLDER}
                spellCheck={false}
                className={`w-full px-3.5 py-3 rounded-2xl bg-surface-inset border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-xs sm:text-[13px] font-mono leading-relaxed text-ink placeholder:text-ink-subtle resize-y min-h-[148px] transition-colors ${
                  importError ? 'border-incorrect/60 focus:border-incorrect' : 'border-border-hairline focus:border-accent'
                }`}
              />

              {importError && (
                <div
                  role="alert"
                  className="rounded-xl bg-pastel-rose border border-incorrect/25 px-3.5 py-2.5 flex items-start gap-2 text-xs font-medium text-pastel-rose-fg"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed break-words">{importError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => {
                    setIsImportOpen(false);
                    setImportError(null);
                  }}
                  className="es-pressable min-h-[42px] px-4 py-2 rounded-xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isImporting || !rawJsonInput.trim()}
                  className="es-pressable min-h-[42px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover disabled:opacity-50 disabled:cursor-not-allowed text-cta-fg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-[var(--es-shadow-card)]"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang nạp...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nạp chuyên đề</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Main Folder Picker Trigger */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsFolderPickerOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isFolderPickerOpen}
            className="es-pressable min-h-[44px] w-full sm:w-auto sm:min-w-[260px] max-w-full px-4 py-2.5 rounded-2xl bg-surface border border-border-hairline hover:border-accent/45 text-left inline-flex items-center justify-between gap-3 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
                {selectedFolderId === 'all' ? (
                  <Layers className="w-3.5 h-3.5" />
                ) : (
                  <Folder className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="text-xs sm:text-[13px] font-bold text-ink leading-snug break-words">
                {selectedFolderLabel}
              </span>
            </span>

            <span className="flex items-center gap-2 shrink-0">
              <span className="font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-lg bg-surface-inset text-ink-muted">
                {filteredTopicPacks.length}
              </span>
              <ChevronDown className="w-4 h-4 text-ink-subtle" />
            </span>
          </button>
        </div>

        {/* Loading / Empty / Topic Pack Grid */}
        {isLoading ? (
          <div className="rounded-3xl bg-surface border border-border-hairline p-10 text-center space-y-2 shadow-[var(--es-shadow-card)]">
            <Loader2 className="w-6 h-6 animate-spin text-accent mx-auto" />
            <p className="text-xs font-medium text-ink-subtle">Đang tải thư viện chuyên đề...</p>
          </div>
        ) : topicPacks.length === 0 ? (
          <div className="rounded-3xl bg-surface border border-border-hairline px-6 py-12 text-center space-y-4 shadow-[var(--es-shadow-card)]">
            <div className="w-12 h-12 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center mx-auto">
              <FileJson className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h2 className="text-base font-bold text-ink">Chưa có chuyên đề Ngữ pháp nào</h2>
              <p className="text-xs sm:text-[13px] text-ink-subtle leading-relaxed">
                Nạp bộ câu hỏi định dạng JSON để bắt đầu luyện trắc nghiệm, điền từ và viết lại câu.
              </p>
            </div>
            <button
              type="button"
              onClick={openImportPanel}
              className="es-pressable min-h-[44px] px-5 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs sm:text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)]"
            >
              <Plus className="w-4 h-4" />
              <span>+ Nạp chuyên đề JSON đầu tiên</span>
            </button>
          </div>
        ) : filteredTopicPacks.length === 0 ? (
          <div className="rounded-3xl bg-surface border border-border-hairline px-6 py-10 text-center space-y-3.5 shadow-[var(--es-shadow-card)]">
            <p className="text-sm font-semibold text-ink">
              Thư mục này chưa có chuyên đề nào
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onSelectFolderId('all')}
                className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink cursor-pointer"
              >
                Xem tất cả chuyên đề
              </button>
              <button
                type="button"
                onClick={openImportPanel}
                className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nạp vào thư mục này</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {filteredTopicPacks.map((pack) => {
              const stats = topicStatsById[pack.id] ?? {
                total: pack.questions.length,
                answered: 0,
                correct: 0,
                wrong: 0,
                bookmarked: 0,
                progressPercent: 0,
                wrongPercent: 0,
              };
              const correctWidth = stats.total > 0 ? (stats.correct / stats.total) * 100 : 0;
              const wrongWidth = stats.total > 0 ? (stats.wrong / stats.total) * 100 : 0;
              const folderLabel = pack.folderId ? folderNameById.get(pack.folderId) : undefined;
              const isConfirmingDelete = confirmDeleteId === pack.id;
              const isDeletingThis = deletingId === pack.id;

              return (
                <article
                  key={pack.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenTopic(pack.id)}
                  onKeyDown={(e) => handleCardKeyDown(e, pack.id)}
                  className="group rounded-3xl bg-surface border border-border-hairline hover:border-accent/40 p-4 sm:p-5 shadow-[var(--es-shadow-card)] flex flex-col justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {/* Top Info */}
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm sm:text-base font-bold text-ink leading-snug group-hover:text-accent transition-colors break-words">
                          {pack.title}
                        </h3>
                        {pack.subtitle && (
                          <p className="text-xs text-ink-subtle line-clamp-2 leading-relaxed">
                            {pack.subtitle}
                          </p>
                        )}
                      </div>

                      {stats.wrong > 0 && (
                        <span className="shrink-0 px-2.5 py-1 rounded-xl bg-pastel-rose text-pastel-rose-fg text-[11px] font-bold font-mono tabular-nums">
                          Cần ôn {stats.wrongPercent}%
                        </span>
                      )}
                    </div>

                    {/* Progress & Metrics */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 text-ink-muted font-medium">
                          <span className="font-mono tabular-nums font-semibold text-ink">
                            {stats.answered}/{stats.total} câu
                          </span>
                          {stats.correct > 0 && (
                            <span className="text-pastel-mint-fg font-mono tabular-nums">
                              ✓ {stats.correct}
                            </span>
                          )}
                          {stats.wrong > 0 && (
                            <span className="text-pastel-rose-fg font-mono tabular-nums">
                              ✕ {stats.wrong}
                            </span>
                          )}
                          {stats.bookmarked > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-pastel-peach-fg font-mono tabular-nums">
                              <Bookmark className="w-3 h-3 fill-current" />
                              {stats.bookmarked}
                            </span>
                          )}
                        </div>

                        <span className="font-mono tabular-nums text-[11px] font-semibold text-ink-subtle">
                          {stats.progressPercent}%
                        </span>
                      </div>

                      {/* Dual-color Progress Bar (Mint correct + Rose wrong) */}
                      <div
                        className="h-2 w-full rounded-full bg-surface-inset overflow-hidden flex"
                        aria-label={`Tiến độ ${stats.progressPercent}%`}
                      >
                        {correctWidth > 0 && (
                          <div
                            className="h-full bg-correct transition-all duration-300"
                            style={{ width: `${correctWidth}%` }}
                          />
                        )}
                        {wrongWidth > 0 && (
                          <div
                            className="h-full bg-incorrect transition-all duration-300"
                            style={{ width: `${wrongWidth}%` }}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-hairline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Folder Move Selector */}
                    <div className="relative flex items-center min-w-0 max-w-[180px]">
                      <FolderInput
                        className="w-3.5 h-3.5 text-ink-subtle pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <select
                        aria-label={`Chuyển thư mục cho ${pack.title}`}
                        value={pack.folderId ?? ''}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          e.stopPropagation();
                          void onMoveTopicPackToFolder(pack.id, e.target.value || undefined);
                        }}
                        className="w-full min-h-[36px] appearance-none rounded-xl bg-surface-inset border border-border-hairline hover:border-accent/40 pl-7 pr-6 py-1 text-[11px] font-semibold text-ink-muted hover:text-ink truncate cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        <option value="">{folderLabel ? 'Bỏ thư mục' : 'Chưa phân loại'}</option>
                        {folderTree.map(({ root, children }) => (
                          <Fragment key={root.id}>
                            <option value={root.id}>{root.name}</option>
                            {children.map((child) => (
                              <option key={child.id} value={child.id}>
                                ↳ {child.name}
                              </option>
                            ))}
                          </Fragment>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-3 h-3 text-ink-subtle pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Right Side: 2-Step Delete + Open Cue */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeletingThis}
                            onClick={(e) => void handleDeleteClick(e, pack.id)}
                            className="es-pressable min-h-[36px] px-3 py-1.5 rounded-xl bg-pastel-rose text-pastel-rose-fg border border-incorrect/30 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isDeletingThis ? 'Đang xóa...' : 'Xóa?'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeletingThis}
                            onClick={handleCancelDelete}
                            className="es-pressable min-h-[36px] px-2.5 py-1.5 rounded-xl bg-surface-inset border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                          >
                            Hủy
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            aria-label={`Xóa chuyên đề ${pack.title}`}
                            onClick={(e) => void handleDeleteClick(e, pack.id)}
                            className="es-pressable min-h-[36px] min-w-[36px] px-2 py-1.5 rounded-xl bg-surface-inset/70 hover:bg-pastel-rose text-ink-subtle hover:text-pastel-rose-fg inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTopic(pack.id);
                            }}
                            className="es-pressable min-h-[36px] px-3 py-1.5 rounded-xl bg-pastel-lavender text-pastel-lavender-fg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Luyện tập</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <FolderPickerModal
        isOpen={isFolderPickerOpen}
        onClose={() => setIsFolderPickerOpen(false)}
        customFolders={customFolders}
        topicPacks={topicPacks}
        selectedFolderId={selectedFolderId}
        onSelectFolderId={onSelectFolderId}
        onCreateCustomFolder={onCreateCustomFolder}
        onRenameCustomFolder={onRenameCustomFolder}
        onDeleteCustomFolder={onDeleteCustomFolder}
      />
    </div>
  );
}
