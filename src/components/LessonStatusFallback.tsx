import { FolderOpen, Loader2, RefreshCw } from 'lucide-react';

interface LessonStatusFallbackProps {
  mode: 'loading' | 'error' | 'empty';
  errorMessage?: string | null;
  onRetry: () => void;
  onOpenLocalModal: () => void;
}

export function LessonStatusFallback({
  mode,
  errorMessage,
  onRetry,
  onOpenLocalModal,
}: LessonStatusFallbackProps) {
  if (mode === 'loading') {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-canvas">
        <div className="flex items-center gap-3 text-sm text-ink-subtle">
          <Loader2 className="w-5 h-5 animate-spin text-accent" />
          <span>Đang tải bài học...</span>
        </div>
      </main>
    );
  }

  if (mode === 'error') {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-canvas">
        <div className="max-w-md w-full bg-surface border border-hairline rounded-3xl p-6 text-center shadow-xl space-y-4">
          <h1 className="text-base font-semibold text-ink">Không thể tải bài học</h1>
          <p className="text-xs text-pastel-rose-fg bg-pastel-rose px-3 py-2 rounded-2xl leading-relaxed">{errorMessage}</p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[40px] px-4 py-2 rounded-2xl bg-surface-inset hover:bg-surface border border-hairline text-xs font-semibold text-ink flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
            <button
              type="button"
              onClick={onOpenLocalModal}
              className="min-h-[40px] px-4 py-2 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Mở từ máy</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6 bg-canvas">
      <div className="max-w-md w-full bg-surface border border-hairline rounded-3xl p-6 text-center shadow-xl space-y-4">
        <h1 className="text-base font-semibold text-ink">Chưa có bài học nào</h1>
        <p className="text-xs text-ink-muted leading-relaxed">
          Thêm bài học vào thư mục <span className="font-mono text-ink">public/lessons/</span>{' '}
          hoặc mở trực tiếp cặp file <span className="font-mono text-ink">.mp3/.mp4 + .json</span>{' '}
          từ thiết bị.
        </p>
        <button
          type="button"
          onClick={onOpenLocalModal}
          className="min-h-[40px] px-4 py-2 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shadow-sm"
        >
          <FolderOpen className="w-4 h-4" />
          <span>Mở bài học từ máy</span>
        </button>
      </div>
    </main>
  );
}
