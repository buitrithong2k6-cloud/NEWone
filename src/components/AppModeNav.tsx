import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Cloud,
  Headphones,
  PenLine,
  Settings,
} from 'lucide-react';
import { AppMode } from '../types/vocab';

interface AppModeNavProps {
  activeMode: AppMode;
  dueCount: number;
  hasCustomApiKey: boolean;
  onChangeMode: (mode: AppMode) => void;
  onOpenSyncModal: () => void;
  onOpenApiKeyModal: () => void;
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
    id: 'vocab',
    label: 'Từ vựng',
    desc: 'Flashcard SRS & Kho từ',
    Icon: BookOpen,
  },
  {
    id: 'writing',
    label: 'Writing',
    desc: 'Dịch Việt – Anh 3 đoạn',
    Icon: PenLine,
  },
];

export function AppModeNav({
  activeMode,
  dueCount,
  hasCustomApiKey,
  onChangeMode,
  onOpenSyncModal,
  onOpenApiKeyModal,
}: AppModeNavProps) {
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const currentOption =
    MODE_OPTIONS.find((item) => item.id === activeMode) ?? MODE_OPTIONS[0];
  const CurrentIcon = currentOption.Icon;

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleSelectMode = (nextMode: AppMode) => {
    setIsMenuOpen(false);
    onChangeMode(nextMode);
  };

  return (
    <header data-no-lookup="true" className="shrink-0 border-b border-[#232938] bg-[#0F1219] pt-[env(safe-area-inset-top)] select-none">
      <div className="min-h-14 md:min-h-16 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-4">
        {/* Left: Logo + Brand + Integrated Mode Switcher Pill */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <img
            src="/icons/app-icon.png?v=2"
            alt="English Studio"
            className="w-9 h-9 rounded-xl object-cover shrink-0"
          />

          <div className="hidden md:flex flex-col leading-tight shrink-0">
            <span className="text-[16px] lg:text-[17px] font-bold tracking-tight text-white whitespace-nowrap">
              English Studio
            </span>
            <span className="text-[11px] font-medium text-[#7B8499] whitespace-nowrap">
              AI Language Lab
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden md:inline text-[#333C52] text-lg font-light select-none"
          >
            /
          </span>

          {/* Integrated Mode Switcher Pill */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              aria-label="Chuyển đổi kỹ năng học"
              className={`relative min-h-[38px] px-3 py-1.5 rounded-xl border text-[13px] sm:text-sm font-semibold transition-all duration-150 flex items-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF] ${
                isMenuOpen
                  ? 'bg-[#1C212E] border-[#6366F1] text-white'
                  : 'bg-[#161A23] border-[#262C3A] hover:border-[#6366F1]/60 text-white'
              }`}
            >
              <CurrentIcon className="w-4 h-4 text-[#818CF8] shrink-0" aria-hidden="true" />
              <span>{currentOption.label}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform duration-150 ${
                  isMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />

              {dueCount > 0 && activeMode !== 'vocab' && (
                <span
                  aria-label={`${dueCount} thẻ từ vựng đến hạn ôn`}
                  className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-[#0F1219]"
                />
              )}
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                aria-label="Danh sách kỹ năng"
                className="absolute left-0 mt-2 w-64 rounded-2xl bg-[#161A23] border border-[#262C3A] shadow-2xl p-1.5 z-50 space-y-1"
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
                      className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#6366F1]/18 text-white'
                          : 'text-[#CBD5E1] hover:bg-[#1E2330] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-[#6366F1] text-white'
                              : 'bg-[#0F1219] border border-[#262C3A] text-[#94A3B8]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold flex items-center gap-1.5">
                            <span>{item.label}</span>
                            {item.id === 'vocab' && dueCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-[#10B981]/20 text-[#34D399] font-mono text-[10px] font-bold leading-none tabular-nums">
                                {dueCount}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#7B8499] truncate">{item.desc}</p>
                        </div>
                      </div>

                      {isActive && <Check className="w-4 h-4 text-[#818CF8] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Cloud Sync/Backup + API Settings Gear */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSyncModal}
            aria-label="Đồng bộ Mã PIN, Sao lưu và Cài đặt App"
            title="Đồng bộ Mã PIN & Sao lưu"
            className="w-10 h-10 rounded-xl border bg-[#161A23] border-[#262C3A] text-[#94A3B8] hover:text-white hover:border-[#363E52] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF]"
          >
            <Cloud className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            aria-label="Cài đặt Gemini API Key"
            title="Cài đặt Gemini API Key"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C83FF] ${
              hasCustomApiKey
                ? 'bg-[#6366F1]/15 border-[#6366F1]/50 text-[#A5B4FC] hover:bg-[#6366F1]/25'
                : 'bg-[#161A23] border-[#262C3A] text-[#94A3B8] hover:text-white hover:border-[#363E52]'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}