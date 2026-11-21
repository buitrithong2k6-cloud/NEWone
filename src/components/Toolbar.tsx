import { Languages, Repeat, Speech } from 'lucide-react';
import { PlaybackMode, PlaybackSpeed } from '../types/lesson';

interface ToolbarProps {
  showIPA: boolean;
  showTranslation: boolean;
  isRepeat: boolean;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  onToggleIPA: () => void;
  onToggleTranslation: () => void;
  onToggleRepeat: () => void;
  onChangePlaybackMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 0.75, 1, 1.25, 1.5];

export function Toolbar({
  showIPA,
  showTranslation,
  isRepeat,
  playbackMode,
  playbackSpeed,
  onToggleIPA,
  onToggleTranslation,
  onToggleRepeat,
  onChangePlaybackMode,
  onChangeSpeed,
}: ToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Thanh công cụ luyện đọc"
      className="bg-[#181B22] border border-[#262A34] rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2 shrink-0"
    >
      {/* Left display & loop controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={showIPA}
          onClick={onToggleIPA}
          className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            showIPA
              ? 'bg-[#6366F1] text-white'
              : 'bg-[#12151B] text-[#94A3B8] border border-[#262A34] hover:text-white'
          }`}
        >
          <Speech className="w-4 h-4" />
          <span>IPA</span>
        </button>

        <button
          type="button"
          aria-pressed={showTranslation}
          onClick={onToggleTranslation}
          className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            showTranslation
              ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40'
              : 'bg-[#12151B] text-[#94A3B8] border border-[#262A34] hover:text-white'
          }`}
        >
          <Languages className="w-4 h-4" />
          <span>Dịch nghĩa</span>
        </button>

        <button
          type="button"
          aria-pressed={isRepeat}
          onClick={onToggleRepeat}
          className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            isRepeat
              ? 'bg-[#6366F1]/18 text-[#A5B4FC] border border-[#6366F1]/50'
              : 'bg-[#12151B] text-[#94A3B8] border border-[#262A34] hover:text-white'
          }`}
        >
          <Repeat className="w-4 h-4" />
          <span>Repeat</span>
        </button>

        {/* PlaybackMode segmented switch: Dừng cuối câu / Chạy liên tục */}
        <div
          className="flex items-center gap-1 bg-[#12151B] border border-[#262A34] rounded-xl p-1"
          role="group"
          aria-label="Chế độ phát câu"
        >
          <button
            type="button"
            aria-pressed={playbackMode === 'stop_at_end'}
            onClick={() => onChangePlaybackMode('stop_at_end')}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              playbackMode === 'stop_at_end'
                ? 'bg-[#262A34] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Dừng cuối câu
          </button>
          <button
            type="button"
            aria-pressed={playbackMode === 'continuous'}
            onClick={() => onChangePlaybackMode('continuous')}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              playbackMode === 'continuous'
                ? 'bg-[#262A34] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Chạy liên tục
          </button>
        </div>
      </div>

      {/* Right speed selector (0.5x – 1.5x) */}
      <div
        className="flex items-center gap-1 bg-[#12151B] border border-[#262A34] rounded-xl p-1"
        role="group"
        aria-label="Tốc độ phát"
      >
        {SPEED_OPTIONS.map((speed) => {
          const isSelected = playbackSpeed === speed;
          return (
            <button
              key={speed}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChangeSpeed(speed)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
                isSelected
                  ? 'bg-[#6366F1] text-white'
                  : 'text-[#94A3B8] hover:text-white hover:bg-[#262A34]/60'
              }`}
            >
              {speed === 1 ? '1.0x' : `${speed}x`}
            </button>
          );
        })}
      </div>
    </div>
  );
}
