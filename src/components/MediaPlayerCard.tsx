import { AlertTriangle, CheckCircle2, FolderOpen } from 'lucide-react';
import {
  HtmlMediaElement,
  MediaTransportBar,
  SharedMediaPlayerProps,
} from './MediaPlayerCore';

interface MediaPlayerCardProps extends SharedMediaPlayerProps {
  completedCount: number;
  averageAccuracy: number | null;
}

export function MediaPlayerCard({
  completedCount,
  averageAccuracy,
  ...media
}: MediaPlayerCardProps) {
  return (
    <section
      aria-label="Trình phát Media HTML5 và tiến độ"
      className="bg-[#181B22] border border-[#262A34] rounded-2xl overflow-hidden shrink-0"
    >
      <HtmlMediaElement
        mediaRef={media.mediaRef}
        mediaType={media.mediaType}
        mediaUrl={media.mediaUrl}
        isMuted={media.isMuted}
        mediaError={media.mediaError}
        videoWrapperClassName="bg-[#0B0D11] border-b border-[#262A34] relative flex items-center justify-center"
        videoClassName="w-full max-h-[190px] object-contain bg-black cursor-pointer"
        onTogglePlay={media.onTogglePlay}
        onMediaLoadedMetadata={media.onMediaLoadedMetadata}
        onMediaPlayStateChange={media.onMediaPlayStateChange}
        onMediaEnded={media.onMediaEnded}
        onMediaError={media.onMediaError}
      />

      {media.mediaError ? (
        <div className="p-3.5 bg-[#13161C] border-b border-[#262A34] space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
            <div className="min-w-0 text-xs leading-relaxed">
              <p className="font-semibold text-[#F1F5F9]">
                Chưa tìm thấy file media:{' '}
                <span className="font-mono text-[#FDA4AF]">{media.mediaFileName}</span>
              </p>
              <p className="text-[#94A3B8] mt-0.5">
                {media.isLocalSource
                  ? 'Không thể phát file đã chọn. Hãy thử chọn lại file .mp3 hoặc .mp4 hợp lệ.'
                  : `Thả file "${media.mediaFileName}" vào thư mục public/lessons/${media.folderName ?? 'sample-01'}/ hoặc chọn cặp file trực tiếp từ máy.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={media.onOpenLocalModal}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#181B22] hover:bg-[#232834] border border-[#262A34] text-xs font-semibold text-[#A5B4FC] hover:text-white transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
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

      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-[#94A3B8]">
          <span className="font-mono font-semibold text-white tabular-nums">
            {completedCount}/{media.totalSegments}
          </span>
          <span>câu đã làm</span>
        </div>

        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <CheckCircle2
            className={`w-3.5 h-3.5 ${averageAccuracy !== null ? 'text-[#10B981]' : 'text-[#64748B]'}`}
          />
          <span
            className={`font-mono font-semibold tabular-nums ${
              averageAccuracy !== null ? 'text-[#10B981]' : 'text-[#94A3B8]'
            }`}
          >
            {averageAccuracy !== null ? `${averageAccuracy}%` : '--%'}
          </span>
          <span className="text-[#94A3B8]">Chính xác</span>
        </div>
      </div>
    </section>
  );
}
