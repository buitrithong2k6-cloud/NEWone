import type { VocabCategory } from './vocab';

export interface MedicalBreakdown {
  prefix?: string;
  root?: string;
  suffix?: string;
  explanation: string;
}

export interface DictionaryAudioUrls {
  us?: string;
  uk?: string;
}

export interface WordLookupResult {
  word: string;
  ipa: string;
  partOfSpeech: string;
  contextualMeaning: string;
  example: string;
  isMedicalTerm: boolean;
  category?: VocabCategory;
  domainLabel?: string;
  medicalBreakdown?: MedicalBreakdown;
  audioUrls?: DictionaryAudioUrls;
  cachedAt?: number;
}

export type DictionaryErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'RATE_LIMIT'
  | 'NETWORK_ERROR';

export class DictionaryLookupError extends Error {
  readonly code: DictionaryErrorCode;

  constructor(code: DictionaryErrorCode, message: string) {
    super(message);
    this.name = 'DictionaryLookupError';
    this.code = code;
  }
}

export interface SavedVocabItem {
  word: string;
  ipa: string;
  partOfSpeech: string;
  contextualMeaning: string;
  example: string;
  contextSentence: string;
  isMedicalTerm: boolean;
  medicalBreakdown?: MedicalBreakdown;
  savedAt: number;
}
