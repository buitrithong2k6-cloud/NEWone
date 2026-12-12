import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  extractBlankIndices,
  gradeGrammarQuestion,
} from '../modules/grammar/gradingEngine';
import {
  askGrammarFollowUp,
  diagnoseGrammarAnswer,
  GrammarServiceError,
  summarizeGrammarMistakes,
  translateGrammarSentence,
  type GrammarFollowUpTurn,
} from '../modules/grammar/grammarService';
import {
  createCustomGrammarFolder,
  deleteCustomGrammarFolder,
  deleteGrammarTopicPack,
  getCustomGrammarFolders,
  loadAllGrammarAttempts,
  loadGrammarTopicPacks,
  renameCustomGrammarFolder,
  saveGrammarAttempt,
  saveGrammarAttemptsBatch,
  saveGrammarTopicPack,
} from '../modules/grammar/grammarStorage';
import {
  buildGrammarAttemptId,
  type GrammarAttempt,
  type GrammarBlankItem,
  type GrammarFolder,
  type GrammarGradeResult,
  type GrammarQuestion,
  type GrammarQuestionType,
  type GrammarTopicPack,
  type GrammarUserAnswer,
  type GrammarWrongItemInput,
} from '../modules/grammar/grammarTypes';
import { SYNC_DATA_MERGED_EVENT } from '../services/syncService';

export type GrammarFilterMode = 'all' | 'wrong' | 'bookmarked';
export type GrammarFolderFilterId = 'all' | 'uncategorized' | (string & {});

export type { GrammarFollowUpTurn };

export interface GrammarAiTaskState {
  data: string | null;
  isLoading: boolean;
  error: string | null;
}

export interface GrammarTopicStats {
  total: number;
  answered: number;
  correct: number;
  wrong: number;
  bookmarked: number;
  progressPercent: number;
  wrongPercent: number;
}

export interface GrammarOverallStats {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  bookmarkedCount: number;
  progressPercent: number;
}

export type GrammarImportResult =
  | { ok: true; pack: GrammarTopicPack }
  | { ok: false; error: string };

export type GrammarFolderCreateResult =
  | { ok: true; folder: GrammarFolder }
  | { ok: false; error: string };

export interface GrammarAiRequestOptions {
  bypassCache?: boolean;
}

export interface UseGrammarStudioOptions {
  onMutated?: () => void;
  onNotify?: (message: string) => void;
}

const SAMPLE_SEEDED_KEY = 'es_gm_sample_seeded';
const SAMPLE_PACK_URL = '/grammar-packs/sample-tenses.json';

function hasSeededSamplePack(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SAMPLE_SEEDED_KEY) === '1';
  } catch {
    return false;
  }
}

function markSamplePackSeeded(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAMPLE_SEEDED_KEY, '1');
  } catch {
    // Gracefully ignore Safari Private Mode / QuotaExceededError
  }
}

