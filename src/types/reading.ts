export type ReadingInputMode = 'digitize-exam' | 'raw-passage' | 'topic-generate';

export type ReadingQuestionType = 'mcq' | 'tfng';

export type ReadingCefrLevel = 'A2' | 'B1' | 'B2' | 'C1';

export type ReadingFolderGroup = 'medical' | 'general';

export type ReadingGenre = 'clinical' | 'textbook' | 'exam' | 'article';

export interface ReadingFolder {
  id: string;
  name: string;
  group: ReadingFolderGroup;
  chapterNumber?: number;
  isSystem?: boolean;
  createdAt?: number;
}

export type ReadingFolderSummary = ReadingFolder & { count: number };

export interface ReadingChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface ReadingQuestion {
  id: string;
  type: ReadingQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  evidenceQuote: string;
  keywords: string[];
  explanationVi: string;
}

export interface ReadingAttempt {
  answers: Record<string, number>;
  score: number;
  total: number;
  durationSec: number;
  completedAt: number;
}

export interface ReadingPassage {
  id: string;
  title: string;
  mode: ReadingInputMode;
  cefrLevel?: ReadingCefrLevel;
  topicTag?: string;
  folderId?: string;
  genre?: ReadingGenre;
  paragraphs: string[];
  questions: ReadingQuestion[];
  lastAttempt?: ReadingAttempt;
  createdAt: number;
  updatedAt: number;
}

export interface ReadingProcessRequest {
  mode: ReadingInputMode;
  title?: string;
  rawText?: string;
  rawQuestions?: string;
  topic?: string;
  cefrLevel?: ReadingCefrLevel;
  topicTag?: string;
  folderId?: string;
  genre?: ReadingGenre;
  questionCount?: number;
}

export interface ReadingChatRequest {
  passageTitle: string;
  paragraphs: string[];
  questions: ReadingQuestion[];
  userAnswers?: Record<string, number>;
  isSubmitted: boolean;
  history: ReadingChatMessage[];
  message: string;
}

export interface ReadingChatResponse {
  reply: string;
}
