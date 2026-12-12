import type {
  GrammarAttempt,
  GrammarFolder,
  GrammarTopicPack,
} from '../modules/grammar/grammarTypes';
import {
  getCustomGrammarFolders,
  isValidGrammarAttempt,
  isValidGrammarFolder,
  isValidGrammarTopicPack,
  loadAllGrammarAttempts,
  loadGrammarTopicPacks,
  mergeGrammarAttemptsFromSync,
  mergeGrammarTopicPacksFromSync,
  saveCustomGrammarFolders,
} from '../modules/grammar/grammarStorage';
import type { SentencePracticeRecord } from '../types/pronunciation';
import type { ReadingFolder, ReadingPassage } from '../types/reading';
import type { VocabCard, VocabFolder } from '../types/vocab';
import type { WritingLesson } from '../types/writing';
import { isRecord } from './idbUtils';
import {
  getAllPracticeRecords,
  mergePracticeRecordsFromSync,
} from './pronunciationEvalService';
import {
  getCustomReadingFolders,
  isValidReadingPassage,
  loadReadingPassages,
  saveCustomReadingFolders,
  saveReadingPassage,
} from './readingStorage';
import {
  getAllVocabCards,
  getCustomVocabFolders,
  mergeVocabCardsFromSync,
  saveCustomVocabFolders,
} from './vocabStorage';
import {
  bulkUpsertWritingLessons,
  getAllWritingLessons,
  isValidWritingLesson,
} from './writingStorage';

const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB client guard
export const SYNC_DATA_MERGED_EVENT = 'es:sync-data-merged';

type SyncableVocabFolder = VocabFolder & { updatedAt?: number };
type SyncableReadingFolder = ReadingFolder & { updatedAt?: number };

export interface SyncBackupPayload {
  version: 1;
  exportedAt: number;
  vocabCards: VocabCard[];
  practiceRecords: SentencePracticeRecord[];
  writingLessons?: WritingLesson[];
  readingPassages?: ReadingPassage[];
  vocabCustomFolders?: VocabFolder[];
  readingCustomFolders?: ReadingFolder[];
  grammarTopicPacks?: GrammarTopicPack[];
  grammarAttempts?: GrammarAttempt[];
  grammarCustomFolders?: GrammarFolder[];
}

export interface SyncMergeSummary {
  vocabAdded: number;
  vocabUpdated: number;
  practiceAdded: number;
  practiceUpdated: number;
  writingAdded: number;
  writingUpdated: number;
  readingAdded: number;
  readingUpdated: number;
  vocabFoldersAdded: number;
  vocabFoldersUpdated: number;
  readingFoldersAdded: number;
  readingFoldersUpdated: number;
  grammarPacksAdded: number;
  grammarPacksUpdated: number;
  grammarAttemptsAdded: number;
  grammarAttemptsUpdated: number;
  grammarFoldersAdded: number;
  grammarFoldersUpdated: number;
  totalIncomingVocab: number;
  totalIncomingPractice: number;
  totalIncomingWriting: number;
  totalIncomingReading: number;
  totalIncomingVocabFolders: number;
  totalIncomingReadingFolders: number;
  totalIncomingGrammarPacks: number;
  totalIncomingGrammarAttempts: number;
  totalIncomingGrammarFolders: number;
}

export class SyncServiceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'SyncServiceError';
    this.code = code;
  }
}

function safeReadCustomVocabFolders(): VocabFolder[] {
  try {
    return getCustomVocabFolders();
  } catch {
    return [];
  }
}

function safeReadCustomReadingFolders(): ReadingFolder[] {
  try {
    return getCustomReadingFolders();
  } catch {
    return [];
  }
}

function safeReadCustomGrammarFolders(): GrammarFolder[] {
  try {
    return getCustomGrammarFolders();
  } catch {
    return [];
  }
}

function isValidCustomFolder(
  raw: unknown,
): raw is {
  id: string;
  name: string;
  group: 'medical' | 'general';
  chapterNumber?: unknown;
  isSystem?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
} {
  return (
    isRecord(raw) &&
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.name === 'string' &&
    raw.name.trim().length > 0 &&
    (raw.group === 'medical' || raw.group === 'general')
  );
}

function resolveFolderTimestamp(folder: { createdAt?: number; updatedAt?: number }): number {
  if (typeof folder.updatedAt === 'number' && Number.isFinite(folder.updatedAt)) {
    return folder.updatedAt;
  }
  if (typeof folder.createdAt === 'number' && Number.isFinite(folder.createdAt)) {
    return folder.createdAt;
  }
  return 0;
}

