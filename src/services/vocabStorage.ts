import { SavedVocabItem } from '../types/dictionary';
import {
  SrsRating,
  VocabCard,
  VocabCardInput,
  VocabCategory,
  VocabFolder,
  VocabFolderGroup,
  VocabFolderSummary,
  VocabSourceType,
} from '../types/vocab';
import {
  createIdbConnection,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  idbPutBatch,
  isRecord,
} from './idbUtils';
import { storageService } from './storageService';

const DB_NAME = 'english_studio_vocab_db';
const DB_VERSION = 1;
const STORE_NAME = 'vocab_cards';
const MIGRATION_FLAG_KEY = 'english_studio_vocab_migrated_v1';
export const CUSTOM_VOCAB_FOLDERS_KEY = 'es_vocab_custom_folders';

const DAY_MS = 24 * 60 * 60 * 1000;

export const MEDICAL_BOOK_CHAPTER_FOLDERS: VocabFolder[] = [
  { id: 'med-ch01', name: 'Ch.01 · Basic Word Structure', group: 'medical', chapterNumber: 1, isSystem: true },
  { id: 'med-ch02', name: 'Ch.02 · Terms Pertaining to the Body as a Whole', group: 'medical', chapterNumber: 2, isSystem: true },
  { id: 'med-ch03', name: 'Ch.03 · Suffixes', group: 'medical', chapterNumber: 3, isSystem: true },
  { id: 'med-ch04', name: 'Ch.04 · Prefixes', group: 'medical', chapterNumber: 4, isSystem: true },
  { id: 'med-ch05', name: 'Ch.05 · Digestive System', group: 'medical', chapterNumber: 5, isSystem: true },
  { id: 'med-ch06', name: 'Ch.06 · Additional Suffixes and Digestive System Terminology', group: 'medical', chapterNumber: 6, isSystem: true },
  { id: 'med-ch07', name: 'Ch.07 · Urinary System', group: 'medical', chapterNumber: 7, isSystem: true },
  { id: 'med-ch08', name: 'Ch.08 · Female Reproductive System', group: 'medical', chapterNumber: 8, isSystem: true },
  { id: 'med-ch09', name: 'Ch.09 · Male Reproductive System', group: 'medical', chapterNumber: 9, isSystem: true },
  { id: 'med-ch10', name: 'Ch.10 · Nervous System', group: 'medical', chapterNumber: 10, isSystem: true },
  { id: 'med-ch11', name: 'Ch.11 · Cardiovascular System', group: 'medical', chapterNumber: 11, isSystem: true },
  { id: 'med-ch12', name: 'Ch.12 · Respiratory System', group: 'medical', chapterNumber: 12, isSystem: true },
  { id: 'med-ch13', name: 'Ch.13 · Blood System', group: 'medical', chapterNumber: 13, isSystem: true },
  { id: 'med-ch14', name: 'Ch.14 · Lymphatic and Immune Systems', group: 'medical', chapterNumber: 14, isSystem: true },
  { id: 'med-ch15', name: 'Ch.15 · Musculoskeletal System', group: 'medical', chapterNumber: 15, isSystem: true },
  { id: 'med-ch16', name: 'Ch.16 · Skin', group: 'medical', chapterNumber: 16, isSystem: true },
  { id: 'med-ch17', name: 'Ch.17 · Sense Organs: The Eye and the Ear', group: 'medical', chapterNumber: 17, isSystem: true },
  { id: 'med-ch18', name: 'Ch.18 · Endocrine System', group: 'medical', chapterNumber: 18, isSystem: true },
  { id: 'med-ch19', name: 'Ch.19 · Cancer Medicine (Oncology)', group: 'medical', chapterNumber: 19, isSystem: true },
  { id: 'med-ch20', name: 'Ch.20 · Radiology and Nuclear Medicine', group: 'medical', chapterNumber: 20, isSystem: true },
  { id: 'med-ch21', name: 'Ch.21 · Pharmacology', group: 'medical', chapterNumber: 21, isSystem: true },
  { id: 'med-ch22', name: 'Ch.22 · Psychiatry', group: 'medical', chapterNumber: 22, isSystem: true },
];

export const DEFAULT_VOCAB_FOLDERS: VocabFolder[] = [
  {
    id: 'med-general',
    name: 'Y khoa tổng hợp · Video/Bài đọc',
    group: 'medical',
    isSystem: true,
  },
  ...MEDICAL_BOOK_CHAPTER_FOLDERS,
  {
    id: 'daily-life',
    name: 'Đời sống & Giao tiếp',
    group: 'general',
    isSystem: true,
  },
  {
    id: 'daily-phrases',
    name: 'Cụm từ & Giới từ',
    group: 'general',
    isSystem: true,
  },
  {
    id: 'daily-work',
    name: 'Công việc & Học thuật',
    group: 'general',
    isSystem: true,
  },
];

