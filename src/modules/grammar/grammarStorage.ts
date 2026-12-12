import {
  createIdbConnection,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  idbPutBatch,
  isRecord,
} from '../../services/idbUtils';
import {
  buildGrammarAttemptId,
  type GrammarAttempt,
  type GrammarAttemptStatus,
  type GrammarBlankItem,
  type GrammarFolder,
  type GrammarQuestion,
  type GrammarQuestionType,
  type GrammarTopicPack,
  type GrammarUserAnswer,
} from './grammarTypes';

export const GRAMMAR_DB_NAME = 'es_grammar_db';
export const GRAMMAR_DB_VERSION = 1;
export const GRAMMAR_TOPIC_PACKS_STORE = 'topicPacks';
export const GRAMMAR_ATTEMPTS_STORE = 'attempts';

export const GRAMMAR_CUSTOM_FOLDERS_KEY = 'es_gm_custom_folders';
export const GRAMMAR_TRANSLATIONS_CACHE_KEY = 'es_gm_translations';
export const GRAMMAR_AI_CACHE_KEY = 'es_gm_ai_cache';

const MAX_FIFO_CACHE_ENTRIES = 200;

const VALID_QUESTION_TYPES: ReadonlySet<GrammarQuestionType> = new Set([
  'mcq',
  'fill_blank',
  'rewrite',
]);

const VALID_ATTEMPT_STATUSES: ReadonlySet<GrammarAttemptStatus> = new Set([
  'unanswered',
  'correct',
  'wrong',
]);

type FifoCacheEntry = [string, string];

const getGrammarDb = createIdbConnection(
  GRAMMAR_DB_NAME,
  GRAMMAR_DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(GRAMMAR_TOPIC_PACKS_STORE)) {
      db.createObjectStore(GRAMMAR_TOPIC_PACKS_STORE, { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains(GRAMMAR_ATTEMPTS_STORE)) {
      const attemptStore = db.createObjectStore(GRAMMAR_ATTEMPTS_STORE, { keyPath: 'id' });
      attemptStore.createIndex('topicId', 'topicId', { unique: false });
    }
  },
  'Không thể mở cơ sở dữ liệu Ngữ pháp (es_grammar_db).',
);

// ==================== VALIDATORS & SANITIZERS ====================

function sanitizeBlankItem(raw: unknown): GrammarBlankItem | null {
  if (!isRecord(raw)) return null;
  const index =
    typeof raw.index === 'number' && Number.isInteger(raw.index) && raw.index > 0
      ? raw.index
      : null;
  if (index === null) return null;

  const acceptedAnswers = Array.isArray(raw.acceptedAnswers)
    ? raw.acceptedAnswers
        .filter((ans): ans is string => typeof ans === 'string' && ans.trim().length > 0)
        .map((ans) => ans.trim())
    : [];

  if (acceptedAnswers.length === 0) return null;

  const hint = typeof raw.hint === 'string' && raw.hint.trim() ? raw.hint.trim() : undefined;
  return {
    index,
    acceptedAnswers,
    ...(hint ? { hint } : {}),
  };
}

