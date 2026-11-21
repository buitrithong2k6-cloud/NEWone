export interface WordTimestamp {
  text: string;
  start: number;
  end: number;
  ipa?: string;
}

export interface Segment {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  translation: string;
  words?: WordTimestamp[];
}

export type MediaType = 'audio' | 'video';

export interface LessonData {
  id: string;
  title: string;
  level?: string;
  mediaType: MediaType;
  mediaFile: string;
  segments: Segment[];
}

export interface LessonManifestItem {
  id: string;
  title: string;
  level?: string;
  folder: string;
}

export interface LoadedLesson {
  data: LessonData;
  mediaUrl: string;
  source: 'manifest' | 'local';
  folder?: string;
  objectUrlToRevoke?: string;
}

export interface StoredLocalLessonRecord {
  id: string;
  lessonData: LessonData;
  mediaBlob: Blob;
  updatedAt: number;
}

export interface LessonListEntry {
  id: string;
  title: string;
  level?: string;
  source: 'manifest' | 'local';
  folder?: string;
  localLoaded?: LoadedLesson;
}

export type PlaybackSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5;

export type PlaybackMode = 'stop_at_end' | 'continuous';

export type MobilePracticeTab = 'practice' | 'list';

export type SegmentPracticeStatus = 'passed' | 'needs_work' | 'upcoming';

export interface WordPronunciationScore {
  word: string;
  status: 'correct' | 'incorrect';
  score?: number;
}

export interface PronunciationFeedback {
  attempts: number;
  accuracy: number;
  transcript: string;
  wordScores: WordPronunciationScore[];
  summary: string;
  focusWord?: string;
  focusTip?: string;
}

export type SegmentFeedbackMap = Record<string, PronunciationFeedback>;

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface SelectedWordInfo {
  segmentId: string;
  wordIndex: number;
  text: string;
  cleanWord: string;
  ipa?: string;
  contextSentence: string;
  anchorRect?: AnchorRect;
}
