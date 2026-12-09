import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Headphones,
  BookOpen,
  BookOpenCheck,
  BookOpenText,
  PenLine,
  Sparkles,
  Cloud,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';

interface OnboardingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    title: '5 Không gian học tập khép kín',
    subtitle: 'Bước 1/4',
    description: 'Chuyển đổi nhanh chóng giữa Shadowing (nghe nhại & chấm phát âm), Reading (đọc hiểu y khoa & luyện đề), Ngữ pháp (luyện đề 3 dạng câu hỏi, dịch câu tức thì & gia sư AI giải thích công thức), Writing (luyện dịch Việt - Anh 3 đoạn) và Từ vựng SRS (flashcard ôn tập thông minh) thông qua menu trên thanh điều hướng.',
    icon: Headphones,
    badgeColor: 'bg-blue-500/15 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    illustration: (
      <div className="flex flex-wrap justify-center gap-2.5 my-4">
        <div className="w-[calc(50%-0.3125rem)] sm:w-[calc(33.333%-0.45rem)] p-3 rounded-xl bg-surface-inset/70 border border-border-hairline flex flex-col items-center text-center">
          <Headphones className="w-5 h-5 text-blue-500 mb-1" />
          <span className="text-xs font-bold text-ink">Shadowing</span>
          <span className="text-[10px] text-ink-muted">Nghe nhại US</span>
        </div>
        <div className="w-[calc(50%-0.3125rem)] sm:w-[calc(33.333%-0.45rem)] p-3 rounded-xl bg-surface-inset/70 border border-border-hairline flex flex-col items-center text-center">
          <BookOpenText className="w-5 h-5 text-emerald-500 mb-1" />
          <span className="text-xs font-bold text-ink">Reading</span>
          <span className="text-[10px] text-ink-muted">Đọc hiểu y khoa</span>
        </div>
        <div className="w-[calc(50%-0.3125rem)] sm:w-[calc(33.333%-0.45rem)] p-3 rounded-xl bg-surface-inset/70 border border-border-hairline flex flex-col items-center text-center">
          <BookOpenCheck className="w-5 h-5 text-indigo-500 mb-1" />
          <span className="text-xs font-bold text-ink">Ngữ pháp</span>
          <span className="text-[10px] text-ink-muted">3 dạng đề, dịch & AI</span>
        </div>
        <div className="w-[calc(50%-0.3125rem)] sm:w-[calc(33.333%-0.45rem)] p-3 rounded-xl bg-surface-inset/70 border border-border-hairline flex flex-col items-center text-center">
          <PenLine className="w-5 h-5 text-purple-500 mb-1" />
          <span className="text-xs font-bold text-ink">Writing Lab</span>
          <span className="text-[10px] text-ink-muted">Dịch 3 đoạn</span>
        </div>
        <div className="w-[calc(50%-0.3125rem)] sm:w-[calc(33.333%-0.45rem)] p-3 rounded-xl bg-surface-inset/70 border border-border-hairline flex flex-col items-center text-center">
          <BookOpen className="w-5 h-5 text-amber-500 mb-1" />
          <span className="text-xs font-bold text-ink">Từ vựng SRS</span>
          <span className="text-[10px] text-ink-muted">Kho từ & flashcard</span>
        </div>
      </div>
    ),
  },
  {
    title: 'Chạm & Tô đen tra từ toàn App',
    subtitle: 'Bước 2/4',
    description: 'Chạm vào bất kỳ từ nào hoặc tô đen cả cụm từ tiếng Anh ở bất cứ đâu trong bài học để tra nghĩa ngữ cảnh, bóc tách thuật ngữ Y khoa, nghe giọng đọc chuẩn Mỹ (US) và lưu ngay vào Kho từ cá nhân.',
    icon: Sparkles,
    badgeColor: 'bg-amber-500/15 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    illustration: (
      <div className="p-4 rounded-xl bg-surface-inset/70 border border-border-hairline my-4 text-xs space-y-2">
        <div className="text-ink font-medium leading-relaxed">
          "The patient presented with acute <span className="bg-amber-200/80 dark:bg-amber-900/60 px-1.5 py-0.5 rounded font-bold underline decoration-amber-500 text-ink">respiratory distress</span> requiring immediate intervention."
        </div>
        <div className="text-[11px] text-ink-muted flex items-center gap-1.5 pt-1 border-t border-border-hairline">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
          <span>Thanh tra từ xuất hiện tức thì khi bạn tô đen văn bản</span>
        </div>
      </div>
    ),
  },
  {
    title: 'Luyện nói & Viết cùng AI thông minh',
    subtitle: 'Bước 3/4',
    description: 'Sử dụng Speaking Studio để thu âm chấm điểm phát âm 3 tầng. Tại Writing Lab, AI Tutor chấm bài và gợi ý từ vựng chuyên ngành. Bạn cũng có thể cài đặt Gemini API Key cá nhân tại biểu tượng bánh răng.',
    icon: PenLine,
    badgeColor: 'bg-purple-500/15 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
    illustration: (
      <div className="grid grid-cols-2 gap-3 my-4">
        <div className="p-3 rounded-xl bg-surface-inset/70 border border-border-hairline">
          <div className="text-xs font-bold text-ink mb-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Chấm phát âm
          </div>
          <p className="text-[11px] text-ink-muted">Phân tích nhịp điệu, trọng âm & độ chính xác âm vị.</p>
        </div>
        <div className="p-3 rounded-xl bg-surface-inset/70 border border-border-hairline">
          <div className="text-xs font-bold text-ink mb-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-purple-500"></span> AI Tutor
          </div>
          <p className="text-[11px] text-ink-muted">Chấm bài dịch, giải thích ngữ pháp & gợi ý từ hay.</p>
        </div>
      </div>
    ),
  },
  {
    title: 'Đăng nhập Google & Đồng bộ đám mây',
    subtitle: 'Bước 4/4',
    description: 'Bạn có thể bắt đầu học ngay lập tức mà không cần đăng nhập (Guest-First). Khi muốn đồng bộ tiến độ, từ vựng và bài viết giữa iPad, điện thoại và máy tính, hãy sử dụng tính năng Đăng nhập Google (Supabase Cloud Sync) hoặc sao lưu/khôi phục tệp JSON ở góc trên phải.',
    icon: Cloud,
    badgeColor: 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    illustration: (
      <div className="p-4 rounded-xl bg-surface-inset/70 border border-border-hairline my-4 flex items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-bold text-ink flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Supabase Google OAuth & JSON Backup
          </div>
          <p className="text-[11px] text-ink-muted">Dữ liệu tự động đồng bộ ngầm an toàn trên đám mây và hỗ trợ sao lưu ngoại tuyến.</p>
        </div>
        <Cloud className="w-8 h-8 text-emerald-500 shrink-0" />
      </div>
    ),
  },
];