const DEFAULT_FOLDER_BY_ID = new Map<string, VocabFolder>(
  DEFAULT_VOCAB_FOLDERS.map((folder) => [folder.id, folder]),
);
const BOOK_CHAPTER_ID_SET = new Set<string>(
  MEDICAL_BOOK_CHAPTER_FOLDERS.map((folder) => folder.id),
);
const VALID_SOURCE_TYPES = new Set<VocabSourceType>([
  'book-pack',
  'ai-extract',
  'lookup',
  'manual',
]);

function normalizeSourceType(raw: unknown): VocabSourceType | undefined {
  return typeof raw === 'string' && VALID_SOURCE_TYPES.has(raw as VocabSourceType)
    ? (raw as VocabSourceType)
    : undefined;
}

export function resolveCardFolderId(card: VocabCard): string {
  if (typeof card.folderId === 'string' && card.folderId.trim().length > 0) {
    return card.folderId.trim();
  }
  if (card.category === 'medical' || Boolean(card.medicalBreakdown)) {
    return 'med-general';
  }
  if (card.category === 'phrase' || card.domainLabel === 'Cụm từ & Giới từ') {
    return 'daily-phrases';
  }
  return 'daily-life';
}

function isValidCustomFolderRecord(raw: unknown): raw is VocabFolder {
  return (
    isRecord(raw) &&
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.name === 'string' &&
    raw.name.trim().length > 0 &&
    (raw.group === 'medical' || raw.group === 'general')
  );
}

export function getCustomVocabFolders(): VocabFolder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_VOCAB_FOLDERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seenIds = new Set<string>();
    const result: VocabFolder[] = [];

    for (const item of parsed) {
      if (!isValidCustomFolderRecord(item)) continue;
      const id = item.id.trim();
      const isNonChapterSystem = DEFAULT_FOLDER_BY_ID.has(id) && !BOOK_CHAPTER_ID_SET.has(id);
      if (isNonChapterSystem || seenIds.has(id)) continue;

      seenIds.add(id);
      const chapterPreset = DEFAULT_FOLDER_BY_ID.get(id);
      result.push({
        id,
        name: chapterPreset ? chapterPreset.name : item.name.trim(),
        group: chapterPreset ? chapterPreset.group : item.group,
        chapterNumber: chapterPreset?.chapterNumber ?? (typeof item.chapterNumber === 'number' ? item.chapterNumber : undefined),
        isSystem: Boolean(chapterPreset),
        createdAt:
          typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
            ? item.createdAt
            : undefined,
      });
    }

    return result;
  } catch {
    return [];
  }
}

export function saveCustomVocabFolders(folders: VocabFolder[]): VocabFolder[] {
  const seenIds = new Set<string>();
  const sanitized: VocabFolder[] = [];

  for (const folder of folders) {
    if (!folder || typeof folder.id !== 'string' || typeof folder.name !== 'string') continue;
    const id = folder.id.trim();
    const name = folder.name.trim();
    if (!id || !name) continue;
    const isNonChapterSystem = DEFAULT_FOLDER_BY_ID.has(id) && !BOOK_CHAPTER_ID_SET.has(id);
    if (isNonChapterSystem || seenIds.has(id)) continue;

    seenIds.add(id);
    const chapterPreset = DEFAULT_FOLDER_BY_ID.get(id);
    sanitized.push({
      id,
      name: chapterPreset ? chapterPreset.name : name,
      group: chapterPreset ? chapterPreset.group : folder.group === 'medical' ? 'medical' : 'general',
      chapterNumber: chapterPreset?.chapterNumber ?? folder.chapterNumber,
      isSystem: Boolean(chapterPreset),
      createdAt:
        typeof folder.createdAt === 'number' && Number.isFinite(folder.createdAt)
          ? folder.createdAt
          : Date.now(),
    });
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_VOCAB_FOLDERS_KEY, JSON.stringify(sanitized));
    } catch {
      // Gracefully degrade when localStorage is unavailable
    }
  }

  return sanitized;
}

export function createCustomVocabFolder(name: string, group: VocabFolderGroup): VocabFolder {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Tên thư mục không được để trống.');
  }

  const existing = getCustomVocabFolders();
  const normalizedTarget = cleanName.toLowerCase();
  const duplicate = existing.find(
    (folder) => folder.group === group && folder.name.trim().toLowerCase() === normalizedTarget,
  );
  if (duplicate) {
    return duplicate;
  }

  const slug = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);

  const created: VocabFolder = {
    id: `custom-${group}-${slug || 'folder'}-${Date.now().toString(36)}`,
    name: cleanName,
    group,
    isSystem: false,
    createdAt: Date.now(),
  };

  saveCustomVocabFolders([...existing, created]);
  return created;
}

export function deleteCustomVocabFolder(folderId: string): VocabFolder[] {
  const existing = getCustomVocabFolders();
  const next = existing.filter((folder) => folder.id !== folderId);
  return saveCustomVocabFolders(next);
}

export function getAllVocabFolders(customFolders: VocabFolder[] = getCustomVocabFolders()): VocabFolder[] {
  const seen = new Set<string>(DEFAULT_VOCAB_FOLDERS.map((folder) => folder.id));
  const extraCustom = customFolders.filter((folder) => !seen.has(folder.id));
  return [...DEFAULT_VOCAB_FOLDERS, ...extraCustom];
}