function resolvePassageTimestamp(passage: ReadingPassage): number {
  if (typeof passage.updatedAt === 'number' && Number.isFinite(passage.updatedAt)) {
    return passage.updatedAt;
  }
  if (typeof passage.createdAt === 'number' && Number.isFinite(passage.createdAt)) {
    return passage.createdAt;
  }
  return 0;
}

async function mergeReadingPassagesFromSync(
  incomingPassages: ReadingPassage[],
): Promise<{ added: number; updated: number }> {
  if (incomingPassages.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingList = await loadReadingPassages();
  const existingMap = new Map<string, ReadingPassage>();
  for (const passage of existingList) {
    const id = passage.id.trim();
    if (id) existingMap.set(id, passage);
  }

  const incomingMap = new Map<string, ReadingPassage>();
  for (const passage of incomingPassages) {
    if (!isValidReadingPassage(passage)) continue;
    const id = passage.id.trim();
    if (!id) continue;
    const prev = incomingMap.get(id);
    if (!prev || resolvePassageTimestamp(passage) > resolvePassageTimestamp(prev)) {
      incomingMap.set(id, passage);
    }
  }

  let added = 0;
  let updated = 0;

  for (const [id, candidate] of incomingMap.entries()) {
    const existing = existingMap.get(id);
    if (!existing) {
      const saved = await saveReadingPassage(candidate);
      existingMap.set(id, saved);
      added += 1;
      continue;
    }

    if (resolvePassageTimestamp(candidate) > resolvePassageTimestamp(existing)) {
      const saved = await saveReadingPassage(candidate);
      existingMap.set(id, saved);
      updated += 1;
    }
  }

  return { added, updated };
}

function mergeCustomFoldersFromSync<T extends { id: string; name: string; group: 'medical' | 'general'; createdAt?: number; updatedAt?: number }>(
  existingFolders: T[],
  incomingFolders: T[],
  persistFn: (folders: T[]) => T[],
): { added: number; updated: number } {
  if (incomingFolders.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingMap = new Map<string, T>();
  for (const folder of existingFolders) {
    const id = folder.id.trim();
    if (id) existingMap.set(id, folder);
  }

  const incomingMap = new Map<string, T>();
  for (const folder of incomingFolders) {
    const id = folder.id.trim();
    if (!id) continue;
    const prev = incomingMap.get(id);
    if (!prev || resolveFolderTimestamp(folder) > resolveFolderTimestamp(prev)) {
      incomingMap.set(id, folder);
    }
  }

  const mergedMap = new Map<string, T>(existingMap);
  let candidateChanges = 0;

  for (const [id, incoming] of incomingMap.entries()) {
    const existing = mergedMap.get(id);
    if (!existing) {
      mergedMap.set(id, incoming);
      candidateChanges += 1;
    } else if (resolveFolderTimestamp(incoming) > resolveFolderTimestamp(existing)) {
      mergedMap.set(id, incoming);
      candidateChanges += 1;
    }
  }

  if (candidateChanges === 0) {
    return { added: 0, updated: 0 };
  }

  let persisted: T[];
  try {
    persisted = persistFn(Array.from(mergedMap.values()));
  } catch {
    return { added: 0, updated: 0 };
  }

  let added = 0;
  let updated = 0;
  for (const folder of persisted) {
    const id = folder.id.trim();
    const before = existingMap.get(id);
    if (!before) {
      added += 1;
    } else if (
      before.name !== folder.name ||
      before.group !== folder.group ||
      resolveFolderTimestamp(folder) > resolveFolderTimestamp(before)
    ) {
      updated += 1;
    }
  }

  return { added, updated };
}

function mergeGrammarFoldersFromSync(
  existingFolders: GrammarFolder[],
  incomingFolders: GrammarFolder[],
): { added: number; updated: number } {
  if (incomingFolders.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingMap = new Map<string, GrammarFolder>();
  for (const folder of existingFolders) {
    const id = folder.id.trim();
    if (id) existingMap.set(id, folder);
  }

  const incomingMap = new Map<string, GrammarFolder>();
  for (const folder of incomingFolders) {
    const id = folder.id.trim();
    if (!id) continue;
    const prev = incomingMap.get(id);
    if (!prev || resolveFolderTimestamp(folder) > resolveFolderTimestamp(prev)) {
      incomingMap.set(id, folder);
    }
  }

  const mergedMap = new Map<string, GrammarFolder>(existingMap);
  let candidateChanges = 0;

  for (const [id, incoming] of incomingMap.entries()) {
    const existing = mergedMap.get(id);
    if (!existing) {
      mergedMap.set(id, incoming);
      candidateChanges += 1;
    } else if (resolveFolderTimestamp(incoming) > resolveFolderTimestamp(existing)) {
      mergedMap.set(id, incoming);
      candidateChanges += 1;
    }
  }

  if (candidateChanges === 0) {
    return { added: 0, updated: 0 };
  }

  let persisted: GrammarFolder[];
  try {
    persisted = saveCustomGrammarFolders(Array.from(mergedMap.values()));
  } catch {
    return { added: 0, updated: 0 };
  }

  let added = 0;
  let updated = 0;
  for (const folder of persisted) {
    const id = folder.id.trim();
    const before = existingMap.get(id);
    if (!before) {
      added += 1;
    } else if (
      before.name !== folder.name ||
      resolveFolderTimestamp(folder) > resolveFolderTimestamp(before)
    ) {
      updated += 1;
    }
  }

  return { added, updated };
}

export async function buildCleanSyncPayload(): Promise<SyncBackupPayload> {
  const [
    vocabCards,
    practiceRecords,
    writingLessons,
    readingPassages,
    grammarTopicPacks,
    grammarAttempts,
  ] = await Promise.all([
    getAllVocabCards(),
    getAllPracticeRecords(),
    getAllWritingLessons(),
    loadReadingPassages(),
    loadGrammarTopicPacks(),
    loadAllGrammarAttempts(),
  ]);

  const vocabCustomFolders = safeReadCustomVocabFolders();
  const readingCustomFolders = safeReadCustomReadingFolders();
  const grammarCustomFolders = safeReadCustomGrammarFolders();

  return {
    version: 1,
    exportedAt: Date.now(),
    vocabCards,
    practiceRecords,
    writingLessons,
    readingPassages,
    vocabCustomFolders,
    readingCustomFolders,
    grammarTopicPacks,
    grammarAttempts,
    grammarCustomFolders,
  };
}

export function validateBackupPayload(raw: unknown): {
  vocabCards: VocabCard[];
  practiceRecords: SentencePracticeRecord[];
  writingLessons: WritingLesson[];
  readingPassages: ReadingPassage[];
  vocabCustomFolders: SyncableVocabFolder[];
  readingCustomFolders: SyncableReadingFolder[];
  grammarTopicPacks: GrammarTopicPack[];
  grammarAttempts: GrammarAttempt[];
  grammarCustomFolders: GrammarFolder[];
} {
  if (!isRecord(raw)) {
    throw new SyncServiceError(
      'INVALID_BACKUP',
      'File sao lưu không đúng định dạng JSON của English Studio.',
    );
  }

  if (raw.version !== 1) {
    throw new SyncServiceError(
      'UNSUPPORTED_VERSION',
      'Phiên bản file sao lưu không được hỗ trợ (yêu cầu version: 1).',
    );
  }

  if (!Array.isArray(raw.vocabCards) || !Array.isArray(raw.practiceRecords)) {
    throw new SyncServiceError(
      'INVALID_BACKUP',
      'File sao lưu thiếu trường vocabCards hoặc practiceRecords hợp lệ.',
    );
  }

  const vocabCards = raw.vocabCards.filter(
    (item): item is VocabCard =>
      isRecord(item) && typeof item.term === 'string' && item.term.trim().length > 0,
  );

  const practiceRecords = raw.practiceRecords.filter(
    (item): item is SentencePracticeRecord =>
      isRecord(item) &&
      typeof item.lessonId === 'string' &&
      item.lessonId.trim().length > 0 &&
      (typeof item.sentenceId === 'string' || typeof item.sentenceId === 'number') &&
      isRecord(item.lastResult) &&
      typeof item.lastResult.accuracyPercent === 'number' &&
      Number.isFinite(item.lastResult.accuracyPercent) &&
      Array.isArray(item.lastResult.wordChips) &&
      Array.isArray(item.lastResult.feedbackItems),
  );

  const writingLessons = Array.isArray(raw.writingLessons)
    ? raw.writingLessons.filter(isValidWritingLesson)
    : [];

  const readingPassages = Array.isArray(raw.readingPassages)
    ? raw.readingPassages.filter(isValidReadingPassage)
    : [];

  const vocabCustomFolders: SyncableVocabFolder[] = Array.isArray(raw.vocabCustomFolders)
    ? raw.vocabCustomFolders.filter(isValidCustomFolder).map((folder) => ({
        id: folder.id.trim(),
        name: folder.name.trim(),
        group: folder.group,
        ...(typeof folder.chapterNumber === 'number' && Number.isFinite(folder.chapterNumber)
          ? { chapterNumber: folder.chapterNumber }
          : {}),
        isSystem: Boolean(folder.isSystem),
        ...(typeof folder.createdAt === 'number' && Number.isFinite(folder.createdAt)
          ? { createdAt: folder.createdAt }
          : {}),
        ...(typeof folder.updatedAt === 'number' && Number.isFinite(folder.updatedAt)
          ? { updatedAt: folder.updatedAt }
          : {}),
      }))
    : [];

  const readingCustomFolders: SyncableReadingFolder[] = Array.isArray(raw.readingCustomFolders)
    ? raw.readingCustomFolders.filter(isValidCustomFolder).map((folder) => ({
        id: folder.id.trim(),
        name: folder.name.trim(),
        group: folder.group,
        ...(typeof folder.chapterNumber === 'number' && Number.isFinite(folder.chapterNumber)
          ? { chapterNumber: folder.chapterNumber }
          : {}),
        isSystem: false,
        ...(typeof folder.createdAt === 'number' && Number.isFinite(folder.createdAt)
          ? { createdAt: folder.createdAt }
          : {}),
        ...(typeof folder.updatedAt === 'number' && Number.isFinite(folder.updatedAt)
          ? { updatedAt: folder.updatedAt }
          : {}),
      }))
    : [];

  const grammarTopicPacks: GrammarTopicPack[] = Array.isArray(raw.grammarTopicPacks)
    ? raw.grammarTopicPacks.filter(isValidGrammarTopicPack)
    : [];

  const grammarAttempts: GrammarAttempt[] = Array.isArray(raw.grammarAttempts)
    ? raw.grammarAttempts.filter(isValidGrammarAttempt)
    : [];

  const grammarCustomFolders: GrammarFolder[] = Array.isArray(raw.grammarCustomFolders)
    ? raw.grammarCustomFolders.filter(isValidGrammarFolder).map((folder) => ({
        id: folder.id.trim(),
        name: folder.name.trim(),
        ...(folder.parentId === null
          ? { parentId: null }
          : typeof folder.parentId === 'string' &&
              folder.parentId.trim().length > 0 &&
              folder.parentId.trim() !== folder.id.trim()
            ? { parentId: folder.parentId.trim() }
            : {}),
        createdAt:
          typeof folder.createdAt === 'number' &&
          Number.isFinite(folder.createdAt) &&
          folder.createdAt > 0
            ? folder.createdAt
            : Date.now(),
        ...(typeof folder.updatedAt === 'number' &&
        Number.isFinite(folder.updatedAt) &&
        folder.updatedAt > 0
          ? { updatedAt: folder.updatedAt }
          : {}),
      }))
    : [];

  return {
    vocabCards,
    practiceRecords,
    writingLessons,
    readingPassages,
    vocabCustomFolders,
    readingCustomFolders,
    grammarTopicPacks,
    grammarAttempts,
    grammarCustomFolders,
  };
}

export async function executeMergeSummary(
  vocabCards: VocabCard[],
  practiceRecords: SentencePracticeRecord[],
  writingLessons: WritingLesson[],
  readingPassages: ReadingPassage[] = [],
  vocabCustomFolders: SyncableVocabFolder[] = [],
  readingCustomFolders: SyncableReadingFolder[] = [],
  grammarTopicPacks: GrammarTopicPack[] = [],
  grammarAttempts: GrammarAttempt[] = [],
  grammarCustomFolders: GrammarFolder[] = [],
): Promise<SyncMergeSummary> {
  try {
    const [
      vocabMerge,
      practiceMerge,
      writingMerge,
      readingMerge,
      grammarPacksMerge,
      grammarAttemptsMerge,
    ] = await Promise.all([
      mergeVocabCardsFromSync(vocabCards),
      mergePracticeRecordsFromSync(practiceRecords),
      bulkUpsertWritingLessons(writingLessons),
      mergeReadingPassagesFromSync(readingPassages),
      mergeGrammarTopicPacksFromSync(grammarTopicPacks),
      mergeGrammarAttemptsFromSync(grammarAttempts),
    ]);

    const vocabFoldersMerge = mergeCustomFoldersFromSync(
      safeReadCustomVocabFolders(),
      vocabCustomFolders,
      saveCustomVocabFolders,
    );

    const readingFoldersMerge = mergeCustomFoldersFromSync(
      safeReadCustomReadingFolders(),
      readingCustomFolders,
      saveCustomReadingFolders,
    );

    const grammarFoldersMerge = mergeGrammarFoldersFromSync(
      safeReadCustomGrammarFolders(),
      grammarCustomFolders,
    );

    const summary: SyncMergeSummary = {
      vocabAdded: vocabMerge.added,
      vocabUpdated: vocabMerge.updated,
      practiceAdded: practiceMerge.added,
      practiceUpdated: practiceMerge.updated,
      writingAdded: writingMerge.added,
      writingUpdated: writingMerge.updated,
      readingAdded: readingMerge.added,
      readingUpdated: readingMerge.updated,
      vocabFoldersAdded: vocabFoldersMerge.added,
      vocabFoldersUpdated: vocabFoldersMerge.updated,
      readingFoldersAdded: readingFoldersMerge.added,
      readingFoldersUpdated: readingFoldersMerge.updated,
      grammarPacksAdded: grammarPacksMerge.added,
      grammarPacksUpdated: grammarPacksMerge.updated,
      grammarAttemptsAdded: grammarAttemptsMerge.added,
      grammarAttemptsUpdated: grammarAttemptsMerge.updated,
      grammarFoldersAdded: grammarFoldersMerge.added,
      grammarFoldersUpdated: grammarFoldersMerge.updated,
      totalIncomingVocab: vocabCards.length,
      totalIncomingPractice: practiceRecords.length,
      totalIncomingWriting: writingLessons.length,
      totalIncomingReading: readingPassages.length,
      totalIncomingVocabFolders: vocabCustomFolders.length,
      totalIncomingReadingFolders: readingCustomFolders.length,
      totalIncomingGrammarPacks: grammarTopicPacks.length,
      totalIncomingGrammarAttempts: grammarAttempts.length,
      totalIncomingGrammarFolders: grammarCustomFolders.length,
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<SyncMergeSummary>(SYNC_DATA_MERGED_EVENT, { detail: summary }),
      );
    }

    return summary;
  } catch {
    throw new SyncServiceError(
      'STORAGE_BLOCKED',
      'Trình duyệt đang chặn lưu trữ IndexedDB (ví dụ chế độ Ẩn danh). Không thể lưu dữ liệu đồng bộ.',
    );
  }
}

export async function exportBackupJsonFile(): Promise<{
  filename: string;
  vocabCount: number;
  practiceCount: number;
  writingCount: number;
  readingCount: number;
  grammarPackCount: number;
  grammarAttemptCount: number;
}> {
  const payload = await buildCleanSyncPayload();
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const filename = `english-studio-backup-${yyyy}-${mm}-${dd}.json`;

  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }

  return {
    filename,
    vocabCount: payload.vocabCards.length,
    practiceCount: payload.practiceRecords.length,
    writingCount: payload.writingLessons?.length ?? 0,
    readingCount: payload.readingPassages?.length ?? 0,
    grammarPackCount: payload.grammarTopicPacks?.length ?? 0,
    grammarAttemptCount: payload.grammarAttempts?.length ?? 0,
  };
}

export async function importBackupJsonFile(file: File): Promise<SyncMergeSummary> {
  if (!file) {
    throw new SyncServiceError('INVALID_FILE', 'Chưa chọn tệp sao lưu (.json).');
  }

  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new SyncServiceError(
      'FILE_TOO_LARGE',
      'Tệp sao lưu vượt quá giới hạn 2 MB. Vui lòng chọn đúng file JSON của English Studio.',
    );
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new SyncServiceError('INVALID_FILE', 'Không thể đọc nội dung tệp đã chọn.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SyncServiceError(
      'INVALID_JSON',
      'Tệp không phải JSON hợp lệ. Hãy chọn file sao lưu .json đã xuất từ English Studio.',
    );
  }

  const validated = validateBackupPayload(parsed);

  return executeMergeSummary(
    validated.vocabCards,
    validated.practiceRecords,
    validated.writingLessons,
    validated.readingPassages,
    validated.vocabCustomFolders,
    validated.readingCustomFolders,
    validated.grammarTopicPacks,
    validated.grammarAttempts,
    validated.grammarCustomFolders,
  );
}