export function OnboardingGuideModal({ isOpen, onClose }: OnboardingGuideModalProps) {
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setCurrentStep(0);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFinish = () => {
    try {
      window.localStorage.setItem('es_onboarding_seen', '1');
    } catch {
      // Ignore storage quota or Safari private-mode SecurityError
    }
    onClose();
  };

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      handleFinish();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const step = STEPS[currentStep];
  const StepIcon = step.icon;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hướng dẫn sử dụng nhanh"
      data-no-lookup="true"
      className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 select-none animate-in fade-in duration-200"
    >
      <div
        className="w-full max-w-lg mx-3 sm:mx-auto rounded-2xl bg-surface border border-border-hairline shadow-[var(--es-shadow-float)] flex flex-col max-h-[85dvh] overflow-y-auto studio-scroll pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Skip button always clickable */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between border-b border-border-hairline bg-surface">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${step.badgeColor}`}>
              {step.subtitle}
            </span>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="es-pressable min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-inset/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            Bỏ qua
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto studio-scroll space-y-3 flex-1">
          <div className="w-12 h-12 rounded-xl bg-surface-inset/70 border border-border-hairline flex items-center justify-center text-accent mb-2">
            <StepIcon className="w-6 h-6" />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-ink tracking-tight">
            {step.title}
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            {step.description}
          </p>

          {step.illustration}
        </div>

        {/* Footer with steps dots & Navigation buttons */}
        <div className="px-6 py-4 bg-surface-inset/70 border-t border-border-hairline flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            {STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentStep(idx)}
                aria-label={`Chuyển đến bước ${idx + 1}`}
                className="es-pressable min-h-[40px] px-1 rounded-lg flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <span
                  className={`h-2 rounded-full transition-all ${
                    currentStep === idx
                      ? 'w-6 bg-accent'
                      : 'w-2 bg-border-hairline hover:bg-ink-subtle'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="es-pressable min-h-[40px] px-3.5 py-2 rounded-xl border border-border-hairline bg-surface hover:bg-surface-inset/70 text-xs font-semibold text-ink transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Trước</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="es-pressable min-h-[40px] px-5 py-2 rounded-xl bg-cta text-cta-fg text-xs sm:text-sm font-semibold shadow-md hover:opacity-95 transition-all flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <span>{currentStep === STEPS.length - 1 ? 'Bắt đầu học ngay' : 'Tiếp theo'}</span>
              {currentStep < STEPS.length - 1 && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
