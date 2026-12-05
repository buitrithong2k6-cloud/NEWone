import {
  AlertCircle,
  Bookmark,
  BookOpen,
  ChevronDown,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Loader2,
  RotateCcw,
  Stethoscope,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DictionaryErrorCode,
  DictionaryLookupError,
  WordLookupResult,
} from '../types/dictionary';
import { PhraseLookupResult } from '../services/phraseLookupService';
import { AudioPlaybackPhase } from '../services/pronunciationService';
import { DEFAULT_VOCAB_FOLDERS, resolveCardFolderId } from '../services/vocabStorage';
import { SelectedWordInfo } from '../types/lesson';
import { VocabCard, VocabFolder } from '../types/vocab';

interface WordLookupPopoverProps {
  isMobile: boolean;
  selectedWord: SelectedWordInfo | null;
  result: WordLookupResult | null;
  phraseResult?: PhraseLookupResult | null;
  isLoading: boolean;
  error: DictionaryLookupError | null;
  audioStatus: AudioPlaybackPhase;
  isSaved: boolean;
  folders?: VocabFolder[];
  savedCard?: VocabCard | null;
  savedCardFolderId?: string;
  preferredFolderId?: string;
  sourceLessonTitle?: string;
  onClose: () => void;
  onRetry: () => void;
  onOpenApiKeyModal: () => void;
  onPlayUs: () => void;
  onMoveCardToFolder?: (cardId: string, newFolderId: string) => void | Promise<unknown>;
  onToggleSave: (targetFolderId?: string) => void;
}

const ERROR_TITLES: Record<DictionaryErrorCode, string> = {
  MISSING_KEY: 'Chưa cấu hình Gemini API Key',
  INVALID_KEY: 'Gemini API Key không hợp lệ',
  RATE_LIMIT: 'Vượt giới hạn lượt gọi (429)',
  NETWORK_ERROR: 'Lỗi kết nối mạng / máy chủ',
};

const POPOVER_WIDTH = 384;
const POPOVER_ESTIMATED_HEIGHT = 380;
const VIEWPORT_MARGIN = 12;

