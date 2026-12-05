import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FolderOpen,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  AudioPlaybackState,
  playUsWord,
  stopWordPronunciation,
  subscribeAudioPlayback,
} from '../services/pronunciationService';
import { generateVocabCandidates } from '../services/vocabGeneratorService';
import { getAllVocabFolders } from '../services/vocabStorage';
import {
  ExampleDifficultyLevel,
  GeneratedVocabCandidate,
  VocabCard,
  VocabCardInput,
  VocabFolder,
  VocabGeneratorError,
  VocabSourceType,
} from '../types/vocab';
import {
  getCategoryVisualStyle,
  highlightTermTokens,
  parseMorphemePart,
  splitExampleSentence,
} from './vocab/vocabStyleHelpers';

interface AiVocabGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveCards: (inputs: VocabCardInput[]) => Promise<VocabCard[]>;
  onOpenApiKeyModal: () => void;
  folders?: VocabFolder[];
  selectedFolderId?: string;
  onImportCardsToFolder?: (
    cards: Array<VocabCard | VocabCardInput>,
    folderId: string,
    sourceType?: VocabSourceType,
    sourceLessonTitle?: string,
  ) => Promise<{ addedCards: VocabCard[]; skippedCount: number }>;
  onSelectFolderAndClose?: (folderId: string) => void;
}

interface VocabPackEntry {
  id: string;
  folderId: string;
  chapterNumber: number;
  title: string;
  subtitle: string;
  sourceBook: string;
  termCount: number;
  file: string;
}

interface PackImportState {
  status: 'idle' | 'loading' | 'success' | 'error';
  addedCount?: number;
  skippedCount?: number;
  errorMessage?: string;
}

const EXAMPLE_LEVEL_OPTIONS: { value: ExampleDifficultyLevel; label: string; hint: string }[] = [
  { value: 'auto', label: 'Tự động', hint: 'Khớp CEFR từ' },
  { value: 'basic', label: 'Cơ bản', hint: 'B1 dễ nói' },
  { value: 'advanced', label: 'Chuyên sâu', hint: 'C1–C2 học thuật' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseManifestPacks(raw: unknown): VocabPackEntry[] {
  if (!isRecord(raw) || !Array.isArray(raw.packs)) return [];
  const valid: VocabPackEntry[] = [];
  for (const item of raw.packs) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const folderId = typeof item.folderId === 'string' ? item.folderId.trim() : '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';
    const sourceBook = typeof item.sourceBook === 'string' ? item.sourceBook.trim() : '';
    const file = typeof item.file === 'string' ? item.file.trim() : '';
    const chapterNumber =
      typeof item.chapterNumber === 'number' && Number.isFinite(item.chapterNumber)
        ? item.chapterNumber
        : valid.length + 1;
    const termCount =
      typeof item.termCount === 'number' && Number.isFinite(item.termCount)
        ? item.termCount
        : 0;

    if (!id || !folderId || !title || !file) continue;
    valid.push({
      id,
      folderId,
      chapterNumber,
      title,
      subtitle,
      sourceBook,
      termCount,
      file,
    });
  }
  return valid;
}

function parsePackCardInputs(raw: unknown): VocabCardInput[] {
  if (!Array.isArray(raw)) return [];
  const valid: VocabCardInput[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.term !== 'string' || !item.term.trim()) continue;
    valid.push(item as unknown as VocabCardInput);
  }
  return valid;
}

function resolveDefaultTargetFolderId(
  selectedFolderId: string | undefined,
  folders: VocabFolder[],
): string {
  const cleanSelected = selectedFolderId?.trim() ?? '';
  if (
    cleanSelected &&
    cleanSelected !== 'all' &&
    !cleanSelected.startsWith('group:') &&
    folders.some((f) => f.id === cleanSelected)
  ) {
    return cleanSelected;
  }
  if (cleanSelected === 'group:general' && folders.some((f) => f.id === 'daily-life')) {
    return 'daily-life';
  }
  if (folders.some((f) => f.id === 'med-general')) {
    return 'med-general';
  }
  if (folders.some((f) => f.id === 'daily-life')) {
    return 'daily-life';
  }
  return folders[0]?.id ?? 'med-general';
}

