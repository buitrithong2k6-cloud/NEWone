export type WordScoreStatus =
  | 'correct'
  | 'close'
  | 'incorrect'
  | 'omitted'
  | 'good'
  | 'fair'
  | 'poor'
  | 'accurate'
  | 'near'
  | 'partial';

export interface WordScoreChip {
  word: string;
  status: WordScoreStatus;
  note?: string;
  heardAs?: string;
  ipa?: string;
}

export interface PronunciationWordIssue {
  word: string;
  heardAs: string;
  ipa: string;
  l1Trap: string;
  articulationTip: string;
}

export type FeedbackCriterionKey =
  | 'ending_sounds'
  | 'vowels_stress'
  | 'intonation'
  | 'fluency'
  | 'top_priority_fix';

export interface FeedbackItem {
  key: FeedbackCriterionKey;
  label: string;
  comment: string;
}

export interface PronunciationResult {
  accuracyPercent: number;
  isSpeechValid: boolean;
  warningMessage?: string;
  wordChips: WordScoreChip[];
  feedbackItems: FeedbackItem[];
  heardTranscript?: string;
  coverageRatio?: number;
  isInsufficientAudio?: boolean;
  wordIssues?: PronunciationWordIssue[];
}

export interface SpeakingCoachMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

export interface AskSpeakingCoachRequest {
  targetText: string;
  heardTranscript?: string;
  score?: number;
  wordIssues?: PronunciationWordIssue[];
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  question: string;
}

export interface SentencePracticeRecord {
  key: string;
  lessonId: string;
  sentenceId: string | number;
  bestScore: number;
  completed: boolean;
  lastResult: PronunciationResult;
  updatedAt: number;
}

export type SentencePracticeMap = Record<string, SentencePracticeRecord>;

export type SpeakingStudioPhase = 'idle' | 'recording' | 'review' | 'evaluating';

export interface RecordedTake {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  peakRms: number;
  objectUrl: string;
}

export type PronunciationErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_AUDIO'
  | 'ABORTED';

export class PronunciationEvalError extends Error {
  readonly code: PronunciationErrorCode;

  constructor(code: PronunciationErrorCode, message: string) {
    super(message);
    this.name = 'PronunciationEvalError';
    this.code = code;
  }
}

export const PASS_SCORE_THRESHOLD = 75;

export const FEEDBACK_CRITERIA_META: readonly {
  key: FeedbackCriterionKey;
  label: string;
}[] = [
  { key: 'ending_sounds', label: 'Phụ âm & Âm cuối (Ending sounds)' },
  { key: 'vowels_stress', label: 'Nguyên âm & Trọng âm từ' },
  { key: 'intonation', label: 'Ngữ điệu & Nhấn câu' },
  { key: 'fluency', label: 'Tốc độ & Độ trôi chảy' },
  { key: 'top_priority_fix', label: '1 lỗi ưu tiên sửa ngay lần đọc tới' },
];
