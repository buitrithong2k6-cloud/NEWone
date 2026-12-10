import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { SpotlightStep } from './guideContent';
import { findVisibleTourElement } from '../../hooks/useOnboardingGuide';

export interface SpotlightTourOverlayProps {
  isOpen: boolean;
  scopeLabel: string;
  steps: readonly SpotlightStep[];
  stepIndex: number;
  autoToursEnabled: boolean;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onFinish: () => void;
  onDisableAutoTours: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CoachmarkPosition {
  top: number;
  left: number;
  width: number;
  placement: 'below' | 'above';
}

const VIEWPORT_MARGIN = 12;
const TARGET_PADDING = 6;
const CARD_GAP = 12;
const MOBILE_MAX_CARD_WIDTH = 300;
const DESKTOP_MAX_CARD_WIDTH = 320;
const FALLBACK_CARD_HEIGHT = 176;

function isElementOutOfViewport(rect: DOMRect): boolean {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return rect.top < 0 || rect.bottom > vh || rect.left < 0 || rect.right > vw;
}

function measureElementRect(el: HTMLElement | null): SpotlightRect | null {
  if (!el || typeof window === 'undefined') return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) {
    return null;
  }

  const left = Math.max(4, rect.left - TARGET_PADDING);
  const top = Math.max(4, rect.top - TARGET_PADDING);
  const right = Math.min(vw - 4, rect.right + TARGET_PADDING);
  const bottom = Math.min(vh - 4, rect.bottom + TARGET_PADDING);

