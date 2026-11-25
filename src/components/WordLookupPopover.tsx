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

const POPOVER_WIDTH = 376;
const POPOVER_ESTIMATED_HEIGHT = 360;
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
            <h3 className="text-lg font-bold text-white tracking-tight break-words">
              {displayWord}
            </h3>
            {phraseResult ? (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#6366F1]/25 text-[#A5B4FC] border border-[#6366F1]/40">
                {phraseResult.category}
              </span>
            ) : (
              result?.partOfSpeech && (
                <span className="text-xs font-medium text-[#A5B4FC]">{result.partOfSpeech}</span>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
            {displayIpa && <span className="font-mono text-[#CBD5E1]">{displayIpa}</span>}
            {!phraseResult && (
              <a
                href={cambridgeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#818CF8] hover:text-[#A5B4FC] transition-colors whitespace-nowrap"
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
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                isSaved
                  ? 'bg-[#6366F1]/20 border-[#6366F1] text-[#A5B4FC]'
                  : 'bg-[#12151B] border-[#262A34] text-[#94A3B8] hover:text-white hover:border-[#363C4B]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung tra từ"
            className="w-9 h-9 rounded-xl bg-[#12151B] hover:bg-[#262A34] border border-[#262A34] text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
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
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-wait ${
            audioStatus === 'playing'
              ? 'bg-[#6366F1] border-[#7C83FF] text-white'
              : audioStatus === 'loading'
                ? 'bg-[#1D2230] border-[#6366F1]/60 text-[#CBD5E1]'
                : 'bg-[#12151B] border-[#262A34] text-[#E2E8F0] hover:border-[#6366F1]/60'
          }`}
        >
          {audioStatus === 'loading' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C83FF]" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-[#7C83FF]" />
          )}
          <span>{phraseResult ? 'Phát âm cả cụm' : 'US'}</span>
        </button>

        <span className="text-[11px] text-[#64748B]">
          {phraseResult ? 'Phát âm chuẩn tiếng Anh' : 'Giọng Mỹ chuẩn'}
        </span>
      </div>

      {/* Body: Loading / Error / Phrase Result / Dictionary Result */}
      {isLoading ? (
        <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-4 flex items-center gap-3 text-xs text-[#94A3B8]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6366F1] shrink-0" />
          <span>{phraseResult ? 'Đang phân tích cụm từ theo ngữ cảnh...' : 'Đang phân tích nghĩa theo ngữ cảnh câu...'}</span>
        </div>
      ) : error ? (
        <div className="rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/35 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#FDA4AF]">
                {ERROR_TITLES[error.code]}
              </p>
              <p className="text-xs text-[#E2E8F0] leading-relaxed mt-1">{error.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>

            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#181B22] hover:bg-[#262A34] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#818CF8]" />
              <span>Cài đặt API Key</span>
            </button>
          </div>
        </div>
      ) : phraseResult ? (
        <div className="space-y-3">
          {/* Phrase Contextual Meaning */}
          <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-[#94A3B8]">Nghĩa tiếng Việt</p>
            <p className="text-sm font-medium text-white leading-relaxed">
              {phraseResult.meaningVi}
            </p>
          </div>

          {/* Explanation / Nuance */}
          {phraseResult.explanationVi && (
            <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 space-y-1">
              <p className="text-[11px] font-medium text-[#94A3B8]">Giải thích cách dùng & sắc thái</p>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {phraseResult.explanationVi}
              </p>
            </div>
          )}

          {/* Example Sentence */}
          {phraseResult.exampleEn && (
            <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 space-y-1">
              <p className="text-[11px] font-medium text-[#94A3B8]">Ví dụ</p>
              <p className="text-xs text-white font-medium leading-relaxed">{phraseResult.exampleEn}</p>
              {phraseResult.exampleVi && (
                <p className="text-xs text-[#94A3B8] leading-relaxed">{phraseResult.exampleVi}</p>
              )}
            </div>
          )}
        </div>
      ) : result ? (
        <div className="space-y-3">
          {/* Contextual Vietnamese Meaning */}
          <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-[#94A3B8]">Nghĩa theo ngữ cảnh câu</p>
            <p className="text-sm font-medium text-white leading-relaxed">
              {result.contextualMeaning}
            </p>
          </div>

          {/* Medical Etymology Breakdown */}
          {result.isMedicalTerm && result.medicalBreakdown && (
            <div className="rounded-xl bg-[#12151B] border border-[#10B981]/35 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#10B981]">
                <Stethoscope className="w-4 h-4 shrink-0" />
                <span>Bóc tách thuật ngữ Y khoa</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {result.medicalBreakdown.prefix && (
                  <div className="rounded-lg bg-[#6366F1]/12 border border-[#6366F1]/30 p-2.5">
                    <p className="text-[10px] font-semibold text-[#A5B4FC]">Tiền tố (Prefix)</p>
                    <p className="text-xs font-medium text-white mt-0.5 break-words">
                      {result.medicalBreakdown.prefix}
                    </p>
                  </div>
                )}

                {result.medicalBreakdown.root && (
                  <div className="rounded-lg bg-[#10B981]/12 border border-[#10B981]/30 p-2.5">
                    <p className="text-[10px] font-semibold text-[#6EE7B7]">Gốc từ (Root)</p>
                    <p className="text-xs font-medium text-white mt-0.5 break-words">
                      {result.medicalBreakdown.root}
                    </p>
                  </div>
                )}

                {result.medicalBreakdown.suffix && (
                  <div className="rounded-lg bg-[#F43F5E]/12 border border-[#F43F5E]/30 p-2.5">
                    <p className="text-[10px] font-semibold text-[#FDA4AF]">Hậu tố (Suffix)</p>
                    <p className="text-xs font-medium text-white mt-0.5 break-words">
                      {result.medicalBreakdown.suffix}
                    </p>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {result.medicalBreakdown.explanation}
              </p>
            </div>
          )}

          {/* Short Example Sentence */}
          {result.example && (
            <div className="rounded-xl bg-[#12151B] border border-[#262A34] p-3.5 space-y-1">
              <p className="text-[11px] font-medium text-[#94A3B8]">Ví dụ</p>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">{result.example}</p>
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
        className="fixed inset-0 z-40 bg-black/60 flex items-end word-lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Tra từ ${displayWord}`}
        onClick={onClose}
      >
        <div
          className="w-full bg-[#181B22] border-t border-[#262A34] rounded-t-2xl px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto studio-scroll shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-10 h-1 rounded-full bg-[#363C4B] mx-auto mb-3.5" aria-hidden="true" />
          {cardContent}
        </div>
      </div>
    );
  }

  // Desktop / iPad (>= 768px): Viewport-clamped floating Popover anchored near clicked word
  return (
    <div
      className="fixed inset-0 z-40 word-lookup-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Tra từ ${displayWord}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bg-[#181B22] border border-[#262A34] rounded-2xl p-4 overflow-y-auto studio-scroll shadow-2xl"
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
