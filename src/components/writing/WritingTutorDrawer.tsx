import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, Send, Loader2, Bot } from 'lucide-react';
import { WritingCefrLevel, WritingTutorMessage } from '../../types/writing';

export interface WritingTutorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  segmentIndex: number;
  lessonLevel: WritingCefrLevel;
  messages: WritingTutorMessage[];
  isAsking: boolean;
  onSendQuestion: (question: string) => Promise<void>;
}

const SUGGESTED_QUESTIONS = [
  'Đoạn này nên dùng thì gì & tại sao?',
  'Phân tích cấu trúc câu khó nhất',
  'Cách viết của tôi tự nhiên chưa?',
  'Nâng cấp cụm từ ăn điểm hơn',
];

function renderFormattedTutorText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2.5 leading-[1.65]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        if (
          (trimmed.startsWith('**') && trimmed.endsWith(':**')) ||
          (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.length < 50 && !trimmed.includes('- '))
        ) {
          const cleanHeader = trimmed.replace(/\*\*/g, '');
          return (
            <div
              key={idx}
              className="text-xs font-bold uppercase tracking-wider text-pastel-lavender-fg pt-2 first:pt-0 border-t border-border-hairline first:border-t-0"
            >
              {cleanHeader}
            </div>
          );
        }

        const isBullet = /^(?:-|\*|\d+\.)\s+/.test(trimmed);
        const contentWithoutBullet = isBullet ? trimmed.replace(/^(?:-|\*|\d+\.)\s+/, '') : trimmed;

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
                </strong>
              );
            } else if (matchStr.startsWith('*') && matchStr.endsWith('*')) {
              parts.push(
                <span key={`${idx}-${match.index}`} className="text-pastel-lavender-fg font-semibold">
                  {matchStr.slice(1, -1)}
                </span>
              );
            } else if (matchStr.startsWith('`') && matchStr.endsWith('`')) {
              const inner = matchStr.slice(1, -1);
              const isIpa = inner.startsWith('/') && inner.endsWith('/');
              parts.push(
                <span
                  key={`${idx}-${match.index}`}
                  className={`${isIpa ? 'font-mono' : 'font-en'} px-1.5 py-0.5 rounded-md bg-pastel-lavender text-pastel-lavender-fg font-semibold`}
                >
                  {inner}
                </span>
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
            <div key={idx} className="flex items-start pl-3.5 space-x-2">
              <span className="w-1.5 h-1.5 rounded-full bg-accent mt-2 shrink-0" />
              <div className="flex-1 text-[13.5px] text-ink">{formatInline(contentWithoutBullet)}</div>
            </div>
          );
        }

        return (
          <div key={idx} className="text-[13.5px] text-ink">
            {formatInline(trimmed)}
          </div>
        );
      })}
    </div>
  );
}

export const WritingTutorDrawer: React.FC<WritingTutorDrawerProps> = ({
  isOpen,
  onClose,
  segmentIndex,
  lessonLevel,
  messages,
  isAsking,
  onSendQuestion,
}) => {
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (document.querySelector('.word-lookup-modal')) {
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isAsking, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSend = async (textToSend?: string) => {
    const q = (textToSend ?? inputText).trim();
    if (!q || isAsking) return;
    if (!textToSend) {
      setInputText('');
    }
    await onSendQuestion(q);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[800] overflow-hidden flex items-end md:items-stretch md:justify-end select-none">
      <div
        data-no-lookup="true"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        aria-label={`AI Tutor Đoạn ${segmentIndex + 1}/3`}
        className="
          relative z-10 bg-surface flex flex-col w-full h-[78dvh] md:h-full md:w-[440px] md:max-w-[90vw]
          shadow-[var(--es-shadow-float)] transition-transform duration-300 ease-out rounded-t-2xl md:rounded-none
          border-t md:border-t-0 md:border-l border-border-hairline md:pt-[env(safe-area-inset-top)] select-text
        "
      >
        {/* Header */}
        <div data-no-lookup="true" className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-border-hairline bg-surface select-none">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-pastel-lavender border border-border-hairline flex items-center justify-center text-pastel-lavender-fg shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-ink">
                  AI Tutor · Đoạn {segmentIndex + 1}/3
                </h3>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-lg bg-pastel-lavender border border-border-hairline text-pastel-lavender-fg">
                  {lessonLevel}
                </span>
              </div>
              <p className="text-[11px] text-ink-subtle font-medium">Lưu tối đa 6 lượt hỏi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="es-pressable min-h-[40px] min-w-[40px] flex items-center justify-center p-1.5 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-inset/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-ink-subtle">
              <div className="w-12 h-12 rounded-2xl bg-surface-inset/70 border border-border-hairline flex items-center justify-center text-accent mb-3 shadow-[var(--es-shadow-card)]">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-ink mb-1">
                Trợ lý AI sẵn sàng hỗ trợ
              </h4>
              <p className="text-xs text-ink-muted max-w-xs leading-relaxed">
                Bạn có thể hỏi mọi thứ về thì động từ, cấu trúc câu, sắc thái từ vựng hoặc cách diễn đạt tự nhiên cho đoạn này.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed shadow-[var(--es-shadow-card)] ${
                      isUser
                        ? 'bg-cta text-cta-fg rounded-tr-sm font-medium'
                        : 'bg-surface-inset/70 border border-border-hairline text-ink rounded-tl-sm'
                    }`}
                  >
                    {!isUser && (
                      <div className="inline-flex items-center space-x-1.5 mb-2 px-2 py-0.5 rounded-lg bg-pastel-lavender text-pastel-lavender-fg text-[11px] font-bold">
                        <Sparkles className="w-3 h-3" />
                        <span>AI Tutor</span>
                      </div>
                    )}
                    {isUser ? (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    ) : (
                      renderFormattedTutorText(msg.text)
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isAsking && (
            <div className="flex justify-start">
              <div className="bg-surface-inset/70 border border-border-hairline rounded-2xl rounded-tl-sm px-4 py-3 text-ink flex items-center space-x-2.5 shadow-[var(--es-shadow-card)]">
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
                <span className="text-xs text-ink-muted font-medium">AI Tutor đang phân tích & trả lời...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* 4 Suggested Chips */}
        <div data-no-lookup="true" className="shrink-0 px-4 py-2 border-t border-border-hairline bg-surface select-none">
          <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
            {SUGGESTED_QUESTIONS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isAsking}
                onClick={() => handleSend(chip)}
                className="es-pressable min-h-[36px] whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-semibold bg-pastel-lavender/80 border border-border-hairline text-pastel-lavender-fg hover:bg-pastel-lavender transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Input Area */}
        <div data-no-lookup="true" className="shrink-0 p-4 border-t border-border-hairline bg-surface pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center space-x-2">
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isAsking}
              placeholder="Nhập câu hỏi cho AI Tutor..."
              className="flex-1 min-h-[42px] bg-surface-inset/70 border border-border-hairline rounded-xl px-4 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={isAsking || !inputText.trim()}
              className="es-pressable min-h-[42px] min-w-[42px] p-2.5 rounded-xl bg-cta text-cta-fg hover:bg-cta-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center shrink-0 shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              aria-label="Gửi câu hỏi"
            >
              {isAsking ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
};