const VALID_TYPES: ReadonlySet<GrammarQuestionType> = new Set([
  'mcq',
  'fill_blank',
  'rewrite',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function generatePackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `gm_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function groupAttemptsByTopic(
  attempts: GrammarAttempt[],
): Record<string, Record<string, GrammarAttempt>> {
  const grouped: Record<string, Record<string, GrammarAttempt>> = {};
  for (const attempt of attempts) {
    if (!grouped[attempt.topicId]) {
      grouped[attempt.topicId] = {};
    }
    const existing = grouped[attempt.topicId][attempt.questionId];
    if (!existing || attempt.updatedAt >= existing.updatedAt) {
      grouped[attempt.topicId][attempt.questionId] = attempt;
    }
  }
  return grouped;
}

function getOrderedQuestionBlanks(question: GrammarQuestion): GrammarBlankItem[] {
  const promptIndices = extractBlankIndices(question.prompt);

  if (Array.isArray(question.blanks) && question.blanks.length > 0) {
    const byIndex = new Map<number, GrammarBlankItem>();
    for (const blank of question.blanks) {
      if (blank && Number.isInteger(blank.index) && blank.index > 0) {
        byIndex.set(blank.index, blank);
      }
    }

    if (promptIndices.length > 0) {
      const ordered: GrammarBlankItem[] = [];
      for (const idx of promptIndices) {
        const found = byIndex.get(idx);
        if (found) {
          ordered.push(found);
          byIndex.delete(idx);
        }
      }
      const remaining = Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
      return [...ordered, ...remaining];
    }

    return Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
  }

  const fallbackAnswers = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];
  return [{ index: promptIndices[0] ?? 1, acceptedAnswers: fallbackAnswers }];
}

function formatQuestionCorrectAnswer(question: GrammarQuestion): string {
  if (question.type === 'mcq') {
    const options = Array.isArray(question.options) ? question.options : [];
    const idx =
      typeof question.correctOptionIndex === 'number' ? question.correctOptionIndex : -1;
    if (idx >= 0 && idx < options.length) {
      const letter = String.fromCharCode(65 + idx);
      return `${letter}. ${options[idx]}`;
    }
    return '';
  }

  if (question.type === 'fill_blank') {
    const blanks = getOrderedQuestionBlanks(question);
    if (blanks.length === 1) {
      return blanks[0].acceptedAnswers.slice(0, 2).join(' / ');
    }
    return blanks
      .map((blank) => `(${blank.index}) ${blank.acceptedAnswers[0] ?? ''}`)
      .join(' | ');
  }

  const accepted = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];
  return accepted.slice(0, 2).join(' / ');
}

function formatQuestionUserAnswer(
  question: GrammarQuestion,
  userAnswer: GrammarUserAnswer,
): string {
  if (userAnswer === null || userAnswer === undefined) {
    return '(Chưa trả lời)';
  }

  if (question.type === 'mcq') {
    const options = Array.isArray(question.options) ? question.options : [];
    const idx =
      typeof userAnswer === 'number'
        ? userAnswer
        : typeof userAnswer === 'string' && /^\d+$/.test(userAnswer.trim())
          ? Number(userAnswer.trim())
          : -1;
    if (idx >= 0 && idx < options.length) {
      const letter = String.fromCharCode(65 + idx);
      return `${letter}. ${options[idx]}`;
    }
    return String(userAnswer);
  }

  if (question.type === 'fill_blank') {
    const blanks = getOrderedQuestionBlanks(question);
    if (Array.isArray(userAnswer)) {
      if (blanks.length === 1) {
        return (userAnswer[0] ?? '').trim() || '(Trống)';
      }
      return blanks
        .map((blank, idx) => `(${blank.index}) ${(userAnswer[idx] ?? '').trim() || '(Trống)'}`)
        .join(' | ');
    }
    return String(userAnswer).trim() || '(Trống)';
  }

  if (Array.isArray(userAnswer)) {
    return userAnswer.join(' ').trim() || '(Trống)';
  }

  return String(userAnswer).trim() || '(Trống)';
}

function buildReadablePromptForTranslation(question: GrammarQuestion): string {
  const cleanedPrompt = question.prompt.replace(/\{\{\s*\d+\s*\}\}/g, '_____').trim();
  if (question.type === 'mcq' && Array.isArray(question.options) && question.options.length > 0) {
    return cleanedPrompt;
  }
  return cleanedPrompt;
}

function computeTopicStats(
  pack: GrammarTopicPack,
  topicAttempts: Record<string, GrammarAttempt> | undefined,
): GrammarTopicStats {
  const total = pack.questions.length;
  let correct = 0;
  let wrong = 0;
  let bookmarked = 0;

  if (topicAttempts) {
    for (const q of pack.questions) {
      const attempt = topicAttempts[q.id];
      if (!attempt) continue;
      if (attempt.status === 'correct') correct += 1;
      else if (attempt.status === 'wrong') wrong += 1;
      if (attempt.isBookmarked) bookmarked += 1;
    }
  }

  const answered = correct + wrong;
  const progressPercent = total > 0 ? Math.round((answered / total) * 100) : 0;
  const wrongPercent = total > 0 ? Math.round((wrong / total) * 100) : 0;

  return {
    total,
    answered,
    correct,
    wrong,
    bookmarked,
    progressPercent,
    wrongPercent,
  };
}

function parseAndValidateTopicPackJson(
  rawJsonText: string,
  targetFolderId?: string,
): { ok: true; pack: GrammarTopicPack } | { ok: false; error: string } {
  const trimmed = rawJsonText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Vui lòng dán chuỗi JSON hoặc chọn tệp .json trước khi nạp chuyên đề.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'Chuỗi JSON không đúng cú pháp. Vui lòng kiểm tra lại dấu ngoặc nhọn, ngoặc kép hoặc dấu phẩy.',
    };
  }

  const rawItems = Array.isArray(parsed) ? parsed : [parsed];
  if (rawItems.length === 0) {
    return {
      ok: false,
      error: 'Dữ liệu JSON rỗng hoặc không chứa chuyên đề nào.',
    };
  }

  const currentFolders = getCustomGrammarFolders();
  const validatedPacks: GrammarTopicPack[] = [];

  for (let itemIdx = 0; itemIdx < rawItems.length; itemIdx++) {
    const raw = rawItems[itemIdx];
    if (!isPlainObject(raw)) {
      return {
        ok: false,
        error: `Phần tử chuyên đề #${itemIdx + 1} phải là một đối tượng JSON.`,
      };
    }

    const title =
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : typeof raw.topicTitle === 'string' && raw.topicTitle.trim()
          ? raw.topicTitle.trim()
          : '';

    if (!title) {
      return {
        ok: false,
        error: `Thiếu trường "title" (hoặc "topicTitle") tên chuyên đề tại phần tử #${itemIdx + 1}.`,
      };
    }

    if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
      return {
        ok: false,
        error: `Chuyên đề "${title}": thiếu mảng "questions" hoặc danh sách câu hỏi đang rỗng.`,
      };
    }

    const packId =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : typeof raw.topicId === 'string' && raw.topicId.trim()
          ? raw.topicId.trim()
          : generatePackId();

    const subtitleRaw =
      typeof raw.subtitle === 'string' && raw.subtitle.trim()
        ? raw.subtitle.trim()
        : typeof raw.description === 'string' && raw.description.trim()
          ? raw.description.trim()
          : undefined;
    const subtitle = subtitleRaw || undefined;

    let resolvedFolderId =
      targetFolderId && targetFolderId.trim() && targetFolderId !== 'all'
        ? targetFolderId.trim()
        : typeof raw.folderId === 'string' && raw.folderId.trim()
          ? raw.folderId.trim()
          : undefined;

    if (
      (!targetFolderId || targetFolderId === 'all') &&
      typeof raw.folderTitle === 'string' &&
      raw.folderTitle.trim()
    ) {
      const folderName = raw.folderTitle.trim();
      const targetNameLower = folderName.toLowerCase();
      const existingFolder = currentFolders.find(
        (f) => f.name.trim().toLowerCase() === targetNameLower,
      );
      if (existingFolder) {
        resolvedFolderId = existingFolder.id;
      } else {
        try {
          const newFolder = createCustomGrammarFolder(folderName);
          currentFolders.push(newFolder);
          resolvedFolderId = newFolder.id;
        } catch {
          // ignore folder creation error if any
        }
      }
    }

    const usedIds = new Set<string>();
    const validatedQuestions: GrammarQuestion[] = [];

    for (let i = 0; i < raw.questions.length; i++) {
      const rawQ = raw.questions[i];
      const qLabel = `Chuyên đề "${title}" - Câu #${i + 1}`;

      if (!isPlainObject(rawQ)) {
        return { ok: false, error: `${qLabel}: phần tử câu hỏi phải là một đối tượng JSON.` };
      }

      const prompt = typeof rawQ.prompt === 'string' ? rawQ.prompt.trim() : '';
      if (!prompt) {
        return { ok: false, error: `${qLabel}: thiếu nội dung câu hỏi ("prompt").` };
      }

      const section =
        typeof rawQ.section === 'string' && rawQ.section.trim()
          ? rawQ.section.trim()
          : undefined;

      const rawType = typeof rawQ.type === 'string' ? rawQ.type.trim() : '';
      if (!VALID_TYPES.has(rawType as GrammarQuestionType)) {
        return {
          ok: false,
          error: `${qLabel}: trường "type" phải là "mcq", "fill_blank" hoặc "rewrite".`,
        };
      }
      const type = rawType as GrammarQuestionType;

      let id = typeof rawQ.id === 'string' && rawQ.id.trim() ? rawQ.id.trim() : `gq_${i + 1}`;
      if (usedIds.has(id)) {
        id = `${id}_${i + 1}`;
      }
      usedIds.add(id);

      const explanation =
        typeof rawQ.explanation === 'string' && rawQ.explanation.trim()
          ? rawQ.explanation.trim()
          : undefined;

      if (type === 'mcq') {
        if (!Array.isArray(rawQ.options)) {
          return { ok: false, error: `${qLabel} (Trắc nghiệm): thiếu mảng "options".` };
        }
        const options = rawQ.options
          .filter((opt): opt is string => typeof opt === 'string' && opt.trim().length > 0)
          .map((opt) => opt.trim());
        if (options.length < 2) {
          return {
            ok: false,
            error: `${qLabel} (Trắc nghiệm): mảng "options" cần ít nhất 2 lựa chọn không rỗng.`,
          };
        }

        let correctOptionIndex = -1;
        if (
          typeof rawQ.correctOptionIndex === 'number' &&
          Number.isInteger(rawQ.correctOptionIndex)
        ) {
          correctOptionIndex = rawQ.correctOptionIndex;
        } else if (
          typeof rawQ.correctIndex === 'number' &&
          Number.isInteger(rawQ.correctIndex)
        ) {
          correctOptionIndex = rawQ.correctIndex;
        } else if (
          typeof rawQ.answerIndex === 'number' &&
          Number.isInteger(rawQ.answerIndex)
        ) {
          correctOptionIndex = rawQ.answerIndex;
        } else if (
          typeof rawQ.answer === 'number' &&
          Number.isInteger(rawQ.answer)
        ) {
          correctOptionIndex = rawQ.answer;
        } else if (
          typeof rawQ.answer === 'string' &&
          /^\d+$/.test(rawQ.answer.trim())
        ) {
          correctOptionIndex = Number(rawQ.answer.trim());
        }

        if (
          correctOptionIndex < 0 ||
          correctOptionIndex >= options.length
        ) {
          return {
            ok: false,
            error: `${qLabel} (Trắc nghiệm): không tìm thấy đáp án đúng hợp lệ (hỗ trợ correctOptionIndex, correctIndex, answerIndex, answer).`,
          };
        }

        validatedQuestions.push({
          id,
          type,
          prompt,
          ...(section ? { section } : {}),
          options,
          correctOptionIndex,
          ...(explanation ? { explanation } : {}),
        });
        continue;
      }

      if (type === 'fill_blank') {
        const blanks: GrammarBlankItem[] = [];
        if (rawQ.blanks !== undefined) {
          if (!Array.isArray(rawQ.blanks)) {
            return { ok: false, error: `${qLabel} (Điền từ): trường "blanks" phải là một mảng.` };
          }
          const seenBlankIndices = new Set<number>();
          for (let bIdx = 0; bIdx < rawQ.blanks.length; bIdx++) {
            const rawBlank = rawQ.blanks[bIdx];
            if (!isPlainObject(rawBlank)) {
              return {
                ok: false,
                error: `${qLabel} (Điền từ): phần tử blanks[${bIdx}] không hợp lệ.`,
              };
            }
            if (
              typeof rawBlank.index !== 'number' ||
              !Number.isInteger(rawBlank.index) ||
              rawBlank.index <= 0
            ) {
              return {
                ok: false,
                error: `${qLabel} (Điền từ): blanks[${bIdx}].index phải là số nguyên dương (>= 1).`,
              };
            }
            if (seenBlankIndices.has(rawBlank.index)) {
              return {
                ok: false,
                error: `${qLabel} (Điền từ): chỉ số ô trống index=${rawBlank.index} bị trùng lặp.`,
              };
            }
            seenBlankIndices.add(rawBlank.index);

            const accepted = Array.isArray(rawBlank.acceptedAnswers)
              ? rawBlank.acceptedAnswers
                  .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
                  .map((a) => a.trim())
              : [];
            if (accepted.length === 0) {
              return {
                ok: false,
                error: `${qLabel} (Điền từ): ô trống #${rawBlank.index} thiếu mảng "acceptedAnswers" hợp lệ.`,
              };
            }

            const hint =
              typeof rawBlank.hint === 'string' && rawBlank.hint.trim()
                ? rawBlank.hint.trim()
                : undefined;
            blanks.push({
              index: rawBlank.index,
              acceptedAnswers: accepted,
              ...(hint ? { hint } : {}),
            });
          }
        }

        const topAccepted = Array.isArray(rawQ.acceptedAnswers)
          ? rawQ.acceptedAnswers
              .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
              .map((a) => a.trim())
          : [];

        if (blanks.length === 0 && topAccepted.length === 0) {
          return {
            ok: false,
            error: `${qLabel} (Điền từ): cần cung cấp mảng "blanks" hoặc "acceptedAnswers" hợp lệ.`,
          };
        }

        validatedQuestions.push({
          id,
          type,
          prompt,
          ...(section ? { section } : {}),
          ...(blanks.length > 0 ? { blanks } : {}),
          ...(topAccepted.length > 0 ? { acceptedAnswers: topAccepted } : {}),
          ...(explanation ? { explanation } : {}),
        });
        continue;
      }

      // type === 'rewrite'
      const rewriteAccepted = Array.isArray(rawQ.acceptedAnswers)
        ? rawQ.acceptedAnswers
            .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
            .map((a) => a.trim())
        : [];
      if (rewriteAccepted.length === 0) {
        return {
          ok: false,
          error: `${qLabel} (Viết lại câu): cần mảng "acceptedAnswers" có ít nhất 1 đáp án chuẩn.`,
        };
      }

      validatedQuestions.push({
        id,
        type,
        prompt,
        ...(section ? { section } : {}),
        acceptedAnswers: rewriteAccepted,
        ...(explanation ? { explanation } : {}),
      });
    }

    const now = Date.now();
    validatedPacks.push({
      id: packId,
      title,
      ...(subtitle ? { subtitle } : {}),
      ...(resolvedFolderId ? { folderId: resolvedFolderId } : {}),
      questions: validatedQuestions,
      createdAt:
        typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
          ? raw.createdAt
          : now,
      updatedAt: now,
    });
  }

  if (validatedPacks.length === 0) {
    return { ok: false, error: 'Không tìm thấy chuyên đề hợp lệ nào trong dữ liệu JSON.' };
  }

  return { ok: true, pack: validatedPacks[0] };
}

