import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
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
import {
  ExampleDifficultyLevel,
  GeneratedVocabCandidate,
  VocabCard,
  VocabCardInput,
  VocabGeneratorError,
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
}

const EXAMPLE_LEVEL_OPTIONS: { value: ExampleDifficultyLevel; label: string; hint: string }[] = [
  { value: 'auto', label: 'Tự động', hint: 'Khớp CEFR từ' },
  { value: 'basic', label: 'Cơ bản', hint: 'B1 dễ nói' },
  { value: 'advanced', label: 'Chuyên sâu', hint: 'C1–C2 học thuật' },
];

export function AiVocabGeneratorModal({
  isOpen,
  onClose,
  onSaveCards,
  onOpenApiKeyModal,
}: AiVocabGeneratorModalProps) {
  const [step, setStep] = useState<'input' | 'preview'>('input');
  const [rawInput, setRawInput] = useState<string>('');
  const [exampleLevel, setExampleLevel] = useState<ExampleDifficultyLevel>('auto');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<GeneratedVocabCandidate[]>([]);
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<AudioPlaybackState>({ key: null, phase: 'idle' });

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isAnalyzing && !isSaving) {
        stopWordPronunciation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isAnalyzing, isSaving, onClose]);

  useEffect(() => {
    const unsubscribe = subscribeAudioPlayback(setAudioState);
    return () => {
      unsubscribe();
      stopWordPronunciation();
    };
  }, []);

  if (!isOpen) return null;

  const selectedCandidates = candidates.filter((item) => item.selected);
  const selectedCount = selectedCandidates.length;
  const overwriteCount = selectedCandidates.filter((item) => item.alreadyExists).length;
  const allSelected = candidates.length > 0 && selectedCount === candidates.length;

  const handleClose = () => {
    if (isAnalyzing || isSaving) return;
    stopWordPronunciation();
    onClose();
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
      // Preserve 100% of rawInput on any error so user never loses typed/pasted text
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
      }));

      await onSaveCards(payload);
      // Reset cleanly after confirmed save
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-vocab-generator-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-[760px] max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#161A23] border border-[#262C3A] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#232938] bg-[#12161F]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#6366F1]/20 border border-[#7C83FF]/35 flex items-center justify-center text-[#A5B4FC] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="ai-vocab-generator-title"
                className="text-base font-bold text-white leading-tight truncate"
              >
                {step === 'input' ? 'AI Vocabulary Generator' : 'Duyệt & Lưu thẻ từ vựng'}
              </h2>
              <p className="text-xs text-[#8F99B2] mt-0.5 truncate">
                {step === 'input'
                  ? 'Nhập 1 từ, danh sách từ hoặc dán đoạn văn — AI tạo trọn bộ Flashcard'
                  : `AI đã trích xuất ${candidates.length} thẻ • Chọn thẻ muốn lưu vào kho SRS`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isAnalyzing || isSaving}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#8F99B2] hover:text-white hover:bg-[#1E2433] transition-colors cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ==================== STEP 1: INPUT ==================== */}
        {step === 'input' && (
          <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
              <div>
                <label
                  htmlFor="ai-vocab-raw-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-2"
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
                  className="w-full rounded-xl bg-[#0F1219] border border-[#262C3A] px-3.5 py-3 text-sm text-white placeholder:text-[#5B657D] leading-relaxed focus:outline-none focus:border-[#7C83FF] resize-y min-h-[140px] disabled:opacity-60"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7B8499]">
                  <span>
                    Dán đoạn văn: ưu tiên Y khoa / Chuyên ngành → Cụm động từ → Từ học thuật B2–C2
                    (tối đa 8 thẻ).
                  </span>
                  <span className="font-mono tabular-nums text-[#64748B]">
                    {rawInput.trim().length} ký tự
                  </span>
                </div>
              </div>

              {/* Compact Example Level Selector */}
              <div className="rounded-xl bg-[#0F1219] border border-[#232938] p-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div>
                    <p className="text-xs font-semibold text-[#E2E8F0]">Mức độ câu ví dụ</p>
                    <p className="text-[11px] text-[#7B8499] mt-0.5">
                      Điều chỉnh độ khó câu ví dụ AI tạo cho từng thẻ Flashcard
                    </p>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Mức độ câu ví dụ"
                    className="inline-flex p-1 rounded-xl bg-[#161A23] border border-[#262C3A] gap-1 self-start sm:self-auto"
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
                          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#6366F1] text-white shadow-xs'
                              : 'text-[#8F99B2] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Error Banner (preserves rawInput 100%) */}
              {errorMessage && (
                <div className="rounded-xl bg-[#2A161C] border border-[#5B2531] px-3.5 py-3 text-xs text-[#FCA5A5] space-y-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                    <span className="leading-relaxed">{errorMessage}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => void runAnalysis()}
                      disabled={isAnalyzing}
                      className="min-h-[32px] px-3 py-1 rounded-lg bg-[#381B24] hover:bg-[#49222E] border border-[#7A3041] text-[#FECACA] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenApiKeyModal}
                      disabled={isAnalyzing}
                      className="min-h-[32px] px-3 py-1 rounded-lg bg-[#1A1F2B] hover:bg-[#232A3A] border border-[#343C52] text-[#E2E8F0] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#7C83FF]" />
                      <span>Đổi API Key</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Step 1 Sticky Footer */}
            <div className="shrink-0 flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-[#232938] bg-[#12161F]">
              <button
                type="button"
                onClick={handleClose}
                disabled={isAnalyzing}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1A1F2B] hover:bg-[#242B3B] border border-[#2A3142] text-sm font-medium text-[#CBD5E1] transition-colors cursor-pointer disabled:opacity-40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isAnalyzing || !rawInput.trim()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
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

        {/* ==================== STEP 2: PREVIEW & APPROVE ==================== */}
        {step === 'preview' && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Step 2 Toolbar */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-[#232938] bg-[#141822]">
              <button
                type="button"
                onClick={() => {
                  stopWordPronunciation();
                  setErrorMessage(null);
                  setStep('input');
                }}
                disabled={isSaving}
                className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#94A3B8] hover:text-white hover:bg-[#1E2433] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Sửa nội dung gốc</span>
              </button>

              <div className="flex items-center gap-3">
                <span className="text-xs text-[#8F99B2]">
                  Đã chọn{' '}
                  <strong className="font-mono text-white tabular-nums">{selectedCount}</strong> /{' '}
                  <span className="font-mono tabular-nums">{candidates.length}</span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleAll}
                  disabled={isSaving}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1A1F2B] hover:bg-[#232A3A] border border-[#2C3448] text-xs font-semibold text-[#CBD5E1] cursor-pointer transition-colors"
                >
                  {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                </button>
              </div>
            </div>

            {/* Scrollable Preview Flashcard List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-3.5">
              {errorMessage && (
                <div className="rounded-xl bg-[#2A161C] border border-[#5B2531] px-3.5 py-2.5 text-xs text-[#FCA5A5] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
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
                    className={`rounded-2xl border p-4 transition-colors ${
                      candidate.selected
                        ? 'bg-[#181D28] border-[#384260]'
                        : 'bg-[#12161F] border-[#222836] opacity-75'
                    }`}
                  >
                    {/* Card Top Row: Checkbox + Domain + CEFR + Duplicate Badge + US Audio + Quick Edit */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={candidate.selected}
                          onClick={() => handleToggleSelect(candidate.tempId)}
                          className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            candidate.selected
                              ? 'bg-[#6366F1] border-[#7C83FF] text-white'
                              : 'bg-[#0F1219] border-[#333C52] text-transparent hover:border-[#6366F1]'
                          }`}
                          aria-label={`Chọn thẻ ${candidate.term}`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>

                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${catStyle.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${catStyle.dotClass}`} />
                          <span>{candidate.domainLabel}</span>
                        </span>

                        <span className="px-2 py-0.5 rounded-md bg-[#1E2332] border border-[#2E364A] font-mono text-[11px] font-semibold text-[#CBD5E1]">
                          {candidate.cefrLevel}
                        </span>

                        {candidate.alreadyExists && (
                          <span
                            title="Thẻ này đã tồn tại trong kho. Nếu tích chọn, nội dung sẽ được cập nhật và giữ nguyên lịch sử ôn SRS."
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[11px] font-semibold text-[#FBBF24]"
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
                          className={`min-h-[30px] px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:cursor-wait ${
                            isPlayingUs
                              ? 'bg-[#6366F1]/25 border-[#7C83FF] text-white'
                              : isLoadingUs
                                ? 'bg-[#1D2230] border-[#6366F1]/60 text-[#CBD5E1]'
                                : 'bg-[#1D2230] hover:bg-[#252C3D] border-[#2E3548] text-[#CBD5E1]'
                          }`}
                          aria-label={`Nghe phát âm Mỹ của ${candidate.term}`}
                        >
                          {isLoadingUs ? (
                            <Loader2 className="w-3 h-3 animate-spin text-[#7C83FF]" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-[#7C83FF]" />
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
                          className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            isEditing
                              ? 'bg-[#6366F1]/20 border-[#7C83FF] text-[#C7CBFF]'
                              : 'bg-[#161A23] hover:bg-[#1F2534] border-[#2A3245] text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          <Pencil className="w-3 h-3" />
                          <span className="hidden sm:inline">Chỉnh sửa nhanh</span>
                        </button>
                      </div>
                    </div>

                    {/* Term + IPA + Part of Speech */}
                    <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <h3 className="text-lg font-bold text-white tracking-tight">
                        {candidate.term}
                      </h3>
                      {candidate.ipa && (
                        <span className="font-mono text-xs text-[#94A3B8]">{candidate.ipa}</span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-[#7C83FF]/15 text-[11px] font-semibold text-[#A5B4FC]">
                        {candidate.partOfSpeech}
                      </span>
                    </div>

                    {/* Meaning & Nuance */}
                    <p className="mt-2 text-[15px] font-semibold text-white leading-snug">
                      {candidate.contextualMeaning}
                    </p>
                    {candidate.nuance && (
                      <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
                        {candidate.nuance}
                      </p>
                    )}

                    {/* Medical Breakdown (ONLY when isMedicalTerm === true) */}
                    {medicalParts.length > 0 && (
                      <div className="mt-3 rounded-xl bg-[#0F1219] border border-[#1E2E2A] p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {medicalParts.map((part, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <span className="px-2.5 py-1 rounded-lg bg-[#161D28] border border-[#273345] text-xs">
                                <span className="font-mono font-bold text-[#A5B4FC]">
                                  {part.parsed.token}
                                </span>
                                {part.parsed.meaning && (
                                  <>
                                    <span className="mx-1 text-[#475569]">·</span>
                                    <span className="text-[#CBD5E1]">{part.parsed.meaning}</span>
                                  </>
                                )}
                              </span>
                              {idx < medicalParts.length - 1 && (
                                <span className="text-xs font-bold text-[#64748B]">+</span>
                              )}
                            </div>
                          ))}
                        </div>
                        {candidate.medicalBreakdown?.explanation && (
                          <p className="mt-1.5 text-xs text-[#8F99B2] leading-relaxed">
                            {candidate.medicalBreakdown.explanation}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Example Sentence */}
                    {splitEx.english && (
                      <div className="mt-3 rounded-xl bg-[#0F1219] border border-[#232938] px-3.5 py-2.5">
                        <p className="text-[13px] text-[#E2E8F0] leading-relaxed">
                          “
                          {exampleTokens.map((tok, i) =>
                            tok.isMatch ? (
                              <span
                                key={i}
                                className="px-1 py-0.5 rounded bg-[#7C83FF]/25 text-[#D5D8FF] font-semibold"
                              >
                                {tok.text}
                              </span>
                            ) : (
                              <span key={i}>{tok.text}</span>
                            ),
                          )}
                          ”
                        </p>
                        {splitEx.vietnamese && (
                          <p className="mt-1 text-xs text-[#8F99B2] leading-relaxed">
                            {splitEx.vietnamese}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Context Sentence from Pasted Passage */}
                    {candidate.contextSentence && (
                      <p className="mt-2 text-[11px] text-[#7B8499] leading-relaxed line-clamp-2">
                        <span className="font-semibold text-[#94A3B8]">Ngữ cảnh gốc:</span> “
                        {candidate.contextSentence}”
                      </p>
                    )}

                    {/* Collocations Chips */}
                    {candidate.collocations.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[#7B8499] mr-0.5">
                          Cụm đi kèm:
                        </span>
                        {candidate.collocations.map((col, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-[#111520] border border-[#262E42] text-[11px] font-medium text-[#CBD5E1]"
                          >
                            {col}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Compact Inline Quick Edit Drawer */}
                    {isEditing && (
                      <div className="mt-3 pt-3 border-t border-[#262E42] space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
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
                              className="w-full rounded-lg bg-[#0F1219] border border-[#2C354A] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#7C83FF]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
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
                              className="w-full rounded-lg bg-[#0F1219] border border-[#2C354A] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#7C83FF]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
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
                            className="w-full rounded-lg bg-[#0F1219] border border-[#2C354A] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#7C83FF]"
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Step 2 Sticky Footer */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-[#232938] bg-[#12161F]">
              <p className="text-[11px] text-[#8F99B2]">
                {overwriteCount > 0
                  ? `${overwriteCount} thẻ trùng sẽ cập nhật nội dung & giữ nguyên lịch SRS.`
                  : 'Thẻ mới sẽ sẵn sàng ôn tập ngay trong tab Ôn tập (SRS).'}
              </p>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1A1F2B] hover:bg-[#242B3B] border border-[#2A3142] text-sm font-medium text-[#CBD5E1] transition-colors cursor-pointer disabled:opacity-40"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveSelected()}
                  disabled={selectedCount === 0 || isSaving}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-sm font-semibold text-[#062218] inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40"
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
      </div>
    </div>
  );
}
