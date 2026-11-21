import {
  LessonData,
  LessonListEntry,
  LessonManifestItem,
  LoadedLesson,
  MediaType,
  Segment,
  StoredLocalLessonRecord,
  WordTimestamp,
} from '../types/lesson';
import { localLessonStorage } from './localLessonStorage';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isWordTimestamp(value: unknown): value is WordTimestamp {
  if (!isRecord(value)) return false;
  if (typeof value.text !== 'string' || value.text.trim().length === 0) return false;
  if (!isFiniteNumber(value.start) || !isFiniteNumber(value.end)) return false;
  if (value.ipa !== undefined && typeof value.ipa !== 'string') return false;
  return true;
}

function isSegment(value: unknown): value is Segment {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.trim().length === 0) return false;
  if (!isFiniteNumber(value.startTime) || !isFiniteNumber(value.endTime)) return false;
  if (typeof value.text !== 'string' || value.text.trim().length === 0) return false;
  if (typeof value.translation !== 'string') return false;
  if (value.words !== undefined) {
    if (!Array.isArray(value.words) || !value.words.every(isWordTimestamp)) {
      return false;
    }
  }
  return true;
}

function isMediaType(value: unknown): value is MediaType {
  return value === 'audio' || value === 'video';
}

function isLessonManifestItem(value: unknown): value is LessonManifestItem {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.trim().length === 0) return false;
  if (typeof value.title !== 'string' || value.title.trim().length === 0) return false;
  if (typeof value.folder !== 'string' || value.folder.trim().length === 0) return false;
  if (value.level !== undefined && typeof value.level !== 'string') return false;
  return true;
}

export function validateLessonData(raw: unknown): LessonData {
  if (!isRecord(raw)) {
    throw new Error('File lesson.json không hợp lệ (cần là một đối tượng JSON).');
  }

  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    throw new Error('Thiếu trường "id" hợp lệ trong lesson.json.');
  }
  if (typeof raw.title !== 'string' || raw.title.trim().length === 0) {
    throw new Error('Thiếu trường "title" hợp lệ trong lesson.json.');
  }
  if (!isMediaType(raw.mediaType)) {
    throw new Error('Trường "mediaType" phải là "audio" hoặc "video".');
  }
  if (typeof raw.mediaFile !== 'string' || raw.mediaFile.trim().length === 0) {
    throw new Error('Thiếu trường "mediaFile" trong lesson.json.');
  }
  if (!Array.isArray(raw.segments) || raw.segments.length === 0) {
    throw new Error('Danh sách "segments" trong lesson.json đang rỗng hoặc sai định dạng.');
  }

  const validSegments: Segment[] = [];
  for (let i = 0; i < raw.segments.length; i += 1) {
    const seg = raw.segments[i];
    if (!isSegment(seg)) {
      throw new Error(`Câu thứ #${i + 1} trong "segments" thiếu trường bắt buộc hoặc sai kiểu dữ liệu.`);
    }
    validSegments.push({
      id: seg.id,
      startTime: seg.startTime,
      endTime: seg.endTime,
      text: seg.text,
      translation: seg.translation,
      words: seg.words ? seg.words.map((w) => ({ ...w })) : undefined,
    });
  }

  return {
    id: raw.id,
    title: raw.title,
    level: typeof raw.level === 'string' ? raw.level : undefined,
    mediaType: raw.mediaType,
    mediaFile: raw.mediaFile,
    segments: validSegments,
  };
}

export function detectMediaTypeFromFile(file: File, fallback: MediaType): MediaType {
  const mime = file.type.toLowerCase();
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['mp4', 'm4v', 'mov', 'webm', 'ogv'].includes(ext)) return 'video';
  if (['mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac'].includes(ext)) return 'audio';

  return fallback;
}

function buildLocalEntryFromRecord(record: StoredLocalLessonRecord): LessonListEntry {
  const objectUrl = URL.createObjectURL(record.mediaBlob);
  const loaded: LoadedLesson = {
    data: record.lessonData,
    mediaUrl: objectUrl,
    source: 'local',
    objectUrlToRevoke: objectUrl,
  };

  return {
    id: record.id,
    title: record.lessonData.title,
    level: record.lessonData.level,
    source: 'local',
    localLoaded: loaded,
  };
}

export async function fetchLessonManifest(): Promise<LessonManifestItem[]> {
  const response = await fetch('/lessons/index.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Không thể tải danh sách bài học (HTTP ${response.status}).`);
  }

  const raw: unknown = await response.json();
  if (!Array.isArray(raw)) {
    throw new Error('File public/lessons/index.json phải là một mảng danh sách bài học.');
  }

  return raw.filter(isLessonManifestItem);
}

