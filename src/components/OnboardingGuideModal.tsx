import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Compass, Lightbulb, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import type { AppMode } from '../types/vocab';
import {
  MODE_DISPLAY_LABELS,
  QUICK_TIPS_BY_MODE,
} from './guide/guideContent';

export interface OnboardingGuideModalProps {
  isOpen: boolean;
  currentMode: AppMode;
  autoToursEnabled: boolean;
  onClose: () => void;
  onStartCurrentScreenTour: () => void;
  onStartHeaderTour: () => void;
  onToggleAutoTours: () => void;
  onResetAllTours: () => void;
}

export function OnboardingGuideModal({
  isOpen,
  currentMode,
  autoToursEnabled,
  onClose,
  onStartCurrentScreenTour,
  onStartHeaderTour,
  onToggleAutoTours,
  onResetAllTours,
}: OnboardingGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const modeLabel = MODE_DISPLAY_LABELS[currentMode];
  const quickTips = QUICK_TIPS_BY_MODE[currentMode];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trợ giúp nhanh · ${modeLabel}`}
      data-no-lookup="true"
      onClick={onClose}
      className="fixed inset-0 z-[1000] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 select-none transition-opacity duration-150 motion-reduce:transition-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3.5"
      >
        {/* 1-line Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-pastel-lavender text-pastel-lavender-fg inline-flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <h2 className="text-[15px] sm:text-base font-bold text-ink tracking-tight truncate">
              Trợ giúp nhanh · {modeLabel}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trợ giúp nhanh"
            className="es-pressable min-h-[44px] min-w-[44px] -mr-1 rounded-xl border border-border-hairline bg-surface hover:bg-surface-inset text-ink-muted hover:text-ink inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 Spotlight CTAs */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onStartCurrentScreenTour}
            className="es-pressable w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover text-cta-fg text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Play className="w-4 h-4 shrink-0 fill-current" />
            <span>Chỉ dẫn từng nút màn hình này</span>
          </button>

          <button
            type="button"
            onClick={onStartHeaderTour}
            className="es-pressable w-full min-h-[44px] px-4 py-2 rounded-2xl bg-surface-inset hover:bg-canvas border border-border-hairline text-ink text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Compass className="w-4 h-4 text-accent shrink-0" />
            <span>Tour thanh công cụ chính</span>
          </button>
        </div>

        {/* 3 Ultra-short Practical Tips */}
        <section
          aria-label="Mẹo nhanh"
          className="rounded-2xl bg-canvas border border-border-hairline p-3.5 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <Lightbulb className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>Mẹo nhanh</span>
          </div>
          <ul className="space-y-1.5 text-xs text-ink-muted leading-snug">
            {quickTips.map((tip) => (
              <li key={tip} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent/70 shrink-0"
                />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Bottom Auto-Tour Toggle & Reset Row */}
        <div className="pt-2.5 border-t border-border-hairline flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={autoToursEnabled}
            onClick={onToggleAutoTours}
            className="es-pressable min-h-[38px] px-1.5 py-1 rounded-xl inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer transition-colors hover:bg-surface-inset focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <span
              aria-hidden="true"
              className={`w-8 h-4.5 rounded-full p-0.5 inline-flex items-center transition-colors duration-150 shrink-0 ${
                autoToursEnabled ? 'bg-accent justify-end' : 'bg-border-hairline justify-start'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-surface shadow-xs block" />
            </span>
            <span className="text-left leading-tight">Tự động hướng dẫn chế độ mới</span>
            <span className="text-[11px] font-semibold text-ink-subtle">
              ({autoToursEnabled ? 'Bật' : 'Tắt'})
            </span>
          </button>

          <button
            type="button"
            onClick={onResetAllTours}
            className="es-pressable min-h-[38px] px-2.5 py-1.5 rounded-xl bg-surface-inset hover:bg-canvas border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Chạy lại từ đầu</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