  return {
    top,
    left,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function computeCoachmarkPosition(
  targetRect: SpotlightRect,
  cardHeight: number,
): CoachmarkPosition {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxCardWidth = vw >= 640 ? DESKTOP_MAX_CARD_WIDTH : MOBILE_MAX_CARD_WIDTH;
  const width = Math.min(maxCardWidth, Math.max(240, vw - VIEWPORT_MARGIN * 2));
  const safeHeight = cardHeight > 0 ? cardHeight : FALLBACK_CARD_HEIGHT;

  const targetCenterX = targetRect.left + targetRect.width / 2;
  const idealLeft = targetCenterX - width / 2;
  const left = Math.min(
    Math.max(VIEWPORT_MARGIN, idealLeft),
    Math.max(VIEWPORT_MARGIN, vw - VIEWPORT_MARGIN - width),
  );

  const spaceBelow = vh - (targetRect.top + targetRect.height) - VIEWPORT_MARGIN;
  const spaceAbove = targetRect.top - VIEWPORT_MARGIN;

  let placement: 'below' | 'above' = 'below';
  let top = targetRect.top + targetRect.height + CARD_GAP;

  if (spaceBelow < safeHeight + CARD_GAP && spaceAbove > spaceBelow) {
    placement = 'above';
    top = targetRect.top - safeHeight - CARD_GAP;
  }

  const maxTop = Math.max(VIEWPORT_MARGIN, vh - VIEWPORT_MARGIN - safeHeight);
  top = Math.min(Math.max(VIEWPORT_MARGIN, top), maxTop);

  return { top, left, width, placement };
}

export function SpotlightTourOverlay({
  isOpen,
  scopeLabel,
  steps,
  stepIndex,
  autoToursEnabled,
  onNext,
  onPrev,
  onSkip,
  onFinish,
  onDisableAutoTours,
}: SpotlightTourOverlayProps) {
  const safeIndex = Math.min(Math.max(0, stepIndex), Math.max(0, steps.length - 1));
  const step = steps[safeIndex];
  const isLastStep = safeIndex >= steps.length - 1;

  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [cardHeight, setCardHeight] = useState<number>(FALLBACK_CARD_HEIGHT);
  const [viewportTick, setViewportTick] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const updateMeasurement = useCallback(() => {
    if (!isOpen || !step) {
      setTargetRect(null);
      return;
    }
    const targetEl = findVisibleTourElement(step.target);
    setTargetRect(measureElementRect(targetEl));
    setViewportTick((tick) => tick + 1);
  }, [isOpen, step]);

  useLayoutEffect(() => {
    if (!isOpen || !step) {
      setTargetRect(null);
      return;
    }

    const targetEl = findVisibleTourElement(step.target);
    const remeasureTimers: number[] = [];

    if (targetEl) {
      const initialRect = targetEl.getBoundingClientRect();
      if (isElementOutOfViewport(initialRect)) {
        targetEl.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest',
        });
        remeasureTimers.push(
          window.setTimeout(updateMeasurement, 140),
          window.setTimeout(updateMeasurement, 360),
        );
      }
    }

    updateMeasurement();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateMeasurement();
      });
      if (targetEl) {
        resizeObserver.observe(targetEl);
      }
      resizeObserver.observe(document.documentElement);
    }

    const handleViewportChange = () => {
      updateMeasurement();
    };

    window.addEventListener('resize', handleViewportChange, { passive: true });
    window.addEventListener('scroll', handleViewportChange, { capture: true, passive: true });

    return () => {
      for (const timerId of remeasureTimers) {
        window.clearTimeout(timerId);
      }
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [isOpen, step, safeIndex, updateMeasurement]);

  useLayoutEffect(() => {
    if (!isOpen || !cardRef.current) return;
    const node = cardRef.current;

    const measureCard = () => {
      const measured = node.getBoundingClientRect().height;
      if (measured > 0) {
        setCardHeight(measured);
      }
    };

    measureCard();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measureCard);
    observer.observe(node);
    return () => observer.disconnect();
  }, [isOpen, safeIndex]);

  const handlePrimaryAction = useCallback(() => {
    if (!isLastStep) {
      onNext();
      return;
    }
    onFinish();
  }, [isLastStep, onFinish, onNext]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        handlePrimaryAction();
      } else if (event.key === 'ArrowLeft') {
        if (safeIndex > 0) {
          event.preventDefault();
          onPrev();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, safeIndex, onPrev, onSkip, handlePrimaryAction]);

  if (!isOpen || !step || steps.length === 0 || typeof document === 'undefined') return null;

  void viewportTick;
  const position = targetRect ? computeCoachmarkPosition(targetRect, cardHeight) : null;

  const coachmarkCard = (
    <div
      ref={cardRef}
      role="region"
      aria-label={`Hướng dẫn bước ${safeIndex + 1} trên ${steps.length}: ${step.title}`}
      data-placement={position ? position.placement : 'center'}
      style={
        position
          ? {
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: position.width,
            }
          : undefined
      }
      className={`${
        position ? '' : 'w-full max-w-[300px] sm:max-w-[320px]'
      } pointer-events-auto rounded-2xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] p-3.5 sm:p-4 space-y-3 transition-all duration-200 ease-out motion-reduce:transition-none`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pastel-lavender text-pastel-lavender-fg inline-flex items-center gap-1 truncate">
            <span className="truncate">{scopeLabel}</span>
            <span aria-hidden="true" className="opacity-60">
              ·
            </span>
            <span className="font-mono tabular-nums shrink-0">
              {safeIndex + 1}/{steps.length}
            </span>
          </span>
          {steps.length > 1 && (
            <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
              {steps.map((item, idx) => (
                <span
                  key={item.id}
                  className={`h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none ${
                    idx === safeIndex
                      ? 'w-3.5 bg-accent'
                      : idx < safeIndex
                        ? 'w-1.5 bg-accent/45'
                        : 'w-1.5 bg-border-hairline'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSkip}
          aria-label="Bỏ qua hướng dẫn màn hình này"
          className="es-pressable min-h-[36px] px-2 py-1 -mr-1 rounded-xl text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-inset inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <span>Bỏ qua</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-1">
        <h3 className="text-sm sm:text-[15px] font-bold text-ink tracking-tight leading-snug">
          {step.title}
        </h3>
        <p className="text-xs sm:text-[13px] text-ink-muted leading-relaxed">
          {step.description}
        </p>
      </div>

      <div className="pt-0.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          {safeIndex > 0 ? (
            <button
              type="button"
              onClick={onPrev}
              className="es-pressable min-h-[42px] px-3 py-2 rounded-xl border border-border-hairline bg-surface-inset hover:bg-canvas text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Trước</span>
            </button>
          ) : autoToursEnabled ? (
            <button
              type="button"
              onClick={onDisableAutoTours}
              className="es-pressable min-h-[36px] px-1.5 py-1 rounded-lg text-[11px] font-medium text-ink-subtle hover:text-ink underline decoration-border-hairline underline-offset-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Tắt tự động
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="es-pressable min-h-[42px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-[var(--es-shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {isLastStep ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Xong</span>
              </>
            ) : (
              <>
                <span>Tiếp theo</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </>
            )}
          </button>
        </div>

        {safeIndex > 0 && autoToursEnabled && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={onDisableAutoTours}
              className="es-pressable px-1 py-0.5 rounded-md text-[11px] font-medium text-ink-subtle hover:text-ink underline decoration-border-hairline underline-offset-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Tắt tự động hướng dẫn
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(
    <div
      data-no-lookup="true"
      className="fixed inset-0 z-[950] select-none"
      aria-live="polite"
    >
      {targetRect && position ? (
        <>
          <div className="fixed inset-0 bg-transparent" aria-hidden="true" />

          <div
            aria-hidden="true"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow: '0 0 0 9999px rgba(28, 27, 24, 0.56)',
            }}
            className="fixed pointer-events-none rounded-xl border-2 border-accent/85 ring-4 ring-surface/30 transition-all duration-200 ease-out motion-reduce:transition-none"
          />

          {coachmarkCard}
        </>
      ) : (
        <div
          style={{ backgroundColor: 'rgba(28, 27, 24, 0.56)' }}
          className="fixed inset-0 flex items-center justify-center p-4"
        >
          {coachmarkCard}
        </div>
      )}
    </div>,
    document.body,
  );
}