/**
 * Loads both persisted local lessons from IndexedDB (each with a fresh objectUrl)
 * and static manifest lessons from public/lessons/index.json into one unified list.
 */
export async function loadAllLessonEntries(): Promise<LessonListEntry[]> {
  const [manifestResult, localRecords] = await Promise.all([
    fetchLessonManifest().catch(() => [] as LessonManifestItem[]),
    localLessonStorage.getAllLocalLessons(),
  ]);

  const localEntries: LessonListEntry[] = [];
  for (const record of localRecords) {
    try {
      const validated = validateLessonData(record.lessonData);
      localEntries.push(
        buildLocalEntryFromRecord({
          ...record,
          lessonData: validated,
        }),
      );
    } catch {
      // Skip corrupted IndexedDB record gracefully
    }
  }

  const manifestEntries: LessonListEntry[] = manifestResult.map((item) => ({
    id: item.id,
    title: item.title,
    level: item.level,
    source: 'manifest',
    folder: item.folder,
  }));

  return [...localEntries, ...manifestEntries];
}

export async function loadLessonFromManifest(item: {
  id: string;
  title: string;
  level?: string;
  folder: string;
}): Promise<LoadedLesson> {
  const cleanFolder = item.folder.replace(/^\/+|\/+$/g, '');
  const jsonUrl = `/lessons/${cleanFolder}/lesson.json`;
  const response = await fetch(jsonUrl, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`Không tìm thấy file bài học tại ${jsonUrl} (HTTP ${response.status}).`);
  }

  const raw: unknown = await response.json();
  const data = validateLessonData(raw);
  const cleanMediaFile = data.mediaFile.replace(/^\/+/, '');
  const mediaUrl = `/lessons/${cleanFolder}/${cleanMediaFile}`;

  return {
    data: {
      ...data,
      level: data.level ?? item.level,
    },
    mediaUrl,
    source: 'manifest',
    folder: cleanFolder,
  };
}

export async function resolveLessonEntry(entry: LessonListEntry): Promise<LoadedLesson> {
  if (entry.source === 'local') {
    if (!entry.localLoaded) {
      throw new Error('Không tìm thấy dữ liệu bài học cục bộ.');
    }
    return entry.localLoaded;
  }

  if (!entry.folder) {
    throw new Error('Thiếu thông tin thư mục bài học trong manifest.');
  }

  return loadLessonFromManifest({
    id: entry.id,
    title: entry.title,
    level: entry.level,
    folder: entry.folder,
  });
}

export async function loadLessonFromLocalFiles(
  mediaFile: File,
  jsonFile: File,
): Promise<LessonListEntry> {
  let parsedJson: unknown;
  try {
    const text = await jsonFile.text();
    parsedJson = JSON.parse(text);
  } catch {
    throw new Error('Không thể đọc file JSON. Vui lòng kiểm tra cú pháp file .json.');
  }

  const validated = validateLessonData(parsedJson);
  const resolvedMediaType = detectMediaTypeFromFile(mediaFile, validated.mediaType);
  const lessonData: LessonData = {
    ...validated,
    mediaType: resolvedMediaType,
    mediaFile: mediaFile.name,
  };

  const savedRecord = await localLessonStorage.saveLocalLesson(lessonData, mediaFile);
  return buildLocalEntryFromRecord(savedRecord);
}

/**
 * Updates an existing local entry with the same ID or title (revoking ONLY its replaced objectUrl),
 * or prepends the new local entry while keeping all other entries intact.
 */
export function upsertLocalLessonEntry(
  existingList: LessonListEntry[],
  nextEntry: LessonListEntry,
): LessonListEntry[] {
  const normalizedNextTitle = nextEntry.title.trim().toLowerCase();
  let replaced = false;

  const updated = existingList.map((entry) => {
    if (
      entry.source === 'local' &&
      (entry.id === nextEntry.id || entry.title.trim().toLowerCase() === normalizedNextTitle)
    ) {
      replaced = true;
      const oldUrl = entry.localLoaded?.objectUrlToRevoke;
      if (oldUrl && oldUrl !== nextEntry.localLoaded?.objectUrlToRevoke) {
        URL.revokeObjectURL(oldUrl);
      }
      return nextEntry;
    }
    return entry;
  });

  return replaced ? updated : [nextEntry, ...updated];
}

export async function deleteLocalLessonEntry(entry: LessonListEntry): Promise<void> {
  if (entry.source !== 'local') return;
  await localLessonStorage.deleteLocalLesson(entry.id);
  const url = entry.localLoaded?.objectUrlToRevoke;
  if (url) {
    URL.revokeObjectURL(url);
  }
}
