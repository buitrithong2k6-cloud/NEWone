import type {
  ReadingAttempt,
  ReadingCefrLevel,
  ReadingFolder,
  ReadingFolderGroup,
  ReadingFolderSummary,
  ReadingGenre,
  ReadingInputMode,
  ReadingPassage,
  ReadingQuestion,
  ReadingQuestionType,
} from '../types/reading';
import {
  createIdbConnection,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  isRecord,
} from './idbUtils';

const READING_DB_NAME = 'es_reading_passages';
const READING_DB_VERSION = 1;
const READING_STORE_NAME = 'es_reading_passages';
const MAX_READING_PASSAGES = 100;

export const CUSTOM_READING_FOLDERS_KEY = 'es_reading_custom_folders';

const VALID_MODES: readonly ReadingInputMode[] = ['digitize-exam', 'raw-passage', 'topic-generate'];
const VALID_CEFR_LEVELS: readonly ReadingCefrLevel[] = ['A2', 'B1', 'B2', 'C1'];
const VALID_GENRES: readonly ReadingGenre[] = ['clinical', 'textbook', 'exam', 'article'];
const TFNG_OPTIONS: readonly [string, string, string] = ['True', 'False', 'Not Given'];

export const READING_GENRE_LABELS: Record<ReadingGenre, string> = {
  clinical: 'Bệnh án / Lâm sàng',
  textbook: 'Giáo trình',
  exam: 'Đề thi chứng chỉ',
  article: 'Báo khoa học / Tin tức',
};

