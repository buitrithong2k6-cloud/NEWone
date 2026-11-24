import type { SentencePracticeRecord } from '../types/pronunciation';
import type { VocabCard } from '../types/vocab';
import type { WritingLesson } from '../types/writing';
import {
  getAllPracticeRecords,
  mergePracticeRecordsFromSync,
} from './pronunciationEvalService';
import { getAllVocabCards, mergeVocabCardsFromSync } from './vocabStorage';
import { bulkUpsertWritingLessons, getAllWritingLessons } from './writingStorage';

const SYNC_PIN_STORAGE_KEY = 'english_studio_sync_pin_v1';
const SYNC_REQUEST_TIMEOUT_MS = 15_000;
const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB client guard
const PIN_PATTERN = /^[A-Z0-9-]{6,24}$/;

// Unambiguous uppercase alphanumeric characters (excludes O, 0, I, 1)
const FRIENDLY_PIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface SyncBackupPayload {
  version: 1;
  exportedAt: number;
  vocabCards: VocabCard[];
  practiceRecords: SentencePracticeRecord[];
  writingLessons?: WritingLesson[];
}

export interface SyncPushSummary {
  pin: string;
  updatedAt: number;
  vocabCount: number;
  practiceCount: number;
  writingCount: number;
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

export function normalizeClientPin(rawPin: string): string {
  return rawPin.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidSyncPin(pin: string): boolean {
  return PIN_PATTERN.test(normalizeClientPin(pin));
}

export function getSavedSyncPin(): string {
  try {
    return window.localStorage.getItem(SYNC_PIN_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveSyncPin(pin: string): void {
  try {
    const normalized = normalizeClientPin(pin);
    if (!normalized) {
      window.localStorage.removeItem(SYNC_PIN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SYNC_PIN_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage restrictions gracefully
  }
}

export function generateFriendlySyncPin(): string {
  const bytes = new Uint8Array(5);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += FRIENDLY_PIN_ALPHABET[bytes[i] % FRIENDLY_PIN_ALPHABET.length];
  }
  return `ES-${suffix}`;
}

async function buildCleanSyncPayload(): Promise<SyncBackupPayload> {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateBackupPayload(raw: unknown): {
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
      isRecord(item.lastResult),
  );

  const writingLessons = Array.isArray(raw.writingLessons)
    ? raw.writingLessons.filter(
        (item): item is WritingLesson =>
          isRecord(item) &&
          typeof item.id === 'string' &&
          item.id.trim().length > 0 &&
          typeof item.title === 'string' &&
          Array.isArray(item.segments) &&
          item.segments.length === 3,
      )
    : [];

  return { vocabCards, practiceRecords, writingLessons };
}

async function mergeWritingLessonsFromSync(
  incoming: WritingLesson[],
): Promise<{ added: number; updated: number }> {
  if (incoming.length === 0) return { added: 0, updated: 0 };
  const existing = await getAllWritingLessons();
  const existingMap = new Map(existing.map((item) => [item.id, item]));

  let added = 0;
  let updated = 0;
  const toUpsert: WritingLesson[] = [];

  for (const item of incoming) {
    const found = existingMap.get(item.id);
    if (!found) {
      added += 1;
      toUpsert.push(item);
    } else if ((item.updatedAt ?? 0) > (found.updatedAt ?? 0)) {
      updated += 1;
      toUpsert.push(item);
    }
  }

  if (toUpsert.length > 0) {
    await bulkUpsertWritingLessons(toUpsert);
  }

  return { added, updated };
}

async function fetchJsonWithTimeout(
  url: string,
  body: Record<string, unknown>,
): Promise<{ status: number; ok: boolean; data: unknown }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), SYNC_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    return { status: response.status, ok: response.ok, data };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SyncServiceError(
        'TIMEOUT',
        'Kết nối đồng bộ quá thời gian chờ (15 giây). Vui lòng thử lại.',
      );
    }
    throw new SyncServiceError(
      'NETWORK_ERROR',
      'Không thể kết nối máy chủ đồng bộ. Hãy kiểm tra kết nối mạng.',
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function pushSyncByPin(rawPin: string): Promise<SyncPushSummary> {
  const pin = normalizeClientPin(rawPin);
  if (!isValidSyncPin(pin)) {
    throw new SyncServiceError(
      'INVALID_PIN',
      'Mã PIN phải dài 6–24 ký tự, chỉ gồm chữ in hoa, số và dấu gạch ngang (-).',
    );
  }

  const payload = await buildCleanSyncPayload();
  const response = await fetchJsonWithTimeout('/api/sync/push', {
    pin,
    payload,
  });

  if (!response.ok) {
    const errMsg =
      isRecord(response.data) && typeof response.data.error === 'string' && response.data.error.trim()
        ? response.data.error.trim()
        : `[HTTP ${response.status}] Không thể đẩy dữ liệu đồng bộ lên máy chủ.`;
    const errCode =
      isRecord(response.data) && typeof response.data.code === 'string'
        ? response.data.code
        : 'SYNC_PUSH_FAILED';
    throw new SyncServiceError(errCode, errMsg);
  }

  saveSyncPin(pin);

  const updatedAt =
    isRecord(response.data) && typeof response.data.updatedAt === 'number'
      ? response.data.updatedAt
      : Date.now();

  return {
    pin,
    updatedAt,
    vocabCount: payload.vocabCards.length,
    practiceCount: payload.practiceRecords.length,
    writingCount: payload.writingLessons?.length ?? 0,
  };
}

export async function pullAndMergeByPin(rawPin: string): Promise<SyncMergeSummary> {
  const pin = normalizeClientPin(rawPin);
  if (!isValidSyncPin(pin)) {
    throw new SyncServiceError(
      'INVALID_PIN',
      'Mã PIN phải dài 6–24 ký tự, chỉ gồm chữ in hoa, số và dấu gạch ngang (-).',
    );
  }

  const response = await fetchJsonWithTimeout('/api/sync/pull', { pin });

  if (!response.ok) {
    const errMsg =
      isRecord(response.data) && typeof response.data.error === 'string' && response.data.error.trim()
        ? response.data.error.trim()
        : `[HTTP ${response.status}] Không thể kéo dữ liệu cho Mã PIN này.`;
    const errCode =
      isRecord(response.data) && typeof response.data.code === 'string'
        ? response.data.code
        : 'SYNC_PULL_FAILED';
    throw new SyncServiceError(errCode, errMsg);
  }

  const rawPayload = isRecord(response.data) ? response.data.payload : null;
  const validated = validateBackupPayload(rawPayload);

  saveSyncPin(pin);

  const [vocabMerge, practiceMerge, writingMerge] = await Promise.all([
    mergeVocabCardsFromSync(validated.vocabCards),
    mergePracticeRecordsFromSync(validated.practiceRecords),
    mergeWritingLessonsFromSync(validated.writingLessons),
  ]);

  return {
    vocabAdded: vocabMerge.added,
    vocabUpdated: vocabMerge.updated,
    practiceAdded: practiceMerge.added,
    practiceUpdated: practiceMerge.updated,
    writingAdded: writingMerge.added,
    writingUpdated: writingMerge.updated,
    totalIncomingVocab: validated.vocabCards.length,
    totalIncomingPractice: validated.practiceRecords.length,
    totalIncomingWriting: validated.writingLessons.length,
  };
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

  const [vocabMerge, practiceMerge, writingMerge] = await Promise.all([
    mergeVocabCardsFromSync(validated.vocabCards),
    mergePracticeRecordsFromSync(validated.practiceRecords),
    mergeWritingLessonsFromSync(validated.writingLessons),
  ]);

  return {
    vocabAdded: vocabMerge.added,
    vocabUpdated: vocabMerge.updated,
    practiceAdded: practiceMerge.added,
    practiceUpdated: practiceMerge.updated,
    writingAdded: writingMerge.added,
    writingUpdated: writingMerge.updated,
    totalIncomingVocab: validated.vocabCards.length,
    totalIncomingPractice: validated.practiceRecords.length,
    totalIncomingWriting: validated.writingLessons.length,
  };
}