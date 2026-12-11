import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  BookOpenCheck,
  BookOpenText,
  Check,
  ChevronDown,
  Cloud,
  Headphones,
  HelpCircle,
  Moon,
  PenLine,
  Settings,
  Sun,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { AppMode } from '../types/vocab';
import type { ThemeMode } from '../hooks/useTheme';
import type { CloudSyncStatus } from '../hooks/useAuthSync';

interface AppModeNavProps {
  activeMode: AppMode;
  dueCount: number;
  hasCustomApiKey: boolean;
  theme: ThemeMode;
  user: User | null;
  syncStatus: CloudSyncStatus;
  onChangeMode: (mode: AppMode) => void;
  onOpenSyncModal: () => void;
  onOpenApiKeyModal: () => void;
  onOpenOnboarding: () => void;
  onToggleTheme: () => void;
}

const MODE_OPTIONS: Array<{
  id: AppMode;
  label: string;
  desc: string;
  Icon: typeof Headphones;
}> = [
  {
    id: 'shadowing',
    label: 'Shadowing',
    desc: 'Nghe nhại & chấm phát âm',
    Icon: Headphones,
  },
  {
    id: 'reading',
    label: 'Reading',
    desc: 'Đọc hiểu & làm đề bấm giờ',
    Icon: BookOpenText,
  },
  {
    id: 'grammar',
    label: 'Ngữ pháp',
    desc: 'Luyện đề 3 dạng & gia sư AI',
    Icon: BookOpenCheck,
  },
  {
    id: 'writing',
    label: 'Writing',
    desc: 'Dịch Việt – Anh 3 đoạn',
    Icon: PenLine,
  },
  {
    id: 'vocab',
    label: 'Từ vựng',
    desc: 'Flashcard SRS & Kho từ',
    Icon: BookOpen,
  },
];

