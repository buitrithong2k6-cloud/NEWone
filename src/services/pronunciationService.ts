import { createIdbConnection, idbGet, idbPut } from './idbUtils';
import { mapPronunciationErrorCode } from './pronunciationEvalService';
import { resolveClientGeminiApiKey } from './storageService';
import {
  PronunciationEvalError,
  type AskSpeakingCoachRequest,
} from '../types/pronunciation';

const AUDIO_DB_NAME = 'english_studio_audio_cache_db';
const AUDIO_DB_VERSION = 1;
const AUDIO_STORE_NAME = 'audio_blobs';
const FETCH_TIMEOUT_MS = 12_000;

const getAudioCacheDb = createIdbConnection(
  AUDIO_DB_NAME,
  AUDIO_DB_VERSION,
  (db) => {
    if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
      db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'cacheKey' });
    }
  },
  'Failed to open audio cache DB',
);

export type AudioPlaybackPhase = 'idle' | 'loading' | 'playing';
export type SentencePlaybackRate = 0.8 | 1.0;
export type TtsSpeechRate = 1 | 0.75 | 0.6;
export const TTS_RATE_OPTIONS: readonly TtsSpeechRate[] = [1, 0.75, 0.6];

const TTS_RATE_STORAGE_KEY = 'es_tts_rate';

function isValidTtsRate(value: unknown): value is TtsSpeechRate {
  return typeof value === 'number' && (TTS_RATE_OPTIONS as readonly number[]).includes(value);
}

export function getStoredTtsRate(): TtsSpeechRate {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(TTS_RATE_STORAGE_KEY);
    if (!raw) return 1;
    const parsed = Number(raw);
    return isValidTtsRate(parsed) ? parsed : 1;
  } catch {
    return 1;
  }
}

export function setStoredTtsRate(rate: TtsSpeechRate): void {
  const validRate: TtsSpeechRate = isValidTtsRate(rate) ? rate : 1;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TTS_RATE_STORAGE_KEY, String(validRate));
  } catch {
    // Gracefully ignore Safari Private Mode / QuotaExceededError
  }
  try {
    window.dispatchEvent(
      new CustomEvent<TtsSpeechRate>('es:tts-rate-changed', { detail: validRate }),
    );
  } catch {
    // Ignore environments without CustomEvent support
  }
}

export function cycleTtsRate(current: TtsSpeechRate): TtsSpeechRate {
  const idx = TTS_RATE_OPTIONS.indexOf(current);
  if (idx === -1) return TTS_RATE_OPTIONS[0];
  return TTS_RATE_OPTIONS[(idx + 1) % TTS_RATE_OPTIONS.length];
}

export interface AudioPlaybackState {
  key: string | null;
  phase: AudioPlaybackPhase;
}

interface CachedAudioBlobRecord {
  cacheKey: string;
  blob: Blob;
  updatedAt: number;
}

type PlaybackListener = (state: AudioPlaybackState) => void;

let activeAudioElement: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeFetchController: AbortController | null = null;
let playbackSeq = 0;

let currentPlaybackState: AudioPlaybackState = { key: null, phase: 'idle' };
const listeners = new Set<PlaybackListener>();

function emitPlaybackState(next: AudioPlaybackState): void {
  currentPlaybackState = next;
  for (const listener of listeners) {
    listener(next);
  }
}

export function getAudioPlaybackState(): AudioPlaybackState {
  return currentPlaybackState;
}

export function subscribeAudioPlayback(listener: PlaybackListener): () => void {
  listeners.add(listener);
  listener(currentPlaybackState);
  return () => {
    listeners.delete(listener);
  };
}

function normalizeAudioTerm(term: string): string {
  return term
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/\s+/g, ' ');
}

