import { DictionaryAudioUrls, WordLookupResult } from '../types/dictionary';
import { createIdbConnection, idbGet, idbPut, isRecord } from './idbUtils';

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

const getCacheDb = createIdbConnection(
  DB_NAME,
  DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
    }
  },
  'Không thể mở bộ nhớ đệm từ điển IndexedDB.',
);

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

function isCachedRecord(value: unknown): value is CachedRecord {
  if (!isRecord(value)) return false;
  if (typeof value.cacheKey !== 'string' || !isRecord(value.result)) return false;
  return (
    typeof value.result.word === 'string' &&
    typeof value.result.contextualMeaning === 'string' &&
    typeof value.result.isMedicalTerm === 'boolean'
  );
}

async function readFromIndexedDb(cacheKey: string): Promise<WordLookupResult | null> {
  try {
    const record = await idbGet<unknown>(getCacheDb, STORE_NAME, cacheKey);
    return isCachedRecord(record) ? record.result : null;
  } catch {
    return null;
  }
}

async function writeToIndexedDb(cacheKey: string, result: WordLookupResult): Promise<void> {
  try {
    const record: CachedRecord = {
      cacheKey,
      result,
      updatedAt: Date.now(),
    };
    await idbPut(getCacheDb, STORE_NAME, record);
  } catch {
    // Ignore IndexedDB quota / private mode failures gracefully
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
