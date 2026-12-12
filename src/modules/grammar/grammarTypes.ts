export type GrammarQuestionType = 'mcq' | 'fill_blank' | 'rewrite';

export interface GrammarBlankItem {
  index: number;
  acceptedAnswers: string[];
  hint?: string;
}

export interface GrammarQuestion {
  id: string;
  type: GrammarQuestionType;
  prompt: string;
  section?: string;
  options?: string[];
  correctOptionIndex?: number;
  blanks?: GrammarBlankItem[];
  acceptedAnswers?: string[];
  explanation?: string;
}

export interface GrammarTopicPack {
  id: string;
  title: string;
  subtitle?: string;
  folderId?: string;
  questions: GrammarQuestion[];
  createdAt: number;
  updatedAt: number;
}

export type GrammarAttemptStatus = 'unanswered' | 'correct' | 'wrong';

export type GrammarUserAnswer = number | string | string[] | null;

export interface GrammarAttempt {
  /** Format: `${topicId}::${questionId}` */
  id: string;
  topicId: string;
  questionId: string;
  status: GrammarAttemptStatus;
  userAnswer: GrammarUserAnswer;
  isBookmarked: boolean;
  updatedAt: number;
}

export interface GrammarFolder {
  id: string;
  name: string;
  parentId?: string | null;
  createdAt: number;
  updatedAt?: number;
}

export interface GrammarBlankGradeResult {
  index: number;
  userValue: string;
  isCorrect: boolean;
  acceptedAnswers: string[];
}

export interface GrammarGradeResult {
  isCorrect: boolean;
  status: GrammarAttemptStatus;
  blankResults?: GrammarBlankGradeResult[];
  expectedAnswers: string[];
}

export type AiTextBlockType = 'heading' | 'formula' | 'bullet' | 'paragraph';

export interface AiTextBlock {
  type: AiTextBlockType;
  text: string;
}

export interface GrammarTranslateRequest {
  text: string;
  context?: string;
}

export interface GrammarTranslateResponse {
  translation: string;
}

export interface GrammarDiagnoseRequest {
  questionPrompt: string;
  questionType: GrammarQuestionType;
  options?: string[];
  userAnswer: string;
  correctAnswer: string;
  topicTitle?: string;
  existingExplanation?: string;
}

export interface GrammarDiagnoseResponse {
  diagnosis: string;
}

export interface GrammarWrongItemInput {
  questionId?: string;
  questionType?: GrammarQuestionType;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
}

export interface GrammarSummarizeRequest {
  topicTitle: string;
  totalQuestions?: number;
  correctCount?: number;
  wrongItems: GrammarWrongItemInput[];
}

export interface GrammarSummarizeResponse {
  summary: string;
}

export function buildGrammarAttemptId(topicId: string, questionId: string): string {
  return `${topicId.trim()}::${questionId.trim()}`;
}
