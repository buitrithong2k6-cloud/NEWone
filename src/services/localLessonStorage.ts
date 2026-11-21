import { LessonData, StoredLocalLessonRecord } from '../types/lesson';

const DB_NAME = 'english_studio_local_lessons_db';
const DB_VERSION = 1;
const STORE_NAME = 'local_lessons';
const LOCAL_ID_PREFIX = 'local::';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB để lưu bài học từ máy.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      reject(request.error ?? new Error('Không thể mở kho lưu trữ IndexedDB.'));
    };
  });
}

function readAllFromDb(db: IDBDatabase): Promise<StoredLocalLessonRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const rawList: unknown = request.result;
      if (!Array.isArray(rawList)) {
        resolve([]);
        return;
      }
      const valid = rawList.filter(isStoredLocalLessonRecord);
      valid.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(valid);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Không thể đọc danh sách bài học từ IndexedDB.'));
    };
  });
}

export const localLessonStorage = {
  async getAllLocalLessons(): Promise<StoredLocalLessonRecord[]> {
    let db: IDBDatabase | null = null;
    try {
      db = await openDatabase();
      return await readAllFromDb(db);
    } catch {
      return [];
    } finally {
      db?.close();
    }
  },

  async saveLocalLesson(
    lessonData: LessonData,
    mediaBlob: Blob,
  ): Promise<StoredLocalLessonRecord> {
    const db = await openDatabase();
    try {
      const existing = await readAllFromDb(db);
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

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(record);

        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('Không thể lưu bài học vào IndexedDB.'));
      });

      return record;
    } finally {
      db.close();
    }
  },

  async deleteLocalLesson(id: string): Promise<void> {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);

        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('Không thể xóa bài học khỏi IndexedDB.'));
      });
    } finally {
      db.close();
    }
  },
};
