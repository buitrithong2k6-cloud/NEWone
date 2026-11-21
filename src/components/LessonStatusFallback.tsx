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
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[#94A3B8]">
          <Loader2 className="w-5 h-5 animate-spin text-[#6366F1]" />
          <span>Đang tải bài học...</span>
        </div>
      </main>
    );
  }

  if (mode === 'error') {
    return (
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#181B22] border border-[#262A34] rounded-2xl p-6 text-center space-y-4">
          <h1 className="text-base font-semibold text-white">Không thể tải bài học</h1>
          <p className="text-xs text-[#FDA4AF] leading-relaxed">{errorMessage}</p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#12151B] hover:bg-[#262A34] border border-[#262A34] text-xs font-semibold text-[#E2E8F0] flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
            <button
              type="button"
              onClick={onOpenLocalModal}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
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
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#181B22] border border-[#262A34] rounded-2xl p-6 text-center space-y-4">
        <h1 className="text-base font-semibold text-white">Chưa có bài học nào</h1>
        <p className="text-xs text-[#94A3B8] leading-relaxed">
          Thêm bài học vào thư mục <span className="font-mono text-[#CBD5E1]">public/lessons/</span>{' '}
          hoặc mở trực tiếp cặp file <span className="font-mono text-[#CBD5E1]">.mp3/.mp4 + .json</span>{' '}
          từ thiết bị.
        </p>
        <button
          type="button"
          onClick={onOpenLocalModal}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
          <span>Mở bài học từ máy</span>
        </button>
      </div>
    </main>
  );
}