function hashSentenceText(sentence: string): string {
  const normalized = sentence.trim().toLowerCase().replace(/\s+/g, ' ');
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(36)}_${normalized.length}`;
}

async function getCachedAudioBlob(cacheKey: string): Promise<Blob | null> {
  try {
    const record = await idbGet<CachedAudioBlobRecord>(getAudioCacheDb, AUDIO_STORE_NAME, cacheKey);
    if (record && record.blob instanceof Blob && record.blob.size > 0) {
      return record.blob;
    }
    return null;
  } catch {
    return null;
  }
}

async function putCachedAudioBlob(cacheKey: string, blob: Blob): Promise<void> {
  try {
    const record: CachedAudioBlobRecord = {
      cacheKey,
      blob,
      updatedAt: Date.now(),
    };
    await idbPut(getAudioCacheDb, AUDIO_STORE_NAME, record);
  } catch {
    // Gracefully ignore storage quota / Safari private mode limits
  }
}

function cleanupActiveAudioResources(): void {
  if (activeFetchController) {
    activeFetchController.abort();
    activeFetchController = null;
  }
  if (activeAudioElement) {
    activeAudioElement.onended = null;
    activeAudioElement.onerror = null;
    activeAudioElement.onloadedmetadata = null;
    activeAudioElement.pause();
    activeAudioElement.removeAttribute('src');
    activeAudioElement.load();
    activeAudioElement = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function stopWordPronunciation(): void {
  playbackSeq += 1;
  cleanupActiveAudioResources();
  if (currentPlaybackState.phase !== 'idle' || currentPlaybackState.key !== null) {
    emitPlaybackState({ key: null, phase: 'idle' });
  }
}

function selectBestUsVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const usVoices = voices.filter((v) => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    return lang === 'en-us' || lang.startsWith('en-us-');
  });
  if (usVoices.length === 0) return null;

  const preferredKeywords = ['samantha', 'ava', 'allison', 'google us english', 'siri', 'natural', 'enhanced', 'premium'];
  for (const keyword of preferredKeywords) {
    const match = usVoices.find((v) => v.name.toLowerCase().includes(keyword));
    if (match) return match;
  }

  return usVoices.find((v) => v.default) ?? usVoices[0] ?? null;
}

function speakWithUsFallback(
  text: string,
  rate: number,
  seq: number,
): Promise<void> {
  return new Promise((resolve) => {
    if (seq !== playbackSeq || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = 'en-US';
    utterance.rate = rate;

    const bestVoice = selectBestUsVoice();
    if (bestVoice) {
      utterance.voice = bestVoice;
    }

    utterance.onstart = () => {
      if (seq !== playbackSeq) {
        window.speechSynthesis.cancel();
      }
    };
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

async function playAudioBlob(
  blob: Blob,
  rate: number,
  seq: number,
): Promise<void> {
  if (seq !== playbackSeq) return;

  const objectUrl = URL.createObjectURL(blob);
  const audio = new Audio();
  audio.preload = 'auto';
  audio.src = objectUrl;
  audio.playbackRate = rate;

  // Preserve natural vocal pitch when slowing down to 0.8x (Chrome + Safari iPadOS)
  const pitchAware = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in pitchAware) {
    pitchAware.preservesPitch = true;
  }
  if ('webkitPreservesPitch' in pitchAware) {
    pitchAware.webkitPreservesPitch = true;
  }

  activeAudioElement = audio;
  activeObjectUrl = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('Audio element playback failed'));

      // Re-apply playbackRate once metadata loads for iOS Safari reliability
      audio.onloadedmetadata = () => {
        audio.playbackRate = rate;
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(reject);
      }
    });
  } finally {
    audio.onended = null;
    audio.onerror = null;
    audio.onloadedmetadata = null;
    if (activeAudioElement === audio) {
      activeAudioElement = null;
    }
    if (activeObjectUrl === objectUrl) {
      URL.revokeObjectURL(objectUrl);
      activeObjectUrl = null;
    } else {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

async function fetchAudioBlobFromEndpoint(
  url: string,
  init: RequestInit,
  seq: number,
): Promise<Blob | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = new AbortController();
  activeFetchController = controller;
  const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('audio')) return null;

    const blob = await response.blob();
    if (seq !== playbackSeq || blob.size < 256) return null;
    return blob;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    if (activeFetchController === controller) {
      activeFetchController = null;
    }
  }
}

/**
 * Plays US English pronunciation for a single word or phrase.
 * Lookup order: IndexedDB Blob cache (0ms, offline) -> /api/audio/us-word (Cambridge US -> FreeDict US -> Edge Neural TTS US) -> Web Speech en-US fallback.
 */
export async function playUsWord(
  term: string,
  playbackKey?: string,
  rate?: TtsSpeechRate,
): Promise<void> {
  const cleanTerm = term.trim();
  const normalized = normalizeAudioTerm(cleanTerm);
  if (!normalized) return;

  const resolvedRate: TtsSpeechRate =
    rate !== undefined && isValidTtsRate(rate) ? rate : getStoredTtsRate();
  const key = playbackKey ?? `word:${normalized}:${cleanTerm}`;

  // Lock against duplicate clicks while the exact same audio is already fetching
  if (currentPlaybackState.key === key && currentPlaybackState.phase === 'loading') {
    return;
  }

  cleanupActiveAudioResources();
  const seq = ++playbackSeq;
  const cacheKey = `word:${normalized}`;

  try {
    let blob = await getCachedAudioBlob(cacheKey);
    if (seq !== playbackSeq) return;

    if (!blob) {
      emitPlaybackState({ key, phase: 'loading' });
      blob = await fetchAudioBlobFromEndpoint(
        `/api/audio/us-word?term=${encodeURIComponent(cleanTerm)}`,
        { method: 'GET' },
        seq,
      );
      if (seq !== playbackSeq) return;
      if (blob) {
        void putCachedAudioBlob(cacheKey, blob);
      }
    }

    emitPlaybackState({ key, phase: 'playing' });

    if (blob) {
      try {
        await playAudioBlob(blob, resolvedRate, seq);
        return;
      } catch {
        // Fall through to en-US Web Speech fallback if codec/autoplay fails
      }
    }

    await speakWithUsFallback(cleanTerm, resolvedRate, seq);
  } finally {
    if (seq === playbackSeq) {
      emitPlaybackState({ key: null, phase: 'idle' });
    }
  }
}

/**
 * Plays natural US Shadowing audio for an English example sentence at the specified or stored speech rate.
 * Lookup order: IndexedDB Blob cache (0ms, offline, shared across speeds) -> POST /api/audio/tts (Edge Neural TTS US) -> Web Speech en-US fallback.
 */
export async function playUsSentence(
  text: string,
  rate?: TtsSpeechRate | SentencePlaybackRate,
  playbackKey?: string,
): Promise<void> {
  const cleanText = text.trim().replace(/^[“"']|[”"']$/g, '');
  if (!cleanText) return;

  const resolvedRate = rate ?? getStoredTtsRate();
  const hash = hashSentenceText(cleanText);
  const key = playbackKey ?? `sentence:${hash}`;

  // Lock against duplicate clicks while the exact same sentence audio is loading
  if (currentPlaybackState.key === key && currentPlaybackState.phase === 'loading') {
    return;
  }

  cleanupActiveAudioResources();
  const seq = ++playbackSeq;
  const cacheKey = `sentence:${hash}`;

  try {
    let blob = await getCachedAudioBlob(cacheKey);
    if (seq !== playbackSeq) return;

    if (!blob) {
      emitPlaybackState({ key, phase: 'loading' });
      blob = await fetchAudioBlobFromEndpoint(
        '/api/audio/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText }),
        },
        seq,
      );
      if (seq !== playbackSeq) return;
      if (blob) {
        void putCachedAudioBlob(cacheKey, blob);
      }
    }

    emitPlaybackState({ key, phase: 'playing' });

    if (blob) {
      try {
        await playAudioBlob(blob, resolvedRate, seq);
        return;
      } catch {
        // Fall through to en-US Web Speech fallback if playback fails
      }
    }

    await speakWithUsFallback(cleanText, resolvedRate, seq);
  } finally {
    if (seq === playbackSeq) {
      emitPlaybackState({ key: null, phase: 'idle' });
    }
  }
}

/**
 * Sends a conversation message to the AI Pronunciation Coach.
 */
export async function requestAskSpeakingCoach(
  payload: AskSpeakingCoachRequest,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) {
    throw new PronunciationEvalError('ABORTED', 'Đã hủy yêu cầu AI Coach.');
  }

  const storedApiKey = resolveClientGeminiApiKey();
  if (!storedApiKey || !storedApiKey.trim()) {
    throw new PronunciationEvalError(
      'MISSING_KEY',
      'Vui lòng cấu hình Gemini API Key trước khi hỏi AI Coach.',
    );
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 25_000);

  try {
    const response = await fetch('/api/pronunciation/coach', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...payload,
        apiKey: storedApiKey,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errPayload: { code?: unknown; error?: unknown } = {};
      try {
        errPayload = (await response.json()) as { code?: unknown; error?: unknown };
      } catch {
        errPayload = {};
      }
      const code = mapPronunciationErrorCode(errPayload.code, response.status);
      const message =
        typeof errPayload.error === 'string' && errPayload.error.trim()
          ? errPayload.error.trim()
          : `[HTTP ${response.status}] Không thể nhận phản hồi từ AI Coach lúc này. Vui lòng thử lại.`;
      throw new PronunciationEvalError(code, message);
    }

    const data = (await response.json()) as { answer?: string };
    const answer = typeof data?.answer === 'string' ? data.answer.trim() : '';
    if (!answer) {
      throw new PronunciationEvalError('NETWORK_ERROR', 'AI Coach trả về phản hồi trống.');
    }
    return answer;
  } catch (err) {
    if (err instanceof PronunciationEvalError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new PronunciationEvalError(
          'TIMEOUT',
          'AI Coach phản hồi quá lâu (hết 25 giây). Vui lòng thử lại.',
        );
      }
      throw new PronunciationEvalError('ABORTED', 'Đã hủy yêu cầu AI Coach.');
    }
    throw new PronunciationEvalError(
      'NETWORK_ERROR',
      'Lỗi kết nối mạng khi giao tiếp với AI Coach. Vui lòng thử lại.',
    );
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

