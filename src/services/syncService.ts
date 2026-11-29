import type { SentencePracticeRecord } from '../types/pronunciation';
import type { VocabCard } from '../types/vocab';
import type { WritingLesson } from '../types/writing';
import { isRecord } from './idbUtils';
import {
  getAllPracticeRecords,
  mergePracticeRecordsFromSync,
} from './pronunciationEvalService';
import { getAllVocabCards, mergeVocabCardsFromSync } from './vocabStorage';
import {
  bulkUpsertWritingLessons,
  getAllWritingLessons,
  isValidWritingLesson,
} from './writingStorage';

const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB client guard

export interface SyncBackupPayload {
  version: 1;
  exportedAt: number;
  vocabCards: VocabCard[];
  practiceRecords: SentencePracticeRecord[];
  writingLessons?: WritingLesson[];
}

export interface SyncMergeSummary {
  vocabAdded: number;
  vocabUpdated: number;
  practiceAdded: number;
  practiceUpdated: number;
  writingAdded: number;
  writingUpdated: number;
  totalIncomingVocab: number;
  totalIncomingPractice: number;
  totalIncomingWriting: number;
}

export class SyncServiceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'SyncServiceError';
    this.code = code;
  }
}

export async function buildCleanSyncPayload(): Promise<SyncBackupPayload> {
  const [vocabCards, practiceRecords, writingLessons] = await Promise.all([
    getAllVocabCards(),
    getAllPracticeRecords(),
    getAllWritingLessons(),
  ]);

  return {
    version: 1,
    exportedAt: Date.now(),
    vocabCards,
    practiceRecords,
    writingLessons,
  };
}

export function validateBackupPayload(raw: unknown): {
  vocabCards: VocabCard[];
  practiceRecords: SentencePracticeRecord[];
  writingLessons: WritingLesson[];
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

  return { vocabCards, practiceRecords, writingLessons };
}

export async function executeMergeSummary(
  vocabCards: VocabCard[],
  practiceRecords: SentencePracticeRecord[],
  writingLessons: WritingLesson[],
): Promise<SyncMergeSummary> {
  try {
    const [vocabMerge, practiceMerge, writingMerge] = await Promise.all([
      mergeVocabCardsFromSync(vocabCards),
      mergePracticeRecordsFromSync(practiceRecords),
      bulkUpsertWritingLessons(writingLessons),
    ]);

    return {
      vocabAdded: vocabMerge.added,
      vocabUpdated: vocabMerge.updated,
      practiceAdded: practiceMerge.added,
      practiceUpdated: practiceMerge.updated,
      writingAdded: writingMerge.added,
      writingUpdated: writingMerge.updated,
      totalIncomingVocab: vocabCards.length,
      totalIncomingPractice: practiceRecords.length,
      totalIncomingWriting: writingLessons.length,
    };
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
  );
}