export const MEDICAL_READING_CHAPTER_FOLDERS: ReadingFolder[] = [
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

export const DEFAULT_READING_FOLDERS: ReadingFolder[] = [
  {
    id: 'med-general',
    name: 'Y khoa tổng hợp',
    group: 'medical',
    isSystem: true,
  },
  ...MEDICAL_READING_CHAPTER_FOLDERS,
  {
    id: 'cefr-a2',
    name: 'A2 · Nền tảng',
    group: 'general',
    isSystem: true,
  },
  {
    id: 'cefr-b1',
    name: 'B1 · Trung cấp',
    group: 'general',
    isSystem: true,
  },
  {
    id: 'cefr-b2',
    name: 'B2 · Trung cao cấp',
    group: 'general',
    isSystem: true,
  },
  {
    id: 'cefr-c1',
    name: 'C1 · Học thuật / Nâng cao',
    group: 'general',
    isSystem: true,
  },
];

const DEFAULT_FOLDER_BY_ID = new Map<string, ReadingFolder>(
  DEFAULT_READING_FOLDERS.map((folder) => [folder.id, folder]),
);

const MEDICAL_CHAPTER_ID_SET = new Set<string>(
  MEDICAL_READING_CHAPTER_FOLDERS.map((folder) => folder.id),
);

const CEFR_FOLDER_ID_MAP: Record<ReadingCefrLevel, string> = {
  A2: 'cefr-a2',
  B1: 'cefr-b1',
  B2: 'cefr-b2',
  C1: 'cefr-c1',
};

/**
 * Tương thích ngược 100% cho các bài đọc cũ chưa có `folderId`:
 * - Ưu tiên `folderId` đã gắn sẵn.
 * - Nếu là dạng `clinical` (Bệnh án / Lâm sàng) -> `med-general`.
 * - Ánh xạ theo `cefrLevel` (A2 -> cefr-a2, B1 -> cefr-b1, B2 -> cefr-b2, C1 -> cefr-c1).
 * - Mặc định -> `cefr-b1`.
 */
export function resolveReadingFolderId(passage: ReadingPassage): string {
  if (typeof passage.folderId === 'string' && passage.folderId.trim().length > 0) {
    return passage.folderId.trim();
  }
  if (passage.genre === 'clinical') {
    return 'med-general';
  }
  if (passage.cefrLevel && passage.cefrLevel in CEFR_FOLDER_ID_MAP) {
    return CEFR_FOLDER_ID_MAP[passage.cefrLevel];
  }
  return 'cefr-b1';
}

function isValidCustomReadingFolderRecord(raw: unknown): raw is ReadingFolder {
  return (
    isRecord(raw) &&
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.name === 'string' &&
    raw.name.trim().length > 0 &&
    (raw.group === 'medical' || raw.group === 'general')
  );
}

export function getCustomReadingFolders(): ReadingFolder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_READING_FOLDERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seenIds = new Set<string>();
    const result: ReadingFolder[] = [];

    for (const item of parsed) {
      if (!isValidCustomReadingFolderRecord(item)) continue;
      const id = item.id.trim();
      if (DEFAULT_FOLDER_BY_ID.has(id) || seenIds.has(id)) continue;

      seenIds.add(id);
      result.push({
        id,
        name: item.name.trim(),
        group: item.group,
        chapterNumber: typeof item.chapterNumber === 'number' ? item.chapterNumber : undefined,
        isSystem: false,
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

export function saveCustomReadingFolders(folders: ReadingFolder[]): ReadingFolder[] {
  const seenIds = new Set<string>();
  const sanitized: ReadingFolder[] = [];

  for (const folder of folders) {
    if (!folder || typeof folder.id !== 'string' || typeof folder.name !== 'string') continue;
    const id = folder.id.trim();
    const name = folder.name.trim();
    if (!id || !name) continue;
    if (DEFAULT_FOLDER_BY_ID.has(id) || seenIds.has(id)) continue;

    seenIds.add(id);
    sanitized.push({
      id,
      name,
      group: folder.group === 'medical' ? 'medical' : 'general',
      chapterNumber: typeof folder.chapterNumber === 'number' ? folder.chapterNumber : undefined,
      isSystem: false,
      createdAt:
        typeof folder.createdAt === 'number' && Number.isFinite(folder.createdAt)
          ? folder.createdAt
          : Date.now(),
    });
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_READING_FOLDERS_KEY, JSON.stringify(sanitized));
    } catch {
      // Gracefully degrade when localStorage is unavailable (e.g. Safari Private mode)
    }
  }

  return sanitized;
}

export function createCustomReadingFolder(name: string, group: ReadingFolderGroup): ReadingFolder {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Tên thư mục bài đọc không được để trống.');
  }

  const existing = getCustomReadingFolders();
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

  const created: ReadingFolder = {
    id: `custom-${group}-${slug || 'folder'}-${Date.now().toString(36)}`,
    name: cleanName,
    group,
    isSystem: false,
    createdAt: Date.now(),
  };

  saveCustomReadingFolders([...existing, created]);
  return created;
}

export function deleteCustomReadingFolder(folderId: string): ReadingFolder[] {
  const existing = getCustomReadingFolders();
  const next = existing.filter((folder) => folder.id !== folderId);
  return saveCustomReadingFolders(next);
}

export function getAllReadingFolders(
  customFolders: ReadingFolder[] = getCustomReadingFolders(),
): ReadingFolder[] {
  const seen = new Set<string>(DEFAULT_READING_FOLDERS.map((folder) => folder.id));
  const extraCustom = customFolders.filter((folder) => !seen.has(folder.id));
  return [...DEFAULT_READING_FOLDERS, ...extraCustom];
}

export function getReadingFolderGroupById(
  folderId: string,
  customFolders: ReadingFolder[] = getCustomReadingFolders(),
): ReadingFolderGroup {
  const preset = DEFAULT_FOLDER_BY_ID.get(folderId);
  if (preset) return preset.group;
  const custom = customFolders.find((folder) => folder.id === folderId);
  if (custom) return custom.group;
  if (folderId.startsWith('med-') || folderId.startsWith('custom-medical-')) {
    return 'medical';
  }
  return 'general';
}

/**
 * Xây dựng danh sách tóm tắt thư mục kèm số lượng bài đọc (`count`).
 * Chỉ hiển thị các chương giáo trình `med-ch01..med-ch22` khi đã có ít nhất 1 bài đọc
 * để tránh danh sách trống kéo dài.
 */
export function buildReadingFolderSummaries(
  passages: ReadingPassage[],
  customFolders: ReadingFolder[] = getCustomReadingFolders(),
): ReadingFolderSummary[] {
  const countsByFolder = new Map<string, number>();
  const samplePassageByFolder = new Map<string, ReadingPassage>();

  for (const passage of passages) {
    const folderId = resolveReadingFolderId(passage);
    countsByFolder.set(folderId, (countsByFolder.get(folderId) ?? 0) + 1);
    if (!samplePassageByFolder.has(folderId)) {
      samplePassageByFolder.set(folderId, passage);
    }
  }

  const summaries: ReadingFolderSummary[] = [];
  const includedIds = new Set<string>();

  for (const folder of DEFAULT_READING_FOLDERS) {
    const count = countsByFolder.get(folder.id) ?? 0;
    const isMedicalChapter = MEDICAL_CHAPTER_ID_SET.has(folder.id);
    if (isMedicalChapter && count === 0) {
      continue;
    }
    includedIds.add(folder.id);
    summaries.push({
      ...folder,
      count,
    });
  }

  for (const folder of customFolders) {
    if (includedIds.has(folder.id)) continue;
    includedIds.add(folder.id);
    summaries.push({
      ...folder,
      isSystem: false,
      count: countsByFolder.get(folder.id) ?? 0,
    });
  }

  // Bảo đảm mọi bài đọc mang folderId tùy chỉnh chưa có trong localStorage vẫn xuất hiện
  for (const [folderId, count] of countsByFolder.entries()) {
    if (includedIds.has(folderId)) continue;
    includedIds.add(folderId);
    const sample = samplePassageByFolder.get(folderId);
    summaries.push({
      id: folderId,
      name: sample?.topicTag?.trim() || folderId,
      group: getReadingFolderGroupById(folderId, customFolders),
      isSystem: false,
      count,
    });
  }

  return summaries;
}

const getReadingDb = createIdbConnection(
  READING_DB_NAME,
  READING_DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(READING_STORE_NAME)) {
      const store = db.createObjectStore(READING_STORE_NAME, { keyPath: 'id' });
      store.createIndex('updatedAt', 'updatedAt', { unique: false });
    }
  },
  'Không thể mở cơ sở dữ liệu bài đọc.',
);

