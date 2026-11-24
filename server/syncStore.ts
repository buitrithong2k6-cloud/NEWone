const MAX_PAYLOAD_BYTES = 1_572_864; // 1.5 MB
const MAX_PIN_SLOTS = 200;
const SLOT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RATE_LIMIT_MAX_REQUESTS = 20;
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute

const PIN_PATTERN = /^[A-Z0-9-]{6,24}$/;
const SENSITIVE_KEY_PATTERN =
  /^(api[-_]?key|gemini[-_]?api[-_]?key|english_studio_gemini_key|secret|token|password|authorization|credential)$/i;

export interface StoredSyncPayload {
  version: 1;
  updatedAt: number;
  vocabCards: unknown[];
  practiceRecords: unknown[];
  writingLessons?: unknown[];
}

export interface SyncPushResult {
  ok: true;
  pin: string;
  updatedAt: number;
  counts: {
    vocab: number;
    practice: number;
    writing: number;
  };
}

export interface SyncPullResult {
  ok: true;
  payload: StoredSyncPayload;
}

export class SyncStoreError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'SyncStoreError';
    this.status = status;
    this.code = code;
  }
}

// LRU map: most recently pushed/updated slot sits at the end
const syncSlots = new Map<string, StoredSyncPayload>();

// Sliding window rate-limit tracker per IP
const ipRequestTimestamps = new Map<string, number[]>();

export function normalizeSyncPin(rawPin: unknown): string | null {
  if (typeof rawPin !== 'string') return null;
  const normalized = rawPin.trim().toUpperCase().replace(/\s+/g, '');
  if (!PIN_PATTERN.test(normalized)) return null;
  return normalized;
}

export function checkSyncRateLimit(clientIp: string): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const key = clientIp.trim() || 'unknown';

  // Periodically prune stale IP entries to keep memory bounded
  if (ipRequestTimestamps.size > 500) {
    for (const [ipKey, list] of ipRequestTimestamps.entries()) {
      const fresh = list.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        ipRequestTimestamps.delete(ipKey);
      } else {
        ipRequestTimestamps.set(ipKey, fresh);
      }
    }
  }

  const existing = ipRequestTimestamps.get(key) ?? [];
  const recent = existing.filter((ts) => ts > windowStart);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000));
    ipRequestTimestamps.set(key, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  ipRequestTimestamps.set(key, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function purgeExpiredSlots(now: number): void {
  for (const [pin, record] of syncSlots.entries()) {
    if (now - record.updatedAt > SLOT_TTL_MS) {
      syncSlots.delete(pin);
    }
  }
}

function stripSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 8) return undefined;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveFields(item, depth + 1));
  }
  if (typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        continue;
      }
      const nextVal = stripSensitiveFields(v, depth + 1);
      if (nextVal !== undefined) {
        cleaned[k] = nextVal;
      }
    }
    return cleaned;
  }
  return undefined;
}

export function pushSyncSlot(rawPin: unknown, rawPayload: unknown): SyncPushResult {
  const pin = normalizeSyncPin(rawPin);
  if (!pin) {
    throw new SyncStoreError(
      400,
      'INVALID_PIN',
      'Mã PIN không hợp lệ. Chỉ dùng 6–24 ký tự gồm chữ in hoa, số hoặc dấu gạch ngang (-).',
    );
  }

  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    throw new SyncStoreError(
      400,
      'INVALID_PAYLOAD',
      'Gói dữ liệu đồng bộ không đúng định dạng.',
    );
  }

  const candidate = rawPayload as Record<string, unknown>;
  if (!Array.isArray(candidate.vocabCards) || !Array.isArray(candidate.practiceRecords)) {
    throw new SyncStoreError(
      400,
      'INVALID_PAYLOAD',
      'Gói đồng bộ thiếu danh sách vocabCards hoặc practiceRecords hợp lệ.',
    );
  }

  const sanitizedVocab = stripSensitiveFields(candidate.vocabCards, 0);
  const sanitizedPractice = stripSensitiveFields(candidate.practiceRecords, 0);

  const existingSlot = syncSlots.get(pin);
  let writingLessonsArr: unknown[] = existingSlot?.writingLessons ?? [];
  if (candidate.writingLessons !== undefined) {
    if (!Array.isArray(candidate.writingLessons)) {
      throw new SyncStoreError(
        400,
        'INVALID_PAYLOAD',
        'Danh sách bài viết đồng bộ không đúng định dạng.',
      );
    }
    if (candidate.writingLessons.length > 60) {
      throw new SyncStoreError(
        400,
        'PAYLOAD_TOO_LARGE',
        'Danh sách bài viết vượt quá tối đa 60 phần tử.',
      );
    }
    writingLessonsArr = candidate.writingLessons;
  }
  const sanitizedWriting = stripSensitiveFields(writingLessonsArr, 0);

  const now = Date.now();
  const record: StoredSyncPayload = {
    version: 1,
    updatedAt: now,
    vocabCards: Array.isArray(sanitizedVocab) ? sanitizedVocab : [],
    practiceRecords: Array.isArray(sanitizedPractice) ? sanitizedPractice : [],
    writingLessons: Array.isArray(sanitizedWriting) ? sanitizedWriting : [],
  };

  const payloadBytes = Buffer.byteLength(JSON.stringify(record), 'utf8');
  if (payloadBytes > MAX_PAYLOAD_BYTES) {
    throw new SyncStoreError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Gói dữ liệu vượt quá giới hạn 1.5 MB. Hãy dùng tính năng Xuất file sao lưu (.json).',
    );
  }

  purgeExpiredSlots(now);

  // Refresh LRU position if slot already exists
  if (syncSlots.has(pin)) {
    syncSlots.delete(pin);
  }
  syncSlots.set(pin, record);

  // Evict oldest LRU slot(s) if over capacity
  while (syncSlots.size > MAX_PIN_SLOTS) {
    const oldestKey = syncSlots.keys().next().value;
    if (oldestKey === undefined) break;
    syncSlots.delete(oldestKey);
  }

  return {
    ok: true,
    pin,
    updatedAt: now,
    counts: {
      vocab: record.vocabCards.length,
      practice: record.practiceRecords.length,
      writing: (record.writingLessons ?? []).length,
    },
  };
}

export function pullSyncSlot(rawPin: unknown): SyncPullResult {
  const pin = normalizeSyncPin(rawPin);
  if (!pin) {
    throw new SyncStoreError(
      400,
      'INVALID_PIN',
      'Mã PIN không hợp lệ. Chỉ dùng 6–24 ký tự gồm chữ in hoa, số hoặc dấu gạch ngang (-).',
    );
  }

  const now = Date.now();
  purgeExpiredSlots(now);

  const found = syncSlots.get(pin);
  if (!found) {
    throw new SyncStoreError(
      404,
      'PIN_NOT_FOUND',
      'Chưa tìm thấy dữ liệu cho Mã PIN này (hoặc gói đồng bộ đã hết hạn sau 7 ngày). Hãy kiểm tra lại mã hoặc Đẩy dữ liệu lên từ thiết bị kia trước.',
    );
  }

  // Refresh LRU recency on pull
  syncSlots.delete(pin);
  syncSlots.set(pin, found);

  return {
    ok: true,
    payload: found,
  };
}