function sanitizeQuestion(raw: unknown, idx: number): GrammarQuestion | null {
  if (!isRecord(raw)) return null;
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!prompt) return null;

  const rawType = typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!VALID_QUESTION_TYPES.has(rawType as GrammarQuestionType)) return null;
  const type = rawType as GrammarQuestionType;

  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `gq_${idx + 1}`;
  const explanation =
    typeof raw.explanation === 'string' && raw.explanation.trim()
      ? raw.explanation.trim()
      : undefined;

  if (type === 'mcq') {
    const options = Array.isArray(raw.options)
      ? raw.options
          .filter((opt): opt is string => typeof opt === 'string' && opt.trim().length > 0)
          .map((opt) => opt.trim())
      : [];
    if (options.length < 2) return null;

    const rawCorrect =
      typeof raw.correctOptionIndex === 'number' && Number.isFinite(raw.correctOptionIndex)
        ? Math.round(raw.correctOptionIndex)
        : 0;
    const correctOptionIndex = Math.max(0, Math.min(options.length - 1, rawCorrect));

    return {
      id,
      type,
      prompt,
      options,
      correctOptionIndex,
      ...(explanation ? { explanation } : {}),
    };
  }

  if (type === 'fill_blank') {
    const blanks = Array.isArray(raw.blanks)
      ? raw.blanks
          .map(sanitizeBlankItem)
          .filter((item): item is GrammarBlankItem => item !== null)
      : [];
    const acceptedAnswers = Array.isArray(raw.acceptedAnswers)
      ? raw.acceptedAnswers
          .filter((ans): ans is string => typeof ans === 'string' && ans.trim().length > 0)
          .map((ans) => ans.trim())
      : [];

    if (blanks.length === 0 && acceptedAnswers.length === 0) return null;

    return {
      id,
      type,
      prompt,
      ...(blanks.length > 0 ? { blanks } : {}),
      ...(acceptedAnswers.length > 0 ? { acceptedAnswers } : {}),
      ...(explanation ? { explanation } : {}),
    };
  }

  // type === 'rewrite'
  const acceptedAnswers = Array.isArray(raw.acceptedAnswers)
    ? raw.acceptedAnswers
        .filter((ans): ans is string => typeof ans === 'string' && ans.trim().length > 0)
        .map((ans) => ans.trim())
    : [];
  if (acceptedAnswers.length === 0) return null;

  return {
    id,
    type,
    prompt,
    acceptedAnswers,
    ...(explanation ? { explanation } : {}),
  };
}

export function isValidGrammarTopicPack(raw: unknown): raw is GrammarTopicPack {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.title === 'string' &&
    raw.title.trim().length > 0 &&
    Array.isArray(raw.questions)
  );
}

export function sanitizeGrammarTopicPack(raw: GrammarTopicPack): GrammarTopicPack {
  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
      ? raw.createdAt
      : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : createdAt;
  const subtitle =
    typeof raw.subtitle === 'string' && raw.subtitle.trim() ? raw.subtitle.trim() : undefined;
  const folderId =
    typeof raw.folderId === 'string' && raw.folderId.trim() ? raw.folderId.trim() : undefined;

  const questions = Array.isArray(raw.questions)
    ? raw.questions
        .map((q, idx) => sanitizeQuestion(q, idx))
        .filter((q): q is GrammarQuestion => q !== null)
    : [];

  return {
    id: raw.id.trim(),
    title: raw.title.trim(),
    ...(subtitle ? { subtitle } : {}),
    ...(folderId ? { folderId } : {}),
    questions,
    createdAt,
    updatedAt,
  };
}

function sanitizeUserAnswer(raw: unknown): GrammarUserAnswer {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === 'string' ? item : String(item ?? '')));
  }
  return null;
}

export function isValidGrammarAttempt(raw: unknown): raw is GrammarAttempt {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.topicId === 'string' &&
    raw.topicId.trim().length > 0 &&
    typeof raw.questionId === 'string' &&
    raw.questionId.trim().length > 0 &&
    typeof raw.status === 'string' &&
    VALID_ATTEMPT_STATUSES.has(raw.status as GrammarAttemptStatus)
  );
}

export function sanitizeGrammarAttempt(raw: GrammarAttempt): GrammarAttempt {
  const topicId = raw.topicId.trim();
  const questionId = raw.questionId.trim();
  const id = raw.id.trim() || buildGrammarAttemptId(topicId, questionId);
  const status: GrammarAttemptStatus = VALID_ATTEMPT_STATUSES.has(raw.status)
    ? raw.status
    : 'unanswered';
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : Date.now();

  return {
    id,
    topicId,
    questionId,
    status,
    userAnswer: sanitizeUserAnswer(raw.userAnswer),
    isBookmarked: Boolean(raw.isBookmarked),
    updatedAt,
  };
}

export function isValidGrammarFolder(raw: unknown): raw is GrammarFolder {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.name === 'string' &&
    raw.name.trim().length > 0
  );
}

// ==================== TOPIC PACKS (INDEXEDDB) ====================