export function WordLookupPopover({
  isMobile,
  selectedWord,
  result,
  phraseResult,
  isLoading,
  error,
  audioStatus,
  isSaved,
  folders = DEFAULT_VOCAB_FOLDERS,
  savedCard,
  savedCardFolderId,
  preferredFolderId,
  sourceLessonTitle,
  onClose,
  onRetry,
  onOpenApiKeyModal,
  onPlayUs,
  onMoveCardToFolder,
  onToggleSave,
}: WordLookupPopoverProps) {
  const resolvedSavedFolderId = useMemo(() => {
    if (savedCard) return resolveCardFolderId(savedCard);
    return savedCardFolderId;
  }, [savedCard, savedCardFolderId]);

  const validPreferredFolderId = useMemo(() => {
    if (!preferredFolderId) return undefined;
    return folders.some((folder) => folder.id === preferredFolderId)
      ? preferredFolderId
      : undefined;
  }, [preferredFolderId, folders]);

  const defaultFolderId = useMemo(() => {
    if (resolvedSavedFolderId) return resolvedSavedFolderId;
    if (validPreferredFolderId) return validPreferredFolderId;
    if (phraseResult) return 'daily-phrases';
    if (result) {
      if (result.isMedicalTerm || result.category === 'medical') return 'med-general';
      if (result.category === 'phrase') return 'daily-phrases';
      return 'daily-life';
    }
    return 'daily-life';
  }, [resolvedSavedFolderId, validPreferredFolderId, phraseResult, result]);

  const [targetFolderId, setTargetFolderId] = useState<string>(defaultFolderId);
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);

  useEffect(() => {
    setTargetFolderId(defaultFolderId);
    setPendingFolderId(null);
  }, [selectedWord?.cleanWord, selectedWord?.contextSentence, defaultFolderId]);

  const activeFolderId = pendingFolderId ?? resolvedSavedFolderId ?? targetFolderId;

  const medicalFolders = useMemo(
    () => folders.filter((folder) => folder.group === 'medical'),
    [folders],
  );

  const generalFolders = useMemo(
    () => folders.filter((folder) => folder.group === 'general'),
    [folders],
  );

  const hasTargetFolderInList = useMemo(
    () => folders.some((folder) => folder.id === activeFolderId),
    [folders, activeFolderId],
  );

  useEffect(() => {
    if (!selectedWord) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedWord, onClose]);

  const desktopPosition = useMemo(() => {
    if (isMobile || !selectedWord?.anchorRect || typeof window === 'undefined') {
      return null;
    }

    const rect = selectedWord.anchorRect;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2);

    const centeredLeft = rect.left + rect.width / 2 - width / 2;
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(centeredLeft, vw - width - VIEWPORT_MARGIN),
    );

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    const placeAbove = spaceBelow < POPOVER_ESTIMATED_HEIGHT && rect.top > spaceBelow;

    if (placeAbove) {
      return {
        left,
        width,
        bottom: Math.max(VIEWPORT_MARGIN, vh - rect.top + 8),
        maxHeight: Math.max(220, rect.top - VIEWPORT_MARGIN - 12),
      };
    }

    return {
      left,
      width,
      top: Math.min(rect.bottom + 8, vh - 160),
      maxHeight: Math.max(220, vh - rect.bottom - VIEWPORT_MARGIN - 12),
    };
  }, [isMobile, selectedWord]);

  if (!selectedWord) return null;

  const displayWord = phraseResult?.phrase || result?.word || selectedWord.cleanWord;
  const displayIpa = phraseResult ? `[${phraseResult.category}]` : result?.ipa || selectedWord.ipa || '';
  const cambridgeUrl = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(
    selectedWord.cleanWord.toLowerCase(),
  )}`;

  const cardContent = (
    <div className="space-y-4">
      {/* Header: Word, Part of Speech / Category badge, IPA / Category label, Cambridge Link, Save, Close */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-en text-lg font-bold text-ink tracking-tight break-words">
              {displayWord}
            </h3>
            {phraseResult ? (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-pastel-lavender text-pastel-lavender-fg">
                {phraseResult.category}
              </span>
            ) : (
              result?.partOfSpeech && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-inset/70 border border-border-hairline text-accent">{result.partOfSpeech}</span>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle">
            {displayIpa && <span className="font-mono text-ink-subtle">{displayIpa}</span>}
            {!phraseResult && (
              <a
                href={cambridgeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline whitespace-nowrap"
              >
                <span>Cambridge</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {(result || phraseResult) && (
            <button
              type="button"
              onClick={() => onToggleSave(activeFolderId)}
              aria-label={isSaved ? 'Bỏ lưu từ' : 'Lưu từ vào danh sách ôn tập'}
              title={isSaved ? 'Đã lưu từ' : 'Lưu từ'}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                isSaved
                  ? 'bg-pastel-lavender border-accent/60 text-pastel-lavender-fg'
                  : 'bg-surface-inset/70 border-border-hairline text-ink-subtle hover:text-ink hover:bg-surface'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung tra từ"
            className="w-9 h-9 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-ink-subtle hover:text-ink flex items-center justify-center cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Audio Pronunciation Control */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPlayUs}
          disabled={audioStatus === 'loading'}
          aria-label={`Nghe phát âm của ${displayWord}`}
          className={`min-h-[38px] px-4 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:cursor-wait es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
            audioStatus === 'playing'
              ? 'bg-cta text-cta-fg border-transparent'
              : audioStatus === 'loading'
                ? 'bg-surface-inset/70 border-accent/60 text-ink'
                : 'bg-surface-inset/70 border-border-hairline text-ink hover:bg-surface hover:border-accent/60'
          }`}
        >
          {audioStatus === 'loading' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-accent" />
          )}
          <span>{phraseResult ? 'Phát âm cả cụm' : 'US'}</span>
        </button>

        <span className="text-[11px] text-ink-subtle font-medium">
          {phraseResult ? 'Phát âm chuẩn tiếng Anh' : 'Giọng Mỹ chuẩn'}
        </span>
      </div>

      {/* Body: Loading / Error / Phrase Result / Dictionary Result */}
      {isLoading ? (
        <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 flex items-center gap-3 text-xs text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-accent shrink-0" />
          <span>{phraseResult ? 'Đang phân tích cụm từ theo ngữ cảnh...' : 'Đang phân tích nghĩa theo ngữ cảnh câu...'}</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-incorrect/10 border border-incorrect/35 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-incorrect shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-pastel-rose-fg">
                {ERROR_TITLES[error.code]}
              </p>
              <p className="text-xs text-ink leading-relaxed mt-1">{error.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-cta text-cta-fg hover:bg-cta-hover text-xs font-semibold flex items-center gap-1.5 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>

            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink flex items-center gap-1.5 cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <KeyRound className="w-3.5 h-3.5 text-accent" />
              <span>Cài đặt API Key</span>
            </button>
          </div>
        </div>
      ) : phraseResult ? (
        <div className="space-y-3">
          {/* Phrase Contextual Meaning */}
          <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 space-y-1">
            <p className="text-[11px] font-semibold text-ink-muted">Nghĩa tiếng Việt</p>
            <p className="text-sm font-bold text-ink leading-relaxed">
              {phraseResult.meaningVi}
            </p>
          </div>

          {/* Explanation / Nuance */}
          {phraseResult.explanationVi && (
            <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 space-y-1">
              <p className="text-[11px] font-semibold text-ink-muted">Giải thích cách dùng & sắc thái</p>
              <p className="text-xs text-ink-muted leading-relaxed">
                {phraseResult.explanationVi}
              </p>
            </div>
          )}

          {/* Example Sentence */}
          {phraseResult.exampleEn && (
            <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 space-y-1">
              <p className="text-[11px] font-semibold text-ink-muted">Ví dụ</p>
              <p className="text-xs text-ink font-semibold leading-relaxed">{phraseResult.exampleEn}</p>
              {phraseResult.exampleVi && (
                <p className="text-xs text-ink-muted leading-relaxed">{phraseResult.exampleVi}</p>
              )}
            </div>
          )}
        </div>
      ) : result ? (
        <div className="space-y-3">
          {/* Contextual Vietnamese Meaning */}
          <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 space-y-1">
            <p className="text-[11px] font-semibold text-ink-muted">Nghĩa theo ngữ cảnh câu</p>
            <p className="text-sm font-bold text-ink leading-relaxed">
              {result.contextualMeaning}
            </p>
          </div>

          {/* Medical Etymology Breakdown */}
          {result.isMedicalTerm && result.medicalBreakdown && (
            <div className="rounded-xl bg-surface-inset/70 border border-correct/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-correct">
                <Stethoscope className="w-4 h-4 shrink-0" />
                <span>Bóc tách thuật ngữ Y khoa</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {result.medicalBreakdown.prefix && (
                  <div className="rounded-xl bg-pastel-lavender border border-accent/30 p-3">
                    <p className="text-[10px] font-bold text-pastel-lavender-fg">Tiền tố (Prefix)</p>
                    <p className="text-xs font-semibold text-ink mt-0.5 break-words">
                      {result.medicalBreakdown.prefix}
                    </p>
                  </div>
                )}

                {result.medicalBreakdown.root && (
                  <div className="rounded-xl bg-pastel-mint border border-correct/30 p-3">
                    <p className="text-[10px] font-bold text-pastel-mint-fg">Gốc từ (Root)</p>
                    <p className="text-xs font-semibold text-ink mt-0.5 break-words">
                      {result.medicalBreakdown.root}
                    </p>
                  </div>
                )}

                {result.medicalBreakdown.suffix && (
                  <div className="rounded-xl bg-pastel-rose border border-incorrect/30 p-3">
                    <p className="text-[10px] font-bold text-pastel-rose-fg">Hậu tố (Suffix)</p>
                    <p className="text-xs font-semibold text-ink mt-0.5 break-words">
                      {result.medicalBreakdown.suffix}
                    </p>
                  </div>
                )}
              </div>

              <p className="text-xs text-ink-muted leading-relaxed">
                {result.medicalBreakdown.explanation}
              </p>
            </div>
          )}

          {/* Short Example Sentence */}
          {result.example && (
            <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 space-y-1">
              <p className="text-[11px] font-semibold text-ink-muted">Ví dụ</p>
              <p className="text-xs text-ink-muted leading-relaxed">{result.example}</p>
            </div>
          )}
        </div>
      ) : null}

      {/* Target Folder Picker + Primary Save to Vocab Vault Button */}
      {!isLoading && !error && (result || phraseResult) && (
        <div className="pt-3 border-t border-border-hairline space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="lookup-target-folder"
                className="text-[11px] font-semibold text-ink-muted"
              >
                Thư mục lưu
              </label>
              {sourceLessonTitle && (
                <span
                  title={`Nguồn: ${sourceLessonTitle}`}
                  className="inline-flex items-center gap-1 text-[11px] text-ink-subtle font-medium truncate max-w-[200px]"
                >
                  <BookOpen className="w-3 h-3 text-accent shrink-0" />
                  <span className="truncate">{sourceLessonTitle}</span>
                </span>
              )}
            </div>

            <div className="relative">
              <FolderOpen
                className="w-4 h-4 text-accent pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <select
                id="lookup-target-folder"
                value={activeFolderId}
                onChange={(e) => {
                  const newFolderId = e.target.value;
                  setTargetFolderId(newFolderId);
                  if (savedCard && onMoveCardToFolder) {
                    setPendingFolderId(newFolderId);
                    void Promise.resolve(onMoveCardToFolder(savedCard.id, newFolderId)).finally(() => {
                      setPendingFolderId(null);
                    });
                  }
                }}
                disabled={isSaved && !(savedCard && onMoveCardToFolder)}
                className="w-full min-h-[40px] appearance-none rounded-xl bg-surface-inset/70 border border-border-hairline hover:border-accent/50 pl-9 pr-9 py-2 text-xs font-semibold text-ink cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {!hasTargetFolderInList && (
                  <option value={activeFolderId}>{activeFolderId}</option>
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
                className="w-4 h-4 text-ink-subtle pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleSave(activeFolderId)}
            className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer es-pressable transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
              isSaved
                ? 'bg-pastel-lavender border-accent/50 text-pastel-lavender-fg hover:bg-pastel-rose hover:border-incorrect/35 hover:text-pastel-rose-fg'
                : 'bg-cta hover:bg-cta-hover border-transparent text-cta-fg shadow-[var(--es-shadow-card)]'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            <span>{isSaved ? 'Đã lưu trong Kho · Bỏ lưu' : 'Lưu vào Kho từ vựng'}</span>
          </button>
        </div>
      )}
    </div>
  );

  // Mobile (< 768px): Bottom Sheet with dimmed backdrop
  if (isMobile) {
    return (
      <div
        className="fixed inset-0 z-[900] bg-black/60 flex items-end word-lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Tra từ ${displayWord}`}
        onClick={onClose}
      >
        <div
          className="w-full border border-border-hairline bg-surface rounded-t-2xl px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto studio-scroll shadow-[var(--es-shadow-float)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-10 h-1 rounded-full bg-ink-subtle/30 mx-auto mb-4" aria-hidden="true" />
          {cardContent}
        </div>
      </div>
    );
  }

  // Desktop / iPad (>= 768px): Viewport-clamped floating Popover anchored near clicked word
  return (
    <div
      className="fixed inset-0 z-[900] word-lookup-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Tra từ ${displayWord}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed border border-border-hairline bg-surface rounded-2xl shadow-[var(--es-shadow-float)] p-5 overflow-y-auto studio-scroll"
        style={
          desktopPosition
            ? {
                left: `${desktopPosition.left}px`,
                width: `${desktopPosition.width}px`,
                top: desktopPosition.top !== undefined ? `${desktopPosition.top}px` : undefined,
                bottom:
                  desktopPosition.bottom !== undefined ? `${desktopPosition.bottom}px` : undefined,
                maxHeight: `${desktopPosition.maxHeight}px`,
              }
            : {
                right: '24px',
                top: '88px',
                width: `${POPOVER_WIDTH}px`,
                maxHeight: '75vh',
              }
        }
      >
        {cardContent}
      </div>
    </div>
  );
}
