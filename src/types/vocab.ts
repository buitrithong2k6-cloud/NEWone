import { MedicalBreakdown } from './dictionary';

export type AppMode = 'shadowing' | 'vocab' | 'writing';

export type VocabSubTab = 'srs' | 'vault';

export type VocabCategory = 'medical' | 'phrase' | 'specialty' | 'general';

export type VocabFilterKey = 'all' | 'due' | 'phrase' | 'medical' | 'specialty';

export type SrsRating = 'forgot' | 'hard' | 'good';

export type ExampleDifficultyLevel = 'auto' | 'basic' | 'advanced';

export interface VocabCard {
  id: string;
  term: string;
  ipa: string;
  partOfSpeech: string;
  cefrLevel?: string;
  contextualMeaning: string;
  nuance?: string;
  contextSentence: string;
  example: string;
  collocations?: string[];
  audioUs?: string;
  audioUk?: string;
  category: VocabCategory;
  domainLabel: string;
  medicalBreakdown?: MedicalBreakdown;
  repetitions: number;
  intervalDays: number;
  nextReviewAt: number;
  createdAt: number;
  updatedAt?: number;
  lastReviewedAt?: number;
}

export interface VocabCardInput {
  term: string;
  ipa: string;
  partOfSpeech: string;
  cefrLevel?: string;
  contextualMeaning: string;
  nuance?: string;
  contextSentence: string;
  example: string;
  collocations?: string[];
  audioUs?: string;
  audioUk?: string;
  category?: VocabCategory;
  domainLabel?: string;
  isMedicalTerm?: boolean;
  medicalBreakdown?: MedicalBreakdown;
}

export type VocabGeneratorErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'RATE_LIMIT'
  | 'NETWORK_ERROR'
  | 'TIMEOUT';

export class VocabGeneratorError extends Error {
  readonly code: VocabGeneratorErrorCode;

  constructor(code: VocabGeneratorErrorCode, message: string) {
    super(message);
    this.name = 'VocabGeneratorError';
    this.code = code;
  }
}

export interface GeneratedVocabCandidate extends VocabCardInput {
  tempId: string;
  cardId: string;
  cefrLevel: string;
  nuance: string;
  collocations: string[];
  category: VocabCategory;
  domainLabel: string;
  isMedicalTerm: boolean;
  alreadyExists: boolean;
  selected: boolean;
}
