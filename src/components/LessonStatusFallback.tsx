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
        <div className="bg-surface rounded-2xl border border-border-hairline shadow-[var(--es-shadow-card)] px-5 py-4 flex items-center gap-3 text-sm text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-accent shrink-0" />
          <span>Đang tải bài học...</span>
        </div>
      </main>
    );
  }

  if (mode === 'error') {
    return (
      <main className="flex-1 flex items-center justify-center p-6 bg-canvas">
        <div className="max-w-md w-full bg-surface border border-border-hairline rounded-2xl p-6 text-center shadow-[var(--es-shadow-card)] space-y-4">
          <h1 className="text-base font-semibold text-ink">Không thể tải bài học</h1>
          <p className="text-xs text-pastel-rose-fg bg-pastel-rose border border-border-hairline px-3.5 py-2.5 rounded-xl leading-relaxed font-medium">
            {errorMessage}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onRetry}
              className="es-pressable min-h-[44px] px-5 py-2.5 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Thử lại</span>
            </button>
            <button
              type="button"
              onClick={onOpenLocalModal}
              className="es-pressable min-h-[44px] px-4 py-2.5 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Mở từ máy</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 flex items-center justify-center p-6 bg-canvas">
      <div className="max-w-md w-full bg-surface border border-border-hairline rounded-2xl p-6 text-center shadow-[var(--es-shadow-card)] space-y-4">
        <h1 className="text-base font-semibold text-ink">Chưa có bài học nào</h1>
        <p className="text-xs text-ink-muted leading-relaxed">
          Thêm bài học vào thư mục{' '}
          <span className="font-mono text-ink bg-surface-inset/70 px-1.5 py-0.5 rounded-md border border-border-hairline">
            public/lessons/
          </span>{' '}
          hoặc mở trực tiếp cặp file{' '}
          <span className="font-mono text-ink bg-surface-inset/70 px-1.5 py-0.5 rounded-md border border-border-hairline">
            .mp3/.mp4 + .json
          </span>{' '}
          từ thiết bị.
        </p>
        <button
          type="button"
          onClick={onOpenLocalModal}
          className="es-pressable min-h-[44px] px-5 py-2.5 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <FolderOpen className="w-4 h-4" />
          <span>Mở bài học từ máy</span>
        </button>
      </div>
    </main>
  );
}
