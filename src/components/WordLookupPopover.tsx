import {
  AlertCircle,
  Bookmark,
  ExternalLink,
  KeyRound,
  Loader2,
  RotateCcw,
  Stethoscope,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import {
  DictionaryErrorCode,
  DictionaryLookupError,
  WordLookupResult,
} from '../types/dictionary';
import { PhraseLookupResult } from '../services/phraseLookupService';
import { AudioPlaybackPhase } from '../services/pronunciationService';
import { SelectedWordInfo } from '../types/lesson';

interface WordLookupPopoverProps {
  isMobile: boolean;
  selectedWord: SelectedWordInfo | null;
  result: WordLookupResult | null;
  phraseResult?: PhraseLookupResult | null;
  isLoading: boolean;
  error: DictionaryLookupError | null;
  audioStatus: AudioPlaybackPhase;
  isSaved: boolean;
  onClose: () => void;
  onRetry: () => void;
  onOpenApiKeyModal: () => void;
  onPlayUs: () => void;
  onToggleSave: () => void;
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
  onClose,
  onRetry,
  onOpenApiKeyModal,
  onPlayUs,
  onToggleSave,
}: WordLookupPopoverProps) {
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
              onClick={onToggleSave}
              aria-label={isSaved ? 'Bỏ lưu từ' : 'Lưu từ vào danh sách ôn tập'}
              title={isSaved ? 'Đã lưu từ' : 'Lưu từ'}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer es-pressable focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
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
