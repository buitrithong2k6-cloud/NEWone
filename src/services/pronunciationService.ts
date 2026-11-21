import { DictionaryAudioUrls } from '../types/dictionary';
import { normalizeLookupWord } from './dictionaryCache';

interface DictionaryApiPhonetic {
  audio?: unknown;
}

interface DictionaryApiEntry {
  phonetics?: unknown;
}

let activeAudioElement: HTMLAudioElement | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Fetches real human US/UK .mp3 audio URLs from Free Dictionary API.
 * Never throws; returns empty object when word is rare or offline.
 */
export async function fetchPronunciationAudioUrls(word: string): Promise<DictionaryAudioUrls> {
  const normalized = normalizeLookupWord(word);
  if (!normalized) return {};

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 3_500);

  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`,
      { signal: controller.signal },
    );
    if (!response.ok) return {};

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) return {};

    let usUrl: string | undefined;
    let ukUrl: string | undefined;
    let fallbackUrl: string | undefined;

    for (const rawEntry of payload) {
      if (!isRecord(rawEntry)) continue;
      const entry = rawEntry as DictionaryApiEntry;
      if (!Array.isArray(entry.phonetics)) continue;

      for (const rawPhonetic of entry.phonetics) {
        if (!isRecord(rawPhonetic)) continue;
        const phonetic = rawPhonetic as DictionaryApiPhonetic;
        if (typeof phonetic.audio !== 'string') continue;

        const audio = phonetic.audio.trim();
        if (!audio) continue;

        const fullUrl = audio.startsWith('//') ? `https:${audio}` : audio;
        const lower = fullUrl.toLowerCase();

        if (!usUrl && (lower.includes('-us.mp3') || lower.includes('_us.mp3') || lower.includes('/us/'))) {
          usUrl = fullUrl;
        } else if (
          !ukUrl &&
          (lower.includes('-uk.mp3') || lower.includes('_uk.mp3') || lower.includes('/uk/'))
        ) {
          ukUrl = fullUrl;
        } else if (!fallbackUrl) {
          fallbackUrl = fullUrl;
        }
      }
    }

    return {
      us: usUrl ?? fallbackUrl,
      uk: ukUrl,
    };
  } catch {
    return {};
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function stopWordPronunciation(): void {
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement.currentTime = 0;
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithTtsFallback(word: string, accent: 'us' | 'uk'): Promise<'tts'> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve('tts');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(word);
    const targetLang = accent === 'uk' ? 'en-GB' : 'en-US';
    utterance.lang = targetLang;
    utterance.rate = 0.92;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(targetLang.toLowerCase()),
    );
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onend = () => resolve('tts');
    utterance.onerror = () => resolve('tts');
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Plays real human .mp3 audio via HTMLAudioElement when available,
 * seamlessly falling back to window.speechSynthesis (en-US / en-GB).
 */
export async function playWordPronunciation(
  word: string,
  accent: 'us' | 'uk',
  audioUrls?: DictionaryAudioUrls,
): Promise<'audio' | 'tts'> {
  stopWordPronunciation();

  const url = accent === 'us' ? audioUrls?.us : audioUrls?.uk;
  if (url) {
    try {
      const audio = new Audio(url);
      activeAudioElement = audio;

      await new Promise<void>((resolve, reject) => {
        audio.onended = () => {
          if (activeAudioElement === audio) {
            activeAudioElement = null;
          }
          resolve();
        };
        audio.onerror = () => reject(new Error('Audio playback failed'));
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch(reject);
        }
      });

      return 'audio';
    } catch {
      activeAudioElement = null;
      // Fall back to TTS below
    }
  }

  return speakWithTtsFallback(word, accent);
}
