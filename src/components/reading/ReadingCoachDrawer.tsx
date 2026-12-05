import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Bot,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ReadingCefrLevel, ReadingChatMessage } from '../../types/reading';

export interface ReadingCoachDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  passageTitle: string;
  cefrLevel?: ReadingCefrLevel;
  hasQuestions: boolean;
  isSubmitted: boolean;
  messages: ReadingChatMessage[];
  isLoading: boolean;
  error: string | null;
  onSendMessage: (text: string) => Promise<void>;
  onClearChat: () => void;
  onOpenApiKeyModal?: () => void;
}

export const READING_COACH_QUICK_PROMPTS: readonly string[] = [
  'Phân tích các câu tôi làm sai & bẫy paraphrase',
  'Tóm tắt ý chính từng đoạn văn',
  'Giải thích cấu trúc câu khó nhất trong bài',
  'Chiết tự các thuật ngữ Y khoa / học thuật nổi bật',
];

function renderFormattedCoachText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 leading-[1.68] select-text">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" aria-hidden="true" />;
        }

        // Heading-like bold line or markdown ### header
        if (/^#{1,3}\s+/.test(trimmed)) {
          const cleanHeader = trimmed.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
          return (
            <div
              key={idx}
              className="text-xs font-bold text-pastel-lavender-fg pt-2 first:pt-0 border-t border-border-hairline first:border-t-0"
            >
              {cleanHeader}
            </div>
          );
        }

        if (
          (trimmed.startsWith('**') && trimmed.endsWith(':**')) ||
          (trimmed.startsWith('**') &&
            trimmed.endsWith('**') &&
            trimmed.length < 64 &&
            !trimmed.includes('- '))
        ) {
          const cleanHeader = trimmed.replace(/\*\*/g, '');
          return (
            <div
              key={idx}
              className="text-xs font-bold text-pastel-lavender-fg pt-2 first:pt-0 border-t border-border-hairline first:border-t-0"
            >
              {cleanHeader}
            </div>
          );
        }

        const isBullet = /^(?:-|\*|•|\d+\.)\s+/.test(trimmed);
        const contentWithoutBullet = isBullet
          ? trimmed.replace(/^(?:-|\*|•|\d+\.)\s+/, '')
          : trimmed;

        const formatInline = (str: string) => {
          const parts: React.ReactNode[] = [];
          const regex = /(\*\*.*?\*\*|\*[^*]+?\*|`[^`]+?`)/g;
          let lastIdx = 0;
          let match: RegExpExecArray | null;

          while ((match = regex.exec(str)) !== null) {
            if (match.index > lastIdx) {
              parts.push(str.substring(lastIdx, match.index));
            }
            const matchStr = match[1];
            if (matchStr.startsWith('**') && matchStr.endsWith('**')) {
              parts.push(
                <strong key={`${idx}-${match.index}`} className="font-bold text-ink">
                  {matchStr.slice(2, -2)}
                </strong>,
              );
            } else if (matchStr.startsWith('*') && matchStr.endsWith('*')) {
              parts.push(
                <span
                  key={`${idx}-${match.index}`}
                  className="text-pastel-lavender-fg font-semibold"
                >
                  {matchStr.slice(1, -1)}
                </span>,
              );
            } else if (matchStr.startsWith('`') && matchStr.endsWith('`')) {
              const inner = matchStr.slice(1, -1);
              const isIpa = inner.startsWith('/') && inner.endsWith('/');
              parts.push(
                <span
                  key={`${idx}-${match.index}`}
                  className={`${
                    isIpa ? 'font-mono select-none' : 'font-en select-text'
                  } px-1.5 py-0.5 rounded-md bg-pastel-lavender text-pastel-lavender-fg font-semibold`}
                >
                  {inner}
                </span>,
              );
            }
            lastIdx = regex.lastIndex;
          }
          if (lastIdx < str.length) {
            parts.push(str.substring(lastIdx));
          }
          return parts.length > 0 ? parts : str;
        };

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span
                data-no-lookup="true"
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-accent mt-2 shrink-0 select-none"
              />
              <div className="flex-1 min-w-0 text-[13.5px] text-ink break-words">
                {formatInline(contentWithoutBullet)}
              </div>
            </div>
          );
        }

        return (
          <div key={idx} className="text-[13.5px] text-ink break-words">
            {formatInline(trimmed)}
          </div>
        );
      })}
    </div>
  );
}

export function ReadingCoachDrawer({
  isOpen,
  onClose,
  passageTitle,
  cefrLevel,
  hasQuestions,
  isSubmitted,
  messages,
  isLoading,
  error,
  onSendMessage,
  onClearChat,
  onOpenApiKeyModal,
}: ReadingCoachDrawerProps) {
  const [inputText, setInputText] = useState<string>('');
  const lastSubmittedPromptRef = useRef<string>('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Close with Escape key (yield to WordLookupPopover if it is currently open above the drawer)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('.word-lookup-modal')) {
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Smoothly auto-scroll to newest message / loading indicator / error banner
  useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [messages.length, isLoading, error, isOpen]);

  const handleSend = useCallback(
    async (textOverride?: string) => {
      const trimmed = (textOverride ?? inputText).trim();
      if (!trimmed || isLoading) return;
      lastSubmittedPromptRef.current = trimmed;
      if (!textOverride) {
        setInputText('');
      }
      await onSendMessage(trimmed);
    },
    [inputText, isLoading, onSendMessage],
  );

  const handleRetry = useCallback(() => {
    if (isLoading) return;
    let fallbackLastUserPrompt = '';
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        fallbackLastUserPrompt = messages[i].content;
        break;
      }
    }
    const targetPrompt = (lastSubmittedPromptRef.current || fallbackLastUserPrompt).trim();
    if (!targetPrompt) return;
    void onSendMessage(targetPrompt);
  }, [isLoading, messages, onSendMessage]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const shouldShowApiKeyHint =
    error !== null && /api key|khóa|quota|giới hạn|429|401|403/i.test(error);

  const statusSubtitle = !hasQuestions
    ? 'Đọc tự do · Hỏi từ vựng & cấu trúc'
    : isSubmitted
      ? 'Đã nộp bài · Sẵn sàng phân tích đáp án'
      : 'Chế độ Đọc tự do · Sẵn sàng giải đáp';

  // z-[800] stays intentionally below WordLookupPopover (z-[900]) & SelectionLookupPill (z-[950]).
  // Intentionally omits role="dialog" so useGlobalTextSelection allows looking up English words inside AI answers.
  return createPortal(
    <div className="fixed inset-0 z-[800] flex items-end md:items-stretch md:justify-end">
      {/* Backdrop Scrim */}
      <div
        data-no-lookup="true"
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-ink/35 backdrop-blur-[2px] transition-opacity duration-150"
      />

      {/* Drawer Panel: Bottom Sheet on Mobile (< md), Right Slide Panel on iPad/Desktop (md:) */}
      <aside
        aria-label="AI Reading Coach"
        className="relative z-10 w-full h-[84dvh] max-h-[84dvh] md:h-full md:max-h-none md:max-w-md flex flex-col bg-surface rounded-t-3xl md:rounded-none border-t md:border-t-0 md:border-l border-border-hairline shadow-[var(--es-shadow-float)] overflow-hidden md:pt-[env(safe-area-inset-top)]"
      >
        {/* Mobile Drag Handle */}
        <div
          data-no-lookup="true"
          aria-hidden="true"
          className="md:hidden shrink-0 pt-2.5 pb-0.5 flex justify-center select-none"
        >
          <div className="w-10 h-1 rounded-full bg-border-hairline" />
        </div>

        {/* Drawer Header */}
        <div
          data-no-lookup="true"
          className="shrink-0 px-4 py-3 border-b border-border-hairline bg-surface flex items-center justify-between gap-2 select-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-ink truncate">AI Reading Coach</h2>
                {cefrLevel && (
                  <span className="font-mono text-[11px] font-bold text-accent shrink-0">
                    {cefrLevel}
                  </span>
                )}
              </div>
              <p title={passageTitle} className="text-[11px] text-ink-subtle truncate">
                {statusSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  lastSubmittedPromptRef.current = '';
                  onClearChat();
                }}
                aria-label="Xóa đoạn chat"
                title="Xóa đoạn chat"
                className="es-pressable min-h-[44px] px-2.5 py-2 rounded-xl bg-surface-inset/70 hover:bg-pastel-rose/70 border border-border-hairline text-[11.5px] font-semibold text-ink-muted hover:text-pastel-rose-fg inline-flex items-center gap-1 transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline sm:inline">Xóa đoạn chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng AI Reading Coach"
              className="es-pressable min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink inline-flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <X className="w-4 h-4 shrink-0" />
              <span className="sr-only sm:not-sr-only">Đóng</span>
            </button>
          </div>
        </div>

        {/* Scrollable Chat Messages Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain studio-scroll px-4 py-4 space-y-3.5">
          {/* State 1: Empty State with 4 One-Tap Quick Prompts */}
          {messages.length === 0 && !isLoading ? (
            <div data-no-lookup="true" className="space-y-4 py-2 select-none">
              <div className="rounded-2xl bg-surface-inset/70 border border-border-hairline p-4 space-y-2 text-center">
                <div className="w-11 h-11 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center mx-auto">
                  <Bot className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-ink">
                  Trợ lý đọc hiểu theo bài hiện tại
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Hỏi nhanh về bẫy paraphrase, cấu trúc câu khó hoặc chiết tự thuật ngữ. Bạn có thể
                  bôi đen từ tiếng Anh ngay trong câu trả lời để tra từ điển.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11.5px] font-semibold text-ink-subtle px-0.5">
                  Gợi ý hỏi nhanh 1 chạm
                </p>
                <div className="space-y-2">
                  {READING_COACH_QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isLoading}
                      onClick={() => void handleSend(prompt)}
                      className="es-pressable w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-surface hover:bg-pastel-lavender/65 border border-border-hairline hover:border-accent/35 text-left text-xs sm:text-[13px] font-semibold text-ink hover:text-pastel-lavender-fg flex items-center justify-between gap-2.5 shadow-[var(--es-shadow-card)] transition-all duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <span className="leading-snug">{prompt}</span>
                      <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* State 2: Conversation Bubbles */
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    data-no-lookup={isUser ? 'true' : undefined}
                    className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-[13.5px] leading-relaxed shadow-[var(--es-shadow-card)] ${
                      isUser
                        ? 'bg-cta text-cta-fg rounded-tr-md font-medium'
                        : 'bg-surface-inset/70 border border-border-hairline text-ink rounded-tl-md select-text'
                    }`}
                  >
                    {!isUser && (
                      <div
                        data-no-lookup="true"
                        className="inline-flex items-center gap-1.5 mb-2 text-[11px] font-bold text-accent select-none"
                      >
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>AI Reading Coach</span>
                      </div>
                    )}
                    {isUser ? (
                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                    ) : (
                      renderFormattedCoachText(msg.content)
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* State 3: Loading Bubble */}
          {isLoading && (
            <div data-no-lookup="true" className="flex justify-start select-none">
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl rounded-tl-md bg-surface-inset/70 border border-border-hairline px-3.5 py-3 flex items-center gap-2.5 shadow-[var(--es-shadow-card)]"
              >
                <Loader2 className="w-4 h-4 animate-spin text-accent shrink-0" />
                <span className="text-xs font-medium text-ink-muted">
                  AI Reading Coach đang phân tích bài đọc...
                </span>
              </div>
            </div>
          )}

          {/* State 4: Error & Recovery Card */}
          {error && !isLoading && (
            <div
              role="alert"
              data-no-lookup="true"
              className="rounded-2xl bg-pastel-rose/75 border border-incorrect/25 p-3.5 space-y-2.5 text-pastel-rose-fg select-none"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-xs font-medium leading-relaxed break-words">{error}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="es-pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink hover:text-accent inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Thử lại</span>
                </button>

                {shouldShowApiKeyHint && onOpenApiKeyModal && (
                  <button
                    type="button"
                    onClick={onOpenApiKeyModal}
                    className="es-pressable min-h-[44px] px-3.5 py-2 rounded-xl bg-surface border border-border-hairline text-xs font-semibold text-ink hover:text-accent inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    <span>Đổi API Key</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* State 5: Input Footer (with safe-area-inset-bottom) */}
        <div
          data-no-lookup="true"
          className="shrink-0 px-4 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] border-t border-border-hairline bg-surface select-none"
        >
          <div className="flex items-center gap-2">
            <label htmlFor="reading-coach-input" className="sr-only">
              Đặt câu hỏi cho AI Reading Coach
            </label>
            <input
              id="reading-coach-input"
              ref={inputRef}
              type="text"
              value={inputText}
              disabled={isLoading}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Hỏi về đoạn văn, đáp án, ngữ pháp..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-surface-inset/70 border border-border-hairline focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 text-sm text-ink placeholder:text-ink-subtle disabled:opacity-55 transition-colors"
            />
            <button
              type="button"
              disabled={isLoading || !inputText.trim()}
              onClick={() => void handleSend()}
              aria-label="Gửi câu hỏi"
              className="es-pressable min-h-[44px] min-w-[44px] px-3.5 rounded-2xl bg-cta hover:bg-cta-hover disabled:opacity-45 disabled:cursor-not-allowed text-cta-fg flex items-center justify-center shrink-0 shadow-[var(--es-shadow-card)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
