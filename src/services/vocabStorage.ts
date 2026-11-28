import { SavedVocabItem } from '../types/dictionary';
import { SrsRating, VocabCard, VocabCardInput, VocabCategory } from '../types/vocab';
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

const DAY_MS = 24 * 60 * 60 * 1000;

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

export async function upsertVocabCard(input: VocabCardInput): Promise<VocabCard> {
  const id = buildVocabCardId(input.term, input.contextSentence);
  const existing = await getVocabCardById(id);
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

  const card: VocabCard = {
    id,
    term: input.term.trim(),
    ipa: input.ipa.trim(),
    partOfSpeech: input.partOfSpeech.trim() || 'word',
    cefrLevel: normalizedCefr || existing?.cefrLevel,
    contextualMeaning: input.contextualMeaning.trim(),
    nuance: normalizedNuance !== undefined ? normalizedNuance || undefined : existing?.nuance,
    contextSentence: input.contextSentence.trim(),
    example: input.example.trim(),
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
