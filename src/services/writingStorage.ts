import type { WritingLesson, WritingMistakeItem, WritingSegment } from '../types/writing';

const WRITING_DB_NAME = 'english_studio_writing_db';
const WRITING_DB_VERSION = 1;
const WRITING_STORE_NAME = 'lessons';
const MAX_WRITING_LESSONS = 50;
const MAX_MISTAKES_PER_SEGMENT = 5;
const ACTIVE_WRITING_LESSON_KEY = 'english_studio_active_writing_lesson_id_v1';

let writingDbPromise: Promise<IDBDatabase> | null = null;

function openWritingDb(): Promise<IDBDatabase> {
  if (writingDbPromise) return writingDbPromise;
  writingDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
      return;
    }
    const req = window.indexedDB.open(WRITING_DB_NAME, WRITING_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WRITING_STORE_NAME)) {
        const store = db.createObjectStore(WRITING_STORE_NAME, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      writingDbPromise = null;
      reject(req.error ?? new Error('Không thể mở cơ sở dữ liệu luyện viết.'));
    };
  });
  return writingDbPromise;
}

function mistakeKey(item: WritingMistakeItem): string {
  return `${item.wrong.trim().toLowerCase()}::${item.fix.trim().toLowerCase()}`;
}

export function mergeSegmentMistakes(
  existing: WritingMistakeItem[],
  incoming: WritingMistakeItem[],
): WritingMistakeItem[] {
  const map = new Map<string, WritingMistakeItem>();
  for (const list of [existing, incoming]) {
    for (const item of list) {
      if (!item || typeof item.wrong !== 'string' || typeof item.fix !== 'string') continue;
      const key = mistakeKey(item);
      if (key !== '::') map.set(key, item);
    }
  }
  const merged = Array.from(map.values());
  return merged.length > MAX_MISTAKES_PER_SEGMENT
    ? merged.slice(merged.length - MAX_MISTAKES_PER_SEGMENT)
    : merged;
}

function isValidWritingLesson(raw: unknown): raw is WritingLesson {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Partial<WritingLesson>;
  return (
    typeof item.id === 'string' &&
    item.id.trim().length > 0 &&
    typeof item.topic === 'string' &&
    typeof item.title === 'string' &&
    Array.isArray(item.segments) &&
    item.segments.length === 3 &&
    Array.isArray(item.hints)
  );
}

function sanitizeSegments(
  segments: [WritingSegment, WritingSegment, WritingSegment],
): [WritingSegment, WritingSegment, WritingSegment] {
  return [
    { ...segments[0], mistakeLog: mergeSegmentMistakes([], segments[0].mistakeLog ?? []) },
    { ...segments[1], mistakeLog: mergeSegmentMistakes([], segments[1].mistakeLog ?? []) },
    { ...segments[2], mistakeLog: mergeSegmentMistakes([], segments[2].mistakeLog ?? []) },
  ];
}

async function pruneOldLessons(db: IDBDatabase): Promise<void> {
  const all = await new Promise<WritingLesson[]>((resolve, reject) => {
    const req = db.transaction(WRITING_STORE_NAME, 'readonly').objectStore(WRITING_STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as WritingLesson[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  if (all.length <= MAX_WRITING_LESSONS) return;
  const toDelete = [...all].sort((a, b) => b.updatedAt - a.updatedAt).slice(MAX_WRITING_LESSONS);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WRITING_STORE_NAME, 'readwrite');
    const store = tx.objectStore(WRITING_STORE_NAME);
    for (const old of toDelete) store.delete(old.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getActiveWritingLessonId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_WRITING_LESSON_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

export function saveActiveWritingLessonId(lessonId: string | null): void {
  try {
    const cleaned = lessonId?.trim() ?? '';
    if (!cleaned) window.localStorage.removeItem(ACTIVE_WRITING_LESSON_KEY);
    else window.localStorage.setItem(ACTIVE_WRITING_LESSON_KEY, cleaned);
  } catch {
    // Ignore Safari private browsing / quota errors
  }
}

export async function getAllWritingLessons(): Promise<WritingLesson[]> {
  try {
    const db = await openWritingDb();
    const list = await new Promise<WritingLesson[]>((resolve, reject) => {
      const req = db.transaction(WRITING_STORE_NAME, 'readonly').objectStore(WRITING_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as WritingLesson[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return list.filter(isValidWritingLesson).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_WRITING_LESSONS);
  } catch {
    return [];
  }
}

export async function saveWritingLesson(lesson: WritingLesson): Promise<WritingLesson> {
  const sanitized: WritingLesson = {
    ...lesson,
    segments: sanitizeSegments(lesson.segments),
    updatedAt: Number.isFinite(lesson.updatedAt) && lesson.updatedAt > 0 ? lesson.updatedAt : Date.now(),
  };
  try {
    const db = await openWritingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WRITING_STORE_NAME, 'readwrite');
      tx.objectStore(WRITING_STORE_NAME).put(sanitized);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await pruneOldLessons(db);
  } catch {
    // Return in-memory copy gracefully if IndexedDB blocks writes
  }
  return sanitized;
}

export async function deleteWritingLesson(id: string): Promise<void> {
  if (!id.trim()) return;
  try {
    const db = await openWritingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WRITING_STORE_NAME, 'readwrite');
      tx.objectStore(WRITING_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors
  }
  if (getActiveWritingLessonId() === id) saveActiveWritingLessonId(null);
}

export async function bulkUpsertWritingLessons(
  incoming: WritingLesson[],
): Promise<{ added: number; updated: number }> {
  if (!Array.isArray(incoming) || incoming.length === 0) return { added: 0, updated: 0 };

  const byId = new Map<string, WritingLesson>((await getAllWritingLessons()).map((l) => [l.id, l]));
  const toWrite: WritingLesson[] = [];
  let added = 0;
  let updated = 0;

  for (const raw of incoming) {
    if (!isValidWritingLesson(raw)) continue;
    const remote: WritingLesson = { ...raw, segments: sanitizeSegments(raw.segments) };
    const local = byId.get(remote.id);

    if (!local) {
      byId.set(remote.id, remote);
      toWrite.push(remote);
      added += 1;
      continue;
    }

    const remoteIsNewer = remote.updatedAt > local.updatedAt;
    const base = remoteIsNewer ? remote : local;
    const mergedSegments: [WritingSegment, WritingSegment, WritingSegment] = [0, 1, 2].map((i) => ({
      ...base.segments[i],
      mistakeLog: mergeSegmentMistakes(local.segments[i].mistakeLog, remote.segments[i].mistakeLog),
    })) as [WritingSegment, WritingSegment, WritingSegment];

    const readAloudCount = Math.max(local.readAloudCount || 0, remote.readAloudCount || 0);
    const status = local.status === 'completed' || remote.status === 'completed' ? 'completed' : base.status;
    const merged: WritingLesson = {
      ...base,
      status,
      readAloudCount,
      segments: mergedSegments,
      updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    };

    if (remoteIsNewer || readAloudCount !== local.readAloudCount || status !== local.status) {
      byId.set(remote.id, merged);
      toWrite.push(merged);
      updated += 1;
    }
  }

  if (toWrite.length > 0) {
    const db = await openWritingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WRITING_STORE_NAME, 'readwrite');
      const store = tx.objectStore(WRITING_STORE_NAME);
      for (const item of toWrite) store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể gộp dữ liệu luyện viết.'));
    });
    await pruneOldLessons(db);
  }
  return { added, updated };
}