function sanitizeQuestion(raw: unknown, idx: number): ReadingQuestion | null {
  if (!isRecord(raw)) return null;
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!prompt) return null;

  const type: ReadingQuestionType = raw.type === 'tfng' ? 'tfng' : 'mcq';
  const options: string[] =
    type === 'tfng'
      ? [...TFNG_OPTIONS]
      : Array.isArray(raw.options)
        ? raw.options
            .filter((opt): opt is string => typeof opt === 'string' && opt.trim().length > 0)
            .map((opt) => opt.trim())
        : [];

  if (options.length < 2) return null;

  const rawCorrect =
    typeof raw.correctIndex === 'number' && Number.isFinite(raw.correctIndex)
      ? Math.round(raw.correctIndex)
      : 0;
  const correctIndex = Math.max(0, Math.min(options.length - 1, rawCorrect));

  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `rq_${idx + 1}`;
  const evidenceQuote = typeof raw.evidenceQuote === 'string' ? raw.evidenceQuote.trim() : '';
  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords
        .filter((kw): kw is string => typeof kw === 'string' && kw.trim().length > 0)
        .map((kw) => kw.trim())
    : [];
  const explanationVi = typeof raw.explanationVi === 'string' ? raw.explanationVi.trim() : '';

  return {
    id,
    type,
    prompt,
    options,
    correctIndex,
    evidenceQuote,
    keywords,
    explanationVi,
  };
}

function sanitizeAttempt(raw: unknown): ReadingAttempt | undefined {
  if (!isRecord(raw)) return undefined;

  const answers: Record<string, number> = {};
  if (isRecord(raw.answers)) {
    for (const [qId, choice] of Object.entries(raw.answers)) {
      if (qId.trim() && typeof choice === 'number' && Number.isFinite(choice)) {
        answers[qId] = Math.max(0, Math.round(choice));
      }
    }
  }

  const total =
    typeof raw.total === 'number' && Number.isFinite(raw.total) ? Math.max(0, Math.round(raw.total)) : 0;
  const score =
    typeof raw.score === 'number' && Number.isFinite(raw.score)
      ? Math.max(0, Math.min(total > 0 ? total : Math.round(raw.score), Math.round(raw.score)))
      : 0;
  const durationSec =
    typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec)
      ? Math.max(0, Math.round(raw.durationSec))
      : 0;
  const completedAt =
    typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) && raw.completedAt > 0
      ? raw.completedAt
      : Date.now();

  return {
    answers,
    score,
    total,
    durationSec,
    completedAt,
  };
}

export function isValidReadingPassage(raw: unknown): raw is ReadingPassage {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.title === 'string' &&
    Array.isArray(raw.paragraphs) &&
    raw.paragraphs.some((p) => typeof p === 'string' && p.trim().length > 0)
  );
}

