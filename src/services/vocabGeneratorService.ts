import { MedicalBreakdown } from '../types/dictionary';
import {
  ExampleDifficultyLevel,
  GeneratedVocabCandidate,
  VocabCategory,
  VocabGeneratorError,
  VocabGeneratorErrorCode,
} from '../types/vocab';
import { getStoredGeminiApiKey } from './geminiDictionary';
import {
  buildVocabCardId,
  getAllVocabCards,
  getDefaultDomainLabel,
  inferVocabCategory,
} from './vocabStorage';

const CLIENT_GENERATE_TIMEOUT_MS = 30_000;
const VALID_CEFR = new Set(['A2', 'B1', 'B2', 'C1', 'C2']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGeneratorErrorCode(value: unknown): value is VocabGeneratorErrorCode {
  return (
    value === 'MISSING_KEY' ||
    value === 'INVALID_KEY' ||
    value === 'RATE_LIMIT' ||
    value === 'NETWORK_ERROR' ||
    value === 'TIMEOUT'
  );
}

function resolveClientApiKey(): string {
  const fromStorage = getStoredGeminiApiKey();
  if (fromStorage) return fromStorage;

  const viteKey =
    typeof import.meta.env.VITE_GEMINI_API_KEY === 'string'
      ? import.meta.env.VITE_GEMINI_API_KEY.trim()
      : '';
  return viteKey;
}

function parseMedicalBreakdown(
  raw: unknown,
  isMedicalTerm: boolean,
): MedicalBreakdown | undefined {
  if (!isMedicalTerm || !isRecord(raw)) return undefined;
  return {
    prefix: typeof raw.prefix === 'string' && raw.prefix.trim() ? raw.prefix.trim() : undefined,
    root: typeof raw.root === 'string' && raw.root.trim() ? raw.root.trim() : undefined,
    suffix: typeof raw.suffix === 'string' && raw.suffix.trim() ? raw.suffix.trim() : undefined,
    explanation:
      typeof raw.explanation === 'string' && raw.explanation.trim()
        ? raw.explanation.trim()
        : 'Thuật ngữ chuyên ngành y khoa.',
  };
}

function parseCandidateItem(
  raw: unknown,
  index: number,
  existingIds: Set<string>,
): GeneratedVocabCandidate | null {
  if (!isRecord(raw)) return null;
  const term = typeof raw.term === 'string' ? raw.term.trim() : '';
  if (!term) return null;

  const isMedicalTerm = raw.isMedicalTerm === true;
  const rawCategory = typeof raw.category === 'string' ? raw.category.trim().toLowerCase() : '';
  const explicitCategory: VocabCategory | undefined =
    rawCategory === 'medical' ||
    rawCategory === 'phrase' ||
    rawCategory === 'specialty' ||
    rawCategory === 'general'
      ? rawCategory
      : undefined;
  const category = inferVocabCategory(term, isMedicalTerm, explicitCategory);
  const domainLabel =
    typeof raw.domainLabel === 'string' && raw.domainLabel.trim()
      ? raw.domainLabel.trim()
      : getDefaultDomainLabel(category);

  const rawCefr = typeof raw.cefrLevel === 'string' ? raw.cefrLevel.trim().toUpperCase() : '';
  const cefrLevel = VALID_CEFR.has(rawCefr) ? rawCefr : 'B2';
  const contextSentence =
    typeof raw.contextSentence === 'string' ? raw.contextSentence.trim() : '';
  const collocations = Array.isArray(raw.collocations)
    ? raw.collocations
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 3)
    : [];

  const cardId = buildVocabCardId(term, contextSentence);
  const alreadyExists = existingIds.has(cardId);

  return {
    tempId: `${cardId}::${index}`,
    cardId,
    term,
    ipa: typeof raw.ipa === 'string' ? raw.ipa.trim() : '',
    partOfSpeech:
      typeof raw.partOfSpeech === 'string' && raw.partOfSpeech.trim()
        ? raw.partOfSpeech.trim()
        : 'word',
    cefrLevel,
    category,
    domainLabel,
    contextualMeaning:
      typeof raw.contextualMeaning === 'string' && raw.contextualMeaning.trim()
        ? raw.contextualMeaning.trim()
        : 'Chưa có định nghĩa.',
    nuance: typeof raw.nuance === 'string' ? raw.nuance.trim() : '',
    contextSentence,
    example: typeof raw.example === 'string' ? raw.example.trim() : '',
    collocations,
    isMedicalTerm,
    medicalBreakdown: parseMedicalBreakdown(raw.medicalBreakdown, isMedicalTerm),
    alreadyExists,
    // Duplicate cards are unchecked by default so users consciously opt in to overwrite content
    selected: !alreadyExists,
  };
}

/**
 * Calls POST /api/vocab/generate with 30s timeout, forwards user API key,
 * and cross-checks generated cards against existing IndexedDB cards to flag duplicates.
 */
export async function generateVocabCandidates(
  rawInput: string,
  exampleLevel: ExampleDifficultyLevel,
): Promise<GeneratedVocabCandidate[]> {
  const cleanedInput = rawInput.trim();
  if (!cleanedInput) {
    throw new VocabGeneratorError(
      'NETWORK_ERROR',
      'Vui lòng nhập ít nhất 1 từ, cụm từ hoặc đoạn văn bản.',
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const clientKey = resolveClientApiKey();
  if (clientKey) {
    headers['x-gemini-api-key'] = clientKey;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_GENERATE_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch('/api/vocab/generate', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        rawInput: cleanedInput,
        exampleLevel,
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new VocabGeneratorError(
        'TIMEOUT',
        'Yêu cầu phân tích AI quá thời gian chờ (30 giây). Vui lòng thử lại hoặc rút gọn đoạn văn.',
      );
    }
    throw new VocabGeneratorError(
      'NETWORK_ERROR',
      'Không có kết nối mạng hoặc không thể kết nối tới máy chủ phân tích từ vựng.',
    );
  } finally {
    window.clearTimeout(timeoutId);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const code: VocabGeneratorErrorCode =
      isRecord(payload) && isGeneratorErrorCode(payload.code)
        ? payload.code
        : response.status === 401 || response.status === 403
          ? 'INVALID_KEY'
          : response.status === 429
            ? 'RATE_LIMIT'
            : response.status === 504
              ? 'TIMEOUT'
              : 'NETWORK_ERROR';

    const message =
      isRecord(payload) && typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Không thể phân tích từ vựng bằng AI lúc này. Vui lòng thử lại.';

    throw new VocabGeneratorError(code, message);
  }

  const rawItems = isRecord(payload) && Array.isArray(payload.items) ? payload.items : [];
  const existingCards = await getAllVocabCards();
  const existingIds = new Set(existingCards.map((card) => card.id));

  const seenCardIds = new Set<string>();
  const candidates: GeneratedVocabCandidate[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const parsed = parseCandidateItem(rawItems[i], i, existingIds);
    if (!parsed) continue;
    if (seenCardIds.has(parsed.cardId)) continue;
    seenCardIds.add(parsed.cardId);
    candidates.push(parsed);
  }

  if (candidates.length === 0) {
    throw new VocabGeneratorError(
      'NETWORK_ERROR',
      'AI không trích xuất được từ vựng phù hợp từ nội dung vừa nhập. Hãy thử lại với văn bản tiếng Anh rõ hơn.',
    );
  }

  return candidates;
}
