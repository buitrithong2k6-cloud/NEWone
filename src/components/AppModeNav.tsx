import { AudioLines, BookOpen, Cloud, Headphones, Settings } from 'lucide-react';
import { AppMode } from '../types/vocab';

interface AppModeNavProps {
  activeMode: AppMode;
  dueCount: number;
  hasCustomApiKey: boolean;
  onChangeMode: (mode: AppMode) => void;
  onOpenSyncModal: () => void;
  onOpenApiKeyModal: () => void;
}

export function AppModeNav({
  activeMode,
  dueCount,
  hasCustomApiKey,
  onChangeMode,
  onOpenSyncModal,
  onOpenApiKeyModal,
}: AppModeNavProps) {
  return (
    <header className="shrink-0 border-b border-[#232938] bg-[#0F1219] pt-[env(safe-area-inset-top)]">
      <div className="min-h-14 md:min-h-16 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-4">
        {/* Left: Brand Logo + Title (hides text on very narrow <380px screens to prevent crowding) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7C83FF] to-[#5B5FEF] shadow-[0_0_20px_rgba(124,131,255,0.28)] flex items-center justify-center shrink-0 text-white"
            aria-hidden="true"
          >
            <AudioLines className="w-5 h-5" />
          </div>
          <div className="hidden min-[380px]:flex flex-col leading-tight">
            <span className="text-[14px] sm:text-[16px] md:text-[17px] font-bold tracking-tight text-white whitespace-nowrap">
              English Studio
            </span>
            <span className="hidden md:inline text-[11px] font-medium text-[#7B8499] whitespace-nowrap">
              Shadowing &amp; Lexicon
            </span>
          </div>
        </div>

        {/* Center: Mode Switcher (Shadowing | Từ vựng [dueCount]) */}
        <nav
          aria-label="Chuyển đổi không gian học"
          className="flex items-center p-1 rounded-xl bg-[#161A23] border border-[#262C3A] shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeMode('shadowing')}
            aria-pressed={activeMode === 'shadowing'}
            className={`min-h-[36px] px-3 sm:px-4 rounded-lg text-[13px] sm:text-sm font-semibold transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C83FF] ${
              activeMode === 'shadowing'
                ? 'bg-[#6366F1] text-white shadow-[0_2px_12px_rgba(99,102,241,0.35)]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 hidden sm:inline shrink-0" aria-hidden="true" />
            <span>Shadowing</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeMode('vocab')}
            aria-pressed={activeMode === 'vocab'}
            className={`min-h-[36px] px-3 sm:px-4 rounded-lg text-[13px] sm:text-sm font-semibold transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C83FF] ${
              activeMode === 'vocab'
                ? 'bg-[#6366F1] text-white shadow-[0_2px_12px_rgba(99,102,241,0.35)]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 hidden sm:inline shrink-0" aria-hidden="true" />
            <span>Từ vựng</span>
            {dueCount > 0 && (
              <span
                className={`ml-0.5 px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold leading-none tabular-nums ${
                  activeMode === 'vocab'
                    ? 'bg-[#0F1219]/40 text-white'
                    : 'bg-[#7C83FF]/20 text-[#A5B4FC]'
                }`}
                title={`${dueCount} thẻ đến hạn ôn`}
              >
                {dueCount}
              </span>
            )}
          </button>
        </nav>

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
