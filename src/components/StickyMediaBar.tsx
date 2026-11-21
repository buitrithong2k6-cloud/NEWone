import { AlertTriangle, FolderOpen, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { RefObject } from 'react';
import { MediaType, PlaybackSpeed } from '../types/lesson';
import { formatClock } from '../utils/syncEngine';

interface StickyMediaBarProps {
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
  playbackSpeed: PlaybackSpeed;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeekToTime: (seconds: number) => void;
  onMediaLoadedMetadata: (durationSeconds: number) => void;
  onMediaPlayStateChange: (playing: boolean) => void;
  onMediaEnded: () => void;
  onMediaError: () => void;
  onOpenLocalModal: () => void;
}

export function StickyMediaBar({
  mediaRef,
  mediaType,
  mediaUrl,
  mediaFileName,
  folderName,
  isLocalSource,
  activeSegmentIndex,
  totalSegments,
  isPlaying,
  isMuted,
  mediaError,
  currentTime,
  duration,
  playbackSpeed,
  onTogglePlay,
  onToggleMute,
  onSeekToTime,
  onMediaLoadedMetadata,
  onMediaPlayStateChange,
  onMediaEnded,
  onMediaError,
  onOpenLocalModal,
}: StickyMediaBarProps) {
  const safeDuration = duration > 0 ? duration : 0;
  const clampedTime = safeDuration > 0 ? Math.min(currentTime, safeDuration) : currentTime;

  const setAudioRef = (el: HTMLAudioElement | null) => {
    mediaRef.current = el;
  };

  const setVideoRef = (el: HTMLVideoElement | null) => {
    mediaRef.current = el;
  };

  return (
    <section
      aria-label="Trình phát Media ghim trên Mobile"
      className="sticky top-0 z-20 shrink-0 bg-[#13161C] border-b border-[#262A34]"
    >
      {/* Hidden <audio> element OR compact ~190px video viewport */}
      {mediaType === 'audio' ? (
        <audio
          key={mediaUrl}
          ref={setAudioRef}
          src={mediaUrl}
          preload="metadata"
          muted={isMuted}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              onMediaLoadedMetadata(dur);
            }
          }}
          onPlay={() => onMediaPlayStateChange(true)}
          onPause={() => onMediaPlayStateChange(false)}
          onEnded={onMediaEnded}
          onError={onMediaError}
        />
      ) : !mediaError ? (
        <div className="w-full h-[190px] max-h-[200px] bg-black border-b border-[#262A34] flex items-center justify-center overflow-hidden">
          <video
            key={mediaUrl}
            ref={setVideoRef}
            src={mediaUrl}
            playsInline
            preload="metadata"
            muted={isMuted}
            onClick={onTogglePlay}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) {
                onMediaLoadedMetadata(dur);
              }
            }}
            onPlay={() => onMediaPlayStateChange(true)}
            onPause={() => onMediaPlayStateChange(false)}
            onEnded={onMediaEnded}
            onError={onMediaError}
            className="w-full h-full object-contain cursor-pointer"
          />
        </div>
      ) : null}

      {/* Slim ~64px playback strip OR compact missing-media notice */}
      {mediaError ? (
        <div className="min-h-[64px] px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
            <div className="min-w-0 text-[11px] leading-snug">
              <p className="font-semibold text-[#F1F5F9] truncate">
                Thiếu file: <span className="font-mono text-[#FDA4AF]">{mediaFileName}</span>
              </p>
              <p className="text-[#94A3B8] truncate">
                {isLocalSource
                  ? 'Hãy chọn lại cặp file .mp3/.mp4 + .json'
                  : `Thêm vào public/lessons/${folderName ?? 'sample-01'}/`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenLocalModal}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#181B22] border border-[#262A34] text-xs font-semibold text-[#A5B4FC] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Mở từ máy</span>
          </button>
        </div>
      ) : (
        <div className="min-h-[64px] px-3 py-2 flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát câu hiện tại'}
            className="w-11 h-11 rounded-full bg-[#6366F1] hover:bg-[#5457E5] active:scale-[0.96] text-white flex items-center justify-center shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1]"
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
                #{activeSegmentIndex}/{totalSegments} ·{' '}
                {playbackSpeed === 1 ? '1.0x' : `${playbackSpeed}x`}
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

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#262A34]/70 shrink-0 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      )}
    </section>
  );
}
