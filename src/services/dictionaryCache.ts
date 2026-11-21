import { DictionaryAudioUrls, WordLookupResult } from '../types/dictionary';

const DB_NAME = 'english_studio_dictionary_cache_db';
const DB_VERSION = 1;
const STORE_NAME = 'word_lookups';

interface CachedRecord {
  cacheKey: string;
  result: WordLookupResult;
  updatedAt: number;
}

// Tier 1: In-memory RAM Map (0ms lookup)
const ramCache = new Map<string, WordLookupResult>();

export function normalizeLookupWord(word: string): string {
  return word
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9'-]+|[^a-z0-9'-]+$/g, '');
}

/**
 * Deterministic lightweight FNV-1a 32-bit hash for context sentence keys.
 */
function hashContextSentence(sentence: string): string {
  const normalized = sentence.trim().toLowerCase().replace(/\s+/g, ' ');
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function buildDictionaryCacheKey(word: string, contextSentence: string): string {
  const normalizedWord = normalizeLookupWord(word);
  const contextHash = hashContextSentence(contextSentence);
  return `${normalizedWord}::${contextHash}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCachedRecord(value: unknown): value is CachedRecord {
  if (!isRecord(value)) return false;
  if (typeof value.cacheKey !== 'string' || !isRecord(value.result)) return false;
  return (
    typeof value.result.word === 'string' &&
    typeof value.result.contextualMeaning === 'string' &&
    typeof value.result.isMedicalTerm === 'boolean'
  );
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open dictionary cache DB'));
  });
}

async function readFromIndexedDb(cacheKey: string): Promise<WordLookupResult | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openCacheDb();
    const record = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(cacheKey);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (isCachedRecord(record)) {
      return record.result;
    }
    return null;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

async function writeToIndexedDb(cacheKey: string, result: WordLookupResult): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openCacheDb();
    const record: CachedRecord = {
      cacheKey,
      result,
      updatedAt: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IndexedDB quota / private mode failures gracefully
  } finally {
    db?.close();
  }
}

export const dictionaryCache = {
  /**
   * Synchronous Tier 1 RAM check (0ms).
   */
  getFromRam(word: string, contextSentence: string): WordLookupResult | null {
    const key = buildDictionaryCacheKey(word, contextSentence);
    return ramCache.get(key) ?? null;
  },

  /**
   * 2-Tier lookup: Tier 1 RAM Map (0ms) -> Tier 2 IndexedDB (offline persistent).
   */
  async get(word: string, contextSentence: string): Promise<WordLookupResult | null> {
    const key = buildDictionaryCacheKey(word, contextSentence);
    const inRam = ramCache.get(key);
    if (inRam) {
      return inRam;
    }

    const inDb = await readFromIndexedDb(key);
    if (inDb) {
      ramCache.set(key, inDb);
      return inDb;
    }

    return null;
  },

  async set(word: string, contextSentence: string, result: WordLookupResult): Promise<void> {
    const key = buildDictionaryCacheKey(word, contextSentence);
    const stamped: WordLookupResult = {
      ...result,
      cachedAt: Date.now(),
    };
    ramCache.set(key, stamped);
    await writeToIndexedDb(key, stamped);
  },

  async updateAudioUrls(
    word: string,
    contextSentence: string,
    audioUrls: DictionaryAudioUrls,
  ): Promise<void> {
    const existing = await this.get(word, contextSentence);
    if (!existing) return;
    await this.set(word, contextSentence, {
      ...existing,
      audioUrls: {
        ...existing.audioUrls,
        ...audioUrls,
      },
    });
  },
};