export function getFolderGroupById(
  folderId: string,
  customFolders: VocabFolder[] = getCustomVocabFolders(),
): VocabFolderGroup {
  const preset = DEFAULT_FOLDER_BY_ID.get(folderId);
  if (preset) return preset.group;
  const custom = customFolders.find((folder) => folder.id === folderId);
  if (custom) return custom.group;
  if (folderId.startsWith('med-') || folderId.startsWith('custom-medical-')) {
    return 'medical';
  }
  return 'general';
}

export function buildFolderSummaries(
  cards: VocabCard[],
  customFolders: VocabFolder[] = getCustomVocabFolders(),
  now = Date.now(),
): VocabFolderSummary[] {
  const countsByFolder = new Map<string, { totalCount: number; dueCount: number }>();
  const sampleCardByFolder = new Map<string, VocabCard>();

  for (const card of cards) {
    const folderId = resolveCardFolderId(card);
    const entry = countsByFolder.get(folderId) ?? { totalCount: 0, dueCount: 0 };
    entry.totalCount += 1;
    if (isCardDue(card, now)) {
      entry.dueCount += 1;
    }
    countsByFolder.set(folderId, entry);
    if (!sampleCardByFolder.has(folderId)) {
      sampleCardByFolder.set(folderId, card);
    }
  }

  const customIdSet = new Set<string>(customFolders.map((folder) => folder.id));
  const summaries: VocabFolderSummary[] = [];
  const includedIds = new Set<string>();

  for (const folder of DEFAULT_VOCAB_FOLDERS) {
    const counts = countsByFolder.get(folder.id) ?? { totalCount: 0, dueCount: 0 };
    const isBookChapter = BOOK_CHAPTER_ID_SET.has(folder.id);
    if (isBookChapter && counts.totalCount === 0 && !customIdSet.has(folder.id)) {
      continue;
    }
    includedIds.add(folder.id);
    summaries.push({
      ...folder,
      totalCount: counts.totalCount,
      dueCount: counts.dueCount,
    });
  }

  for (const folder of customFolders) {
    if (includedIds.has(folder.id)) continue;
    includedIds.add(folder.id);
    const counts = countsByFolder.get(folder.id) ?? { totalCount: 0, dueCount: 0 };
    summaries.push({
      ...folder,
      isSystem: false,
      totalCount: counts.totalCount,
      dueCount: counts.dueCount,
    });
  }

  // Ensure any synced cards referencing an unknown custom folderId still appear in summaries
  for (const [folderId, counts] of countsByFolder.entries()) {
    if (includedIds.has(folderId)) continue;
    includedIds.add(folderId);
    const sample = sampleCardByFolder.get(folderId);
    const group = getFolderGroupById(folderId, customFolders);
    const fallbackName =
      sample?.sourceLessonTitle?.trim() ||
      sample?.domainLabel?.trim() ||
      folderId;
    summaries.push({
      id: folderId,
      name: fallbackName,
      group,
      isSystem: false,
      totalCount: counts.totalCount,
      dueCount: counts.dueCount,
    });
  }

  return summaries;
}

const getVocabDb = createIdbConnection(
  DB_NAME,
  DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      store.createIndex('nextReviewAt', 'nextReviewAt', { unique: false });
      store.createIndex('createdAt', 'createdAt', { unique: false });
    }
  },
  'Không thể mở kho từ vựng IndexedDB.',
);

