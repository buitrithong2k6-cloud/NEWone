import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Lightbulb,
  ListChecks,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppMode } from '../types/vocab';
import {
  DETAILED_GUIDE_BY_SECTION,
  GUIDE_SECTION_LABELS,
  GUIDE_SECTION_ORDER,
  MODE_DISPLAY_LABELS,
  QUICK_TIPS_BY_MODE,
  type GuideSectionId,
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

type ModalViewMode = 'quick' | 'detailed';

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
  const [viewMode, setViewMode] = useState<ModalViewMode>('quick');
  const [selectedSection, setSelectedSection] = useState<GuideSectionId>(currentMode);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedSection(currentMode);
  }, [isOpen, currentMode]);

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
  const detailedSection = DETAILED_GUIDE_BY_SECTION[selectedSection];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trợ giúp & Hướng dẫn · ${modeLabel}`}
      data-no-lookup="true"
      onClick={onClose}
      className="fixed inset-0 z-[1000] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-2.5 sm:p-4 select-none transition-opacity duration-150 motion-reduce:transition-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          viewMode === 'detailed' ? 'max-w-2xl' : 'max-w-md'
        } max-h-[88dvh] flex flex-col rounded-3xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 transition-[max-width] duration-200`}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-pastel-lavender text-pastel-lavender-fg inline-flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <h2 className="text-[15px] sm:text-base font-bold text-ink tracking-tight truncate">
              {viewMode === 'quick'
                ? `Trợ giúp nhanh · ${modeLabel}`
                : 'Hướng dẫn chi tiết & Ví dụ'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trợ giúp"
            className="es-pressable min-h-[44px] min-w-[44px] -mr-1 rounded-xl border border-border-hairline bg-surface hover:bg-surface-inset text-ink-muted hover:text-ink inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Mode Switcher: Tổng quan | Chi tiết & Ví dụ */}
        <div
          role="tablist"
          aria-label="Chế độ xem hướng dẫn"
          className="shrink-0 grid grid-cols-2 gap-1 p-1 mb-3.5 rounded-2xl bg-surface-inset border border-border-hairline"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'quick'}
            onClick={() => setViewMode('quick')}
            className={`es-pressable min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
              viewMode === 'quick'
                ? 'bg-surface text-ink shadow-[var(--es-shadow-card)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Tổng quan</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'detailed'}
            onClick={() => setViewMode('detailed')}
            className={`es-pressable min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
              viewMode === 'detailed'
                ? 'bg-surface text-ink shadow-[var(--es-shadow-card)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Chi tiết & Ví dụ</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-0.5">
          {viewMode === 'quick' ? (
            <>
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
                  <span>Mẹo nhanh · {modeLabel}</span>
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
            </>
          ) : (
            <>
              {/* Section Picker Pills (Chung + 5 modes) */}
              <div
                role="tablist"
                aria-label="Chọn phân hệ hướng dẫn"
                className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
              >
                {GUIDE_SECTION_ORDER.map((sectionId) => {
                  const isActive = selectedSection === sectionId;
                  return (
                    <button
                      key={sectionId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedSection(sectionId)}
                      className={`es-pressable min-h-[34px] px-3 py-1 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        isActive
                          ? 'bg-pastel-lavender text-pastel-lavender-fg border-accent/40'
                          : 'bg-surface-inset text-ink-muted border-border-hairline hover:text-ink'
                      }`}
                    >
                      {GUIDE_SECTION_LABELS[sectionId]}
                    </button>
                  );
                })}
              </div>

              {/* Summary */}
              <p className="text-xs sm:text-[13px] text-ink-muted leading-relaxed">
                {detailedSection.summary}
              </p>

              {/* Action / Button Breakdown */}
              <section
                aria-label="Các nút và thao tác chính"
                className="rounded-2xl bg-canvas border border-border-hairline p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <ListChecks className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>Các nút & thao tác nên biết</span>
                </div>
                <ul className="space-y-2.5">
                  {detailedSection.actions.map((item) => (
                    <li
                      key={item.label}
                      className="rounded-xl bg-surface border border-border-hairline p-2.5 space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-ink">{item.label}</span>
                        {item.afterSubmit && (
                          <span className="px-1.5 py-0.5 rounded-md bg-pastel-peach text-pastel-peach-fg text-[10px] font-semibold">
                            Hiện sau khi nộp / lật thẻ
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-accent/90">{item.where}</p>
                      <p className="text-xs text-ink-muted leading-relaxed">{item.action}</p>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Worked Example: Có sẵn -> Thứ tự -> Kết quả */}
              <section
                aria-label="Ví dụ thực hành"
                className="rounded-2xl bg-pastel-mint/45 border border-border-hairline p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <CheckCircle2 className="w-3.5 h-3.5 text-correct shrink-0" />
                  <span>Ví dụ thực hành · {detailedSection.example.title}</span>
                </div>

                <div className="rounded-xl bg-surface/90 border border-border-hairline p-2.5 space-y-1">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-accent">
                    1. Có sẵn
                  </span>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {detailedSection.example.preset}
                  </p>
                </div>

                <div className="rounded-xl bg-surface/90 border border-border-hairline p-2.5 space-y-1.5">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-accent">
                    2. Thứ tự thao tác
                  </span>
                  <ol className="space-y-1.5 text-xs text-ink leading-relaxed">
                    {detailedSection.example.steps.map((stepText, idx) => (
                      <li key={stepText} className="flex items-start gap-2">
                        <span className="mt-0.5 w-4.5 h-4.5 rounded-full bg-pastel-lavender text-pastel-lavender-fg font-mono text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span>{stepText}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-xl bg-surface/90 border border-border-hairline p-2.5 space-y-1">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-correct">
                    3. Kết quả
                  </span>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {detailedSection.example.outcome}
                  </p>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Bottom Auto-Tour Toggle & Reset Row */}
        <div className="shrink-0 mt-3 pt-2.5 border-t border-border-hairline flex flex-wrap items-center justify-between gap-2">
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