function sanitizeReadingPassage(raw: ReadingPassage): ReadingPassage {
  const mode: ReadingInputMode = VALID_MODES.includes(raw.mode) ? raw.mode : 'raw-passage';
  const cefrLevel: ReadingCefrLevel | undefined =
    raw.cefrLevel && VALID_CEFR_LEVELS.includes(raw.cefrLevel) ? raw.cefrLevel : undefined;
  const topicTag =
    typeof raw.topicTag === 'string' && raw.topicTag.trim() ? raw.topicTag.trim() : undefined;
  const folderId =
    typeof raw.folderId === 'string' && raw.folderId.trim() ? raw.folderId.trim() : undefined;
  const genre: ReadingGenre | undefined =
    raw.genre && VALID_GENRES.includes(raw.genre) ? raw.genre : undefined;

  const paragraphs = raw.paragraphs
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => p.trim());

  const questions: ReadingQuestion[] = Array.isArray(raw.questions)
    ? raw.questions
        .map((q, idx) => sanitizeQuestion(q, idx))
        .filter((q): q is ReadingQuestion => q !== null)
    : [];

  const lastAttempt = sanitizeAttempt(raw.lastAttempt);
  const now = Date.now();
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
      ? raw.createdAt
      : now;
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : now;

  return {
    id: raw.id.trim(),
    title: raw.title.trim() || 'Bài đọc chưa đặt tên',
    mode,
    ...(cefrLevel ? { cefrLevel } : {}),
    ...(topicTag ? { topicTag } : {}),
    ...(folderId ? { folderId } : {}),
    ...(genre ? { genre } : {}),
    paragraphs,
    questions,
    ...(lastAttempt ? { lastAttempt } : {}),
    createdAt,
    updatedAt,
  };
}

async function pruneOldPassages(): Promise<void> {
  const all = await idbGetAll<ReadingPassage>(getReadingDb, READING_STORE_NAME);
  if (all.length <= MAX_READING_PASSAGES) return;

  const toDelete = [...all]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(MAX_READING_PASSAGES);

  const db = await getReadingDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(READING_STORE_NAME, 'readwrite');
    const store = tx.objectStore(READING_STORE_NAME);
    for (const old of toDelete) {
      store.delete(old.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadReadingPassages(): Promise<ReadingPassage[]> {
  try {
    const list = await idbGetAll<unknown>(getReadingDb, READING_STORE_NAME);
    return list
      .filter(isValidReadingPassage)
      .map(sanitizeReadingPassage)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_READING_PASSAGES);
  } catch {
    return [];
  }
}

export async function saveReadingPassage(passage: ReadingPassage): Promise<ReadingPassage> {
  const sanitized = sanitizeReadingPassage({
    ...passage,
    updatedAt:
      Number.isFinite(passage.updatedAt) && passage.updatedAt > 0
        ? passage.updatedAt
        : Date.now(),
  });

  try {
    await idbPut(getReadingDb, READING_STORE_NAME, sanitized, 'Không thể lưu bài đọc vào IndexedDB.');
    await pruneOldPassages();
  } catch {
    // Return in-memory copy gracefully if Safari private browsing / quota blocks IndexedDB writes
  }

  return sanitized;
}

export async function deleteReadingPassage(id: string): Promise<void> {
  const cleanedId = id.trim();
  if (!cleanedId) return;

  try {
    await idbDelete(getReadingDb, READING_STORE_NAME, cleanedId, 'Không thể xóa bài đọc khỏi IndexedDB.');
  } catch {
    // Ignore storage errors gracefully on Safari iPadOS
  }
}

export async function updateReadingAttempt(
  id: string,
  attempt: ReadingAttempt,
): Promise<ReadingPassage | null> {
  const cleanedId = id.trim();
  if (!cleanedId) return null;

  try {
    const existing = await idbGet<unknown>(getReadingDb, READING_STORE_NAME, cleanedId);
    if (!isValidReadingPassage(existing)) return null;

    const sanitizedAttempt = sanitizeAttempt(attempt);
    if (!sanitizedAttempt) return null;

    const updated = sanitizeReadingPassage({
      ...existing,
      lastAttempt: sanitizedAttempt,
      updatedAt: Date.now(),
    });

    await idbPut(getReadingDb, READING_STORE_NAME, updated, 'Không thể cập nhật kết quả làm bài đọc.');
    return updated;
  } catch {
    return null;
  }
}

export async function movePassageToFolder(
  id: string,
  folderId: string,
): Promise<ReadingPassage | null> {
  const cleanedId = id.trim();
  const cleanedFolderId = folderId.trim();
  if (!cleanedId || !cleanedFolderId) return null;

  try {
    const existing = await idbGet<unknown>(getReadingDb, READING_STORE_NAME, cleanedId);
    if (!isValidReadingPassage(existing)) return null;

    const updated = sanitizeReadingPassage({
      ...existing,
      folderId: cleanedFolderId,
      updatedAt: Date.now(),
    });

    await idbPut(getReadingDb, READING_STORE_NAME, updated, 'Không thể chuyển thư mục cho bài đọc.');
    return updated;
  } catch {
    return null;
  }
}
