export type WritingCefrLevel = 'A2' | 'B1' | 'B2' | 'C1';

export type WritingSegmentIndex = 0 | 1 | 2;

export interface WritingHintItem {
  id: string;
  vi: string;
  en: string;
  segmentIndex: WritingSegmentIndex;
}

export type WritingMistakeCategory = 'grammar' | 'word_choice' | 'naturalness';

export interface WritingMistakeItem {
  id: string;
  segmentIndex: WritingSegmentIndex;
  category: WritingMistakeCategory;
  categoryLabel: string;
  wrong: string;
  fix: string;
  note: string;
  grammarRule?: string;
  l1Trap?: string;
  pattern?: string;
}

export interface WritingDiffPart {
  type: 'same' | 'removed' | 'added';
  text: string;
}

export interface WritingSegmentEvaluation {
  score: number;
  verdict: string;
  tenseAnalysis?: string;
  diffParts: WritingDiffPart[];
  naturalVersion: string;
  mistakes: WritingMistakeItem[];
  evaluatedAt: number;
}

export interface WritingTutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

export interface WritingSegment {
  index: WritingSegmentIndex;
  label: string;
  vietnamese: string;
  userDraft: string;
  lastEvaluation?: WritingSegmentEvaluation;
  mistakeLog: WritingMistakeItem[];
  tutorMessages?: WritingTutorMessage[];
}

export interface WritingLesson {
  id: string;
  topic: string;
  title: string;
  level: WritingCefrLevel;
  status: 'in_progress' | 'completed';
  currentSegmentIndex: WritingSegmentIndex;
  segments: [WritingSegment, WritingSegment, WritingSegment];
  hints: WritingHintItem[];
  readAloudCount: number;
  overallScore: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface GeneratedWritingSegmentDraft {
  index: WritingSegmentIndex;
  label: string;
  vietnamese: string;
}

export interface GeneratedWritingLessonResponse {
  title: string;
  topic: string;
  level: WritingCefrLevel;
  segments: [
    GeneratedWritingSegmentDraft,
    GeneratedWritingSegmentDraft,
    GeneratedWritingSegmentDraft,
  ];
  hints: WritingHintItem[];
}

export interface EvaluateWritingSegmentRequest {
  segmentIndex: WritingSegmentIndex;
  vietnamese: string;
  userTranslation: string;
  previousVietnamese?: string;
  previousEnglish?: string;
  level: WritingCefrLevel;
  targetHints?: Array<{ vi: string; en: string }>;
}

export interface AskWritingTutorRequest {
  segmentIndex: WritingSegmentIndex;
  vietnamese: string;
  userTranslation: string;
  previousVietnamese?: string;
  previousEnglish?: string;
  level: WritingCefrLevel;
  lastEvaluation?: WritingSegmentEvaluation;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  question: string;
}
