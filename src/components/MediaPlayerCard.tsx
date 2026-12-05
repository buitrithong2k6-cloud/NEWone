import { AlertTriangle, CheckCircle2, Eye, EyeOff, FolderOpen } from 'lucide-react';
import { useState } from 'react';
import {
  HtmlMediaElement,
  MediaTransportBar,
  SharedMediaPlayerProps,
} from './MediaPlayerCore';

interface MediaPlayerCardProps extends SharedMediaPlayerProps {
  completedCount: number;
  averageAccuracy: number | null;
  enableVideoToggle?: boolean;
}

export function MediaPlayerCard({
  completedCount,
  averageAccuracy,
  enableVideoToggle = false,
  ...media
}: MediaPlayerCardProps) {
  const [isVideoCollapsed, setIsVideoCollapsed] = useState(false);
  const canToggleVideo = enableVideoToggle && media.mediaType === 'video' && !media.mediaError;
  const shouldHideVideo = canToggleVideo && isVideoCollapsed;

  return (
    <section
      aria-label="Trình phát Media HTML5 và tiến độ"
      data-no-lookup="true"
      className="bg-surface border border-border-hairline rounded-2xl overflow-hidden shrink-0 shadow-[var(--es-shadow-card)] select-none"
    >
      <HtmlMediaElement
        mediaRef={media.mediaRef}
        mediaType={media.mediaType}
        mediaUrl={media.mediaUrl}
        isMuted={media.isMuted}
        mediaError={media.mediaError}
        videoWrapperClassName={
          shouldHideVideo
            ? 'bg-surface-inset relative flex items-center justify-center transition-[max-height,opacity] duration-200 max-h-0 overflow-hidden opacity-0 pointer-events-none border-b-0'
            : 'bg-surface-inset border-b border-border-hairline relative flex items-center justify-center transition-[max-height,opacity] duration-200 max-h-[220px] opacity-100'
        }
        videoClassName="w-full max-h-[190px] object-contain bg-black cursor-pointer"
        onTogglePlay={media.onTogglePlay}
        onMediaLoadedMetadata={media.onMediaLoadedMetadata}
        onMediaPlayStateChange={media.onMediaPlayStateChange}
        onMediaEnded={media.onMediaEnded}
        onMediaError={media.onMediaError}
      />

      {media.mediaError ? (
        <div className="p-3.5 bg-surface-inset border-b border-border-hairline space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-incorrect shrink-0 mt-0.5" />
            <div className="min-w-0 text-xs leading-relaxed">
              <p className="font-semibold text-ink">
                Chưa tìm thấy file media:{' '}
                <span className="font-mono text-pastel-rose-fg">{media.mediaFileName}</span>
              </p>
              <p className="text-ink-muted mt-0.5">
                {media.isLocalSource
                  ? 'Không thể phát file đã chọn. Hãy thử chọn lại file .mp3 hoặc .mp4 hợp lệ.'
                  : `Thả file "${media.mediaFileName}" vào thư mục public/lessons/${media.folderName ?? 'sample-01'}/ hoặc chọn cặp file trực tiếp từ máy.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={media.onOpenLocalModal}
            className="es-pressable w-full min-h-[44px] min-w-[40px] px-3 py-2 rounded-xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-accent hover:text-ink flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Chọn file .mp3 / .mp4 + .json từ máy</span>
          </button>
        </div>
      ) : (
        <MediaTransportBar
          variant="desktop"
          activeSegmentIndex={media.activeSegmentIndex}
          totalSegments={media.totalSegments}
          isPlaying={media.isPlaying}
          isMuted={media.isMuted}
          currentTime={media.currentTime}
          duration={media.duration}
          playbackSpeed={media.playbackSpeed}
          onTogglePlay={media.onTogglePlay}
          onToggleMute={media.onToggleMute}
          onSeekToTime={media.onSeekToTime}
          showIPA={media.showIPA}
          showTranslation={media.showTranslation}
          isRepeat={media.isRepeat}
          playbackMode={media.playbackMode}
          onToggleIPA={media.onToggleIPA}
          onToggleTranslation={media.onToggleTranslation}
          onToggleRepeat={media.onToggleRepeat}
          onChangePlaybackMode={media.onChangePlaybackMode}
          onChangeSpeed={media.onChangeSpeed}
        />
      )}

      <div
        className={`flex items-center justify-between gap-2 text-xs ${
          enableVideoToggle ? 'px-3 py-2' : 'px-3.5 py-2.5 gap-3'
        }`}
      >
        <div className="flex items-center gap-1.5 text-ink-muted whitespace-nowrap">
          <span className="font-mono font-semibold text-ink tabular-nums">
            {completedCount}/{media.totalSegments}
          </span>
          <span>{enableVideoToggle ? 'câu' : 'câu đã làm'}</span>
        </div>

        {canToggleVideo && (
          <button
            type="button"
            onClick={() => setIsVideoCollapsed((prev) => !prev)}
            aria-expanded={!isVideoCollapsed}
            aria-label={isVideoCollapsed ? 'Hiện khung hình video' : 'Ẩn khung hình video'}
            className="es-pressable min-h-[34px] px-2.5 py-1 rounded-lg bg-surface-inset hover:bg-surface border border-border-hairline text-[11px] font-semibold text-ink-muted hover:text-ink flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {isVideoCollapsed ? (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Hiện video</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Ẩn video</span>
              </>
            )}
          </button>
        )}

        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <CheckCircle2
            className={`w-3.5 h-3.5 ${averageAccuracy !== null ? 'text-correct' : 'text-ink-subtle'}`}
          />
          <span
            className={`font-mono font-semibold tabular-nums ${
              averageAccuracy !== null ? 'text-pastel-mint-fg' : 'text-ink-muted'
            }`}
          >
            {averageAccuracy !== null ? `${averageAccuracy}%` : '--%'}
          </span>
          <span className="text-ink-muted">Chính xác</span>
        </div>
      </div>
    </section>
  );
}
