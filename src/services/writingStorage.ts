import type {
  WritingCefrLevel,
  WritingHintItem,
  WritingLesson,
  WritingMistakeItem,
  WritingSegment,
  WritingSegmentIndex,
} from '../types/writing';
import {
  createIdbConnection,
  idbDelete,
  idbGetAll,
  idbPut,
  idbPutBatch,
  isRecord,
} from './idbUtils';

const WRITING_DB_NAME = 'english_studio_writing_db';
const WRITING_DB_VERSION = 1;
const WRITING_STORE_NAME = 'lessons';
const MAX_WRITING_LESSONS = 50;
const MAX_MISTAKES_PER_SEGMENT = 5;
const ACTIVE_WRITING_LESSON_KEY = 'english_studio_active_writing_lesson_id_v1';

const getWritingDb = createIdbConnection(
  WRITING_DB_NAME,
  WRITING_DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(WRITING_STORE_NAME)) {
      const store = db.createObjectStore(WRITING_STORE_NAME, { keyPath: 'id' });
      store.createIndex('updatedAt', 'updatedAt', { unique: false });
    }
  },
  'Không thể mở cơ sở dữ liệu luyện viết.',
);

function mistakeKey(item: WritingMistakeItem): string {
  return `${item.wrong.trim().toLowerCase()}::${item.fix.trim().toLowerCase()}`;
}

export function mergeSegmentMistakes(
  existing: WritingMistakeItem[],
  incoming: WritingMistakeItem[],
): WritingMistakeItem[] {
  const map = new Map<string, WritingMistakeItem>();
  for (const list of [existing, incoming]) {
    if (!Array.isArray(list)) continue;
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

function isValidWritingSegment(raw: unknown): raw is WritingSegment {
  return (
    isRecord(raw) &&
    typeof raw.vietnamese === 'string' &&
    (raw.userDraft === undefined || typeof raw.userDraft === 'string')
  );
}

export function isValidWritingLesson(raw: unknown): raw is WritingLesson {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.title === 'string' &&
    Array.isArray(raw.segments) &&
    raw.segments.length === 3 &&
    raw.segments.every(isValidWritingSegment)
  );
}

function sanitizeSegment(raw: WritingSegment, index: WritingSegmentIndex): WritingSegment {
  return {
    ...raw,
    index,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label : `Đoạn ${index + 1}`,
    vietnamese: raw.vietnamese,
    userDraft: typeof raw.userDraft === 'string' ? raw.userDraft : '',
    mistakeLog: mergeSegmentMistakes([], Array.isArray(raw.mistakeLog) ? raw.mistakeLog : []),
    tutorMessages: Array.isArray(raw.tutorMessages) ? raw.tutorMessages : undefined,
  };
}

function sanitizeWritingLesson(raw: WritingLesson): WritingLesson {
  const validLevels: readonly WritingCefrLevel[] = ['A2', 'B1', 'B2', 'C1'];
  const level: WritingCefrLevel = validLevels.includes(raw.level) ? raw.level : 'B1';
  const currentSegmentIndex: WritingSegmentIndex =
    raw.currentSegmentIndex === 1 || raw.currentSegmentIndex === 2 ? raw.currentSegmentIndex : 0;
  const status = raw.status === 'completed' ? 'completed' : 'in_progress';
  const hints: WritingHintItem[] = Array.isArray(raw.hints)
    ? raw.hints.filter(
        (h): h is WritingHintItem =>
          isRecord(h) && typeof h.vi === 'string' && typeof h.en === 'string',
      )
    : [];

  return {
    ...raw,
    topic: typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic : raw.title,
    level,
    status,
    currentSegmentIndex,
    hints,
    readAloudCount:
      typeof raw.readAloudCount === 'number' && Number.isFinite(raw.readAloudCount)
        ? Math.max(0, raw.readAloudCount)
        : 0,
    overallScore:
      typeof raw.overallScore === 'number' && Number.isFinite(raw.overallScore)
        ? raw.overallScore
        : null,
    createdAt:
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
        ? raw.createdAt
        : Date.now(),
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
        ? raw.updatedAt
        : Date.now(),
    segments: [
      sanitizeSegment(raw.segments[0], 0),
      sanitizeSegment(raw.segments[1], 1),
      sanitizeSegment(raw.segments[2], 2),
    ],
  };
}

async function pruneOldLessons(): Promise<void> {
  const all = await idbGetAll<WritingLesson>(getWritingDb, WRITING_STORE_NAME);
  if (all.length <= MAX_WRITING_LESSONS) return;
  const toDelete = [...all].sort((a, b) => b.updatedAt - a.updatedAt).slice(MAX_WRITING_LESSONS);
  const db = await getWritingDb();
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
    const list = await idbGetAll<unknown>(getWritingDb, WRITING_STORE_NAME);
    return list
      .filter(isValidWritingLesson)
      .map(sanitizeWritingLesson)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_WRITING_LESSONS);
  } catch {
    return [];
  }
}

export async function saveWritingLesson(lesson: WritingLesson): Promise<WritingLesson> {
  const sanitized = sanitizeWritingLesson({
    ...lesson,
    updatedAt: Number.isFinite(lesson.updatedAt) && lesson.updatedAt > 0 ? lesson.updatedAt : Date.now(),
  });
  try {
    await idbPut(getWritingDb, WRITING_STORE_NAME, sanitized);
    await pruneOldLessons();
  } catch {
    // Return in-memory copy gracefully if IndexedDB blocks writes
  }
  return sanitized;
}

export async function deleteWritingLesson(id: string): Promise<void> {
  if (!id.trim()) return;
  try {
    await idbDelete(getWritingDb, WRITING_STORE_NAME, id);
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
    const remote = sanitizeWritingLesson(raw);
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
    await idbPutBatch(
      getWritingDb,
      WRITING_STORE_NAME,
      toWrite,
      'Không thể gộp dữ liệu luyện viết.',
    );
    await pruneOldLessons();
  }
  return { added, updated };
}
