import { Languages, Menu, Repeat, Speech } from 'lucide-react';
import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PlaybackMode, PlaybackSpeed } from '../types/lesson';

export interface MediaSettingsControlProps {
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

interface MediaSettingsMenuProps extends MediaSettingsControlProps {
  variant: 'desktop' | 'mobile';
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 0.75, 1, 1.25, 1.5];
const MODE_OPTIONS: { value: PlaybackMode; label: string }[] = [
  { value: 'stop_at_end', label: 'Dừng cuối câu' },
  { value: 'continuous', label: 'Chạy liên tục' },
];
const ESTIMATED_HEIGHT = 216;
const MARGIN = 12;
const GAP = 8;
const INACTIVE_TOGGLE =
  'bg-surface-inset text-ink-muted border border-hairline hover:text-ink hover:bg-surface';
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export function MediaSettingsMenu(props: MediaSettingsMenuProps) {
  const {
    variant, showIPA, showTranslation, isRepeat, playbackMode, playbackSpeed,
    onToggleIPA, onToggleTranslation, onToggleRepeat, onChangePlaybackMode, onChangeSpeed,
  } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const hasActiveIndicator = isRepeat || playbackSpeed !== 1;
  const isMobile = variant === 'mobile';

  const computePosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const right = Math.max(MARGIN, window.innerWidth - rect.right);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < ESTIMATED_HEIGHT + GAP && rect.top > spaceBelow;
    setMenuStyle(
      openUpward
        ? { right, bottom: Math.max(MARGIN, window.innerHeight - rect.top + GAP) }
        : { right, top: Math.max(MARGIN, rect.bottom + GAP) },
    );
  }, []);

  const handleToggleOpen = () => {
    if (!isOpen) computePosition();
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target || buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onDismiss = (e: Event) => {
      if (e.target instanceof Node && panelRef.current?.contains(e.target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss, true);
    };
  }, [isOpen]);

  const toggleItems = [
    { label: 'IPA', active: showIPA, onClick: onToggleIPA, icon: Speech, activeCls: 'bg-cta text-cta-fg border border-transparent shadow-xs', flex: 'flex-1' },
    { label: 'Dịch nghĩa', active: showTranslation, onClick: onToggleTranslation, icon: Languages, activeCls: 'bg-pastel-mint text-pastel-mint-fg border border-correct/35', flex: 'flex-[1.35]' },
    { label: 'Repeat', active: isRepeat, onClick: onToggleRepeat, icon: Repeat, activeCls: 'bg-pastel-lavender text-pastel-lavender-fg border border-accent/40', flex: 'flex-[1.1]' },
  ];

  const panel = isOpen ? (
    <div
      ref={panelRef}
      role="dialog"
      data-no-lookup="true"
      aria-label="Cài đặt luyện đọc"
      style={menuStyle}
      className="fixed z-[999] w-[280px] max-w-[calc(100vw-24px)] bg-surface border border-hairline rounded-2xl p-3 shadow-2xl space-y-2.5 select-none"
    >
      <div className="flex items-center gap-1.5">
        {toggleItems.map(({ label, active, onClick, icon: Icon, activeCls, flex }) => (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`${flex} min-h-[40px] px-2 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${FOCUS_RING} ${active ? activeCls : INACTIVE_TOGGLE}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1 bg-surface-inset border border-hairline rounded-xl p-1" role="group" aria-label="Chế độ phát câu">
        {MODE_OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={playbackMode === value}
            onClick={() => onChangePlaybackMode(value)}
            className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              playbackMode === value
                ? 'bg-surface text-ink border border-hairline shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-1 bg-surface-inset border border-hairline rounded-xl p-1" role="group" aria-label="Tốc độ phát">
        {SPEED_OPTIONS.map((speed) => {
          const isSelected = playbackSpeed === speed;
          return (
            <button
              key={speed}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChangeSpeed(speed)}
              className={`min-h-[34px] px-1 py-1 rounded-lg font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${FOCUS_RING} ${
                isSelected
                  ? 'bg-cta text-cta-fg shadow-xs'
                  : 'text-ink-muted hover:text-ink hover:bg-surface/70'
              }`}
            >
              {speed === 1 ? '1.0x' : `${speed}x`}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggleOpen}
        aria-label="Tùy chọn luyện đọc"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`relative ${isMobile ? 'w-10 h-10 rounded-xl' : 'w-9 h-9 rounded-lg'} flex items-center justify-center shrink-0 transition-colors cursor-pointer ${FOCUS_RING} ${
          isOpen
            ? 'bg-surface-inset text-ink border border-hairline shadow-xs'
            : 'text-ink-subtle hover:text-ink hover:bg-surface-inset'
        }`}
      >
        <Menu className="w-4 h-4" />
        {hasActiveIndicator && (
          <span aria-hidden="true" className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
        )}
      </button>
      {panel && typeof document !== 'undefined' ? createPortal(panel, document.body) : null}
    </>
  );
}