export function AppModeNav({
  activeMode,
  dueCount,
  hasCustomApiKey,
  theme,
  user,
  syncStatus,
  onChangeMode,
  onOpenSyncModal,
  onOpenApiKeyModal,
  onOpenOnboarding,
  onToggleTheme,
}: AppModeNavProps) {
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; width?: number }>({ top: 0, left: 0 });

  const avatarUrl =
    typeof user?.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : typeof user?.user_metadata?.picture === 'string'
        ? user.user_metadata.picture
        : null;
  const displayName =
    typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : user?.email || 'U';
  const avatarInitial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  const syncDotClass =
    syncStatus === 'syncing'
      ? 'bg-amber-400 animate-pulse'
      : syncStatus === 'offline'
        ? 'bg-zinc-400'
        : syncStatus === 'error'
          ? 'bg-rose-500'
          : 'bg-emerald-500';

  const syncTitle =
    syncStatus === 'syncing'
      ? 'Đang đồng bộ đám mây...'
      : syncStatus === 'offline'
        ? 'Đang ngoại tuyến (lưu trên máy)'
        : syncStatus === 'error'
          ? 'Đồng bộ gặp sự cố — bấm để kiểm tra'
          : 'Đã đồng bộ với Google Cloud';

  const currentOption =
    MODE_OPTIONS.find((item) => item.id === activeMode) ?? MODE_OPTIONS[0];
  const CurrentIcon = currentOption.Icon;

  const updateMenuPosition = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuStyle({
        top: rect.bottom + 8,
        left: rect.left,
        width: Math.max(rect.width, 240),
      });
    }
  };

  const handleToggleMenu = () => {
    if (!isMenuOpen) {
      updateMenuPosition();
    }
    setIsMenuOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isMenuOpen) return;

    updateMenuPosition();

    const handleResizeOrScroll = () => {
      updateMenuPosition();
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleSelectMode = (nextMode: AppMode) => {
    setIsMenuOpen(false);
    onChangeMode(nextMode);
  };

  return (
    <header data-no-lookup="true" className="shrink-0 border-b border-border-hairline bg-surface/90 backdrop-blur-md shadow-[var(--es-shadow-card)] pt-[env(safe-area-inset-top)] select-none relative z-40">
      <div className="min-h-14 md:min-h-16 py-1 [@media(max-height:500px)]:min-h-11 [@media(max-height:500px)]:py-0.5 px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-1 sm:gap-2 md:gap-4 transition-all duration-150">
        {/* Left: Logo + Brand + Integrated Mode Switcher Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <img
            src="/icons/app-icon.png?v=2"
            alt="English Studio"
            className="w-9 h-9 [@media(max-height:500px)]:w-8 [@media(max-height:500px)]:h-8 rounded-xl object-cover shrink-0 shadow-[var(--es-shadow-card)]"
          />

          <div className="hidden md:flex flex-col leading-tight shrink-0">
            <span className="text-[16px] lg:text-[17px] font-bold tracking-tight text-ink whitespace-nowrap">
              English Studio
            </span>
            <span className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
              AI Language Lab
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden md:inline text-ink-subtle text-lg font-light select-none"
          >
            /
          </span>

          {/* Integrated Mode Switcher Pill */}
          <div className="relative min-w-0">
            <button
              ref={buttonRef}
              type="button"
              data-tour="mode-nav"
              onClick={handleToggleMenu}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              aria-label="Chuyển đổi kỹ năng học"
              className={`es-pressable relative min-h-[36px] sm:min-h-[40px] [@media(max-height:500px)]:min-h-[34px] min-w-[36px] sm:min-w-[40px] max-w-full px-2.5 sm:px-3 py-1.5 [@media(max-height:500px)]:py-1 rounded-2xl border text-[13px] sm:text-sm font-semibold flex items-center gap-1 sm:gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                isMenuOpen
                  ? 'bg-surface-inset border-accent text-ink shadow-[var(--es-shadow-card)]'
                  : 'bg-surface border-border-hairline hover:border-accent/60 text-ink shadow-[var(--es-shadow-card)]'
              }`}
            >
              <CurrentIcon className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate">{currentOption.label}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-ink-subtle shrink-0 transition-transform duration-150 ${
                  isMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />

              {dueCount > 0 && activeMode !== 'vocab' && (
                <span
                  aria-label={`${dueCount} thẻ từ vựng đến hạn ôn`}
                  className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-correct ring-2 ring-surface"
                />
              )}
            </button>

            {isMenuOpen &&
              createPortal(
                <div
                  ref={menuRef}
                  role="menu"
                  aria-label="Danh sách kỹ năng"
                  data-no-lookup="true"
                  style={{
                    position: 'fixed',
                    top: menuStyle.top,
                    left: menuStyle.left,
                    minWidth: menuStyle.width || 256,
                  }}
                  className="rounded-2xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] p-1.5 z-[999] space-y-1 select-none"
                >
                  {MODE_OPTIONS.map((item) => {
                    const Icon = item.Icon;
                    const isActive = activeMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelectMode(item.id)}
                        className={`es-pressable w-full min-h-[40px] px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                          isActive
                            ? 'bg-accent/15 text-ink font-semibold'
                            : 'text-ink-muted hover:bg-surface-inset hover:text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              isActive
                                ? 'bg-accent text-cta-fg shadow-xs'
                                : 'bg-surface-inset border border-border-hairline text-ink-subtle'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold flex items-center gap-1.5">
                              <span>{item.label}</span>
                              {item.id === 'vocab' && dueCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-md bg-correct/20 text-correct font-mono text-[10px] font-bold leading-none tabular-nums">
                                  {dueCount}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-ink-muted truncate">{item.desc}</p>
                          </div>
                        </div>

                        {isActive && <Check className="w-4 h-4 text-accent shrink-0" />}
                      </button>
                    );
                  })}
                </div>,
                document.body
              )}
          </div>
        </div>

        {/* Right: Theme Toggle + Cloud Sync/Backup + API Settings Gear */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            data-tour="help-guide"
            onClick={onOpenOnboarding}
            aria-label="Hướng dẫn sử dụng"
            title="Hướng dẫn sử dụng"
            className="es-pressable min-h-[36px] sm:min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:h-8.5 [@media(max-height:500px)]:w-8.5 min-w-[36px] sm:min-w-[40px] w-9 h-9 sm:w-10 sm:h-10 rounded-xl border bg-surface border-border-hairline text-ink-subtle hover:text-ink hover:border-accent/50 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-tour="theme-toggle"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
            title={theme === 'dark' ? 'Chế độ Sáng' : 'Chế độ Tối'}
            className="es-pressable min-h-[36px] sm:min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:h-8.5 [@media(max-height:500px)]:w-8.5 min-w-[36px] sm:min-w-[40px] w-9 h-9 sm:w-10 sm:h-10 rounded-xl border bg-surface border-border-hairline text-ink-subtle hover:text-ink hover:border-accent/50 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
          </button>

          {user ? (
            <button
              type="button"
              data-tour="cloud-sync"
              onClick={onOpenSyncModal}
              aria-label={`Tài khoản ${user.email ?? ''} — ${syncTitle}`}
              title={`${user.email ?? displayName} · ${syncTitle}`}
              className="es-pressable relative min-h-[36px] sm:min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:h-8.5 [@media(max-height:500px)]:w-8.5 min-w-[36px] sm:min-w-[40px] w-9 h-9 sm:w-10 sm:h-10 rounded-xl border bg-surface border-border-hairline hover:border-accent/60 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              {avatarUrl && !avatarFailed ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full object-cover"
                />
              ) : (
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-pastel-lavender text-pastel-lavender-fg text-xs font-bold flex items-center justify-center">
                  {avatarInitial}
                </span>
              )}
              <span
                aria-hidden="true"
                className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full ring-2 ring-surface ${syncDotClass}`}
              />
            </button>
          ) : (
            <button
              type="button"
              data-tour="cloud-sync"
              onClick={onOpenSyncModal}
              aria-label="Đăng nhập Google & Đồng bộ đám mây"
              title="Đăng nhập Google & Đồng bộ"
              className="es-pressable relative min-h-[36px] sm:min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:h-8.5 min-w-[36px] sm:min-w-[40px] w-9 h-9 sm:w-auto sm:h-10 px-0 sm:px-3 rounded-xl border bg-surface border-border-hairline text-ink hover:border-accent/60 hover:bg-surface-inset flex items-center justify-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)]"
            >
              <Cloud className="w-4 h-4 text-accent shrink-0" />
              <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
                Đăng nhập
              </span>
              {syncStatus === 'offline' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 right-1 sm:static w-2 h-2 rounded-full bg-zinc-400"
                />
              )}
            </button>
          )}

          <button
            type="button"
            data-tour="settings"
            onClick={onOpenApiKeyModal}
            aria-label="Cài đặt Gemini API Key"
            title="Cài đặt Gemini API Key"
            className={`es-pressable min-h-[36px] sm:min-h-[40px] [@media(max-height:500px)]:min-h-[34px] [@media(max-height:500px)]:h-8.5 [@media(max-height:500px)]:w-8.5 min-w-[36px] sm:min-w-[40px] w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 shadow-[var(--es-shadow-card)] ${
              hasCustomApiKey
                ? 'bg-accent/15 border-accent/50 text-accent hover:bg-accent/25'
                : 'bg-surface border-border-hairline text-ink-subtle hover:text-ink hover:border-accent/50'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}