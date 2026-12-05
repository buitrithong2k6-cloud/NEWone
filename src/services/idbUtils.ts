export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createIdbConnection(
  dbName: string,
  version: number,
  onUpgrade: (db: IDBDatabase) => void,
  unavailableErrorMessage = 'IndexedDB không khả dụng trên trình duyệt này.',
): () => Promise<IDBDatabase> {
  let dbPromise: Promise<IDBDatabase> | null = null;

  return () => {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        dbPromise = null;
        reject(new Error(unavailableErrorMessage));
        return;
      }

      let request: IDBOpenDBRequest;
      try {
        request = window.indexedDB.open(dbName, version);
      } catch (err) {
        dbPromise = null;
        reject(err instanceof Error ? err : new Error(unavailableErrorMessage));
        return;
      }

      request.onupgradeneeded = () => {
        onUpgrade(request.result);
      };

      request.onblocked = () => {
        dbPromise = null;
        reject(new Error(unavailableErrorMessage));
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error(unavailableErrorMessage));
      };
    });

    return dbPromise;
  };
}

export async function idbGet<T>(
  getDb: () => Promise<IDBDatabase>,
  storeName: string,
  key: IDBValidKey,
): Promise<T | undefined> {
  const db = await getDb();
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error ?? new Error('Không thể đọc dữ liệu từ IndexedDB.'));
    tx.onerror = () => reject(tx.error ?? new Error('Không thể đọc dữ liệu từ IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function idbGetAll<T>(
  getDb: () => Promise<IDBDatabase>,
  storeName: string,
): Promise<T[]> {
  const db = await getDb();
  return new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
    req.onerror = () => reject(req.error ?? new Error('Không thể đọc danh sách từ IndexedDB.'));
    tx.onerror = () => reject(tx.error ?? new Error('Không thể đọc danh sách từ IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function idbPut<T>(
  getDb: () => Promise<IDBDatabase>,
  storeName: string,
  value: T,
  errorMessage = 'Không thể lưu dữ liệu vào IndexedDB.',
): Promise<void> {
  const db = await getDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(errorMessage));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function idbPutBatch<T>(
  getDb: () => Promise<IDBDatabase>,
  storeName: string,
  values: T[],
  errorMessage = 'Không thể cập nhật dữ liệu vào IndexedDB.',
): Promise<void> {
  if (values.length === 0) return;
  const db = await getDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of values) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(errorMessage));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function idbDelete(
  getDb: () => Promise<IDBDatabase>,
  storeName: string,
  key: IDBValidKey,
  errorMessage = 'Không thể xóa dữ liệu khỏi IndexedDB.',
): Promise<void> {
  const db = await getDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(errorMessage));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}
