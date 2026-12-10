import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  ScanText,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import type { ReadingFolderFilterId } from '../../hooks/useReadingStudio';
import { resolveReadingFolderId } from '../../services/readingStorage';
import type {
  ReadingCefrLevel,
  ReadingFolder,
  ReadingFolderGroup,
  ReadingFolderSummary,
  ReadingGenre,
  ReadingInputMode,
  ReadingPassage,
  ReadingProcessRequest,
} from '../../types/reading';

const MAX_PASSAGE_CHARS = 15_000;
const MIN_AI_PASSAGE_CHARS = 40;
const MIN_AI_PASSAGE_WORDS = 8;
const MAX_QUESTIONS_CHARS = 10_000;
const MIN_QUESTIONS_CHARS = 10;
const MAX_TOPIC_CHARS = 200;
const MIN_TOPIC_CHARS = 2;
const MAX_TITLE_CHARS = 160;
const MAX_TOPIC_TAG_CHARS = 60;

interface ReadingLibraryViewProps {
  passages: ReadingPassage[];
  filteredPassages: ReadingPassage[];
  isLoadingList: boolean;
  isProcessing: boolean;
  error: string | null;
  selectedFolderId: ReadingFolderFilterId;
  onSelectFolderId: (id: ReadingFolderFilterId) => void;
  selectedGenre: 'all' | ReadingGenre;
  onSelectGenre: (genre: 'all' | ReadingGenre) => void;
  allFolders: ReadingFolder[];
  folderSummaries: ReadingFolderSummary[];
  onCreateCustomFolder: (name: string, group: ReadingFolderGroup) => ReadingFolder | null;
  onMovePassageToFolder: (id: string, folderId: string) => Promise<ReadingPassage | null>;
  onClearError: () => void;
  onProcessWithAi: (req: ReadingProcessRequest) => Promise<ReadingPassage | null>;
  onCreateFreePassage: (
    title: string,
    rawText: string,
    topicTag?: string,
    folderId?: string,
    genre?: ReadingGenre,
  ) => Promise<ReadingPassage | null>;
  onOpenPassage: (id: string) => void;
  onDeletePassage: (id: string) => Promise<void>;
  onOpenApiKeyModal: () => void;
}

interface FieldErrors {
  rawText?: string;
  rawQuestions?: string;
  topic?: string;
}

const GENRE_FILTERS: Array<{ id: 'all' | ReadingGenre; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'clinical', label: 'Bệnh án / Lâm sàng' },
  { id: 'textbook', label: 'Giáo trình' },
  { id: 'exam', label: 'Đề thi chứng chỉ' },
  { id: 'article', label: 'Báo / Tin tức' },
];

const GENRE_DISPLAY_LABELS: Record<ReadingGenre, string> = {
  clinical: 'Bệnh án / Lâm sàng',
  textbook: 'Giáo trình',
  exam: 'Đề thi chứng chỉ',
  article: 'Báo / Tin tức',
};

const INPUT_MODES: Array<{
  id: ReadingInputMode;
  label: string;
  shortDesc: string;
  icon: typeof ScanText;
}> = [
  {
    id: 'digitize-exam',
    label: 'Số hóa đề có sẵn',
    shortDesc: 'Dán bài đọc + bộ câu hỏi gốc tác giả',
    icon: ScanText,
  },
  {
    id: 'raw-passage',
    label: 'Văn bản thô',
    shortDesc: 'Sinh 5 câu hỏi AI hoặc đọc tự do 0 quota',
    icon: FileText,
  },
  {
    id: 'topic-generate',
    label: 'Tạo đề chứng chỉ',
    shortDesc: 'AI soạn bài đọc học thuật theo trình độ CEFR',
    icon: GraduationCap,
  },
];

const CEFR_LEVELS: Array<{ value: ReadingCefrLevel; label: string; hint: string }> = [
  { value: 'B1', label: 'B1', hint: 'Trung cấp' },
  { value: 'B2', label: 'B2', hint: 'Trên trung cấp' },
  { value: 'C1', label: 'C1', hint: 'Học thuật cao' },
];

const TOPIC_SUGGESTIONS = [
  'Y khoa & Chẩn đoán lâm sàng',
  'Trí tuệ nhân tạo & Đạo đức',
  'Biến đổi khí hậu & Năng lượng xanh',
  'Tâm lý học nhận thức & Giấc ngủ',
];

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getModeDisplayLabel(passage: ReadingPassage): string {
  if (passage.questions.length === 0) return 'Đọc tự do';
  if (passage.mode === 'digitize-exam') return 'Số hóa đề';
  if (passage.mode === 'topic-generate') return 'Đề chứng chỉ';
  return 'AI tạo câu hỏi';
}