export async function loadGrammarTopicPacks(): Promise<GrammarTopicPack[]> {
  try {
    const rawList = await idbGetAll<unknown>(getGrammarDb, GRAMMAR_TOPIC_PACKS_STORE);
    return rawList
      .filter(isValidGrammarTopicPack)
      .map(sanitizeGrammarTopicPack)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function getGrammarTopicPack(id: string): Promise<GrammarTopicPack | null> {
  const cleanedId = id.trim();
  if (!cleanedId) return null;

  try {
    const found = await idbGet<unknown>(getGrammarDb, GRAMMAR_TOPIC_PACKS_STORE, cleanedId);
    return isValidGrammarTopicPack(found) ? sanitizeGrammarTopicPack(found) : null;
  } catch {
    return null;
  }
}

export async function saveGrammarTopicPack(pack: GrammarTopicPack): Promise<GrammarTopicPack> {
  const sanitized = sanitizeGrammarTopicPack({
    ...pack,
    updatedAt:
      typeof pack.updatedAt === 'number' && Number.isFinite(pack.updatedAt) && pack.updatedAt > 0
        ? pack.updatedAt
        : Date.now(),
  });

  try {
    await idbPut(
      getGrammarDb,
      GRAMMAR_TOPIC_PACKS_STORE,
      sanitized,
      'Không thể lưu chuyên đề Ngữ pháp vào IndexedDB.',
    );
  } catch {
    // Gracefully return sanitized object on Safari Private Mode / quota errors
  }

  return sanitized;
}

export async function deleteGrammarTopicPack(id: string): Promise<void> {
  const cleanedId = id.trim();
  if (!cleanedId) return;

  try {
    await idbDelete(
      getGrammarDb,
      GRAMMAR_TOPIC_PACKS_STORE,
      cleanedId,
      'Không thể xóa chuyên đề Ngữ pháp khỏi IndexedDB.',
    );
    await deleteGrammarAttemptsByTopic(cleanedId);
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function mergeGrammarTopicPacksFromSync(
  incomingPacks: GrammarTopicPack[],
): Promise<{ added: number; updated: number }> {
  if (incomingPacks.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingList = await loadGrammarTopicPacks();
  const existingMap = new Map<string, GrammarTopicPack>();
  for (const pack of existingList) {
    existingMap.set(pack.id, pack);
  }

  const incomingMap = new Map<string, GrammarTopicPack>();
  for (const raw of incomingPacks) {
    if (!isValidGrammarTopicPack(raw)) continue;
    const sanitized = sanitizeGrammarTopicPack(raw);
    const prev = incomingMap.get(sanitized.id);
    if (!prev || sanitized.updatedAt > prev.updatedAt) {
      incomingMap.set(sanitized.id, sanitized);
    }
  }

  const toPersist: GrammarTopicPack[] = [];
  let added = 0;
  let updated = 0;

  for (const [id, candidate] of incomingMap.entries()) {
    const existing = existingMap.get(id);
    if (!existing) {
      toPersist.push(candidate);
      added += 1;
      continue;
    }

    if (candidate.updatedAt > existing.updatedAt) {
      toPersist.push(candidate);
      updated += 1;
    }
  }

  if (toPersist.length > 0) {
    await idbPutBatch(
      getGrammarDb,
      GRAMMAR_TOPIC_PACKS_STORE,
      toPersist,
      'Không thể đồng bộ chuyên đề Ngữ pháp vào IndexedDB.',
    );
  }

  return { added, updated };
}

// ==================== ATTEMPTS (INDEXEDDB) ====================

export async function loadAllGrammarAttempts(): Promise<GrammarAttempt[]> {
  try {
    const rawList = await idbGetAll<unknown>(getGrammarDb, GRAMMAR_ATTEMPTS_STORE);
    return rawList
      .filter(isValidGrammarAttempt)
      .map(sanitizeGrammarAttempt)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function loadGrammarAttemptsByTopic(topicId: string): Promise<GrammarAttempt[]> {
  const cleanedTopicId = topicId.trim();
  if (!cleanedTopicId) return [];

  try {
    const db = await getGrammarDb();
    const rawList = await new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(GRAMMAR_ATTEMPTS_STORE, 'readonly');
      const index = tx.objectStore(GRAMMAR_ATTEMPTS_STORE).index('topicId');
      const req = index.getAll(IDBKeyRange.only(cleanedTopicId));
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () =>
        reject(req.error ?? new Error('Không thể đọc tiến độ Ngữ pháp theo chuyên đề.'));
      tx.onerror = () =>
        reject(tx.error ?? new Error('Không thể đọc tiến độ Ngữ pháp theo chuyên đề.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });

    return rawList.filter(isValidGrammarAttempt).map(sanitizeGrammarAttempt);
  } catch {
    return [];
  }
}

export async function saveGrammarAttempt(attempt: GrammarAttempt): Promise<GrammarAttempt> {
  const sanitized = sanitizeGrammarAttempt({
    ...attempt,
    id: attempt.id?.trim() || buildGrammarAttemptId(attempt.topicId, attempt.questionId),
    updatedAt:
      typeof attempt.updatedAt === 'number' &&
      Number.isFinite(attempt.updatedAt) &&
      attempt.updatedAt > 0
        ? attempt.updatedAt
        : Date.now(),
  });

  try {
    await idbPut(
      getGrammarDb,
      GRAMMAR_ATTEMPTS_STORE,
      sanitized,
      'Không thể lưu kết quả câu hỏi Ngữ pháp vào IndexedDB.',
    );
  } catch {
    // Gracefully degrade on Safari Private Mode / quota errors
  }

  return sanitized;
}

export async function saveGrammarAttemptsBatch(attempts: GrammarAttempt[]): Promise<void> {
  if (attempts.length === 0) return;
  const sanitized = attempts.map((item) =>
    sanitizeGrammarAttempt({
      ...item,
      id: item.id?.trim() || buildGrammarAttemptId(item.topicId, item.questionId),
    }),
  );

  try {
    await idbPutBatch(
      getGrammarDb,
      GRAMMAR_ATTEMPTS_STORE,
      sanitized,
      'Không thể lưu hàng loạt tiến độ Ngữ pháp vào IndexedDB.',
    );
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function deleteGrammarAttemptsByTopic(topicId: string): Promise<void> {
  const cleanedTopicId = topicId.trim();
  if (!cleanedTopicId) return;

  try {
    const attempts = await loadGrammarAttemptsByTopic(cleanedTopicId);
    if (attempts.length === 0) return;

    const db = await getGrammarDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GRAMMAR_ATTEMPTS_STORE, 'readwrite');
      const store = tx.objectStore(GRAMMAR_ATTEMPTS_STORE);
      for (const item of attempts) {
        store.delete(item.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể xóa tiến độ Ngữ pháp.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function mergeGrammarAttemptsFromSync(
  incomingAttempts: GrammarAttempt[],
): Promise<{ added: number; updated: number }> {
  if (incomingAttempts.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingList = await loadAllGrammarAttempts();
  const existingMap = new Map<string, GrammarAttempt>();
  for (const attempt of existingList) {
    existingMap.set(attempt.id, attempt);
  }

  const incomingMap = new Map<string, GrammarAttempt>();
  for (const raw of incomingAttempts) {
    if (!isValidGrammarAttempt(raw)) continue;
    const sanitized = sanitizeGrammarAttempt(raw);
    const prev = incomingMap.get(sanitized.id);
    if (!prev || sanitized.updatedAt > prev.updatedAt) {
      incomingMap.set(sanitized.id, sanitized);
    }
  }

  const toPersist: GrammarAttempt[] = [];
  let added = 0;
  let updated = 0;

  for (const [id, candidate] of incomingMap.entries()) {
    const existing = existingMap.get(id);
    if (!existing) {
      toPersist.push(candidate);
      added += 1;
      continue;
    }

    if (candidate.updatedAt > existing.updatedAt) {
      toPersist.push(candidate);
      updated += 1;
    }
  }

  if (toPersist.length > 0) {
    await idbPutBatch(
      getGrammarDb,
      GRAMMAR_ATTEMPTS_STORE,
      toPersist,
      'Không thể đồng bộ tiến độ Ngữ pháp vào IndexedDB.',
    );
  }

  return { added, updated };
}

// ==================== CUSTOM FOLDERS (LOCALSTORAGE) ====================

function normalizeFolderParentId(raw: unknown, selfId?: string): string | null | undefined {
  if (raw === null) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length > 0 && trimmed !== selfId) {
      return trimmed;
    }
  }
  return undefined;
}

export function getCustomGrammarFolders(): GrammarFolder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GRAMMAR_CUSTOM_FOLDERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const result: GrammarFolder[] = [];

    for (const item of parsed) {
      if (!isValidGrammarFolder(item)) continue;
      const id = item.id.trim();
      if (seen.has(id)) continue;
      seen.add(id);

      const parentId = normalizeFolderParentId(item.parentId, id);
      const createdAt =
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt > 0
          ? item.createdAt
          : Date.now();
      const updatedAt =
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt > 0
          ? item.updatedAt
          : undefined;

      result.push({
        id,
        name: item.name.trim(),
        ...(parentId !== undefined ? { parentId } : {}),
        createdAt,
        ...(updatedAt ? { updatedAt } : {}),
      });
    }

    return result;
  } catch {
    return [];
  }
}

export function saveCustomGrammarFolders(folders: GrammarFolder[]): GrammarFolder[] {
  const seen = new Set<string>();
  const sanitized: GrammarFolder[] = [];

  for (const folder of folders) {
    if (!isValidGrammarFolder(folder)) continue;
    const id = folder.id.trim();
    const name = folder.name.trim();
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);

    const parentId = normalizeFolderParentId(folder.parentId, id);
    const createdAt =
      typeof folder.createdAt === 'number' &&
      Number.isFinite(folder.createdAt) &&
      folder.createdAt > 0
        ? folder.createdAt
        : Date.now();
    const updatedAt =
      typeof folder.updatedAt === 'number' &&
      Number.isFinite(folder.updatedAt) &&
      folder.updatedAt > 0
        ? folder.updatedAt
        : undefined;

    sanitized.push({
      id,
      name,
      ...(parentId !== undefined ? { parentId } : {}),
      createdAt,
      ...(updatedAt ? { updatedAt } : {}),
    });
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(GRAMMAR_CUSTOM_FOLDERS_KEY, JSON.stringify(sanitized));
    } catch {
      // Gracefully ignore Safari Private Mode / QuotaExceededError
    }
  }

  return sanitized;
}

export function createCustomGrammarFolder(
  name: string,
  parentId?: string | null,
): GrammarFolder {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Tên thư mục Ngữ pháp không được để trống.');
  }

  const existing = getCustomGrammarFolders();

  let resolvedParentId: string | undefined;
  if (typeof parentId === 'string' && parentId.trim()) {
    const requestedParentId = parentId.trim();
    const parentFolder = existing.find((f) => f.id === requestedParentId);
    if (parentFolder) {
      // Enforce maximum 2 levels: if target is already a child folder, attach to its root parent
      const grandParentId =
        typeof parentFolder.parentId === 'string' && parentFolder.parentId.trim()
          ? parentFolder.parentId.trim()
          : undefined;
      resolvedParentId = grandParentId ?? parentFolder.id;
    }
  }

  const normalizedTarget = cleanName.toLowerCase();
  const duplicate = existing.find(
    (folder) =>
      (folder.parentId ?? null) === (resolvedParentId ?? null) &&
      folder.name.trim().toLowerCase() === normalizedTarget,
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

  const now = Date.now();
  const created: GrammarFolder = {
    id: `gm-folder-${slug || 'custom'}-${now.toString(36)}`,
    name: cleanName,
    ...(resolvedParentId ? { parentId: resolvedParentId } : {}),
    createdAt: now,
    updatedAt: now,
  };

  saveCustomGrammarFolders([...existing, created]);
  return created;
}

export function renameCustomGrammarFolder(folderId: string, newName: string): GrammarFolder {
  const cleanedId = folderId.trim();
  const cleanedName = newName.trim();
  if (!cleanedId) {
    throw new Error('Không xác định được thư mục cần đổi tên.');
  }
  if (!cleanedName) {
    throw new Error('Tên thư mục Ngữ pháp không được để trống.');
  }

  const existing = getCustomGrammarFolders();
  const target = existing.find((folder) => folder.id === cleanedId);
  if (!target) {
    throw new Error('Thư mục không tồn tại hoặc đã bị xóa.');
  }

  const normalizedTarget = cleanedName.toLowerCase();
  const duplicate = existing.find(
    (folder) =>
      folder.id !== cleanedId &&
      (folder.parentId ?? null) === (target.parentId ?? null) &&
      folder.name.trim().toLowerCase() === normalizedTarget,
  );
  if (duplicate) {
    throw new Error('Đã có thư mục trùng tên ở cùng cấp.');
  }

  const updated: GrammarFolder = {
    ...target,
    name: cleanedName,
    updatedAt: Date.now(),
  };

  saveCustomGrammarFolders(
    existing.map((folder) => (folder.id === cleanedId ? updated : folder)),
  );
  return updated;
}

export function deleteCustomGrammarFolder(folderId: string): GrammarFolder[] {
  const cleanedId = folderId.trim();
  const existing = getCustomGrammarFolders();
  const next = existing.filter(
    (folder) => folder.id !== cleanedId && folder.parentId !== cleanedId,
  );
  return saveCustomGrammarFolders(next);
}

// ==================== LOCAL AI CACHE (FIFO MAX 200, LOCAL ONLY) ====================

function readFifoCache(storageKey: string): FifoCacheEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      const entries: FifoCacheEntry[] = [];
      for (const item of parsed) {
        if (
          Array.isArray(item) &&
          item.length === 2 &&
          typeof item[0] === 'string' &&
          typeof item[1] === 'string'
        ) {
          entries.push([item[0], item[1]]);
        }
      }
      return entries.slice(-MAX_FIFO_CACHE_ENTRIES);
    }

    // Backward-safe fallback if a plain object map was stored
    if (isRecord(parsed)) {
      const entries: FifoCacheEntry[] = [];
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') {
          entries.push([k, v]);
        }
      }
      return entries.slice(-MAX_FIFO_CACHE_ENTRIES);
    }

    return [];
  } catch {
    return [];
  }
}

function writeFifoCache(storageKey: string, entries: FifoCacheEntry[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = entries.slice(-MAX_FIFO_CACHE_ENTRIES);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    // On QuotaExceededError, try halving the cache once, else ignore safely
    try {
      const reduced = trimmed.slice(-Math.floor(MAX_FIFO_CACHE_ENTRIES / 2));
      window.localStorage.setItem(storageKey, JSON.stringify(reduced));
    } catch {
      // Ignore storage errors gracefully on Safari Private Mode
    }
  }
}

function getFifoCacheValue(storageKey: string, cacheKey: string): string | null {
  if (!cacheKey) return null;
  const entries = readFifoCache(storageKey);
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i][0] === cacheKey) {
      return entries[i][1];
    }
  }
  return null;
}

function setFifoCacheValue(storageKey: string, cacheKey: string, value: string): void {
  if (!cacheKey || !value) return;
  const entries = readFifoCache(storageKey).filter(([existingKey]) => existingKey !== cacheKey);
  entries.push([cacheKey, value]);
  while (entries.length > MAX_FIFO_CACHE_ENTRIES) {
    entries.shift();
  }
  writeFifoCache(storageKey, entries);
}

export function getCachedGrammarTranslation(cacheKey: string): string | null {
  return getFifoCacheValue(GRAMMAR_TRANSLATIONS_CACHE_KEY, cacheKey);
}

export function setCachedGrammarTranslation(cacheKey: string, translation: string): void {
  setFifoCacheValue(GRAMMAR_TRANSLATIONS_CACHE_KEY, cacheKey, translation);
}

export function getCachedGrammarAiResponse(cacheKey: string): string | null {
  return getFifoCacheValue(GRAMMAR_AI_CACHE_KEY, cacheKey);
}

export function setCachedGrammarAiResponse(cacheKey: string, content: string): void {
  setFifoCacheValue(GRAMMAR_AI_CACHE_KEY, cacheKey, content);
}

export function clearGrammarAiCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GRAMMAR_TRANSLATIONS_CACHE_KEY);
    window.localStorage.removeItem(GRAMMAR_AI_CACHE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}
