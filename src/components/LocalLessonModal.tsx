import { AlertCircle, FileAudio, FileJson, FolderOpen, X } from 'lucide-react';
import { ChangeEvent, useState } from 'react';
import { loadLessonFromLocalFiles } from '../services/lessonLoader';
import { LessonListEntry } from '../types/lesson';

interface LocalLessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoaded: (entry: LessonListEntry) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function LocalLessonModal({ isOpen, onClose, onLoaded }: LocalLessonModalProps) {
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [jsonFile, setJsonFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleMediaChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setMediaFile(file);
    setError(null);
  };

  const handleJsonChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setJsonFile(file);
    setError(null);
  };

  const handleMultiPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    let detectedMedia: File | null = mediaFile;
    let detectedJson: File | null = jsonFile;

    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json') || file.type === 'application/json') {
        detectedJson = file;
      } else if (
        file.type.startsWith('audio/') ||
        file.type.startsWith('video/') ||
        /\.(mp3|mp4|m4a|m4v|wav|mov|webm|ogg)$/i.test(lower)
      ) {
        detectedMedia = file;
      }
    }

    setMediaFile(detectedMedia);
    setJsonFile(detectedJson);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!mediaFile || !jsonFile) {
      setError('Vui lòng chọn đủ cả 2 file: 1 file media (.mp3/.mp4) và 1 file phụ đề (.json).');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const loaded = await loadLessonFromLocalFiles(mediaFile, jsonFile);
      onLoaded(loaded);
      setMediaFile(null);
      setJsonFile(null);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể nạp bài học từ cặp file đã chọn.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-lesson-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#181B22] border border-[#262A34] rounded-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="local-lesson-modal-title" className="text-lg font-semibold text-white">
              Mở bài học từ bộ nhớ máy
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
              Chọn cặp file <span className="font-mono text-[#CBD5E1]">.mp3 / .mp4</span> và{' '}
              <span className="font-mono text-[#CBD5E1]">lesson.json</span> từ thư mục Files trên
              iPad hoặc máy tính. File được phát trực tiếp trên thiết bị, không tải lên máy chủ.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#262A34] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick multi-select convenience for iPad Files */}
        <label className="block rounded-xl border border-dashed border-[#363C4B] hover:border-[#6366F1] bg-[#12151B] px-4 py-3 text-center transition-colors cursor-pointer">
          <input
            type="file"
            multiple
            accept="audio/*,video/*,.mp3,.mp4,.m4a,.wav,.mov,.webm,.json,application/json"
            onChange={handleMultiPick}
            className="sr-only"
          />
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#A5B4FC]">
            <FolderOpen className="w-4 h-4" />
            Chọn nhanh cùng lúc cả 2 file (.mp3/.mp4 + .json)
          </span>
        </label>

        {/* Individual pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label
            className={`rounded-xl border p-3.5 transition-colors cursor-pointer flex flex-col gap-2 ${
              mediaFile
                ? 'bg-[#10B981]/10 border-[#10B981]/40'
                : 'bg-[#12151B] border-[#262A34] hover:border-[#363C4B]'
            }`}
          >
            <input
              type="file"
              accept="audio/*,video/*,.mp3,.mp4,.m4a,.wav,.mov,.webm"
              onChange={handleMediaChange}
              className="sr-only"
            />
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <FileAudio className="w-4 h-4 text-[#818CF8]" />
              <span>1. File Media</span>
            </div>
            {mediaFile ? (
              <div className="min-w-0">
                <p className="text-xs text-[#10B981] font-medium truncate">{mediaFile.name}</p>
                <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums mt-0.5">
                  {formatFileSize(mediaFile.size)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">Chạm để chọn .mp3 hoặc .mp4</p>
            )}
          </label>

          <label
            className={`rounded-xl border p-3.5 transition-colors cursor-pointer flex flex-col gap-2 ${
              jsonFile
                ? 'bg-[#10B981]/10 border-[#10B981]/40'
                : 'bg-[#12151B] border-[#262A34] hover:border-[#363C4B]'
            }`}
          >
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleJsonChange}
              className="sr-only"
            />
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <FileJson className="w-4 h-4 text-[#818CF8]" />
              <span>2. File Transcript</span>
            </div>
            {jsonFile ? (
              <div className="min-w-0">
                <p className="text-xs text-[#10B981] font-medium truncate">{jsonFile.name}</p>
                <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums mt-0.5">
                  {formatFileSize(jsonFile.size)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">Chạm để chọn lesson.json</p>
            )}
          </label>
        </div>

        {error && (
          <div className="rounded-xl bg-[#F43F5E]/12 border border-[#F43F5E]/35 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#FDA4AF]">
            <AlertCircle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#12151B] hover:bg-[#262A34] border border-[#262A34] text-xs font-semibold text-[#CBD5E1] transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!mediaFile || !jsonFile || isSubmitting}
            onClick={handleSubmit}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {isSubmitting ? 'Đang nạp bài...' : 'Mở bài học'}
          </button>
        </div>
      </div>
    </div>
  );
}
