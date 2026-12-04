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
      className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-vocab-generator-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-[760px] mx-3 sm:mx-auto max-h-[85dvh] overflow-y-auto studio-scroll flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] select-text"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border-hairline bg-surface">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-pastel-lavender border border-border-hairline flex items-center justify-center text-pastel-lavender-fg shrink-0 shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="ai-vocab-generator-title"
                className="text-base font-bold text-ink leading-tight truncate"
              >
                {step === 'input' ? 'AI Vocabulary Generator' : 'Duyệt & Lưu thẻ từ vựng'}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5 truncate font-medium">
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
            className="es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:text-ink hover:bg-surface-inset/70 transition-colors cursor-pointer disabled:opacity-40 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ==================== STEP 1: INPUT ==================== */}
        {step === 'input' && (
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
                  className="w-full rounded-xl bg-surface-inset/70 border border-border-hairline px-4 py-3 text-sm text-ink placeholder:text-ink-subtle leading-relaxed focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 resize-y min-h-[140px] disabled:opacity-60 shadow-xs"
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

              {/* Compact Example Level Selector */}
              <div className="rounded-xl bg-surface-inset/70 border border-border-hairline p-4 shadow-xs">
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
                          className={`es-pressable min-h-[38px] px-3.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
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
                <div className="rounded-xl bg-pastel-rose border border-border-hairline px-4 py-3 text-xs text-pastel-rose-fg space-y-2.5 font-medium shadow-xs">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-pastel-rose-fg" />
                    <span className="leading-relaxed">{errorMessage}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => void runAnalysis()}
                      disabled={isAnalyzing}
                      className="es-pressable min-h-[38px] px-3.5 py-1 rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-ink font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenApiKeyModal}
                      disabled={isAnalyzing}
                      className="es-pressable min-h-[38px] px-3.5 py-1 rounded-xl bg-surface hover:bg-surface-inset/70 border border-border-hairline text-ink font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
                className="es-pressable min-h-[44px] px-4 py-2.5 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-sm font-bold text-ink transition-colors cursor-pointer disabled:opacity-40 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isAnalyzing || !rawInput.trim()}
                className="es-pressable min-h-[44px] px-6 py-2.5 rounded-xl bg-cta hover:bg-cta-hover text-sm font-bold text-cta-fg inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
          <div className="flex-1 min-h-0 flex flex-col select-none">
            {/* Step 2 Toolbar */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-border-hairline bg-surface">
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

              <div className="flex items-center gap-3">
                <span className="text-xs text-ink-muted font-medium">
                  Đã chọn{' '}
                  <strong className="font-mono text-ink tabular-nums font-bold">{selectedCount}</strong> /{' '}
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
                <div className="rounded-xl bg-pastel-rose border border-border-hairline px-4 py-3 text-xs text-pastel-rose-fg flex items-center gap-2 font-medium shadow-xs">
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
                    className={`rounded-xl border p-4.5 transition-colors shadow-xs ${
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
                          className={`es-pressable w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            candidate.selected
                              ? 'bg-cta border-transparent text-cta-fg'
                              : 'bg-surface border-border-hairline text-transparent hover:border-accent'
                          }`}
                          aria-label={`Chọn thẻ ${candidate.term}`}
                        >
                          <Check className="w-3.5 h-3.5" />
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
                            title="Thẻ này đã tồn tại trong kho. Nếu tích chọn, nội dung sẽ được cập nhật và giữ nguyên lịch sử ôn SRS."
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
                          className={`es-pressable min-h-[38px] px-3.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-wait shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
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
                          className={`es-pressable min-h-[38px] px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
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
                              className="w-full min-h-[38px] rounded-xl bg-surface border border-border-hairline px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs"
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
                              className="w-full min-h-[38px] rounded-xl bg-surface border border-border-hairline px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs"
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
                            className="w-full min-h-[38px] rounded-xl bg-surface border border-border-hairline px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 shadow-xs"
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
                  ? `${overwriteCount} thẻ trùng sẽ cập nhật nội dung & giữ nguyên lịch SRS.`
                  : 'Thẻ mới sẽ sẵn sàng ôn tập ngay trong tab Ôn tập (SRS).'}
              </p>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="es-pressable min-h-[44px] px-4 py-2.5 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-sm font-bold text-ink transition-colors cursor-pointer disabled:opacity-40 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveSelected()}
                  disabled={selectedCount === 0 || isSaving}
                  className="es-pressable min-h-[44px] px-6 py-2.5 rounded-xl bg-pastel-mint hover:bg-pastel-mint/80 text-sm font-bold text-pastel-mint-fg border border-border-hairline inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
