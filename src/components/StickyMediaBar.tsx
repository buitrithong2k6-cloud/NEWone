import { AlertTriangle, FolderOpen } from 'lucide-react';
import {
  HtmlMediaElement,
  MediaTransportBar,
  SharedMediaPlayerProps,
} from './MediaPlayerCore';

export function StickyMediaBar(media: SharedMediaPlayerProps) {
  return (
    <section
      aria-label="Trình phát Media ghim trên Mobile"
      className="sticky top-0 z-20 shrink-0 bg-surface border-b border-border-hairline select-none shadow-[var(--es-shadow-card)]"
    >
      <HtmlMediaElement
        mediaRef={media.mediaRef}
        mediaType={media.mediaType}
        mediaUrl={media.mediaUrl}
        isMuted={media.isMuted}
        mediaError={media.mediaError}
        videoWrapperClassName="mx-3 sm:mx-0 mt-2.5 sm:mt-0 h-[190px] max-h-[200px] bg-black rounded-2xl overflow-hidden border border-border-hairline flex items-center justify-center"
        videoClassName="w-full h-full object-contain cursor-pointer"
        onTogglePlay={media.onTogglePlay}
        onMediaLoadedMetadata={media.onMediaLoadedMetadata}
        onMediaPlayStateChange={media.onMediaPlayStateChange}
        onMediaEnded={media.onMediaEnded}
        onMediaError={media.onMediaError}
      />

      {media.mediaError ? (
        <div className="min-h-[64px] px-3 py-2 flex items-center justify-between gap-2.5 bg-surface-inset">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-incorrect shrink-0 mt-0.5" />
            <div className="min-w-0 text-[11px] leading-snug">
              <p className="font-semibold text-ink truncate">
                Thiếu file: <span className="font-mono text-pastel-rose-fg">{media.mediaFileName}</span>
              </p>
              <p className="text-ink-subtle truncate">
                {media.isLocalSource
                  ? 'Hãy chọn lại cặp file .mp3/.mp4 + .json'
                  : `Thêm vào public/lessons/${media.folderName ?? 'sample-01'}/`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={media.onOpenLocalModal}
            className="es-pressable min-h-[44px] min-w-[40px] px-3 py-2 rounded-xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-accent flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Mở từ máy</span>
          </button>
        </div>
      ) : (
        <MediaTransportBar
          variant="mobile"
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
    </section>
  );
}
