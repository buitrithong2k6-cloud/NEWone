import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { RefObject } from 'react';
import { MediaType } from '../types/lesson';
import { formatClock } from '../utils/syncEngine';
import { MediaSettingsControlProps, MediaSettingsMenu } from './MediaSettingsMenu';

export interface SharedMediaPlayerProps extends MediaSettingsControlProps {
  mediaRef: RefObject<HTMLMediaElement | null>;
  mediaType: MediaType;
  mediaUrl: string;
  mediaFileName: string;
  folderName?: string;
  isLocalSource: boolean;
  activeSegmentIndex: number;
  totalSegments: number;
  isPlaying: boolean;
  isMuted: boolean;
  mediaError: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeekToTime: (seconds: number) => void;
  onMediaLoadedMetadata: (durationSeconds: number) => void;
  onMediaPlayStateChange: (playing: boolean) => void;
  onMediaEnded: () => void;
  onMediaError: () => void;
  onOpenLocalModal: () => void;
}

interface HtmlMediaElementProps {
  mediaRef: RefObject<HTMLMediaElement | null>;
  mediaType: MediaType;
  mediaUrl: string;
  isMuted: boolean;
  mediaError: boolean;
  videoWrapperClassName: string;
  videoClassName: string;
  onTogglePlay: () => void;
  onMediaLoadedMetadata: (durationSeconds: number) => void;
  onMediaPlayStateChange: (playing: boolean) => void;
  onMediaEnded: () => void;
  onMediaError: () => void;
}

export function HtmlMediaElement({
  mediaRef,
  mediaType,
  mediaUrl,
  isMuted,
  mediaError,
  videoWrapperClassName,
  videoClassName,
  onTogglePlay,
  onMediaLoadedMetadata,
  onMediaPlayStateChange,
  onMediaEnded,
  onMediaError,
}: HtmlMediaElementProps) {
  const handleLoadedMetadata = (dur: number) => {
    if (Number.isFinite(dur) && dur > 0) {
      onMediaLoadedMetadata(dur);
    }
  };

  if (mediaType === 'audio') {
    return (
      <audio
        key={mediaUrl}
        ref={(el) => {
          mediaRef.current = el;
        }}
        src={mediaUrl}
        preload="metadata"
        muted={isMuted}
        onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget.duration)}
        onPlay={() => onMediaPlayStateChange(true)}
        onPause={() => onMediaPlayStateChange(false)}
        onEnded={onMediaEnded}
        onError={onMediaError}
      />
    );
  }

  if (mediaError) return null;

  return (
    <div className={videoWrapperClassName}>
      <video
        key={mediaUrl}
        ref={(el) => {
          mediaRef.current = el;
        }}
        src={mediaUrl}
        playsInline
        preload="metadata"
        muted={isMuted}
        onClick={onTogglePlay}
        onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget.duration)}
        onPlay={() => onMediaPlayStateChange(true)}
        onPause={() => onMediaPlayStateChange(false)}
        onEnded={onMediaEnded}
        onError={onMediaError}
        className={videoClassName}
      />
    </div>
  );
}

interface MediaTransportBarProps extends MediaSettingsControlProps {
  variant: 'desktop' | 'mobile';
  activeSegmentIndex: number;
  totalSegments: number;
  isPlaying: boolean;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeekToTime: (seconds: number) => void;
}

export function MediaTransportBar({
  variant,
  activeSegmentIndex,
  totalSegments,
  isPlaying,
  isMuted,
  currentTime,
  duration,
  playbackSpeed,
  onTogglePlay,
  onToggleMute,
  onSeekToTime,
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
}: MediaTransportBarProps) {
  const safeDuration = duration > 0 ? duration : 0;
  const clampedTime = safeDuration > 0 ? Math.min(currentTime, safeDuration) : currentTime;
  const speedText = playbackSpeed === 1 ? '1.0x' : `${playbackSpeed}x`;
  const isMobile = variant === 'mobile';

  return (
    <div
      className={
        isMobile
          ? 'min-h-[64px] px-3 py-2 flex items-center gap-3'
          : 'px-3.5 py-3 bg-[#13161C] border-b border-[#262A34] flex items-center gap-3'
      }
    >
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Tạm dừng' : 'Phát câu hiện tại'}
        className={`${
          isMobile ? 'w-11 h-11' : 'w-10 h-10'
        } rounded-full bg-[#6366F1] hover:bg-[#5457E5] active:scale-[0.96] text-white flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]`}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
          <span className="font-mono tabular-nums">
            <strong className="text-[#F1F5F9] font-medium">{formatClock(clampedTime)}</strong> /{' '}
            {formatClock(safeDuration)}
          </span>
          <span className="font-mono tabular-nums text-[#818CF8] whitespace-nowrap">
            {isMobile
              ? `#${activeSegmentIndex}/${totalSegments} · ${speedText}`
              : `Câu #${activeSegmentIndex} · ${speedText}`}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={safeDuration > 0 ? safeDuration : 1}
          step={0.05}
          value={Math.min(clampedTime, safeDuration > 0 ? safeDuration : 1)}
          disabled={safeDuration <= 0}
          onChange={(e) => onSeekToTime(Number(e.target.value))}
          aria-label="Tua thời gian phát"
          className="w-full h-1.5 rounded-full appearance-none bg-[#262A34] accent-[#6366F1] cursor-pointer disabled:opacity-40"
        />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className={`${
            isMobile ? 'w-10 h-10 rounded-xl' : 'w-9 h-9 rounded-lg'
          } flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#262A34]/70 shrink-0 transition-colors cursor-pointer`}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <MediaSettingsMenu
          variant={variant}
          showIPA={showIPA}
          showTranslation={showTranslation}
          isRepeat={isRepeat}
          playbackMode={playbackMode}
          playbackSpeed={playbackSpeed}
          onToggleIPA={onToggleIPA}
          onToggleTranslation={onToggleTranslation}
          onToggleRepeat={onToggleRepeat}
          onChangePlaybackMode={onChangePlaybackMode}
          onChangeSpeed={onChangeSpeed}
        />
      </div>
    </div>
  );
}