function getScoreToneClass(score: number, total: number): string {
  if (total <= 0) return 'bg-surface-inset/70 text-ink-muted';
  const ratio = score / total;
  if (ratio >= 0.8) return 'bg-pastel-mint text-pastel-mint-fg';
  if (ratio >= 0.5) return 'bg-pastel-peach text-pastel-peach-fg';
  return 'bg-pastel-rose text-pastel-rose-fg';
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function ReadingLibraryView({
  passages,
  filteredPassages,
  isLoadingList,
  isProcessing,
  error,
  selectedFolderId,
  onSelectFolderId,
  selectedGenre,
  onSelectGenre,
  allFolders,
  folderSummaries,
  onCreateCustomFolder,
  onMovePassageToFolder,
  onClearError,
  onProcessWithAi,
  onCreateFreePassage,
  onOpenPassage,
  onDeletePassage,
  onOpenApiKeyModal,
}: ReadingLibraryViewProps) {
  const [mode, setMode] = useState<ReadingInputMode>('digitize-exam');
  const [title, setTitle] = useState<string>('');
  const [topicTag, setTopicTag] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [rawQuestions, setRawQuestions] = useState<string>('');
  const [topic, setTopic] = useState<string>('');
  const [cefrLevel, setCefrLevel] = useState<ReadingCefrLevel>('B2');
  const [formFolderId, setFormFolderId] = useState<string>('');
  const [formGenre, setFormGenre] = useState<'' | ReadingGenre>('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSavingFree, setIsSavingFree] = useState<boolean>(false);
  const [isComposerOpen, setIsComposerOpen] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [isFolderMenuOpen, setIsFolderMenuOpen] = useState<boolean>(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [newFolderGroup, setNewFolderGroup] = useState<ReadingFolderGroup>('medical');
  const [folderNameError, setFolderNameError] = useState<string | null>(null);

  const hasAutoCollapsedRef = useRef<boolean>(false);
  const lastAiRequestRef = useRef<ReadingProcessRequest | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const folderMenuRef = useRef<HTMLDivElement | null>(null);

  const isBusy = isProcessing || isSavingFree;

  const folderById = useMemo(() => {
    const map = new Map<string, ReadingFolder>();
    for (const folder of allFolders) {
      map.set(folder.id, folder);
    }
    return map;
  }, [allFolders]);

  const allMedicalFolders = useMemo(
    () => allFolders.filter((folder) => folder.group === 'medical'),
    [allFolders],
  );

  const allGeneralFolders = useMemo(
    () => allFolders.filter((folder) => folder.group === 'general'),
    [allFolders],
  );

  const medicalSummaries = useMemo(
    () => folderSummaries.filter((folder) => folder.group === 'medical'),
    [folderSummaries],
  );

  const generalSummaries = useMemo(
    () => folderSummaries.filter((folder) => folder.group === 'general'),
    [folderSummaries],
  );

  const medicalGroupCount = useMemo(
    () => medicalSummaries.reduce((sum, folder) => sum + folder.count, 0),
    [medicalSummaries],
  );

  const generalGroupCount = useMemo(
    () => generalSummaries.reduce((sum, folder) => sum + folder.count, 0),
    [generalSummaries],
  );

  const activeScope = useMemo(() => {
    if (!selectedFolderId || selectedFolderId === 'all') {
      return { label: 'Tất cả thư mục', count: passages.length };
    }
    if (selectedFolderId === 'group:medical') {
      return { label: 'Nhóm: Y khoa', count: medicalGroupCount };
    }
    if (selectedFolderId === 'group:general') {
      return { label: 'Nhóm: Chứng chỉ & Đời sống', count: generalGroupCount };
    }
    const foundSummary = folderSummaries.find((folder) => folder.id === selectedFolderId);
    if (foundSummary) {
      return { label: foundSummary.name, count: foundSummary.count };
    }
    const foundFallback = folderById.get(selectedFolderId);
    return { label: foundFallback?.name ?? selectedFolderId, count: 0 };
  }, [
    selectedFolderId,
    passages.length,
    medicalGroupCount,
    generalGroupCount,
    folderSummaries,
    folderById,
  ]);

  // Collapse intake panel gently on initial load if library already has many saved passages
  useEffect(() => {
    if (!isLoadingList && !hasAutoCollapsedRef.current) {
      hasAutoCollapsedRef.current = true;
      if (passages.length >= 4) {
        setIsComposerOpen(false);
      }
    }
  }, [isLoadingList, passages.length]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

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

  const handleSelectFolder = (folderId: ReadingFolderFilterId) => {
    onSelectFolderId(folderId);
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
    const created = onCreateCustomFolder(trimmed, newFolderGroup);
    if (created) {
      onSelectFolderId(created.id);
      setNewFolderName('');
      setFolderNameError(null);
      setIsCreatingFolder(false);
      setIsFolderMenuOpen(false);
    }
  };

  const handleModeChange = (nextMode: ReadingInputMode) => {
    if (isBusy || nextMode === mode) return;
    setMode(nextMode);
    setFieldErrors({});
    if (error) onClearError();
  };

  const validateForAiSubmit = (): ReadingProcessRequest | null => {
    const errors: FieldErrors = {};

    if (mode === 'digitize-exam') {
      const trimmedText = rawText.trim();
      const trimmedQuestions = rawQuestions.trim();

      if (!trimmedText) {
        errors.rawText = 'Vui lòng dán đoạn văn tiếng Anh trước khi số hóa.';
      } else if (trimmedText.length > MAX_PASSAGE_CHARS) {
        errors.rawText = `Đoạn văn vượt quá giới hạn ${MAX_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự.`;
      } else if (trimmedText.length < MIN_AI_PASSAGE_CHARS || countWords(trimmedText) < MIN_AI_PASSAGE_WORDS) {
        errors.rawText = 'Đoạn văn quá ngắn (cần tối thiểu 40 ký tự và 8 từ để số hóa đề).';
      }

      if (!trimmedQuestions) {
        errors.rawQuestions = 'Vui lòng dán bộ câu hỏi gốc tác giả để hệ thống số hóa.';
      } else if (trimmedQuestions.length > MAX_QUESTIONS_CHARS) {
        errors.rawQuestions = `Bộ câu hỏi vượt quá giới hạn ${MAX_QUESTIONS_CHARS.toLocaleString('vi-VN')} ký tự.`;
      } else if (trimmedQuestions.length < MIN_QUESTIONS_CHARS) {
        errors.rawQuestions = 'Nội dung câu hỏi quá ngắn. Vui lòng dán đầy đủ đề câu hỏi.';
      }

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        return null;
      }

      return {
        mode: 'digitize-exam',
        title: title.trim() || undefined,
        topicTag: topicTag.trim() || undefined,
        folderId: formFolderId || undefined,
        genre: formGenre || undefined,
        rawText: trimmedText,
        rawQuestions: trimmedQuestions,
      };
    }

    if (mode === 'raw-passage') {
      const trimmedText = rawText.trim();
      if (!trimmedText) {
        errors.rawText = 'Vui lòng dán đoạn văn tiếng Anh để AI sinh câu hỏi.';
      } else if (trimmedText.length > MAX_PASSAGE_CHARS) {
        errors.rawText = `Đoạn văn vượt quá giới hạn ${MAX_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự.`;
      } else if (trimmedText.length < MIN_AI_PASSAGE_CHARS || countWords(trimmedText) < MIN_AI_PASSAGE_WORDS) {
        errors.rawText = 'Đoạn văn quá ngắn (cần tối thiểu 40 ký tự và 8 từ để sinh 5 câu hỏi).';
      }

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        return null;
      }

      return {
        mode: 'raw-passage',
        title: title.trim() || undefined,
        topicTag: topicTag.trim() || undefined,
        folderId: formFolderId || undefined,
        genre: formGenre || undefined,
        rawText: trimmedText,
        questionCount: 5,
      };
    }

    const trimmedTopic = topic.trim();
    if (!trimmedTopic) {
      errors.topic = 'Vui lòng nhập chủ đề bài đọc chứng chỉ bạn muốn luyện.';
    } else if (trimmedTopic.length < MIN_TOPIC_CHARS) {
      errors.topic = 'Chủ đề quá ngắn, vui lòng nhập rõ hơn (ít nhất 2 ký tự).';
    } else if (trimmedTopic.length > MAX_TOPIC_CHARS) {
      errors.topic = `Chủ đề tối đa ${MAX_TOPIC_CHARS} ký tự.`;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return null;
    }

    return {
      mode: 'topic-generate',
      topic: trimmedTopic,
      cefrLevel,
      folderId: formFolderId || undefined,
      genre: formGenre || undefined,
      questionCount: 5,
    };
  };

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const req = validateForAiSubmit();
    if (!req) return;

    setFieldErrors({});
    lastAiRequestRef.current = req;
    await onProcessWithAi(req);
  };

  const handleRetryAi = async () => {
    if (isBusy) return;
    const req = lastAiRequestRef.current ?? validateForAiSubmit();
    if (!req) return;
    onClearError();
    await onProcessWithAi(req);
  };

  const handleCreateFree = async () => {
    if (isBusy) return;
    const trimmedText = rawText.trim();
    if (!trimmedText) {
      setFieldErrors({ rawText: 'Vui lòng dán đoạn văn tiếng Anh để mở đọc tự do.' });
      return;
    }
    if (trimmedText.length > MAX_PASSAGE_CHARS) {
      setFieldErrors({
        rawText: `Đoạn văn vượt quá giới hạn ${MAX_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự.`,
      });
      return;
    }

    setFieldErrors({});
    if (error) onClearError();
    setIsSavingFree(true);
    try {
      await onCreateFreePassage(
        title.trim(),
        trimmedText,
        topicTag.trim() || undefined,
        formFolderId || undefined,
        formGenre || undefined,
      );
    } finally {
      setIsSavingFree(false);
    }
  };

  const handleDeleteRequest = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (deletingId) return;

    if (confirmDeleteId === id) {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      setConfirmDeleteId(null);
      setDeletingId(id);
      try {
        await onDeletePassage(id);
      } finally {
        setDeletingId(null);
      }
      return;
    }

    setConfirmDeleteId(id);
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmDeleteId((prev) => (prev === id ? null : prev));
      confirmTimerRef.current = null;
    }, 3500);
  };

  const handleCancelDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    setConfirmDeleteId(null);
  };

  const rawTextLength = rawText.length;
  const isRawTextOverLimit = rawTextLength > MAX_PASSAGE_CHARS;
  const rawQuestionsLength = rawQuestions.length;
  const isRawQuestionsOverLimit = rawQuestionsLength > MAX_QUESTIONS_CHARS;

  const processingStatusLabel =
    mode === 'digitize-exam'
      ? 'AI đang số hóa đề gốc, đối chiếu đáp án và trích dẫn chứng...'
      : mode === 'raw-passage'
        ? 'AI đang phân tích đoạn văn và soạn 5 câu hỏi đọc hiểu...'
        : `AI đang biên soạn bài đọc chuẩn ${cefrLevel} kèm 5 câu hỏi...`;

  const shouldShowApiKeyHint =
    error !== null &&
    /api key|khóa|quota|giới hạn|429|401|403/i.test(error);

  return (
    <div
      data-no-lookup="true"
      className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3.5 sm:px-6 py-5 sm:py-7 pb-[calc(1.75rem+env(safe-area-inset-bottom))] select-none"
    >
      <div className="max-w-[960px] mx-auto space-y-6 sm:space-y-7">
        {/* Top Heading Row */}
        <header className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight text-balance">
            Reading Comprehension
          </h1>
        </header>

        {/* Intake Composer Card */}
        <section
          aria-label="Nạp bài đọc mới"
          className="rounded-3xl bg-surface border border-border-hairline p-4 sm:p-6 shadow-[var(--es-shadow-card)] space-y-4 sm:space-y-5"
        >
          <div data-tour="reading-add" className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
                <Plus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-ink leading-tight">
                  Nạp bài đọc mới
                </h2>
                <p className="text-xs text-ink-subtle truncate">
                  {INPUT_MODES.find((item) => item.id === mode)?.shortDesc}
                </p>
              </div>
            </div>

            {passages.length > 0 && (
              <button
                type="button"
                onClick={() => setIsComposerOpen((prev) => !prev)}
                disabled={isBusy}
                aria-expanded={isComposerOpen}
                className="es-pressable min-h-[44px] px-3.5 py-2 rounded-2xl bg-surface-inset/70 border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shrink-0"
              >
                <span>{isComposerOpen ? 'Thu gọn' : 'Mở bộ nạp'}</span>
                {isComposerOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}
          </div>

          {isComposerOpen && (
            <form onSubmit={handleAiSubmit} noValidate className="space-y-4 sm:space-y-5">
              {/* 3-Mode Segmented Control */}
              <div
                role="tablist"
                aria-label="Chọn chế độ nạp bài đọc"
                className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-surface-inset/70 border border-border-hairline"
              >
                {INPUT_MODES.map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={isBusy}
                      onClick={() => handleModeChange(item.id)}
                      className={`es-pressable min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        active
                          ? 'bg-surface text-ink shadow-[var(--es-shadow-card)]'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-accent' : 'text-ink-subtle'}`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Error Banner (State: Error) */}
              {error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-pastel-rose/70 border border-incorrect/25 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-pastel-rose-fg"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-[13px] font-medium leading-relaxed break-words">
                      {error}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {shouldShowApiKeyHint && (
                      <button
                        type="button"
                        onClick={onOpenApiKeyModal}
                        className="es-pressable min-h-[44px] px-3 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink hover:text-accent inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Đổi Key</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRetryAi()}
                      className="es-pressable min-h-[44px] px-3 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink hover:text-accent inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Thử lại</span>
                    </button>

                    <button
                      type="button"
                      onClick={onClearError}
                      aria-label="Đóng thông báo lỗi"
                      className="es-pressable min-h-[44px] min-w-[44px] rounded-xl hover:bg-surface/60 text-pastel-rose-fg flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Mode 1 & 2: Optional Title + Topic Tag + Raw Passage */}
              {(mode === 'digitize-exam' || mode === 'raw-passage') && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="reading-title-input"
                        className="block text-xs font-semibold text-ink"
                      >
                        Tiêu đề <span className="font-normal text-ink-subtle">(tùy chọn)</span>
                      </label>
                      <input
                        id="reading-title-input"
                        type="text"
                        value={title}
                        maxLength={MAX_TITLE_CHARS}
                        disabled={isBusy}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="VD: Acute Coronary Syndrome Overview"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-surface-inset/70 border border-border-hairline focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm text-ink placeholder:text-ink-subtle font-en disabled:opacity-60 transition-colors"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="reading-tag-input"
                        className="block text-xs font-semibold text-ink"
                      >
                        Nhãn / Chương <span className="font-normal text-ink-subtle">(tùy chọn)</span>
                      </label>
                      <input
                        id="reading-tag-input"
                        type="text"
                        value={topicTag}
                        maxLength={MAX_TOPIC_TAG_CHARS}
                        disabled={isBusy}
                        onChange={(e) => setTopicTag(e.target.value)}
                        placeholder="VD: Ch.04 Tim mạch · IELTS Test 2"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-surface-inset/70 border border-border-hairline focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm text-ink placeholder:text-ink-subtle disabled:opacity-60 transition-colors"
                      />
                    </div>
                  </div>

                  {/* Passage Textarea */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor="reading-passage-input" className="font-semibold text-ink">
                        Đoạn văn tiếng Anh
                      </label>
                      <span
                        className={`font-mono tabular-nums text-[11px] font-medium ${
                          isRawTextOverLimit ? 'text-pastel-rose-fg font-bold' : 'text-ink-subtle'
                        }`}
                      >
                        {rawTextLength.toLocaleString('vi-VN')} / {MAX_PASSAGE_CHARS.toLocaleString('vi-VN')}
                      </span>
                    </div>

                    <textarea
                      id="reading-passage-input"
                      rows={6}
                      value={rawText}
                      disabled={isBusy}
                      aria-invalid={Boolean(fieldErrors.rawText || isRawTextOverLimit)}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setRawText(nextVal);
                        if (nextVal.length > MAX_PASSAGE_CHARS) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            rawText: `Đoạn văn vượt quá giới hạn ${MAX_PASSAGE_CHARS.toLocaleString('vi-VN')} ký tự.`,
                          }));
                        } else if (fieldErrors.rawText) {
                          setFieldErrors((prev) => ({ ...prev, rawText: undefined }));
                        }
                      }}
                      placeholder="Dán đoạn văn tiếng Anh cần đọc hiểu tại đây (tách đoạn bằng dòng trống để hiển thị thoáng hơn)..."
                      className={`w-full px-3.5 py-3 rounded-2xl bg-surface-inset/70 border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm leading-relaxed text-ink placeholder:text-ink-subtle font-en resize-y min-h-[140px] disabled:opacity-60 transition-colors ${
                        fieldErrors.rawText || isRawTextOverLimit
                          ? 'border-incorrect/50 focus:border-incorrect'
                          : 'border-border-hairline focus:border-accent'
                      }`}
                    />

                    {fieldErrors.rawText && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-pastel-rose-fg">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors.rawText}</span>
                      </p>
                    )}
                  </div>

                  {/* Mode 1 Only: Author Questions Textarea */}
                  {mode === 'digitize-exam' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label htmlFor="reading-questions-input" className="font-semibold text-ink">
                          Bộ câu hỏi gốc tác giả{' '}
                          <span className="font-normal text-ink-subtle">
                            (có thể kèm hoặc không kèm đáp án)
                          </span>
                        </label>
                        <span
                          className={`font-mono tabular-nums text-[11px] font-medium ${
                            isRawQuestionsOverLimit
                              ? 'text-pastel-rose-fg font-bold'
                              : 'text-ink-subtle'
                          }`}
                        >
                          {rawQuestionsLength.toLocaleString('vi-VN')} /{' '}
                          {MAX_QUESTIONS_CHARS.toLocaleString('vi-VN')}
                        </span>
                      </div>

                      <textarea
                        id="reading-questions-input"
                        rows={5}
                        value={rawQuestions}
                        disabled={isBusy}
                        aria-invalid={Boolean(fieldErrors.rawQuestions || isRawQuestionsOverLimit)}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setRawQuestions(nextVal);
                          if (nextVal.length > MAX_QUESTIONS_CHARS) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              rawQuestions: `Bộ câu hỏi vượt quá giới hạn ${MAX_QUESTIONS_CHARS.toLocaleString('vi-VN')} ký tự.`,
                            }));
                          } else if (fieldErrors.rawQuestions) {
                            setFieldErrors((prev) => ({ ...prev, rawQuestions: undefined }));
                          }
                        }}
                        placeholder={'1. What is the main purpose of the passage?\nA. ...\nB. ...\n2. True / False / Not Given: ...'}
                        className={`w-full px-3.5 py-3 rounded-2xl bg-surface-inset/70 border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm leading-relaxed text-ink placeholder:text-ink-subtle font-en resize-y min-h-[120px] disabled:opacity-60 transition-colors ${
                          fieldErrors.rawQuestions || isRawQuestionsOverLimit
                            ? 'border-incorrect/50 focus:border-incorrect'
                            : 'border-border-hairline focus:border-accent'
                        }`}
                      />

                      {fieldErrors.rawQuestions && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-pastel-rose-fg">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{fieldErrors.rawQuestions}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Mode 3: Topic & CEFR Level */}
              {mode === 'topic-generate' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor="reading-topic-input" className="font-semibold text-ink">
                        Chủ đề bài đọc chứng chỉ
                      </label>
                      <span className="font-mono tabular-nums text-[11px] text-ink-subtle">
                        {topic.length} / {MAX_TOPIC_CHARS}
                      </span>
                    </div>

                    <input
                      id="reading-topic-input"
                      type="text"
                      value={topic}
                      maxLength={MAX_TOPIC_CHARS}
                      disabled={isBusy}
                      aria-invalid={Boolean(fieldErrors.topic)}
                      onChange={(e) => {
                        setTopic(e.target.value);
                        if (fieldErrors.topic) {
                          setFieldErrors((prev) => ({ ...prev, topic: undefined }));
                        }
                      }}
                      placeholder="VD: Y khoa, Công nghệ sinh học, Môi trường, Kinh tế số..."
                      className={`w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface-inset/70 border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm text-ink placeholder:text-ink-subtle disabled:opacity-60 transition-colors ${
                        fieldErrors.topic
                          ? 'border-incorrect/50 focus:border-incorrect'
                          : 'border-border-hairline focus:border-accent'
                      }`}
                    />

                    {fieldErrors.topic && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-pastel-rose-fg">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors.topic}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {TOPIC_SUGGESTIONS.map((preset) => {
                        const isSelected = topic.trim() === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setTopic(preset);
                              if (fieldErrors.topic) {
                                setFieldErrors((prev) => ({ ...prev, topic: undefined }));
                              }
                            }}
                            className={`es-pressable min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              isSelected
                                ? 'bg-pastel-lavender text-pastel-lavender-fg border-accent/30 font-semibold'
                                : 'bg-surface-inset/70 text-ink-muted border-border-hairline hover:text-ink'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-ink">
                      Trình độ mục tiêu (CEFR)
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {CEFR_LEVELS.map((item) => {
                        const active = cefrLevel === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            disabled={isBusy}
                            onClick={() => setCefrLevel(item.value)}
                            className={`es-pressable min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              active
                                ? 'bg-cta text-cta-fg border-transparent shadow-[var(--es-shadow-card)]'
                                : 'bg-surface-inset/70 text-ink-muted border-border-hairline hover:text-ink'
                            }`}
                          >
                            <span className="font-mono font-bold">{item.label}</span>
                            <span className="hidden sm:inline opacity-80 font-normal">
                              · {item.hint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Folder & Genre Classification Controls (All 3 Intake Modes) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="reading-target-folder-select"
                    className="block text-xs font-semibold text-ink"
                  >
                    Thư mục lưu
                  </label>
                  <div className="relative">
                    <FolderOpen
                      className="w-4 h-4 text-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <select
                      id="reading-target-folder-select"
                      value={formFolderId}
                      disabled={isBusy}
                      onChange={(e) => setFormFolderId(e.target.value)}
                      className="w-full min-h-[44px] appearance-none rounded-2xl bg-surface-inset/70 border border-border-hairline hover:border-accent/45 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 pl-10 pr-9 py-2 text-xs sm:text-[13px] font-semibold text-ink cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <option value="">Tự động phân loại theo AI</option>
                      <optgroup label="Y khoa">
                        {allMedicalFolders.map((folder) => (
                          <option key={folder.id} value={folder.id}>
                            {folder.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Chứng chỉ & Đời sống">
                        {allGeneralFolders.map((folder) => (
                          <option key={folder.id} value={folder.id}>
                            {folder.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-ink-subtle pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reading-target-genre-select"
                    className="block text-xs font-semibold text-ink"
                  >
                    Dạng văn bản
                  </label>
                  <div className="relative">
                    <FileText
                      className="w-4 h-4 text-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <select
                      id="reading-target-genre-select"
                      value={formGenre}
                      disabled={isBusy}
                      onChange={(e) => setFormGenre(e.target.value as '' | ReadingGenre)}
                      className="w-full min-h-[44px] appearance-none rounded-2xl bg-surface-inset/70 border border-border-hairline hover:border-accent/45 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 pl-10 pr-9 py-2 text-xs sm:text-[13px] font-semibold text-ink cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <option value="">Tự động nhận diện</option>
                      <option value="clinical">Bệnh án / Lâm sàng</option>
                      <option value="textbook">Giáo trình</option>
                      <option value="exam">Đề thi chứng chỉ</option>
                      <option value="article">Báo / Tin tức</option>
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-ink-subtle pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              {/* Loading Info Banner (State: Loading) */}
              {isProcessing && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-2xl bg-pastel-lavender/70 border border-accent/25 px-4 py-3 flex items-center gap-3 text-xs sm:text-[13px] font-medium text-pastel-lavender-fg"
                >
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{processingStatusLabel}</span>
                </div>
              )}

              {/* Action Buttons */}
              {mode === 'digitize-exam' && (
                <button
                  type="submit"
                  disabled={isBusy}
                  className="es-pressable w-full min-h-[48px] px-5 py-3 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-55 disabled:cursor-not-allowed text-cta-fg text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang số hóa đề...</span>
                    </>
                  ) : (
                    <>
                      <ScanText className="w-4 h-4" />
                      <span>Số hóa &amp; Tạo đề</span>
                    </>
                  )}
                </button>
              )}

              {mode === 'raw-passage' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="es-pressable w-full min-h-[48px] px-4 py-3 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-55 disabled:cursor-not-allowed text-cta-fg text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang sinh 5 câu hỏi...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Sinh 5 câu hỏi bằng AI</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleCreateFree()}
                    className="es-pressable w-full min-h-[48px] px-4 py-3 rounded-2xl bg-surface-inset/70 hover:bg-pastel-lavender/60 border border-border-hairline disabled:opacity-55 disabled:cursor-not-allowed text-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {isSavingFree ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang mở bài đọc...</span>
                      </>
                    ) : (
                      <>
                        <BookOpen className="w-4 h-4 text-accent" />
                        <span>Đọc tự do (Không cần AI)</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {mode === 'topic-generate' && (
                <button
                  type="submit"
                  disabled={isBusy}
                  className="es-pressable w-full min-h-[48px] px-5 py-3 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-55 disabled:cursor-not-allowed text-cta-fg text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tạo bài đọc &amp; 5 câu hỏi...</span>
                    </>
                  ) : (
                    <>
                      <GraduationCap className="w-4 h-4" />
                      <span>Tạo bài đọc &amp; 5 câu hỏi</span>
                    </>
                  )}
                </button>
              )}
            </form>
          )}
        </section>

        {/* Saved Library Section */}
        <section aria-label="Kho bài đọc đã lưu" className="space-y-3.5">
          {/* Header + 2-Branch Folder Scope Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <BookOpenText className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-ink">
                Kho bài đọc đã lưu
              </h2>
              <span className="font-mono tabular-nums text-xs font-semibold text-ink-subtle">
                {selectedFolderId !== 'all' || selectedGenre !== 'all'
                  ? `(${filteredPassages.length}/${passages.length})`
                  : `(${passages.length})`}
              </span>
            </div>

            {/* Folder Scope Bar (Synced with VocabWorkspace) */}
            <div ref={folderMenuRef} className="relative flex items-center gap-2 min-w-0 sm:max-w-[420px]">
              <button
                type="button"
                data-tour="reading-filter"
                aria-expanded={isFolderMenuOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setIsFolderMenuOpen((prev) => !prev);
                  setFolderNameError(null);
                }}
                className={`es-pressable min-h-[44px] px-3.5 py-2 rounded-2xl bg-surface border hover:border-accent/50 shadow-[var(--es-shadow-card)] inline-flex items-center justify-between gap-2.5 min-w-0 flex-1 sm:flex-initial max-w-full cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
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
                  <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                    {activeScope.count}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-ink-subtle transition-transform duration-150 ${
                      isFolderMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {selectedFolderId !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleSelectFolder('all')}
                  title="Quay về tất cả thư mục"
                  aria-label="Quay về tất cả thư mục"
                  className="es-pressable min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-2xl bg-surface border border-border-hairline hover:border-accent/50 text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center shrink-0 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-accent" />
                </button>
              )}

              {/* 2-Branch Folder Dropdown Panel */}
              {isFolderMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Chọn thư mục lọc bài đọc"
                  className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-30 w-[min(calc(100vw-1.75rem),400px)] bg-surface rounded-2xl border border-border-hairline shadow-[var(--es-shadow-float)] max-h-[60dvh] overflow-y-auto studio-scroll p-2 space-y-2"
                >
                  {/* Root: All Folders */}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedFolderId === 'all'}
                    onClick={() => handleSelectFolder('all')}
                    className={`es-pressable w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                      selectedFolderId === 'all'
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
                        {passages.length}
                      </span>
                      {selectedFolderId === 'all' && (
                        <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                      )}
                    </span>
                  </button>

                  {/* Branch 1: Medical */}
                  <div className="space-y-1 pt-1">
                    <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] font-bold text-ink-muted">
                      <Stethoscope className="w-3.5 h-3.5 text-correct shrink-0" />
                      <span>Y khoa</span>
                    </div>

                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedFolderId === 'group:medical'}
                      onClick={() => handleSelectFolder('group:medical')}
                      className={`es-pressable w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        selectedFolderId === 'group:medical'
                          ? 'bg-pastel-mint border-correct/35 text-pastel-mint-fg'
                          : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
                      }`}
                    >
                      <span className="text-xs font-bold truncate">Tất cả nhóm Y khoa</span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                          {medicalGroupCount}
                        </span>
                        {selectedFolderId === 'group:medical' && (
                          <Check className="w-3.5 h-3.5 text-correct shrink-0" />
                        )}
                      </span>
                    </button>

                    <div className="pl-3 space-y-1">
                      {medicalSummaries.map((folder) => {
                        const isSelected = selectedFolderId === folder.id;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelectFolder(folder.id)}
                            className={`es-pressable w-full min-h-[44px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              isSelected
                                ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                                : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">{folder.name}</span>
                            <span className="inline-flex items-center gap-1.5 shrink-0">
                              <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                                {folder.count}
                              </span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Branch 2: Certificates & General Life */}
                  <div className="space-y-1 pt-1">
                    <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] font-bold text-ink-muted">
                      <GraduationCap className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span>Chứng chỉ &amp; Đời sống</span>
                    </div>

                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedFolderId === 'group:general'}
                      onClick={() => handleSelectFolder('group:general')}
                      className={`es-pressable w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        selectedFolderId === 'group:general'
                          ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                          : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
                      }`}
                    >
                      <span className="text-xs font-bold truncate">
                        Tất cả Chứng chỉ &amp; Đời sống
                      </span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                          {generalGroupCount}
                        </span>
                        {selectedFolderId === 'group:general' && (
                          <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                        )}
                      </span>
                    </button>

                    <div className="pl-3 space-y-1">
                      {generalSummaries.map((folder) => {
                        const isSelected = selectedFolderId === folder.id;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelectFolder(folder.id)}
                            className={`es-pressable w-full min-h-[44px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              isSelected
                                ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                                : 'bg-transparent border-transparent hover:bg-surface-inset/70 text-ink'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">{folder.name}</span>
                            <span className="inline-flex items-center gap-1.5 shrink-0">
                              <span className="px-2 py-0.5 rounded-lg bg-surface-inset/70 border border-border-hairline font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                                {folder.count}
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
                        className="es-pressable w-full min-h-[44px] px-3 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline hover:border-accent/50 text-xs font-bold text-accent flex items-center gap-2 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        <FolderPlus className="w-4 h-4 shrink-0" />
                        <span>+ Tạo thư mục mới</span>
                      </button>
                    ) : (
                      <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-2.5 space-y-2.5">
                        <div>
                          <label htmlFor="new-reading-folder-name" className="sr-only">
                            Tên thư mục bài đọc mới
                          </label>
                          <input
                            id="new-reading-folder-name"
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
                            placeholder="Nhập tên thư mục (VD: IELTS Reading Vol.2)..."
                            className={`w-full min-h-[44px] rounded-xl bg-surface border px-3 py-2 text-xs font-medium text-ink placeholder:text-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors ${
                              folderNameError ? 'border-incorrect' : 'border-border-hairline'
                            }`}
                          />
                          {folderNameError && (
                            <p className="mt-1 text-[11px] font-semibold text-pastel-rose-fg">
                              {folderNameError}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setNewFolderGroup('medical')}
                            className={`es-pressable min-h-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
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
                            className={`es-pressable min-h-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              newFolderGroup === 'general'
                                ? 'bg-pastel-lavender border-accent/40 text-pastel-lavender-fg'
                                : 'bg-surface border-border-hairline text-ink-muted hover:text-ink'
                            }`}
                          >
                            Chứng chỉ &amp; Đời sống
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
                            className="es-pressable min-h-[44px] px-3 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={handleSubmitCreateFolder}
                            className="es-pressable min-h-[44px] px-4 py-1.5 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                          >
                            Lưu thư mục
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Genre Filter Pills Row (Single horizontal scroll row, zero wrap) */}
          <div
            role="group"
            aria-label="Lọc theo dạng văn bản"
            className="overflow-x-auto no-scrollbar flex items-center gap-2 py-0.5"
          >
            {GENRE_FILTERS.map((genreItem) => {
              const isActive = selectedGenre === genreItem.id;
              return (
                <button
                  key={genreItem.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onSelectGenre(genreItem.id)}
                  className={`es-pressable min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    isActive
                      ? 'bg-pastel-lavender border-accent/45 text-pastel-lavender-fg font-bold shadow-[var(--es-shadow-card)]'
                      : 'bg-surface border-border-hairline text-ink-muted hover:text-ink hover:border-accent/35'
                  }`}
                >
                  {genreItem.label}
                </button>
              );
            })}
          </div>

          {isLoadingList ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-surface border border-border-hairline p-5 space-y-3 shadow-[var(--es-shadow-card)] animate-pulse"
                >
                  <div className="h-3.5 w-1/3 rounded-lg bg-surface-inset/70" />
                  <div className="h-5 w-4/5 rounded-lg bg-surface-inset/70" />
                  <div className="h-3.5 w-full rounded-lg bg-surface-inset/70" />
                  <div className="h-3.5 w-2/3 rounded-lg bg-surface-inset/70" />
                </div>
              ))}
            </div>
          ) : passages.length === 0 ? (
            <div className="rounded-3xl bg-surface border border-border-hairline p-8 sm:p-10 text-center space-y-3 shadow-[var(--es-shadow-card)]">
              <div className="w-12 h-12 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center mx-auto">
                <BookOpenText className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm sm:text-base font-bold text-ink">
                  Kho bài đọc đang trống
                </h3>
                <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                  Hãy chọn một trong 3 chế độ nạp ở trên để tạo đề đọc hiểu hoặc mở bài đọc tự do đầu tiên của bạn.
                </p>
              </div>
            </div>
          ) : filteredPassages.length === 0 ? (
            <div className="rounded-3xl bg-surface border border-border-hairline p-7 sm:p-9 text-center space-y-3.5 shadow-[var(--es-shadow-card)]">
              <div className="w-11 h-11 rounded-2xl bg-surface-inset/70 border border-border-hairline text-accent flex items-center justify-center mx-auto">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm font-bold text-ink">
                  Chưa có bài đọc trong bộ lọc hiện tại
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Không tìm thấy bài đọc nào thuộc &ldquo;{activeScope.label}&rdquo;
                  {selectedGenre !== 'all' ? ` · ${GENRE_DISPLAY_LABELS[selectedGenre]}` : ''}.
                </p>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onSelectFolderId('all');
                    onSelectGenre('all');
                  }}
                  className="es-pressable min-h-[44px] px-4 py-2 rounded-2xl bg-surface-inset/70 hover:bg-pastel-lavender/65 border border-border-hairline text-xs font-bold text-ink hover:text-pastel-lavender-fg inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>Quay về tất cả thư mục</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredPassages.map((passage) => {
                const isFreeOnly = passage.questions.length === 0;
                const isConfirming = confirmDeleteId === passage.id;
                const isDeleting = deletingId === passage.id;
                const attempt = passage.lastAttempt;

                const currentFolderId = resolveReadingFolderId(passage);
                const currentFolder = folderById.get(currentFolderId);
                const currentFolderName = currentFolder?.name ?? currentFolderId;
                const isUnknownFolder = !currentFolder;
                const genreLabel = passage.genre ? GENRE_DISPLAY_LABELS[passage.genre] : null;

                const metaParts: Array<{ text: string; tone?: 'accent' | 'mono' }> = [
                  { text: getModeDisplayLabel(passage), tone: 'accent' },
                ];
                if (genreLabel) metaParts.push({ text: genreLabel });
                if (passage.cefrLevel) metaParts.push({ text: passage.cefrLevel, tone: 'mono' });
                if (passage.topicTag) metaParts.push({ text: passage.topicTag });
                metaParts.push({
                  text: isFreeOnly
                    ? `${passage.paragraphs.length} đoạn`
                    : `${passage.questions.length} câu hỏi`,
                });

                return (
                  <article
                    key={passage.id}
                    className="group rounded-2xl bg-surface border border-border-hairline hover:border-accent/40 p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all duration-150 shadow-[var(--es-shadow-card)]"
                  >
                    <div className="space-y-2.5">
                      {/* Quiet unboxed metadata + inline delete confirmation */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 pt-0.5">
                          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-muted min-w-0">
                            <FolderOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span title={currentFolderName} className="truncate">
                              {currentFolderName}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] font-medium text-ink-subtle min-w-0">
                            {metaParts.map((part, idx) => (
                              <span
                                key={`${passage.id}-meta-${idx}`}
                                className="inline-flex items-center gap-1.5"
                              >
                                {idx > 0 && (
                                  <span aria-hidden="true" className="opacity-60">
                                    ·
                                  </span>
                                )}
                                <span
                                  className={
                                    part.tone === 'accent'
                                      ? 'text-accent font-semibold'
                                      : part.tone === 'mono'
                                        ? 'font-mono font-semibold text-ink-muted'
                                        : ''
                                  }
                                >
                                  {part.text}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isConfirming && (
                            <button
                              type="button"
                              onClick={handleCancelDelete}
                              aria-label="Hủy xóa bài đọc"
                              className="es-pressable min-h-[44px] px-2.5 rounded-xl bg-surface-inset/70 border border-border-hairline text-[11px] font-semibold text-ink-muted hover:text-ink transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                            >
                              Hủy
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={(e) => void handleDeleteRequest(e, passage.id)}
                            aria-label={isConfirming ? 'Xác nhận xóa bài đọc' : 'Xóa bài đọc'}
                            className={`es-pressable min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                              isConfirming
                                ? 'bg-pastel-rose text-pastel-rose-fg border border-incorrect/30'
                                : 'text-ink-subtle hover:text-pastel-rose-fg hover:bg-pastel-rose/50 border border-transparent'
                            }`}
                          >
                            {isDeleting ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : isConfirming ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Xóa?</span>
                              </>
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Clickable Title & Preview */}
                      <button
                        type="button"
                        onClick={() => onOpenPassage(passage.id)}
                        className="w-full text-left space-y-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer"
                      >
                        <h3 className="font-en text-[15.5px] sm:text-base font-bold text-ink group-hover:text-accent transition-colors line-clamp-2 leading-snug">
                          {passage.title}
                        </h3>
                        {passage.paragraphs[0] && (
                          <p className="font-en text-xs text-ink-muted line-clamp-2 leading-relaxed">
                            {passage.paragraphs[0]}
                          </p>
                        )}
                      </button>
                    </div>

                    {/* Quick Folder Move Selector + Footer */}
                    <div className="space-y-2.5">
                      <div
                        className="relative"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <label htmlFor={`move-reading-folder-${passage.id}`} className="sr-only">
                          Chuyển thư mục cho {passage.title}
                        </label>
                        <FolderInput
                          className="w-3.5 h-3.5 text-ink-subtle pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <select
                          id={`move-reading-folder-${passage.id}`}
                          value={currentFolderId}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            e.stopPropagation();
                            const nextId = e.target.value;
                            if (nextId && nextId !== currentFolderId) {
                              void onMovePassageToFolder(passage.id, nextId);
                            }
                          }}
                          className="w-full min-h-[36px] appearance-none rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline hover:border-accent/45 pl-8 pr-8 py-1.5 text-xs font-semibold text-ink cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                        >
                          {isUnknownFolder && (
                            <option value={currentFolderId}>{currentFolderName}</option>
                          )}
                          <optgroup label="Y khoa">
                            {allMedicalFolders.map((folder) => (
                              <option key={folder.id} value={folder.id}>
                                {folder.name}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Chứng chỉ & Đời sống">
                            {allGeneralFolders.map((folder) => (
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

                      {/* Footer: Score / Duration + Open CTA */}
                      <div className="pt-2.5 border-t border-border-hairline flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {attempt ? (
                            <>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-mono tabular-nums text-xs font-bold ${getScoreToneClass(attempt.score, attempt.total)}`}
                              >
                                <Check className="w-3 h-3 shrink-0" />
                                <span>
                                  {attempt.score}/{attempt.total}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-xs text-ink-subtle">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>{formatDuration(attempt.durationSec)}</span>
                              </span>
                            </>
                          ) : isFreeOnly ? (
                            <span className="text-xs font-medium text-ink-subtle">
                              Đọc tự do · Mở tra từ
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-ink-subtle">
                              Chưa làm bài
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenPassage(passage.id)}
                          className="es-pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-surface-inset/70 group-hover:bg-pastel-lavender border border-border-hairline text-xs font-semibold text-ink group-hover:text-pastel-lavender-fg inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shrink-0"
                        >
                          <span>{isFreeOnly ? 'Mở đọc' : attempt ? 'Luyện lại' : 'Bắt đầu'}</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