export function AiVocabGeneratorModal({
  isOpen,
  onClose,
  onSaveCards,
  onOpenApiKeyModal,
  folders,
  selectedFolderId,
  onImportCardsToFolder,
  onSelectFolderAndClose,
}: AiVocabGeneratorModalProps) {
  const availableFolders = useMemo(
    () => (folders && folders.length > 0 ? folders : getAllVocabFolders()),
    [folders],
  );
  const medicalFolders = useMemo(
    () => availableFolders.filter((folder) => folder.group === 'medical'),
    [availableFolders],
  );
  const generalFolders = useMemo(
    () => availableFolders.filter((folder) => folder.group === 'general'),
    [availableFolders],
  );

  const [modalTab, setModalTab] = useState<'ai' | 'packs'>('ai');
  const [step, setStep] = useState<'input' | 'preview'>('input');
  const [rawInput, setRawInput] = useState<string>('');
  const [exampleLevel, setExampleLevel] = useState<ExampleDifficultyLevel>('auto');
  const [targetFolderId, setTargetFolderId] = useState<string>(() =>
    resolveDefaultTargetFolderId(selectedFolderId, availableFolders),
  );
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<GeneratedVocabCandidate[]>([]);
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<AudioPlaybackState>({ key: null, phase: 'idle' });

  // Tab 2: Medical Curriculum Packs state
  const [manifestStatus, setManifestStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  );
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [packs, setPacks] = useState<VocabPackEntry[]>([]);
  const [packStates, setPackStates] = useState<Record<string, PackImportState>>({});

  const wasOpenRef = useRef<boolean>(false);

  const isAnyPackLoading = useMemo(
    () => Object.values(packStates).some((state) => state.status === 'loading'),
    [packStates],
  );

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setTargetFolderId(resolveDefaultTargetFolderId(selectedFolderId, availableFolders));
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, selectedFolderId, availableFolders]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isAnalyzing && !isSaving && !isAnyPackLoading) {
        stopWordPronunciation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isAnalyzing, isSaving, isAnyPackLoading, onClose]);

  useEffect(() => {
    const unsubscribe = subscribeAudioPlayback(setAudioState);
    return () => {
      unsubscribe();
      stopWordPronunciation();
    };
  }, []);

  const loadManifest = useCallback(async () => {
    setManifestStatus('loading');
    setManifestError(null);
    try {
      const response = await fetch('/vocab-packs/manifest.json', { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`Không thể tải mục lục giáo trình (HTTP ${response.status}).`);
      }
      const data: unknown = await response.json();
      const parsedPacks = parseManifestPacks(data);
      setPacks(parsedPacks);
      setManifestStatus('ready');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Lỗi mạng khi tải danh mục giáo trình Y khoa.';
      setManifestError(message);
      setManifestStatus('error');
    }
  }, []);

  useEffect(() => {
    if (isOpen && modalTab === 'packs' && manifestStatus === 'idle') {
      void loadManifest();
    }
  }, [isOpen, modalTab, manifestStatus, loadManifest]);

  if (!isOpen) return null;

  const selectedCandidates = candidates.filter((item) => item.selected);
  const selectedCount = selectedCandidates.length;
  const overwriteCount = selectedCandidates.filter((item) => item.alreadyExists).length;
  const allSelected = candidates.length > 0 && selectedCount === candidates.length;
  const isBusy = isAnalyzing || isSaving || isAnyPackLoading;

  const handleClose = () => {
    if (isBusy) return;
    stopWordPronunciation();
    onClose();
  };

  const handleSwitchTab = (nextTab: 'ai' | 'packs') => {
    if (isAnalyzing || isSaving || nextTab === modalTab) return;
    stopWordPronunciation();
    setModalTab(nextTab);
  };

  const runAnalysis = async () => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setErrorMessage('Vui lòng nhập ít nhất 1 từ, cụm từ hoặc đoạn văn bản tiếng Anh.');
      return;
    }

    setErrorMessage(null);
    setIsAnalyzing(true);
    setEditingTempId(null);

    try {
      const results = await generateVocabCandidates(trimmed, exampleLevel);
      setCandidates(results);
      setStep('preview');
    } catch (err) {
      if (err instanceof VocabGeneratorError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể phân tích từ vựng lúc này. Vui lòng thử lại.');
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runAnalysis();
  };

  const handleToggleSelect = (tempId: string) => {
    setCandidates((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, selected: !item.selected } : item)),
    );
  };

  const handleToggleAll = () => {
    const nextSelected = !allSelected;
    setCandidates((prev) => prev.map((item) => ({ ...item, selected: nextSelected })));
  };

  const handleUpdateCandidateField = (
    tempId: string,
    field: 'contextualMeaning' | 'example' | 'domainLabel',
    value: string,
  ) => {
    setCandidates((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, [field]: value } : item)),
    );
  };

  const handlePlayUsAudio = async (candidate: GeneratedVocabCandidate) => {
    await playUsWord(candidate.term, `gen:${candidate.tempId}:us`);
  };

  const handleSaveSelected = async () => {
    if (selectedCount === 0 || isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);
    stopWordPronunciation();

    try {
      const payload: VocabCardInput[] = selectedCandidates.map((item) => ({
        term: item.term,
        ipa: item.ipa,
        partOfSpeech: item.partOfSpeech,
        cefrLevel: item.cefrLevel,
        contextualMeaning: item.contextualMeaning,
        nuance: item.nuance,
        contextSentence: item.contextSentence,
        example: item.example,
        collocations: item.collocations,
        audioUs: item.audioUs,
        audioUk: item.audioUk,
        category: item.category,
        domainLabel: item.domainLabel,
        isMedicalTerm: item.isMedicalTerm,
        medicalBreakdown: item.medicalBreakdown,
        folderId: targetFolderId,
        sourceType: 'ai-extract',
      }));

      if (onImportCardsToFolder) {
        await onImportCardsToFolder(payload, targetFolderId, 'ai-extract');
      } else {
        await onSaveCards(payload);
      }

      setRawInput('');
      setCandidates([]);
      setEditingTempId(null);
      setStep('input');
      onClose();
    } catch {
      setErrorMessage('Không thể lưu thẻ vào kho từ vựng. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImportPack = async (pack: VocabPackEntry) => {
    if (packStates[pack.id]?.status === 'loading') return;
    if (!onImportCardsToFolder) {
      setPackStates((prev) => ({
        ...prev,
        [pack.id]: {
          status: 'error',
          errorMessage: 'Chưa kết nối hàm nạp thư mục từ vựng.',
        },
      }));
      return;
    }

    setPackStates((prev) => ({
      ...prev,
      [pack.id]: { status: 'loading' },
    }));

    try {
      const response = await fetch(pack.file, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`Không thể tải dữ liệu chương (HTTP ${response.status}).`);
      }
      const rawData: unknown = await response.json();
      const cards = parsePackCardInputs(rawData);
      if (cards.length === 0) {
        throw new Error('Tệp gói từ vựng không có thẻ hợp lệ.');
      }

      const result = await onImportCardsToFolder(cards, pack.folderId, 'book-pack');
      setPackStates((prev) => ({
        ...prev,
        [pack.id]: {
          status: 'success',
          addedCount: result.addedCards.length,
          skippedCount: result.skippedCount,
        },
      }));
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Lỗi kết nối mạng khi tải gói từ vựng. Vui lòng thử lại.';
      setPackStates((prev) => ({
        ...prev,
        [pack.id]: {
          status: 'error',
          errorMessage: message,
        },
      }));
    }
  };

  const handleQuickPracticePack = (folderId: string) => {
    stopWordPronunciation();
    if (onSelectFolderAndClose) {
      onSelectFolderAndClose(folderId);
    } else {
      onClose();
    }
  };

  const renderFolderSelect = (selectId: string, compact = false) => (
    <div className="relative w-full">
      <select
        id={selectId}
        value={targetFolderId}
        disabled={isAnalyzing || isSaving}
        onChange={(e) => setTargetFolderId(e.target.value)}
        className={`w-full rounded-xl bg-surface border border-border-hairline hover:border-accent/60 px-3 text-xs font-bold text-ink cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50 shadow-xs transition-colors ${
          compact ? 'min-h-[40px] py-1.5' : 'min-h-[42px] py-2'
        }`}
      >
        {medicalFolders.length > 0 && (
          <optgroup label="Y khoa">
            {medicalFolders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </optgroup>
        )}
        {generalFolders.length > 0 && (
          <optgroup label="Giao tiếp & Đời sống">
            {generalFolders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  );

  const headerTitle =
    modalTab === 'packs'
      ? 'Giáo trình Y khoa chuẩn hóa'
      : step === 'input'
        ? 'AI Vocabulary Generator'
        : 'Duyệt & Lưu thẻ từ vựng';

  const headerSubtitle =
    modalTab === 'packs'
      ? 'Nạp trọn bộ thuật ngữ theo từng chương sách vào kho SRS chỉ với 1 chạm'
      : step === 'input'
        ? 'Nhập 1 từ, danh sách từ hoặc dán đoạn văn — AI tạo trọn bộ Flashcard'
        : `AI đã trích xuất ${candidates.length} thẻ · Chọn thẻ muốn lưu vào kho SRS`;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-vocab-generator-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-[760px] mx-3 sm:mx-auto max-h-[85dvh] overflow-hidden flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] select-text"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border-hairline bg-surface">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-pastel-lavender border border-border-hairline flex items-center justify-center text-pastel-lavender-fg shrink-0 shadow-[var(--es-shadow-card)]">
              {modalTab === 'packs' ? (
                <BookOpen className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="ai-vocab-generator-title"
                className="font-en text-base font-bold text-ink leading-tight truncate"
              >
                {headerTitle}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5 truncate font-medium">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            className="es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:text-ink hover:bg-surface-inset/70 transition-colors cursor-pointer disabled:opacity-40 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Bar */}
        <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-border-hairline bg-surface-inset/70 select-none">
          <div
            role="tablist"
            aria-label="Chế độ thêm từ vựng"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface border border-border-hairline shadow-[var(--es-shadow-card)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'ai'}
              disabled={isAnalyzing || isSaving}
              onClick={() => handleSwitchTab('ai')}
              className={`es-pressable min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                modalTab === 'ai'
                  ? 'bg-cta text-cta-fg shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Tạo từ bằng AI</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'packs'}
              disabled={isAnalyzing || isSaving}
              onClick={() => handleSwitchTab('packs')}
              className={`es-pressable min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                modalTab === 'packs'
                  ? 'bg-cta text-cta-fg shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Giáo trình Y khoa</span>
            </button>
          </div>
        </div>

        {/* ==================== TAB 1: AI GENERATOR ==================== */}
        {modalTab === 'ai' && step === 'input' && (
          <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 studio-scroll">
              <div>
                <label
                  htmlFor="ai-vocab-raw-input"
                  className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-2"
                >
                  Từ vựng, cụm từ hoặc đoạn văn bản tiếng Anh
                </label>
                <textarea
                  id="ai-vocab-raw-input"
                  rows={6}
                  autoFocus
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder="Nhập 1 từ, nhiều từ cách nhau bằng dấu phẩy/xuống dòng, hoặc dán cả đoạn văn bản..."
                  disabled={isAnalyzing}
                  className="w-full rounded-xl bg-surface-inset/70 border border-border-hairline px-4 py-3 text-sm text-ink placeholder:text-ink-subtle leading-relaxed focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 resize-y min-h-[140px] disabled:opacity-60 shadow-[var(--es-shadow-card)]"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-subtle font-medium">
                  <span>
                    Dán đoạn văn: ưu tiên Y khoa / Chuyên ngành → Cụm động từ → Từ học thuật B2–C2
                    (tối đa 8 thẻ).
                  </span>
                  <span className="font-mono tabular-nums text-ink-subtle">
                    {rawInput.trim().length} ký tự
                  </span>
                </div>
              </div>

              {/* Target Folder Selector */}
              <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 shadow-[var(--es-shadow-card)]">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="min-w-0">
                    <label
                      htmlFor="ai-vocab-target-folder"
                      className="text-xs font-bold text-ink flex items-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span>Thư mục lưu đích</span>
                    </label>
                    <p className="text-[11px] text-ink-muted mt-0.5 font-medium">
                      Các thẻ AI trích xuất sẽ được lưu trực tiếp vào thư mục này
                    </p>
                  </div>
                  <div className="sm:w-[290px] shrink-0">
                    {renderFolderSelect('ai-vocab-target-folder')}
                  </div>
                </div>
              </div>

              {/* Compact Example Level Selector */}
              <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 shadow-[var(--es-shadow-card)]">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div>
                    <p className="text-xs font-bold text-ink">Mức độ câu ví dụ</p>
                    <p className="text-[11px] text-ink-muted mt-0.5 font-medium">
                      Điều chỉnh độ khó câu ví dụ AI tạo cho từng thẻ Flashcard
                    </p>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Mức độ câu ví dụ"
                    className="inline-flex p-1 rounded-xl bg-surface border border-border-hairline gap-1 self-start sm:self-auto shadow-xs"
                  >
                    {EXAMPLE_LEVEL_OPTIONS.map((opt) => {
                      const active = exampleLevel === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={isAnalyzing}
                          onClick={() => setExampleLevel(opt.value)}
                          title={opt.hint}
                          className={`es-pressable min-h-[40px] px-3.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            active
                              ? 'bg-cta text-cta-fg shadow-sm'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Error Banner */}
              {errorMessage && (
                <div className="rounded-xl bg-pastel-rose border border-border-hairline px-4 py-3 text-xs text-pastel-rose-fg space-y-2.5 font-medium shadow-[var(--es-shadow-card)]">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-pastel-rose-fg" />
                    <span className="leading-relaxed">{errorMessage}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => void runAnalysis()}
                      disabled={isAnalyzing}
                      className="es-pressable min-h-[40px] px-3.5 py-1 rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-ink font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenApiKeyModal}
                      disabled={isAnalyzing}
                      className="es-pressable min-h-[40px] px-3.5 py-1 rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-ink font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-accent" />
                      <span>Đổi API Key</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Step 1 Sticky Footer */}
            <div className="shrink-0 flex items-center justify-end gap-2.5 px-4 sm:px-6 py-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-border-hairline bg-surface select-none">
              <button
                type="button"
                onClick={handleClose}
                disabled={isAnalyzing}
                className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-sm font-bold text-ink transition-colors cursor-pointer disabled:opacity-40 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isAnalyzing || !rawInput.trim()}
                className="es-pressable min-h-[40px] px-6 py-2 rounded-xl bg-cta hover:bg-cta-hover text-sm font-bold text-cta-fg inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>AI đang phân tích...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>AI Phân tích</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* ==================== TAB 1 STEP 2: PREVIEW & APPROVE ==================== */}
        {modalTab === 'ai' && step === 'preview' && (
          <div className="flex-1 min-h-0 flex flex-col select-none">
            {/* Step 2 Toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-border-hairline bg-surface">
              <button
                type="button"
                onClick={() => {
                  stopWordPronunciation();
                  setErrorMessage(null);
                  setStep('input');
                }}
                disabled={isSaving}
                className="es-pressable min-h-[40px] px-3 py-1 rounded-xl text-xs font-bold text-ink-muted hover:text-ink hover:bg-surface-inset/70 inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Sửa nội dung gốc</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                <div className="w-[180px] sm:w-[220px]">
                  <label htmlFor="ai-vocab-preview-folder" className="sr-only">
                    Thư mục lưu đích
                  </label>
                  {renderFolderSelect('ai-vocab-preview-folder', true)}
                </div>

                <span className="text-xs text-ink-muted font-medium">
                  Đã chọn{' '}
                  <strong className="font-mono text-ink tabular-nums font-bold">
                    {selectedCount}
                  </strong>{' '}
                  /{' '}
                  <span className="font-mono tabular-nums font-semibold">{candidates.length}</span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleAll}
                  disabled={isSaving}
                  className="es-pressable min-h-[40px] px-3 py-1 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-bold text-ink cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                </button>
              </div>
            </div>

            {/* Scrollable Preview Flashcard List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-3.5 studio-scroll select-text">
              {errorMessage && (
                <div className="rounded-xl bg-pastel-rose border border-border-hairline px-4 py-3 text-xs text-pastel-rose-fg flex items-center gap-2 font-medium shadow-[var(--es-shadow-card)]">
                  <AlertCircle className="w-4 h-4 shrink-0 text-pastel-rose-fg" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {candidates.map((candidate) => {
                const catStyle = getCategoryVisualStyle(candidate.category);
                const isEditing = editingTempId === candidate.tempId;
                const splitEx = splitExampleSentence(candidate.example);
                const exampleTokens = highlightTermTokens(splitEx.english, candidate.term);
                const usAudioKey = `gen:${candidate.tempId}:us`;
                const isLoadingUs = audioState.key === usAudioKey && audioState.phase === 'loading';
                const isPlayingUs = audioState.key === usAudioKey && audioState.phase === 'playing';

                const medicalParts =
                  candidate.isMedicalTerm && candidate.medicalBreakdown
                    ? [
                        { role: 'Tiền tố', parsed: parseMorphemePart(candidate.medicalBreakdown.prefix) },
                        { role: 'Gốc từ', parsed: parseMorphemePart(candidate.medicalBreakdown.root) },
                        { role: 'Hậu tố', parsed: parseMorphemePart(candidate.medicalBreakdown.suffix) },
                      ].filter(
                        (
                          item,
                        ): item is { role: string; parsed: { token: string; meaning: string } } =>
                          Boolean(item.parsed),
                      )
                    : [];

                return (
                  <article
                    key={candidate.tempId}
                    className={`rounded-xl border p-4.5 transition-colors shadow-[var(--es-shadow-card)] ${
                      candidate.selected
                        ? 'bg-surface-inset/70 border-border-hairline'
                        : 'bg-surface-inset/40 border-border-hairline opacity-70'
                    }`}
                  >
                    {/* Card Top Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 select-none">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={candidate.selected}
                          onClick={() => handleToggleSelect(candidate.tempId)}
                          className={`es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            candidate.selected
                              ? 'bg-cta border-transparent text-cta-fg'
                              : 'bg-surface border-border-hairline text-transparent hover:border-accent'
                          }`}
                          aria-label={`Chọn thẻ ${candidate.term}`}
                        >
                          <Check className="w-4 h-4" />
                        </button>

                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border-hairline text-[11px] font-bold shadow-xs ${catStyle.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${catStyle.dotClass}`} />
                          <span>{candidate.domainLabel}</span>
                        </span>

                        <span className="px-2.5 py-0.5 rounded-xl bg-pastel-lavender border border-border-hairline font-mono text-[11px] font-bold text-pastel-lavender-fg shadow-xs">
                          {candidate.cefrLevel}
                        </span>

                        {candidate.alreadyExists && (
                          <span
                            title="Thẻ này đã tồn tại trong kho."
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pastel-peach border border-border-hairline text-[11px] font-bold text-pastel-peach-fg shadow-xs"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Đã có trong kho</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isLoadingUs}
                          onClick={() => void handlePlayUsAudio(candidate)}
                          className={`es-pressable min-h-[40px] px-3.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-wait shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            isPlayingUs
                              ? 'bg-cta border-transparent text-cta-fg'
                              : isLoadingUs
                                ? 'bg-surface border-accent/60 text-ink'
                                : 'bg-surface hover:bg-surface-inset/70 border-border-hairline text-ink'
                          }`}
                          aria-label={`Nghe phát âm Mỹ của ${candidate.term}`}
                        >
                          {isLoadingUs ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-accent" />
                          )}
                          <span>US</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingTempId((current) =>
                              current === candidate.tempId ? null : candidate.tempId,
                            )
                          }
                          className={`es-pressable min-h-[40px] px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            isEditing
                              ? 'bg-pastel-lavender border-border-hairline text-pastel-lavender-fg'
                              : 'bg-surface hover:bg-surface-inset/70 border-border-hairline text-ink-muted hover:text-ink'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Chỉnh sửa nhanh</span>
                        </button>
                      </div>
                    </div>

                    {/* Term + IPA + Part of Speech */}
                    <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <h3 className="font-en text-lg font-bold text-ink tracking-tight">
                        {candidate.term}
                      </h3>
                      {candidate.ipa && (
                        <span className="font-mono text-xs text-ink-subtle font-medium">{candidate.ipa}</span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-lg bg-surface border border-border-hairline text-[11px] font-bold text-accent shadow-xs">
                        {candidate.partOfSpeech}
                      </span>
                    </div>

                    {/* Meaning & Nuance */}
                    <p className="mt-2 text-[15px] font-bold text-ink leading-snug">
                      {candidate.contextualMeaning}
                    </p>
                    {candidate.nuance && (
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed font-medium">
                        {candidate.nuance}
                      </p>
                    )}

                    {/* Medical Breakdown */}
                    {medicalParts.length > 0 && (
                      <div className="mt-3 rounded-xl bg-surface border border-border-hairline p-3 shadow-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {medicalParts.map((part, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <span className="px-3 py-1 rounded-xl bg-surface-inset/70 border border-border-hairline text-xs shadow-xs">
                                <span className="font-mono font-bold text-accent">
                                  {part.parsed.token}
                                </span>
                                {part.parsed.meaning && (
                                  <>
                                    <span className="mx-1 text-ink-subtle">·</span>
                                    <span className="text-ink font-medium">{part.parsed.meaning}</span>
                                  </>
                                )}
                              </span>
                              {idx < medicalParts.length - 1 && (
                                <span className="text-xs font-bold text-ink-subtle">+</span>
                              )}
                            </div>
                          ))}
                        </div>
                        {candidate.medicalBreakdown?.explanation && (
                          <p className="mt-2 text-xs text-ink-muted leading-relaxed font-medium">
                            {candidate.medicalBreakdown.explanation}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Example Sentence */}
                    {splitEx.english && (
                      <div className="mt-3 rounded-xl bg-surface border border-border-hairline px-4 py-3 shadow-xs">
                        <p className="font-en text-[13.5px] text-ink leading-relaxed font-medium">
                          &ldquo;
                          {exampleTokens.map((tok, i) =>
                            tok.isMatch ? (
                              <span
                                key={i}
                                className="px-1.5 py-0.5 rounded-lg bg-pastel-lavender text-pastel-lavender-fg font-bold"
                              >
                                {tok.text}
                              </span>
                            ) : (
                              <span key={i}>{tok.text}</span>
                            ),
                          )}
                          &rdquo;
                        </p>
                        {splitEx.vietnamese && (
                          <p className="mt-1 text-xs text-ink-muted leading-relaxed font-medium">
                            {splitEx.vietnamese}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Context Sentence */}
                    {candidate.contextSentence && (
                      <p className="mt-2.5 text-[11.5px] text-ink-subtle leading-relaxed line-clamp-2 font-medium">
                        <span className="font-bold text-ink">Ngữ cảnh gốc:</span>{' '}
                        <span className="font-en">&ldquo;{candidate.contextSentence}&rdquo;</span>
                      </p>
                    )}

                    {/* Collocations Chips */}
                    {candidate.collocations.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-ink-muted mr-0.5">
                          Cụm đi kèm:
                        </span>
                        {candidate.collocations.map((col, idx) => (
                          <span
                            key={idx}
                            className="font-en px-2.5 py-1 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink shadow-xs"
                          >
                            {col}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Inline Quick Edit Drawer */}
                    {isEditing && (
                      <div className="mt-3.5 pt-3.5 border-t border-border-hairline space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-ink-muted mb-1">
                              Nghĩa tiếng Việt
                            </label>
                            <input
                              type="text"
                              value={candidate.contextualMeaning}
                              onChange={(e) =>
                                handleUpdateCandidateField(
                                  candidate.tempId,
                                  'contextualMeaning',
                                  e.target.value,
                                )
                              }
                              className="w-full min-h-[40px] rounded-xl bg-surface border border-border-hairline px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-ink-muted mb-1">
                              Nhãn chuyên ngành
                            </label>
                            <input
                              type="text"
                              value={candidate.domainLabel}
                              onChange={(e) =>
                                handleUpdateCandidateField(
                                  candidate.tempId,
                                  'domainLabel',
                                  e.target.value,
                                )
                              }
                              className="w-full min-h-[40px] rounded-xl bg-surface border border-border-hairline px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-ink-muted mb-1">
                            Câu ví dụ (Tiếng Anh + dịch trong ngoặc)
                          </label>
                          <input
                            type="text"
                            value={candidate.example}
                            onChange={(e) =>
                              handleUpdateCandidateField(
                                candidate.tempId,
                                'example',
                                e.target.value,
                              )
                            }
                            className="w-full min-h-[40px] rounded-xl bg-surface border border-border-hairline px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs"
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Step 2 Sticky Footer */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-border-hairline bg-surface select-none">
              <p className="text-[11px] text-ink-subtle font-medium">
                {overwriteCount > 0
                  ? `${overwriteCount} thẻ đã tồn tại sẽ giữ nguyên lịch sử ôn SRS.`
                  : 'Thẻ mới sẽ sẵn sàng ôn tập ngay trong thư mục đã chọn.'}
              </p>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-sm font-bold text-ink transition-colors cursor-pointer disabled:opacity-40 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveSelected()}
                  disabled={selectedCount === 0 || isSaving}
                  className="es-pressable min-h-[40px] px-6 py-2 rounded-xl bg-pastel-mint hover:bg-pastel-mint/80 text-sm font-bold text-pastel-mint-fg border border-border-hairline inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Lưu {selectedCount} thẻ đã chọn</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: MEDICAL CURRICULUM PACKS ==================== */}
        {modalTab === 'packs' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-3.5 studio-scroll">
              {manifestStatus === 'loading' && (
                <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-8 flex flex-col items-center justify-center text-center gap-3 shadow-[var(--es-shadow-card)]">
                  <Loader2 className="w-6 h-6 animate-spin text-accent" />
                  <p className="text-xs font-semibold text-ink-muted">
                    Đang tải danh mục gói từ vựng Y khoa...
                  </p>
                </div>
              )}

              {manifestStatus === 'error' && (
                <div className="rounded-2xl bg-pastel-rose border border-border-hairline p-4 sm:p-5 text-pastel-rose-fg space-y-3 shadow-[var(--es-shadow-card)]">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold">Không thể tải danh mục giáo trình</p>
                      <p className="text-xs font-medium leading-relaxed">
                        {manifestError || 'Vui lòng kiểm tra kết nối mạng và thử lại.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadManifest()}
                    className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-xs font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Thử lại</span>
                  </button>
                </div>
              )}

              {manifestStatus === 'ready' && packs.length === 0 && (
                <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-6 text-center space-y-3 shadow-[var(--es-shadow-card)]">
                  <p className="text-sm font-bold text-ink">Chưa có gói giáo trình khả dụng</p>
                  <button
                    type="button"
                    onClick={() => void loadManifest()}
                    className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface border border-border-hairline text-xs font-bold text-ink inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tải lại</span>
                  </button>
                </div>
              )}

              {manifestStatus === 'ready' &&
                packs.map((pack) => {
                  const packState = packStates[pack.id] ?? { status: 'idle' };
                  const isLoadingPack = packState.status === 'loading';
                  const isSuccessPack = packState.status === 'success';
                  const isErrorPack = packState.status === 'error';
                  const chapterCode = `Ch.${String(pack.chapterNumber).padStart(2, '0')}`;

                  return (
                    <article
                      key={pack.id}
                      className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 sm:p-5 shadow-[var(--es-shadow-card)] space-y-3.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted font-medium">
                            <span className="font-mono font-bold text-accent">{chapterCode}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums font-semibold text-ink">
                              {pack.termCount} thuật ngữ
                            </span>
                            {pack.sourceBook && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-en text-ink-subtle truncate">
                                  {pack.sourceBook}
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="font-en text-[15px] sm:text-base font-bold text-ink leading-snug">
                            {pack.title}
                          </h3>

                          {pack.subtitle && (
                            <p className="text-xs sm:text-[13px] text-ink-muted leading-relaxed font-medium">
                              {pack.subtitle}
                            </p>
                          )}
                        </div>

                        {!isSuccessPack && !isErrorPack && (
                          <button
                            type="button"
                            disabled={isLoadingPack}
                            onClick={() => void handleImportPack(pack)}
                            className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-xs font-bold text-cta-fg inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-wait shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                          >
                            {isLoadingPack ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Đang nạp...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-4 h-4" />
                                <span>Nạp vào thư mục</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Pack State: Success */}
                      {isSuccessPack && (
                        <div className="rounded-xl bg-pastel-mint border border-border-hairline px-3.5 py-3 text-xs text-pastel-mint-fg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shadow-xs">
                          <div className="flex items-start gap-2 font-semibold">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">
                              {(packState.addedCount ?? 0) > 0 ? (
                                <>
                                  Đã thêm{' '}
                                  <strong className="font-mono tabular-nums font-bold">
                                    {packState.addedCount}
                                  </strong>{' '}
                                  từ mới vào thư mục
                                  {(packState.skippedCount ?? 0) > 0 && (
                                    <>
                                      {' '}
                                      (đã bỏ qua{' '}
                                      <span className="font-mono tabular-nums font-bold">
                                        {packState.skippedCount}
                                      </span>{' '}
                                      từ trùng)
                                    </>
                                  )}
                                  .
                                </>
                              ) : (
                                <>
                                  Tất cả{' '}
                                  <strong className="font-mono tabular-nums font-bold">
                                    {packState.skippedCount ?? pack.termCount}
                                  </strong>{' '}
                                  từ đã có trong thư mục (giữ nguyên tiến độ SRS).
                                </>
                              )}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleQuickPracticePack(pack.folderId)}
                              className="es-pressable min-h-[40px] px-3.5 py-1.5 rounded-xl bg-cta hover:bg-cta-hover text-xs font-bold text-cta-fg inline-flex items-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                            >
                              <span>Ôn ngay chương này</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Pack State: Error */}
                      {isErrorPack && (
                        <div className="rounded-xl bg-pastel-rose border border-border-hairline px-3.5 py-3 text-xs text-pastel-rose-fg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shadow-xs">
                          <div className="flex items-start gap-2 font-medium">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">
                              {packState.errorMessage ||
                                'Không thể tải gói từ vựng. Vui lòng thử lại.'}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleImportPack(pack)}
                            className="es-pressable min-h-[40px] px-3.5 py-1.5 rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Thử lại</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
            </div>

            {/* Tab 2 Sticky Footer */}
            <div className="shrink-0 flex items-center justify-between gap-2.5 px-4 sm:px-6 py-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-border-hairline bg-surface select-none">
              <p className="text-[11px] text-ink-muted font-medium">
                Từ trùng lặp trong kho sẽ tự động giữ nguyên lịch sử ôn tập SRS.
              </p>
              <button
                type="button"
                onClick={handleClose}
                disabled={isAnyPackLoading}
                className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-sm font-bold text-ink transition-colors cursor-pointer disabled:opacity-40 shadow-xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