export function useGrammarStudio(options: UseGrammarStudioOptions = {}) {
  const { onMutated, onNotify } = options;

  const [topicPacks, setTopicPacks] = useState<GrammarTopicPack[]>([]);
  const [customFolders, setCustomFolders] = useState<GrammarFolder[]>(() =>
    getCustomGrammarFolders(),
  );
  const [attemptsByTopic, setAttemptsByTopic] = useState<
    Record<string, Record<string, GrammarAttempt>>
  >({});
  const [selectedFolderId, setSelectedFolderId] = useState<GrammarFolderFilterId>('all');
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [filterMode, setFilterModeState] = useState<GrammarFilterMode>('all');
  const [currentQuestionIndex, setCurrentQuestionIndexState] = useState<number>(0);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, GrammarUserAnswer>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [translationsByKey, setTranslationsByKey] = useState<Record<string, GrammarAiTaskState>>(
    {},
  );
  const [diagnosesByKey, setDiagnosesByKey] = useState<Record<string, GrammarAiTaskState>>({});
  const [summariesByTopicId, setSummariesByTopicId] = useState<Record<string, GrammarAiTaskState>>(
    {},
  );
  const [showSummary, setShowSummary] = useState<boolean>(false);
  const [followUpByQuestionId, setFollowUpByQuestionId] = useState<
    Record<string, Array<{ role: 'user' | 'ai'; text: string }>>
  >({});
  const [followUpLoading, setFollowUpLoading] = useState<boolean>(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);

  const topicPacksRef = useRef<GrammarTopicPack[]>(topicPacks);
  topicPacksRef.current = topicPacks;

  const attemptsByTopicRef = useRef<Record<string, Record<string, GrammarAttempt>>>(attemptsByTopic);
  attemptsByTopicRef.current = attemptsByTopic;

  const activeTopicIdRef = useRef<string | null>(activeTopicId);
  activeTopicIdRef.current = activeTopicId;

  const diagnosesByKeyRef = useRef<Record<string, GrammarAiTaskState>>(diagnosesByKey);
  diagnosesByKeyRef.current = diagnosesByKey;

  const followUpByQuestionIdRef = useRef<
    Record<string, Array<{ role: 'user' | 'ai'; text: string }>>
  >(followUpByQuestionId);
  followUpByQuestionIdRef.current = followUpByQuestionId;

  const requestTopicSummaryRef = useRef<
    ((topicPack: GrammarTopicPack, callOptions?: GrammarAiRequestOptions) => Promise<string | null>) | null
  >(null);

  const onMutatedRef = useRef(onMutated);
  onMutatedRef.current = onMutated;

  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const isMountedRef = useRef<boolean>(true);
  const aiAbortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const abortTask = useCallback((taskKey: string) => {
    const existing = aiAbortControllersRef.current.get(taskKey);
    if (existing) {
      existing.abort();
      aiAbortControllersRef.current.delete(taskKey);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    const controllers = aiAbortControllersRef.current;
    return () => {
      isMountedRef.current = false;
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  const reload = useCallback(async () => {
    const [packs, allAttempts] = await Promise.all([
      loadGrammarTopicPacks(),
      loadAllGrammarAttempts(),
    ]);
    if (!isMountedRef.current) return;

    setTopicPacks(packs);
    setAttemptsByTopic(groupAttemptsByTopic(allAttempts));
    setCustomFolders(getCustomGrammarFolders());
    setIsLoading(false);

    if (activeTopicIdRef.current && !packs.some((p) => p.id === activeTopicIdRef.current)) {
      setActiveTopicId(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    const bootstrap = async () => {
      try {
        let [packs, allAttempts] = await Promise.all([
          loadGrammarTopicPacks(),
          loadAllGrammarAttempts(),
        ]);

        if (packs.length === 0 && !hasSeededSamplePack()) {
          try {
            const response = await fetch(SAMPLE_PACK_URL);
            if (response.ok) {
              const rawText = await response.text();
              const parsed = parseAndValidateTopicPackJson(rawText);
              if (parsed.ok) {
                const saved = await saveGrammarTopicPack(parsed.pack);
                markSamplePackSeeded();
                packs = [saved];
              }
            }
          } catch {
            // Silently ignore offline or network errors during initial sample seed
          }
        }

        if (cancelled || !isMountedRef.current) return;
        setTopicPacks(packs);
        setAttemptsByTopic(groupAttemptsByTopic(allAttempts));
        setCustomFolders(getCustomGrammarFolders());
      } finally {
        if (!cancelled && isMountedRef.current) {
          setIsLoading(false);
        }
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for Cloud Pull / JSON Import merge events from ES
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSyncMerged = () => {
      void reload();
    };
    window.addEventListener(SYNC_DATA_MERGED_EVENT, handleSyncMerged);
    return () => {
      window.removeEventListener(SYNC_DATA_MERGED_EVENT, handleSyncMerged);
    };
  }, [reload]);

  const activeTopic = useMemo(
    () => topicPacks.find((pack) => pack.id === activeTopicId) ?? null,
    [topicPacks, activeTopicId],
  );

  const activeTopicAttempts = useMemo(
    () => (activeTopicId ? attemptsByTopic[activeTopicId] ?? {} : {}),
    [attemptsByTopic, activeTopicId],
  );

  const filteredTopicPacks = useMemo(() => {
    if (!selectedFolderId || selectedFolderId === 'all') {
      return topicPacks;
    }

    const folderIdSet = new Set(customFolders.map((folder) => folder.id));
    if (selectedFolderId === 'uncategorized') {
      return topicPacks.filter((pack) => !pack.folderId || !folderIdSet.has(pack.folderId));
    }

    const selectedFolder = customFolders.find((folder) => folder.id === selectedFolderId);
    const allowedIds = new Set<string>([selectedFolderId]);
    if (!selectedFolder?.parentId) {
      for (const folder of customFolders) {
        if (folder.parentId === selectedFolderId) {
          allowedIds.add(folder.id);
        }
      }
    }

    return topicPacks.filter((pack) => Boolean(pack.folderId && allowedIds.has(pack.folderId)));
  }, [topicPacks, customFolders, selectedFolderId]);

  const topicStatsById = useMemo(() => {
    const stats: Record<string, GrammarTopicStats> = {};
    for (const pack of topicPacks) {
      stats[pack.id] = computeTopicStats(pack, attemptsByTopic[pack.id]);
    }
    return stats;
  }, [topicPacks, attemptsByTopic]);

  const overallStats = useMemo<GrammarOverallStats>(() => {
    let totalQuestions = 0;
    let answeredCount = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let bookmarkedCount = 0;

    for (const pack of topicPacks) {
      const s = topicStatsById[pack.id];
      if (!s) continue;
      totalQuestions += s.total;
      answeredCount += s.answered;
      correctCount += s.correct;
      wrongCount += s.wrong;
      bookmarkedCount += s.bookmarked;
    }

    const progressPercent =
      totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

    return {
      totalQuestions,
      answeredCount,
      correctCount,
      wrongCount,
      bookmarkedCount,
      progressPercent,
    };
  }, [topicPacks, topicStatsById]);

  const filteredQuestions = useMemo(() => {
    if (!activeTopic) return [];
    if (filterMode === 'all') return activeTopic.questions;
    if (filterMode === 'wrong') {
      return activeTopic.questions.filter(
        (q) => activeTopicAttempts[q.id]?.status === 'wrong',
      );
    }
    return activeTopic.questions.filter(
      (q) => activeTopicAttempts[q.id]?.isBookmarked === true,
    );
  }, [activeTopic, activeTopicAttempts, filterMode]);

  const safeQuestionIndex = useMemo(() => {
    if (filteredQuestions.length === 0) return 0;
    return Math.max(0, Math.min(currentQuestionIndex, filteredQuestions.length - 1));
  }, [currentQuestionIndex, filteredQuestions.length]);

  const currentQuestion = useMemo(
    () => filteredQuestions[safeQuestionIndex] ?? null,
    [filteredQuestions, safeQuestionIndex],
  );

  // Keep currentQuestionIndex in bounds when filter list shrinks
  useEffect(() => {
    if (currentQuestionIndex !== safeQuestionIndex) {
      setCurrentQuestionIndexState(safeQuestionIndex);
    }
  }, [currentQuestionIndex, safeQuestionIndex]);

  const setFilterMode = useCallback((mode: GrammarFilterMode) => {
    setFilterModeState(mode);
    setCurrentQuestionIndexState(0);
  }, []);

  const setCurrentQuestionIndex = useCallback((index: number) => {
    setCurrentQuestionIndexState(Math.max(0, Math.floor(index)));
  }, []);

  const setDraftAnswer = useCallback((questionId: string, answer: GrammarUserAnswer) => {
    setDraftAnswers((prev) => ({
      ...prev,
      [questionId]: answer,
    }));
  }, []);

  const clearDraftAnswer = useCallback((questionId: string) => {
    setDraftAnswers((prev) => {
      if (!(questionId in prev)) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  }, []);

  const openTopic = useCallback((topicId: string) => {
    const exists = topicPacksRef.current.some((pack) => pack.id === topicId);
    if (!exists) return;
    setActiveTopicId(topicId);
    setFilterModeState('all');
    setCurrentQuestionIndexState(0);
    setDraftAnswers({});
    setShowSummary(false);
    setFollowUpByQuestionId({});
    setFollowUpLoading(false);
    setFollowUpError(null);
  }, []);

  const closeTopic = useCallback(() => {
    setActiveTopicId(null);
    setFilterModeState('all');
    setCurrentQuestionIndexState(0);
    setDraftAnswers({});
    setShowSummary(false);
    setFollowUpByQuestionId({});
    setFollowUpLoading(false);
    setFollowUpError(null);
  }, []);

  const importTopicPackJson = useCallback(
    async (rawJsonText: string, targetFolderId?: string): Promise<GrammarImportResult> => {
      const trimmed = rawJsonText.trim();
      if (!trimmed) {
        return {
          ok: false,
          error: 'Vui lòng dán chuỗi JSON hoặc chọn tệp .json trước khi nạp chuyên đề.',
        };
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        return {
          ok: false,
          error:
            'Chuỗi JSON không đúng cú pháp. Vui lòng kiểm tra lại dấu ngoặc nhọn, ngoặc kép hoặc dấu phẩy.',
        };
      }

      const rawItems = Array.isArray(parsed) ? parsed : [parsed];
      if (rawItems.length === 0) {
        return {
          ok: false,
          error: 'Dữ liệu JSON rỗng hoặc không chứa chuyên đề nào.',
        };
      }

      const savedPacks: GrammarTopicPack[] = [];

      for (const rawItem of rawItems) {
        const itemText = JSON.stringify(rawItem);
        const validation = parseAndValidateTopicPackJson(itemText, targetFolderId);
        if (!validation.ok) {
          return validation;
        }
        const saved = await saveGrammarTopicPack(validation.pack);
        savedPacks.push(saved);
      }

      if (savedPacks.length === 0) {
        return { ok: false, error: 'Không thể nạp chuyên đề nào từ dữ liệu JSON.' };
      }

      const primarySaved = savedPacks[0];
      if (isMountedRef.current) {
        setTopicPacks((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          for (const sp of savedPacks) {
            map.set(sp.id, sp);
          }
          return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
        });
        setCustomFolders(getCustomGrammarFolders());
      }
      onMutatedRef.current?.();
      onNotifyRef.current?.(
        savedPacks.length > 1
          ? `Đã nạp thành công ${savedPacks.length} chuyên đề ngữ pháp.`
          : `Đã nạp chuyên đề "${primarySaved.title}" (${primarySaved.questions.length} câu hỏi).`,
      );
      return { ok: true, pack: primarySaved };
    },
    [],
  );

  const deleteTopicPack = useCallback(async (topicId: string): Promise<void> => {
    const cleanedId = topicId.trim();
    if (!cleanedId) return;

    await deleteGrammarTopicPack(cleanedId);
    if (isMountedRef.current) {
      setTopicPacks((prev) => prev.filter((pack) => pack.id !== cleanedId));
      setAttemptsByTopic((prev) => {
        if (!(cleanedId in prev)) return prev;
        const next = { ...prev };
        delete next[cleanedId];
        return next;
      });
      setSummariesByTopicId((prev) => {
        if (!(cleanedId in prev)) return prev;
        const next = { ...prev };
        delete next[cleanedId];
        return next;
      });
      if (activeTopicIdRef.current === cleanedId) {
        setActiveTopicId(null);
        setFilterModeState('all');
        setCurrentQuestionIndexState(0);
        setDraftAnswers({});
        setShowSummary(false);
        setFollowUpByQuestionId({});
        setFollowUpLoading(false);
        setFollowUpError(null);
      }
    }

    onMutatedRef.current?.();
    onNotifyRef.current?.('Đã xóa chuyên đề Ngữ pháp.');
  }, []);

  const createCustomFolder = useCallback(
    (name: string, parentId?: string | null): GrammarFolderCreateResult => {
      try {
        const folder = createCustomGrammarFolder(name, parentId);
        if (isMountedRef.current) {
          setCustomFolders(getCustomGrammarFolders());
        }
        onMutatedRef.current?.();
        onNotifyRef.current?.(`Đã tạo thư mục "${folder.name}".`);
        return { ok: true, folder };
      } catch (err) {
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể tạo thư mục mới.';
        return { ok: false, error: message };
      }
    },
    [],
  );

  const renameCustomFolder = useCallback(
    (folderId: string, newName: string): GrammarFolderCreateResult => {
      try {
        const folder = renameCustomGrammarFolder(folderId, newName);
        if (isMountedRef.current) {
          setCustomFolders(getCustomGrammarFolders());
        }
        onMutatedRef.current?.();
        onNotifyRef.current?.(`Đã đổi tên thư mục thành "${folder.name}".`);
        return { ok: true, folder };
      } catch (err) {
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể đổi tên thư mục.';
        return { ok: false, error: message };
      }
    },
    [],
  );

  const deleteCustomFolder = useCallback(async (folderId: string): Promise<void> => {
    const cleanedId = folderId.trim();
    if (!cleanedId) return;

    const currentFolders = getCustomGrammarFolders();
    const deletedIds = new Set<string>([cleanedId]);
    for (const folder of currentFolders) {
      if (folder.parentId === cleanedId) {
        deletedIds.add(folder.id);
      }
    }

    const nextFolders = deleteCustomGrammarFolder(cleanedId);
    const affectedPacks = topicPacksRef.current.filter((pack) =>
      Boolean(pack.folderId && deletedIds.has(pack.folderId)),
    );

    const updatedPacks: GrammarTopicPack[] = [];
    for (const pack of affectedPacks) {
      const { folderId: _removed, ...rest } = pack;
      const saved = await saveGrammarTopicPack({
        ...rest,
        updatedAt: Date.now(),
      });
      updatedPacks.push(saved);
    }

    if (isMountedRef.current) {
      setCustomFolders(nextFolders);
      if (updatedPacks.length > 0) {
        const updatedMap = new Map(updatedPacks.map((p) => [p.id, p]));
        setTopicPacks((prev) => prev.map((p) => updatedMap.get(p.id) ?? p));
      }
      setSelectedFolderId((prev) => (deletedIds.has(prev) ? 'all' : prev));
    }

    onMutatedRef.current?.();
    onNotifyRef.current?.('Đã xóa thư mục Ngữ pháp.');
  }, []);

  const moveTopicPackToFolder = useCallback(
    async (topicId: string, folderId?: string): Promise<GrammarTopicPack | null> => {
      const cleanedTopicId = topicId.trim();
      if (!cleanedTopicId) return null;

      const existing = topicPacksRef.current.find((pack) => pack.id === cleanedTopicId);
      if (!existing) return null;

      const cleanedFolderId = folderId?.trim() || undefined;
      const { folderId: _prevFolder, ...rest } = existing;
      const nextPack: GrammarTopicPack = {
        ...rest,
        ...(cleanedFolderId ? { folderId: cleanedFolderId } : {}),
        updatedAt: Date.now(),
      };

      if (isMountedRef.current) {
        setTopicPacks((prev) =>
          prev.map((pack) => (pack.id === cleanedTopicId ? nextPack : pack)),
        );
      }

      const saved = await saveGrammarTopicPack(nextPack);
      if (isMountedRef.current) {
        setTopicPacks((prev) => prev.map((pack) => (pack.id === saved.id ? saved : pack)));
      }

      onMutatedRef.current?.();
      return saved;
    },
    [],
  );

  const submitAnswer = useCallback(
    async (
      question: GrammarQuestion,
      answer: GrammarUserAnswer,
      topicIdOverride?: string,
    ): Promise<{ attempt: GrammarAttempt; grade: GrammarGradeResult } | null> => {
      const topicId = (topicIdOverride ?? activeTopicIdRef.current ?? '').trim();
      if (!topicId) return null;

      const grade = gradeGrammarQuestion(question, answer);
      if (grade.status === 'unanswered') {
        return null;
      }

      const prevTopicAttempts = attemptsByTopicRef.current[topicId] ?? {};
      const topicPack = topicPacksRef.current.find((pack) => pack.id === topicId) ?? null;

      let prevAnsweredCount = 0;
      if (topicPack) {
        for (const q of topicPack.questions) {
          const prevAttempt = prevTopicAttempts[q.id];
          if (prevAttempt && prevAttempt.status !== 'unanswered') {
            prevAnsweredCount += 1;
          }
        }
      }

      const existing = prevTopicAttempts[question.id];
      const attemptId = buildGrammarAttemptId(topicId, question.id);

      const candidate: GrammarAttempt = {
        id: attemptId,
        topicId,
        questionId: question.id,
        status: grade.status,
        userAnswer: answer,
        isBookmarked: existing?.isBookmarked ?? false,
        updatedAt: Date.now(),
      };

      const nextTopicAttempts: Record<string, GrammarAttempt> = {
        ...prevTopicAttempts,
        [question.id]: candidate,
      };
      attemptsByTopicRef.current = {
        ...attemptsByTopicRef.current,
        [topicId]: nextTopicAttempts,
      };

      if (isMountedRef.current) {
        setAttemptsByTopic((prev) => ({
          ...prev,
          [topicId]: {
            ...(prev[topicId] ?? {}),
            [question.id]: candidate,
          },
        }));
        setDraftAnswers((prev) => {
          if (!(question.id in prev)) return prev;
          const next = { ...prev };
          delete next[question.id];
          return next;
        });
        // Clear any stale diagnosis & follow-up chat for this question when newly submitted
        setDiagnosesByKey((prev) => {
          if (!(attemptId in prev)) return prev;
          const next = { ...prev };
          delete next[attemptId];
          return next;
        });
        setFollowUpByQuestionId((prev) => {
          if (!(question.id in prev)) return prev;
          const next = { ...prev };
          delete next[question.id];
          return next;
        });
        setFollowUpError(null);
      }

      const persisted = await saveGrammarAttempt(candidate);
      const persistedTopicAttempts: Record<string, GrammarAttempt> = {
        ...(attemptsByTopicRef.current[topicId] ?? nextTopicAttempts),
        [question.id]: persisted,
      };
      attemptsByTopicRef.current = {
        ...attemptsByTopicRef.current,
        [topicId]: persistedTopicAttempts,
      };

      if (isMountedRef.current) {
        setAttemptsByTopic((prev) => ({
          ...prev,
          [topicId]: {
            ...(prev[topicId] ?? {}),
            [question.id]: persisted,
          },
        }));

        // Auto-trigger AI Summary (1A) ONLY when crossing into 100% completion on this submit
        if (topicPack && topicPack.questions.length > 0) {
          let nextAnsweredCount = 0;
          let nextWrongCount = 0;
          for (const q of topicPack.questions) {
            const a = persistedTopicAttempts[q.id];
            if (a && a.status !== 'unanswered') {
              nextAnsweredCount += 1;
              if (a.status === 'wrong') {
                nextWrongCount += 1;
              }
            }
          }

          if (
            prevAnsweredCount < topicPack.questions.length &&
            nextAnsweredCount === topicPack.questions.length
          ) {
            setShowSummary(true);
            if (nextWrongCount > 0) {
              void requestTopicSummaryRef.current?.(topicPack);
            }
          }
        }
      }

      onMutatedRef.current?.();
      return { attempt: persisted, grade };
    },
    [],
  );

  const toggleBookmark = useCallback(
    async (topicId: string, questionId: string): Promise<GrammarAttempt | null> => {
      const cleanedTopicId = topicId.trim();
      const cleanedQuestionId = questionId.trim();
      if (!cleanedTopicId || !cleanedQuestionId) return null;

      const existing = attemptsByTopicRef.current[cleanedTopicId]?.[cleanedQuestionId];
      const nextAttempt: GrammarAttempt = existing
        ? {
            ...existing,
            isBookmarked: !existing.isBookmarked,
            updatedAt: Date.now(),
          }
        : {
            id: buildGrammarAttemptId(cleanedTopicId, cleanedQuestionId),
            topicId: cleanedTopicId,
            questionId: cleanedQuestionId,
            status: 'unanswered',
            userAnswer: null,
            isBookmarked: true,
            updatedAt: Date.now(),
          };

      if (isMountedRef.current) {
        setAttemptsByTopic((prev) => ({
          ...prev,
          [cleanedTopicId]: {
            ...(prev[cleanedTopicId] ?? {}),
            [cleanedQuestionId]: nextAttempt,
          },
        }));
      }

      const persisted = await saveGrammarAttempt(nextAttempt);
      if (isMountedRef.current) {
        setAttemptsByTopic((prev) => ({
          ...prev,
          [cleanedTopicId]: {
            ...(prev[cleanedTopicId] ?? {}),
            [cleanedQuestionId]: persisted,
          },
        }));
      }

      onMutatedRef.current?.();
      return persisted;
    },
    [],
  );

  const resetWrongAttempts = useCallback(async (topicId: string): Promise<void> => {
    const cleanedTopicId = topicId.trim();
    if (!cleanedTopicId) return;

    const currentMap = attemptsByTopicRef.current[cleanedTopicId] ?? {};
    const now = Date.now();
    const wrongAttempts = Object.values(currentMap).filter((item) => item.status === 'wrong');
    if (wrongAttempts.length === 0) return;

    const resetList: GrammarAttempt[] = wrongAttempts.map((item) => ({
      ...item,
      status: 'unanswered',
      userAnswer: null,
      updatedAt: now,
    }));

    const resetQuestionIds = new Set(resetList.map((item) => item.questionId));
    const resetAttemptIds = new Set(resetList.map((item) => item.id));

    if (isMountedRef.current) {
      setAttemptsByTopic((prev) => {
        const nextTopicMap = { ...(prev[cleanedTopicId] ?? {}) };
        for (const item of resetList) {
          nextTopicMap[item.questionId] = item;
        }
        return {
          ...prev,
          [cleanedTopicId]: nextTopicMap,
        };
      });

      setDraftAnswers((prev) => {
        const next = { ...prev };
        for (const qId of resetQuestionIds) {
          delete next[qId];
        }
        return next;
      });

      setDiagnosesByKey((prev) => {
        const next = { ...prev };
        for (const attemptId of resetAttemptIds) {
          delete next[attemptId];
        }
        return next;
      });

      setSummariesByTopicId((prev) => {
        if (!(cleanedTopicId in prev)) return prev;
        const next = { ...prev };
        delete next[cleanedTopicId];
        return next;
      });

      setFollowUpByQuestionId((prev) => {
        const next = { ...prev };
        for (const qId of resetQuestionIds) {
          delete next[qId];
        }
        return next;
      });
      setFollowUpError(null);

      if (activeTopicIdRef.current === cleanedTopicId) {
        setShowSummary(false);
        setFilterModeState((prev) => (prev === 'wrong' ? 'all' : prev));
        setCurrentQuestionIndexState(0);
      }
    }

    await saveGrammarAttemptsBatch(resetList);
    onMutatedRef.current?.();
    onNotifyRef.current?.(`Đã làm mới ${resetList.length} câu làm sai để luyện lại.`);
  }, []);

  const resetAllAttempts = useCallback(async (topicId: string): Promise<void> => {
    const cleanedTopicId = topicId.trim();
    if (!cleanedTopicId) return;

    const currentMap = attemptsByTopicRef.current[cleanedTopicId] ?? {};
    const existingList = Object.values(currentMap);
    const now = Date.now();

    const resetList: GrammarAttempt[] = existingList
      .filter((item) => item.status !== 'unanswered' || item.userAnswer !== null)
      .map((item) => ({
        ...item,
        status: 'unanswered',
        userAnswer: null,
        updatedAt: now,
      }));

    if (isMountedRef.current) {
      setAttemptsByTopic((prev) => {
        const nextTopicMap = { ...(prev[cleanedTopicId] ?? {}) };
        for (const item of resetList) {
          nextTopicMap[item.questionId] = item;
        }
        return {
          ...prev,
          [cleanedTopicId]: nextTopicMap,
        };
      });

      setDraftAnswers({});

      setDiagnosesByKey((prev) => {
        const next = { ...prev };
        const prefix = `${cleanedTopicId}::`;
        for (const key of Object.keys(next)) {
          if (key.startsWith(prefix)) {
            delete next[key];
          }
        }
        return next;
      });

      setSummariesByTopicId((prev) => {
        if (!(cleanedTopicId in prev)) return prev;
        const next = { ...prev };
        delete next[cleanedTopicId];
        return next;
      });

      setFollowUpByQuestionId({});
      setFollowUpLoading(false);
      setFollowUpError(null);

      if (activeTopicIdRef.current === cleanedTopicId) {
        setShowSummary(false);
        setFilterModeState('all');
        setCurrentQuestionIndexState(0);
      }
    }

    if (resetList.length > 0) {
      await saveGrammarAttemptsBatch(resetList);
    }
    onMutatedRef.current?.();
    onNotifyRef.current?.('Đã làm mới toàn bộ chuyên đề để luyện lại từ đầu.');
  }, []);

  // ==================== AI TASKS (WITH 0MS CACHE & RETRY) ====================

  const requestTranslation = useCallback(
    async (
      question: GrammarQuestion,
      callOptions: GrammarAiRequestOptions = {},
    ): Promise<string | null> => {
      const topicId = activeTopicIdRef.current ?? 'default';
      const taskKey = `tr::${topicId}::${question.id}`;
      const stateKey = buildGrammarAttemptId(topicId, question.id);

      abortTask(taskKey);
      const controller = new AbortController();
      aiAbortControllersRef.current.set(taskKey, controller);

      setTranslationsByKey((prev) => ({
        ...prev,
        [stateKey]: {
          data: prev[stateKey]?.data ?? null,
          isLoading: true,
          error: null,
        },
      }));

      try {
        const readableText = buildReadablePromptForTranslation(question);
        const context = topicPacksRef.current.find((p) => p.id === topicId)?.title;
        const res = await translateGrammarSentence(
          { text: readableText, context },
          { bypassCache: callOptions.bypassCache, signal: controller.signal },
        );

        if (!isMountedRef.current) return res.translation;
        setTranslationsByKey((prev) => ({
          ...prev,
          [stateKey]: {
            data: res.translation,
            isLoading: false,
            error: null,
          },
        }));
        return res.translation;
      } catch (err) {
        if (err instanceof GrammarServiceError && err.code === 'ABORTED') {
          return null;
        }
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể dịch câu hỏi lúc này. Vui lòng thử lại.';
        if (isMountedRef.current) {
          setTranslationsByKey((prev) => ({
            ...prev,
            [stateKey]: {
              data: prev[stateKey]?.data ?? null,
              isLoading: false,
              error: message,
            },
          }));
        }
        return null;
      } finally {
        if (aiAbortControllersRef.current.get(taskKey) === controller) {
          aiAbortControllersRef.current.delete(taskKey);
        }
      }
    },
    [abortTask],
  );

  const requestDiagnosis = useCallback(
    async (
      question: GrammarQuestion,
      attempt: GrammarAttempt,
      callOptions: GrammarAiRequestOptions = {},
    ): Promise<string | null> => {
      const stateKey = attempt.id || buildGrammarAttemptId(attempt.topicId, question.id);
      const taskKey = `dg::${stateKey}`;

      abortTask(taskKey);
      const controller = new AbortController();
      aiAbortControllersRef.current.set(taskKey, controller);

      setDiagnosesByKey((prev) => ({
        ...prev,
        [stateKey]: {
          data: prev[stateKey]?.data ?? null,
          isLoading: true,
          error: null,
        },
      }));

      try {
        const topic = topicPacksRef.current.find((p) => p.id === attempt.topicId);
        const res = await diagnoseGrammarAnswer(
          {
            questionPrompt: question.prompt,
            questionType: question.type,
            options: question.options,
            userAnswer: formatQuestionUserAnswer(question, attempt.userAnswer),
            correctAnswer: formatQuestionCorrectAnswer(question),
            topicTitle: topic?.title,
            existingExplanation: question.explanation,
          },
          { bypassCache: callOptions.bypassCache, signal: controller.signal },
        );

        if (!isMountedRef.current) return res.diagnosis;
        setDiagnosesByKey((prev) => ({
          ...prev,
          [stateKey]: {
            data: res.diagnosis,
            isLoading: false,
            error: null,
          },
        }));
        return res.diagnosis;
      } catch (err) {
        if (err instanceof GrammarServiceError && err.code === 'ABORTED') {
          return null;
        }
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể lấy phân tích AI lúc này. Vui lòng thử lại.';
        if (isMountedRef.current) {
          setDiagnosesByKey((prev) => ({
            ...prev,
            [stateKey]: {
              data: prev[stateKey]?.data ?? null,
              isLoading: false,
              error: message,
            },
          }));
        }
        return null;
      } finally {
        if (aiAbortControllersRef.current.get(taskKey) === controller) {
          aiAbortControllersRef.current.delete(taskKey);
        }
      }
    },
    [abortTask],
  );

  const requestTopicSummary = useCallback(
    async (
      topicPack: GrammarTopicPack,
      callOptions: GrammarAiRequestOptions = {},
    ): Promise<string | null> => {
      const topicId = topicPack.id;
      const taskKey = `sm::${topicId}`;
      const topicAttempts = attemptsByTopicRef.current[topicId] ?? {};

      let correctCount = 0;
      const wrongItems: GrammarWrongItemInput[] = [];

      for (const question of topicPack.questions) {
        const attempt = topicAttempts[question.id];
        if (!attempt) continue;
        if (attempt.status === 'correct') {
          correctCount += 1;
        } else if (attempt.status === 'wrong') {
          wrongItems.push({
            questionId: question.id,
            questionType: question.type,
            prompt: question.prompt,
            userAnswer: formatQuestionUserAnswer(question, attempt.userAnswer),
            correctAnswer: formatQuestionCorrectAnswer(question),
          });
        }
      }

      if (wrongItems.length === 0) {
        setSummariesByTopicId((prev) => ({
          ...prev,
          [topicId]: {
            data: null,
            isLoading: false,
            error: 'Chưa có câu làm sai nào trong chuyên đề để tổng kết.',
          },
        }));
        return null;
      }

      abortTask(taskKey);
      const controller = new AbortController();
      aiAbortControllersRef.current.set(taskKey, controller);

      setSummariesByTopicId((prev) => ({
        ...prev,
        [topicId]: {
          data: prev[topicId]?.data ?? null,
          isLoading: true,
          error: null,
        },
      }));

      try {
        const res = await summarizeGrammarMistakes(
          {
            topicTitle: topicPack.title,
            totalQuestions: topicPack.questions.length,
            correctCount,
            wrongItems,
          },
          { bypassCache: callOptions.bypassCache, signal: controller.signal },
        );

        if (!isMountedRef.current) return res.summary;
        setSummariesByTopicId((prev) => ({
          ...prev,
          [topicId]: {
            data: res.summary,
            isLoading: false,
            error: null,
          },
        }));
        return res.summary;
      } catch (err) {
        if (err instanceof GrammarServiceError && err.code === 'ABORTED') {
          return null;
        }
        const message =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể tổng kết lỗi sai lúc này. Vui lòng thử lại.';
        if (isMountedRef.current) {
          setSummariesByTopicId((prev) => ({
            ...prev,
            [topicId]: {
              data: prev[topicId]?.data ?? null,
              isLoading: false,
              error: message,
            },
          }));
        }
        return null;
      } finally {
        if (aiAbortControllersRef.current.get(taskKey) === controller) {
          aiAbortControllersRef.current.delete(taskKey);
        }
      }
    },
    [abortTask],
  );

  requestTopicSummaryRef.current = requestTopicSummary;

  const sendFollowUpQuestion = useCallback(
    async (
      question: GrammarQuestion,
      attempt: GrammarAttempt,
      message: string,
    ): Promise<string | null> => {
      const trimmed = message.trim();
      if (!trimmed) return null;

      const qId = question.id;
      const taskKey = `ask::${qId}`;
      const diagKey = attempt.id || buildGrammarAttemptId(attempt.topicId, qId);

      const existingTurns = followUpByQuestionIdRef.current[qId] ?? [];
      const lastTurn = existingTurns[existingTurns.length - 1];
      const isRetryOfLastUserTurn = lastTurn?.role === 'user' && lastTurn.text === trimmed;
      const historyForApi = isRetryOfLastUserTurn ? existingTurns.slice(0, -1) : existingTurns;

      if (!isRetryOfLastUserTurn) {
        const nextWithUser: GrammarFollowUpTurn[] = [
          ...existingTurns,
          { role: 'user', text: trimmed },
        ];
        followUpByQuestionIdRef.current = {
          ...followUpByQuestionIdRef.current,
          [qId]: nextWithUser,
        };
        if (isMountedRef.current) {
          setFollowUpByQuestionId((prev) => ({
            ...prev,
            [qId]: nextWithUser,
          }));
        }
      }

      abortTask(taskKey);
      const controller = new AbortController();
      aiAbortControllersRef.current.set(taskKey, controller);

      if (isMountedRef.current) {
        setFollowUpLoading(true);
        setFollowUpError(null);
      }

      try {
        const initialDiagnosis = diagnosesByKeyRef.current[diagKey]?.data ?? undefined;
        const res = await askGrammarFollowUp(
          {
            questionPrompt: question.prompt,
            userAnswer: formatQuestionUserAnswer(question, attempt.userAnswer),
            correctAnswer: formatQuestionCorrectAnswer(question),
            initialDiagnosis,
            history: historyForApi,
            userMessage: trimmed,
          },
          { signal: controller.signal },
        );

        if (!isMountedRef.current) return res.reply;
        const baseTurns = followUpByQuestionIdRef.current[qId] ?? [];
        const updatedTurns: GrammarFollowUpTurn[] = [
          ...baseTurns,
          { role: 'ai', text: res.reply },
        ];
        followUpByQuestionIdRef.current = {
          ...followUpByQuestionIdRef.current,
          [qId]: updatedTurns,
        };
        setFollowUpByQuestionId((prev) => ({
          ...prev,
          [qId]: updatedTurns,
        }));
        setFollowUpLoading(false);
        setFollowUpError(null);
        return res.reply;
      } catch (err) {
        if (err instanceof GrammarServiceError && err.code === 'ABORTED') {
          if (isMountedRef.current) {
            setFollowUpLoading(false);
          }
          return null;
        }
        const errMessage =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Không thể gửi câu hỏi tiếp nối lúc này. Vui lòng thử lại.';
        if (isMountedRef.current) {
          setFollowUpLoading(false);
          setFollowUpError(errMessage);
        }
        return null;
      } finally {
        if (aiAbortControllersRef.current.get(taskKey) === controller) {
          aiAbortControllersRef.current.delete(taskKey);
        }
      }
    },
    [abortTask],
  );

  const retryTranslation = useCallback(
    (question: GrammarQuestion) => requestTranslation(question, { bypassCache: true }),
    [requestTranslation],
  );

  const retryDiagnosis = useCallback(
    (question: GrammarQuestion, attempt: GrammarAttempt) =>
      requestDiagnosis(question, attempt, { bypassCache: true }),
    [requestDiagnosis],
  );

  const retryTopicSummary = useCallback(
    (topicPack: GrammarTopicPack) => requestTopicSummary(topicPack, { bypassCache: true }),
    [requestTopicSummary],
  );

  return {
    // Data state
    topicPacks,
    filteredTopicPacks,
    customFolders,
    attemptsByTopic,
    activeTopicAttempts,
    selectedFolderId,
    setSelectedFolderId,
    activeTopicId,
    activeTopic,
    filterMode,
    setFilterMode,
    currentQuestionIndex: safeQuestionIndex,
    setCurrentQuestionIndex,
    filteredQuestions,
    currentQuestion,
    draftAnswers,
    setDraftAnswer,
    clearDraftAnswer,
    isLoading,

    // Derived stats
    topicStatsById,
    overallStats,

    // AI states
    translationsByKey,
    diagnosesByKey,
    summariesByTopicId,
    showSummary,
    setShowSummary,
    followUpByQuestionId,
    followUpLoading,
    followUpError,

    // Actions
    reload,
    openTopic,
    closeTopic,
    importTopicPackJson,
    deleteTopicPack,
    createCustomFolder,
    renameCustomFolder,
    deleteCustomFolder,
    moveTopicPackToFolder,
    submitAnswer,
    toggleBookmark,
    resetWrongAttempts,
    resetAllAttempts,
    requestTranslation,
    retryTranslation,
    requestDiagnosis,
    retryDiagnosis,
    requestTopicSummary,
    retryTopicSummary,
    sendFollowUpQuestion,
  };
}
