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
      className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-lesson-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg mx-3 sm:mx-auto bg-surface border border-border-hairline rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-[var(--es-shadow-float)] space-y-5 max-h-[85dvh] overflow-y-auto studio-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="local-lesson-modal-title" className="text-lg font-semibold text-ink">
              Mở bài học từ bộ nhớ máy
            </h2>
            <p className="text-xs text-ink-subtle mt-1 leading-relaxed">
              Chọn cặp file <span className="font-mono text-ink-muted">.mp3 / .mp4</span> và{' '}
              <span className="font-mono text-ink-muted">lesson.json</span> từ thư mục Files trên
              iPad hoặc máy tính. File được phát trực tiếp trên thiết bị, không tải lên máy chủ.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:text-ink hover:bg-surface-inset/70 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick multi-select convenience for iPad Files */}
        <label className="es-pressable min-h-[44px] flex items-center justify-center rounded-xl border border-dashed border-border-hairline hover:border-accent bg-surface-inset/70 px-4 py-3 text-center transition-colors cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-accent/40">
          <input
            type="file"
            multiple
            accept="audio/*,video/*,.mp3,.mp4,.m4a,.wav,.mov,.webm,.json,application/json"
            onChange={handleMultiPick}
            className="sr-only"
          />
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-accent">
            <FolderOpen className="w-4 h-4" />
            Chọn nhanh cùng lúc cả 2 file (.mp3/.mp4 + .json)
          </span>
        </label>

        {/* Individual pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label
            className={`es-pressable min-h-[40px] rounded-xl border p-3.5 transition-colors cursor-pointer flex flex-col gap-2 focus-within:outline-none focus-within:ring-2 focus-within:ring-accent/40 ${
              mediaFile
                ? 'bg-pastel-mint border-pastel-mint/40 text-pastel-mint-fg'
                : 'bg-surface-inset/70 border-border-hairline hover:border-accent/40'
            }`}
          >
            <input
              type="file"
              accept="audio/*,video/*,.mp3,.mp4,.m4a,.wav,.mov,.webm"
              onChange={handleMediaChange}
              className="sr-only"
            />
            <div className={`flex items-center gap-2 text-xs font-semibold ${mediaFile ? 'text-pastel-mint-fg' : 'text-ink'}`}>
              <FileAudio className={`w-4 h-4 ${mediaFile ? 'text-pastel-mint-fg' : 'text-accent'}`} />
              <span>1. File Media</span>
            </div>
            {mediaFile ? (
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{mediaFile.name}</p>
                <p className="font-mono text-[11px] opacity-80 tabular-nums mt-0.5">
                  {formatFileSize(mediaFile.size)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-ink-subtle">Chạm để chọn .mp3 hoặc .mp4</p>
            )}
          </label>

          <label
            className={`es-pressable min-h-[40px] rounded-xl border p-3.5 transition-colors cursor-pointer flex flex-col gap-2 focus-within:outline-none focus-within:ring-2 focus-within:ring-accent/40 ${
              jsonFile
                ? 'bg-pastel-mint border-pastel-mint/40 text-pastel-mint-fg'
                : 'bg-surface-inset/70 border-border-hairline hover:border-accent/40'
            }`}
          >
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleJsonChange}
              className="sr-only"
            />
            <div className={`flex items-center gap-2 text-xs font-semibold ${jsonFile ? 'text-pastel-mint-fg' : 'text-ink'}`}>
              <FileJson className={`w-4 h-4 ${jsonFile ? 'text-pastel-mint-fg' : 'text-accent'}`} />
              <span>2. File Transcript</span>
            </div>
            {jsonFile ? (
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{jsonFile.name}</p>
                <p className="font-mono text-[11px] opacity-80 tabular-nums mt-0.5">
                  {formatFileSize(jsonFile.size)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-ink-subtle">Chạm để chọn lesson.json</p>
            )}
          </label>
        </div>

        {error && (
          <div className="rounded-xl bg-pastel-rose border border-pastel-rose/40 px-3.5 py-2.5 flex items-start gap-2 text-xs text-pastel-rose-fg">
            <AlertCircle className="w-4 h-4 text-pastel-rose-fg shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!mediaFile || !jsonFile || isSubmitting}
            onClick={handleSubmit}
            className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold transition-colors cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {isSubmitting ? 'Đang nạp bài...' : 'Mở bài học'}
          </button>
        </div>
      </div>
    </div>
  );
}
