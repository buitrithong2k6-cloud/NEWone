import { LessonData, StoredLocalLessonRecord } from '../types/lesson';
import {
  createIdbConnection,
  idbDelete,
  idbGetAll,
  idbPut,
  isRecord,
} from './idbUtils';

const DB_NAME = 'english_studio_local_lessons_db';
const DB_VERSION = 1;
const STORE_NAME = 'local_lessons';
const LOCAL_ID_PREFIX = 'local::';

const getLocalLessonsDb = createIdbConnection(
  DB_NAME,
  DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: 'id' });
    }
  },
  'Trình duyệt không hỗ trợ hoặc đang chặn IndexedDB để lưu bài học từ máy.',
);

function isStoredLocalLessonRecord(value: unknown): value is StoredLocalLessonRecord {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (!isRecord(value.lessonData)) return false;
  if (!(value.mediaBlob instanceof Blob)) return false;
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) return false;
  return true;
}

function buildCanonicalLocalId(rawId: string): string {
  const trimmed = rawId.trim();
  return trimmed.startsWith(LOCAL_ID_PREFIX) ? trimmed : `${LOCAL_ID_PREFIX}${trimmed}`;
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

async function readValidRecords(): Promise<StoredLocalLessonRecord[]> {
  const rawList = await idbGetAll<unknown>(getLocalLessonsDb, STORE_NAME);
  return rawList
    .filter(isStoredLocalLessonRecord)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export const localLessonStorage = {
  async getAllLocalLessons(): Promise<StoredLocalLessonRecord[]> {
    try {
      return await readValidRecords();
    } catch {
      return [];
    }
  },

  async saveLocalLesson(
    lessonData: LessonData,
    mediaBlob: Blob,
  ): Promise<StoredLocalLessonRecord> {
    const existing = await readValidRecords();
    const canonicalId = buildCanonicalLocalId(lessonData.id);
    const normalizedTitle = normalizeTitle(lessonData.title);

    // Overwrite existing record if same ID or same title (avoid duplicates)
    const duplicate = existing.find(
      (rec) =>
        rec.id === canonicalId ||
        normalizeTitle(rec.lessonData.title) === normalizedTitle,
    );

    const recordId = duplicate ? duplicate.id : canonicalId;
    const record: StoredLocalLessonRecord = {
      id: recordId,
      lessonData,
      mediaBlob,
      updatedAt: Date.now(),
    };

    await idbPut(
      getLocalLessonsDb,
      STORE_NAME,
      record,
      'Không thể lưu bài học vào IndexedDB.',
    );

    return record;
  },

  async deleteLocalLesson(id: string): Promise<void> {
    await idbDelete(
      getLocalLessonsDb,
      STORE_NAME,
      id,
      'Không thể xóa bài học khỏi IndexedDB.',
    );
  },
};
