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
      className="sticky top-0 z-20 shrink-0 bg-[#13161C] border-b border-[#262A34]"
    >
      <HtmlMediaElement
        mediaRef={media.mediaRef}
        mediaType={media.mediaType}
        mediaUrl={media.mediaUrl}
        isMuted={media.isMuted}
        mediaError={media.mediaError}
        videoWrapperClassName="w-full h-[190px] max-h-[200px] bg-black border-b border-[#262A34] flex items-center justify-center overflow-hidden"
        videoClassName="w-full h-full object-contain cursor-pointer"
        onTogglePlay={media.onTogglePlay}
        onMediaLoadedMetadata={media.onMediaLoadedMetadata}
        onMediaPlayStateChange={media.onMediaPlayStateChange}
        onMediaEnded={media.onMediaEnded}
        onMediaError={media.onMediaError}
      />

      {media.mediaError ? (
        <div className="min-h-[64px] px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
            <div className="min-w-0 text-[11px] leading-snug">
              <p className="font-semibold text-[#F1F5F9] truncate">
                Thiếu file: <span className="font-mono text-[#FDA4AF]">{media.mediaFileName}</span>
              </p>
              <p className="text-[#94A3B8] truncate">
                {media.isLocalSource
                  ? 'Hãy chọn lại cặp file .mp3/.mp4 + .json'
                  : `Thêm vào public/lessons/${media.folderName ?? 'sample-01'}/`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={media.onOpenLocalModal}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#181B22] border border-[#262A34] text-xs font-semibold text-[#A5B4FC] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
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