export function normalizeVocabTerm(term: string): string {
  return term
    .trim()
    .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function hashContextSentence(sentence: string): string {
  const normalized = sentence.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return 'noctx';
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Deterministic ID combining normalizedTerm + contextHash.
 * Same word in different context sentences creates 2 distinct cards;
 * same word + same context updates/overwrites cleanly.
 */
export function buildVocabCardId(term: string, contextSentence: string): string {
  const norm = normalizeVocabTerm(term) || term.trim().toLowerCase();
  return `${norm}::${hashContextSentence(contextSentence)}`;
}

export function inferVocabCategory(
  term: string,
  isMedicalTerm?: boolean,
  explicitCategory?: VocabCategory,
): VocabCategory {
  if (isMedicalTerm) return 'medical';
  if (explicitCategory) return explicitCategory;
  if (term.trim().includes(' ')) return 'phrase';
  return 'general';
}

export function getDefaultDomainLabel(category: VocabCategory): string {
  switch (category) {
    case 'medical':
      return 'Y khoa';
    case 'phrase':
      return 'Cụm từ & Giới từ';
    case 'specialty':
      return 'Chuyên ngành khác';
    default:
      return 'Thông dụng';
  }
}

export function isCardDue(card: VocabCard, now = Date.now()): boolean {
  return card.nextReviewAt <= now;
}

/**
 * Progressive interval steps for "Thuộc" (good): 3 -> 7 -> 14 -> 30 days.
 */
export function getNextGoodIntervalDays(card: VocabCard): number {
  if (card.intervalDays < 3) return 3;
  if (card.intervalDays < 7) return 7;
  if (card.intervalDays < 14) return 14;
  return 30;
}

export function applySrsRating(card: VocabCard, rating: SrsRating, now = Date.now()): VocabCard {
  if (rating === 'forgot') {
    return {
      ...card,
      repetitions: 0,
      intervalDays: 0,
      nextReviewAt: now,
      updatedAt: now,
      lastReviewedAt: now,
    };
  }

  if (rating === 'hard') {
    return {
      ...card,
      repetitions: Math.max(1, card.repetitions),
      intervalDays: 1,
      nextReviewAt: now + DAY_MS,
      updatedAt: now,
      lastReviewedAt: now,
    };
  }

  const nextInterval = getNextGoodIntervalDays(card);
  return {
    ...card,
    repetitions: card.repetitions + 1,
    intervalDays: nextInterval,
    nextReviewAt: now + nextInterval * DAY_MS,
    updatedAt: now,
    lastReviewedAt: now,
  };
}

export function formatDueStatusLabel(card: VocabCard, now = Date.now()): string {
  if (card.nextReviewAt <= now) {
    return 'Cần ôn';
  }
  const diffDays = Math.max(1, Math.ceil((card.nextReviewAt - now) / DAY_MS));
  if (diffDays === 1) return 'Ôn ngày mai';
  return `Còn ${diffDays} ngày`;
}

function legacyItemToCard(item: SavedVocabItem): VocabCard {
  const category = inferVocabCategory(item.word, item.isMedicalTerm);
  const createdAt = typeof item.savedAt === 'number' && item.savedAt > 0 ? item.savedAt : Date.now();
  return {
    id: buildVocabCardId(item.word, item.contextSentence ?? ''),
    term: item.word.trim(),
    ipa: item.ipa ?? '',
    partOfSpeech: item.partOfSpeech || 'word',
    contextualMeaning: item.contextualMeaning,
    contextSentence: item.contextSentence ?? '',
    example: item.example ?? '',
    category,
    domainLabel: getDefaultDomainLabel(category),
    medicalBreakdown: item.isMedicalTerm ? item.medicalBreakdown : undefined,
    repetitions: 0,
    intervalDays: 0,
    nextReviewAt: createdAt,
    createdAt,
  };
}

export async function getVocabCardById(id: string): Promise<VocabCard | null> {
  try {
    const result = await idbGet<VocabCard>(getVocabDb, STORE_NAME, id);
    return result ?? null;
  } catch {
    return null;
  }
}

export async function putVocabCard(card: VocabCard): Promise<void> {
  try {
    await idbPut(getVocabDb, STORE_NAME, card, 'Không thể lưu thẻ từ vựng vào IndexedDB.');
  } catch {
    // Gracefully degrade to in-memory state when IndexedDB is blocked (e.g. Safari Private mode)
  }
}

export async function putVocabCardsBatch(cards: VocabCard[]): Promise<void> {
  if (cards.length === 0) return;
  try {
    await idbPutBatch(getVocabDb, STORE_NAME, cards, 'Không thể lưu danh sách thẻ từ vựng vào IndexedDB.');
  } catch {
    // Gracefully degrade when IndexedDB is blocked
  }
}

export async function upsertVocabCard(input: VocabCardInput): Promise<VocabCard> {
  const candidateId = buildVocabCardId(input.term, input.contextSentence);
  const normalizedTerm = input.term.trim().toLowerCase();
  let existing = await getVocabCardById(candidateId);
  if (!existing && normalizedTerm) {
    const allCards = await getAllVocabCards();
    existing =
      allCards.find((item) => item.term.trim().toLowerCase() === normalizedTerm) ?? null;
  }
  const id = existing ? existing.id : candidateId;
  const category = inferVocabCategory(input.term, input.isMedicalTerm, input.category);
  const domainLabel =
    input.domainLabel && input.domainLabel.trim()
      ? input.domainLabel.trim()
      : getDefaultDomainLabel(category);
  const now = Date.now();

  const normalizedCefr = input.cefrLevel?.trim().toUpperCase();
  const normalizedNuance = input.nuance?.trim();
  const normalizedCollocations = Array.isArray(input.collocations)
    ? input.collocations.map((item) => item.trim()).filter((item) => item.length > 0).slice(0, 3)
    : undefined;
  const normalizedFolderId =
    typeof input.folderId === 'string' && input.folderId.trim().length > 0
      ? input.folderId.trim()
      : existing?.folderId;
  const normalizedSourceType = normalizeSourceType(input.sourceType) ?? existing?.sourceType;
  const normalizedSourceLessonTitle =
    typeof input.sourceLessonTitle === 'string' && input.sourceLessonTitle.trim().length > 0
      ? input.sourceLessonTitle.trim()
      : existing?.sourceLessonTitle;

  const card: VocabCard = {
    id,
    term: input.term.trim(),
    ipa: input.ipa.trim() || existing?.ipa || '',
    partOfSpeech: input.partOfSpeech.trim() || existing?.partOfSpeech || 'word',
    cefrLevel: normalizedCefr || existing?.cefrLevel,
    contextualMeaning: input.contextualMeaning.trim(),
    nuance: normalizedNuance !== undefined ? normalizedNuance || undefined : existing?.nuance,
    contextSentence: input.contextSentence.trim() || existing?.contextSentence || '',
    example: input.example.trim() || existing?.example || '',
    collocations:
      normalizedCollocations && normalizedCollocations.length > 0
        ? normalizedCollocations
        : existing?.collocations,
    audioUs: input.audioUs ?? existing?.audioUs,
    audioUk: input.audioUk ?? existing?.audioUk,
    category,
    domainLabel,
    medicalBreakdown:
      category === 'medical' ? (input.medicalBreakdown ?? existing?.medicalBreakdown) : undefined,
    folderId: normalizedFolderId,
    sourceType: normalizedSourceType,
    sourceLessonTitle: normalizedSourceLessonTitle,
    repetitions: existing?.repetitions ?? 0,
    intervalDays: existing?.intervalDays ?? 0,
    nextReviewAt: existing?.nextReviewAt ?? now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    lastReviewedAt: existing?.lastReviewedAt,
  };

  await putVocabCard(card);
  return card;
}

/**
 * Batch upsert for AI-generated vocabulary cards.
 * - New cards start with fresh SRS scheduling (due immediately).
 * - Duplicate IDs (normalizedTerm + contextHash) update card content
 *   while strictly preserving existing SRS history (repetitions, intervalDays, nextReviewAt, createdAt).
 */
export async function upsertVocabCardsPreserveSRS(
  inputs: VocabCardInput[],
): Promise<VocabCard[]> {
  const savedCards: VocabCard[] = [];
  for (const input of inputs) {
    if (!input.term.trim()) continue;
    const saved = await upsertVocabCard(input);
    savedCards.push(saved);
  }
  return savedCards;
}

export interface MergeFolderResult {
  mergedCards: VocabCard[];
  addedCards: VocabCard[];
  skippedCount: number;
}

/**
 * Merge a batch of incoming cards into targetFolderId.
 * Deduplicates by `term.trim().toLowerCase()` (and canonical id) so existing cards
 * and their SRS review history are never overwritten.
 */
export function mergeCardsIntoFolder(
  existingCards: VocabCard[],
  incomingCards: Array<VocabCard | VocabCardInput>,
  targetFolderId: string,
  options?: {
    sourceType?: VocabSourceType;
    sourceLessonTitle?: string;
    now?: number;
  },
): MergeFolderResult {
  const cleanFolderId = targetFolderId.trim() || 'med-general';
  const now = options?.now ?? Date.now();
  const targetGroup = getFolderGroupById(cleanFolderId);
  const existingMap = new Map<string, VocabCard>();
  const existingTerms = new Set<string>();
  const existingIds = new Set<string>();

  for (const card of existingCards) {
    const key = card.term.trim().toLowerCase();
    if (key) {
      existingTerms.add(key);
      existingMap.set(key, card);
    }
    if (card.id) {
      existingIds.add(card.id);
      existingMap.set(card.id, card);
    }
  }

  const addedCards: VocabCard[] = [];
  const updatedExistingCards = new Map<string, VocabCard>();
  let skippedCount = 0;

  for (let idx = 0; idx < incomingCards.length; idx += 1) {
    const raw = incomingCards[idx];
    if (!raw || typeof raw.term !== 'string') continue;
    const cleanTerm = raw.term.trim();
    if (!cleanTerm) continue;

    const termKey = cleanTerm.toLowerCase();
    const contextSentence =
      typeof raw.contextSentence === 'string' ? raw.contextSentence.trim() : '';
    const candidateId =
      'id' in raw && typeof raw.id === 'string' && raw.id.trim().length > 0
        ? raw.id.trim()
        : buildVocabCardId(cleanTerm, contextSentence);

    const existingCard = existingMap.get(candidateId) || existingMap.get(termKey);

    if (existingCard) {
      if (raw.medicalBreakdown) {
        const explicitIsMedical = 'isMedicalTerm' in raw ? raw.isMedicalTerm : true;
        const category = inferVocabCategory(cleanTerm, explicitIsMedical, raw.category);
        const domainLabel =
          typeof raw.domainLabel === 'string' && raw.domainLabel.trim()
            ? raw.domainLabel.trim()
            : getDefaultDomainLabel(category);

        const updatedCard: VocabCard = {
          ...existingCard,
          ipa: typeof raw.ipa === 'string' && raw.ipa.trim() ? raw.ipa.trim() : existingCard.ipa,
          partOfSpeech: typeof raw.partOfSpeech === 'string' && raw.partOfSpeech.trim() ? raw.partOfSpeech.trim() : existingCard.partOfSpeech,
          cefrLevel: typeof raw.cefrLevel === 'string' && raw.cefrLevel.trim() ? raw.cefrLevel.trim().toUpperCase() : existingCard.cefrLevel,
          contextualMeaning: typeof raw.contextualMeaning === 'string' && raw.contextualMeaning.trim() ? raw.contextualMeaning.trim() : existingCard.contextualMeaning,
          nuance: typeof raw.nuance === 'string' && raw.nuance.trim() ? raw.nuance.trim() : existingCard.nuance,
          contextSentence: contextSentence || existingCard.contextSentence,
          example: typeof raw.example === 'string' && raw.example.trim() ? raw.example.trim() : existingCard.example,
          medicalBreakdown: raw.medicalBreakdown ?? existingCard.medicalBreakdown,
          category,
          domainLabel,
          // VẪN GIỮ NGUYÊN 100% lịch sử ôn tập SRS và folderId của thẻ cũ
          folderId: existingCard.folderId,
          repetitions: existingCard.repetitions,
          intervalDays: existingCard.intervalDays,
          nextReviewAt: existingCard.nextReviewAt,
          lastReviewedAt: existingCard.lastReviewedAt,
          updatedAt: now,
        };

        updatedExistingCards.set(existingCard.id, updatedCard);
        addedCards.push(updatedCard);
      } else {
        skippedCount += 1;
      }
      continue;
    }

    existingTerms.add(termKey);
    existingIds.add(candidateId);

    const explicitIsMedical = 'isMedicalTerm' in raw ? raw.isMedicalTerm : undefined;
    const fallbackCategory =
      raw.category ?? (cleanFolderId === 'daily-phrases' ? 'phrase' : undefined);
    const category = inferVocabCategory(
      cleanTerm,
      explicitIsMedical ?? (targetGroup === 'medical' && raw.category !== 'general'),
      fallbackCategory,
    );
    const domainLabel =
      typeof raw.domainLabel === 'string' && raw.domainLabel.trim()
        ? raw.domainLabel.trim()
        : getDefaultDomainLabel(category);

    const normalizedCefr =
      typeof raw.cefrLevel === 'string' && raw.cefrLevel.trim()
        ? raw.cefrLevel.trim().toUpperCase()
        : undefined;
    const normalizedNuance =
      typeof raw.nuance === 'string' && raw.nuance.trim()
        ? raw.nuance.trim()
        : undefined;
    const normalizedCollocations = Array.isArray(raw.collocations)
      ? raw.collocations
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim())
          .slice(0, 3)
      : undefined;

    const rawRepetitions =
      'repetitions' in raw && typeof raw.repetitions === 'number' && Number.isFinite(raw.repetitions)
        ? Math.max(0, Math.floor(raw.repetitions))
        : 0;
    const rawIntervalDays =
      'intervalDays' in raw && typeof raw.intervalDays === 'number' && Number.isFinite(raw.intervalDays)
        ? Math.max(0, Math.floor(raw.intervalDays))
        : 0;
    const rawNextReviewAt =
      'nextReviewAt' in raw && typeof raw.nextReviewAt === 'number' && Number.isFinite(raw.nextReviewAt)
        ? raw.nextReviewAt
        : now;
    const rawCreatedAt =
      'createdAt' in raw && typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
        ? raw.createdAt
        : now + idx;

    const newCard: VocabCard = {
      id: candidateId,
      term: cleanTerm,
      ipa: typeof raw.ipa === 'string' ? raw.ipa.trim() : '',
      partOfSpeech:
        typeof raw.partOfSpeech === 'string' && raw.partOfSpeech.trim()
          ? raw.partOfSpeech.trim()
          : 'word',
      cefrLevel: normalizedCefr,
      contextualMeaning:
        typeof raw.contextualMeaning === 'string' && raw.contextualMeaning.trim()
          ? raw.contextualMeaning.trim()
          : 'Chưa có định nghĩa.',
      nuance: normalizedNuance,
      contextSentence,
      example: typeof raw.example === 'string' ? raw.example.trim() : '',
      collocations:
        normalizedCollocations && normalizedCollocations.length > 0
          ? normalizedCollocations
          : undefined,
      audioUs: typeof raw.audioUs === 'string' ? raw.audioUs : undefined,
      audioUk: typeof raw.audioUk === 'string' ? raw.audioUk : undefined,
      category,
      domainLabel,
      medicalBreakdown: category === 'medical' ? raw.medicalBreakdown : undefined,
      folderId: cleanFolderId,
      sourceType:
        normalizeSourceType(raw.sourceType) ??
        options?.sourceType ??
        'book-pack',
      sourceLessonTitle:
        (typeof raw.sourceLessonTitle === 'string' && raw.sourceLessonTitle.trim()
          ? raw.sourceLessonTitle.trim()
          : undefined) ??
        (options?.sourceLessonTitle?.trim() || undefined),
      repetitions: rawRepetitions,
      intervalDays: rawIntervalDays,
      nextReviewAt: rawNextReviewAt,
      createdAt: rawCreatedAt,
      updatedAt: now,
      lastReviewedAt:
        'lastReviewedAt' in raw &&
        typeof raw.lastReviewedAt === 'number' &&
        Number.isFinite(raw.lastReviewedAt)
          ? raw.lastReviewedAt
          : undefined,
    };

    addedCards.push(newCard);
  }

  const finalExistingCards = existingCards.map((c) => updatedExistingCards.get(c.id) || c);
  const brandNewCards = addedCards.filter((c) => !updatedExistingCards.has(c.id));

  return {
    mergedCards: [...brandNewCards, ...finalExistingCards],
    addedCards,
    skippedCount,
  };
}

export async function deleteVocabCard(id: string): Promise<void> {
  try {
    await idbDelete(getVocabDb, STORE_NAME, id, 'Không thể xóa thẻ từ vựng.');
  } catch {
    // Gracefully degrade when IndexedDB is blocked
  }
}

export async function migrateLegacySavedVocabIfNeeded(): Promise<void> {
  try {
    const alreadyMigrated = window.localStorage.getItem(MIGRATION_FLAG_KEY) === '1';
    if (alreadyMigrated) return;

    const legacyItems = storageService.getSavedVocab();
    if (legacyItems.length > 0) {
      await idbPutBatch(
        getVocabDb,
        STORE_NAME,
        legacyItems.map(legacyItemToCard),
      );
    }

    window.localStorage.setItem(MIGRATION_FLAG_KEY, '1');
  } catch {
    // Graceful no-op when storage unavailable
  }
}

function isValidStoredVocabCard(raw: unknown): raw is VocabCard {
  return (
    isRecord(raw) &&
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.term === 'string' &&
    raw.term.trim().length > 0 &&
    typeof raw.nextReviewAt === 'number' &&
    Number.isFinite(raw.nextReviewAt) &&
    typeof raw.createdAt === 'number' &&
    Number.isFinite(raw.createdAt)
  );
}

export async function getAllVocabCards(): Promise<VocabCard[]> {
  await migrateLegacySavedVocabIfNeeded();
  try {
    const cards = await idbGetAll<unknown>(getVocabDb, STORE_NAME);
    return cards.filter(isValidStoredVocabCard).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function getCardRecency(card: VocabCard): number {
  return Math.max(
    card.updatedAt ?? 0,
    card.lastReviewedAt ?? 0,
    card.createdAt ?? 0,
  );
}

function isBetterSrsProgress(incoming: VocabCard, local: VocabCard): boolean {
  const incomingReviewed = incoming.lastReviewedAt ?? 0;
  const localReviewed = local.lastReviewedAt ?? 0;
  if (incomingReviewed > localReviewed) return true;
  if (localReviewed > incomingReviewed) return false;
  if (incoming.repetitions !== local.repetitions) {
    return incoming.repetitions > local.repetitions;
  }
  if (incoming.intervalDays !== local.intervalDays) {
    return incoming.intervalDays > local.intervalDays;
  }
  return incoming.nextReviewAt > local.nextReviewAt;
}

/**
 * Smart Merge incoming vocab cards into local IndexedDB without overwriting stronger SRS progress.
 * Matches cards deterministically by id (normalizedTerm + contextHash).
 */
export async function mergeVocabCardsFromSync(
  incoming: VocabCard[],
): Promise<{ added: number; updated: number }> {
  await migrateLegacySavedVocabIfNeeded();
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingList = await getAllVocabCards();
  const existingById = new Map<string, VocabCard>();
  for (const card of existingList) {
    existingById.set(card.id, card);
  }

  const toWrite: VocabCard[] = [];
  let added = 0;
  let updated = 0;

  for (const rawCard of incoming) {
    if (!rawCard || typeof rawCard.term !== 'string' || !rawCard.term.trim()) continue;
    const contextSentence = typeof rawCard.contextSentence === 'string' ? rawCard.contextSentence.trim() : '';
    const canonicalId =
      typeof rawCard.id === 'string' && rawCard.id.trim()
        ? rawCard.id.trim()
        : buildVocabCardId(rawCard.term, contextSentence);

    const category = inferVocabCategory(
      rawCard.term,
      rawCard.category === 'medical' || Boolean(rawCard.medicalBreakdown),
      rawCard.category,
    );
    const createdAt =
      typeof rawCard.createdAt === 'number' && Number.isFinite(rawCard.createdAt) && rawCard.createdAt > 0
        ? rawCard.createdAt
        : Date.now();

    const normalizedIncoming: VocabCard = {
      id: canonicalId,
      term: rawCard.term.trim(),
      ipa: typeof rawCard.ipa === 'string' ? rawCard.ipa.trim() : '',
      partOfSpeech:
        typeof rawCard.partOfSpeech === 'string' && rawCard.partOfSpeech.trim()
          ? rawCard.partOfSpeech.trim()
          : 'word',
      cefrLevel:
        typeof rawCard.cefrLevel === 'string' && rawCard.cefrLevel.trim()
          ? rawCard.cefrLevel.trim().toUpperCase()
          : undefined,
      contextualMeaning:
        typeof rawCard.contextualMeaning === 'string' && rawCard.contextualMeaning.trim()
          ? rawCard.contextualMeaning.trim()
          : 'Chưa có định nghĩa.',
      nuance:
        typeof rawCard.nuance === 'string' && rawCard.nuance.trim()
          ? rawCard.nuance.trim()
          : undefined,
      contextSentence,
      example: typeof rawCard.example === 'string' ? rawCard.example.trim() : '',
      collocations: Array.isArray(rawCard.collocations)
        ? rawCard.collocations
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim())
            .slice(0, 3)
        : undefined,
      category,
      domainLabel:
        typeof rawCard.domainLabel === 'string' && rawCard.domainLabel.trim()
          ? rawCard.domainLabel.trim()
          : getDefaultDomainLabel(category),
      medicalBreakdown: category === 'medical' ? rawCard.medicalBreakdown : undefined,
      folderId:
        typeof rawCard.folderId === 'string' && rawCard.folderId.trim()
          ? rawCard.folderId.trim()
          : undefined,
      sourceType: normalizeSourceType(rawCard.sourceType),
      sourceLessonTitle:
        typeof rawCard.sourceLessonTitle === 'string' && rawCard.sourceLessonTitle.trim()
          ? rawCard.sourceLessonTitle.trim()
          : undefined,
      repetitions:
        typeof rawCard.repetitions === 'number' && Number.isFinite(rawCard.repetitions)
          ? Math.max(0, Math.floor(rawCard.repetitions))
          : 0,
      intervalDays:
        typeof rawCard.intervalDays === 'number' && Number.isFinite(rawCard.intervalDays)
          ? Math.max(0, Math.floor(rawCard.intervalDays))
          : 0,
      nextReviewAt:
        typeof rawCard.nextReviewAt === 'number' && Number.isFinite(rawCard.nextReviewAt)
          ? rawCard.nextReviewAt
          : createdAt,
      createdAt,
      updatedAt:
        typeof rawCard.updatedAt === 'number' && Number.isFinite(rawCard.updatedAt)
          ? rawCard.updatedAt
          : createdAt,
      lastReviewedAt:
        typeof rawCard.lastReviewedAt === 'number' && Number.isFinite(rawCard.lastReviewedAt)
          ? rawCard.lastReviewedAt
          : undefined,
    };

    const local = existingById.get(canonicalId);
    if (!local) {
      existingById.set(canonicalId, normalizedIncoming);
      toWrite.push(normalizedIncoming);
      added += 1;
      continue;
    }

    const incomingIsNewer = getCardRecency(normalizedIncoming) > getCardRecency(local);
    const useIncomingSrs = isBetterSrsProgress(normalizedIncoming, local);

    const primaryContent = incomingIsNewer ? normalizedIncoming : local;
    const secondaryContent = incomingIsNewer ? local : normalizedIncoming;
    const srsSource = useIncomingSrs ? normalizedIncoming : local;

    const merged: VocabCard = {
      ...primaryContent,
      ipa: primaryContent.ipa || secondaryContent.ipa,
      cefrLevel: primaryContent.cefrLevel ?? secondaryContent.cefrLevel,
      nuance: primaryContent.nuance ?? secondaryContent.nuance,
      example: primaryContent.example || secondaryContent.example,
      collocations:
        primaryContent.collocations && primaryContent.collocations.length > 0
          ? primaryContent.collocations
          : secondaryContent.collocations,
      medicalBreakdown:
        primaryContent.category === 'medical'
          ? (primaryContent.medicalBreakdown ?? secondaryContent.medicalBreakdown)
          : undefined,
      folderId: primaryContent.folderId ?? secondaryContent.folderId,
      sourceType: primaryContent.sourceType ?? secondaryContent.sourceType,
      sourceLessonTitle: primaryContent.sourceLessonTitle ?? secondaryContent.sourceLessonTitle,
      repetitions: srsSource.repetitions,
      intervalDays: srsSource.intervalDays,
      nextReviewAt: srsSource.nextReviewAt,
      createdAt: Math.min(local.createdAt, normalizedIncoming.createdAt),
      updatedAt: Math.max(getCardRecency(local), getCardRecency(normalizedIncoming)),
      lastReviewedAt:
        local.lastReviewedAt || normalizedIncoming.lastReviewedAt
          ? Math.max(local.lastReviewedAt ?? 0, normalizedIncoming.lastReviewedAt ?? 0)
          : undefined,
    };

    const changed =
      merged.contextualMeaning !== local.contextualMeaning ||
      merged.example !== local.example ||
      merged.ipa !== local.ipa ||
      merged.nuance !== local.nuance ||
      merged.cefrLevel !== local.cefrLevel ||
      merged.folderId !== local.folderId ||
      merged.sourceType !== local.sourceType ||
      merged.sourceLessonTitle !== local.sourceLessonTitle ||
      merged.repetitions !== local.repetitions ||
      merged.intervalDays !== local.intervalDays ||
      merged.nextReviewAt !== local.nextReviewAt ||
      (merged.lastReviewedAt ?? 0) !== (local.lastReviewedAt ?? 0);

    if (changed) {
      existingById.set(canonicalId, merged);
      toWrite.push(merged);
      updated += 1;
    }
  }

  await idbPutBatch(
    getVocabDb,
    STORE_NAME,
    toWrite,
    'Không thể gộp dữ liệu từ vựng vào IndexedDB.',
  );

  return { added, updated };
}
