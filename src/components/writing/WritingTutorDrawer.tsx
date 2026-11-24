import React, { useState, useRef, useEffect } from 'react';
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
              className="text-xs font-bold uppercase tracking-wider text-[#A5B4FC] pt-2 first:pt-0 border-t border-[#262C3A]/60 first:border-t-0"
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
                <strong key={`${idx}-${match.index}`} className="font-semibold text-white">
                  {matchStr.slice(2, -2)}
                </strong>
              );
            } else if (matchStr.startsWith('*') && matchStr.endsWith('*')) {
              parts.push(
                <span key={`${idx}-${match.index}`} className="text-[#A5B4FC] font-medium">
                  {matchStr.slice(1, -1)}
                </span>
              );
            } else if (matchStr.startsWith('`') && matchStr.endsWith('`')) {
              parts.push(
                <span key={`${idx}-${match.index}`} className="text-[#A5B4FC] font-medium">
                  {matchStr.slice(1, -1)}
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
              <span className="w-1.5 h-1.5 rounded-full bg-[#818CF8] mt-2 shrink-0" />
              <div className="flex-1 text-[13.5px]">{formatInline(contentWithoutBullet)}</div>
            </div>
          );
        }

        return (
          <div key={idx} className="text-[13.5px]">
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

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Auto scroll to bottom
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isAsking, isOpen]);

  // Focus input when opened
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

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container: Right sidebar on desktop/iPad (md+), Bottom sheet on mobile (<md) */}
      <div
        className="
          fixed z-50 bg-[#0F1219] flex flex-col shadow-2xl transition-transform duration-300 ease-out
          inset-x-0 bottom-0 h-[78dvh] rounded-t-2xl border-t border-[#262C3A] pt-[env(safe-area-inset-top)]
          md:inset-y-0 md:right-0 md:left-auto md:w-[440px] md:max-w-[90vw] md:h-full md:rounded-none md:border-l md:border-t-0
        "
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#262C3A] bg-[#161A23]">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#6366F1]/20 border border-[#6366F1]/30 flex items-center justify-center text-[#6366F1]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">
                  AI Tutor · Đoạn {segmentIndex + 1}/3
                </h3>
                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#1E2433] border border-[#262C3A] text-[#94A3B8]">
                  {lessonLevel}
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8]">Lưu tối đa 6 lượt hỏi</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E2433] transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#94A3B8]">
              <div className="w-12 h-12 rounded-2xl bg-[#161A23] border border-[#262C3A] flex items-center justify-center text-[#6366F1] mb-3 shadow-inner">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-medium text-[#F1F5F9] mb-1">
                Trợ lý AI sẵn sàng hỗ trợ
              </h4>
              <p className="text-xs text-[#94A3B8] max-w-xs leading-relaxed">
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
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-sm ${
                      isUser
                        ? 'bg-[#6366F1] text-white rounded-tr-sm'
                        : 'bg-[#161A23] border border-[#262C3A] text-[#F1F5F9] rounded-tl-sm'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex items-center space-x-1.5 mb-1 text-[11px] font-medium text-[#6366F1]">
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
              <div className="bg-[#161A23] border border-[#262C3A] rounded-2xl rounded-tl-sm px-4 py-3 text-[#F1F5F9] flex items-center space-x-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#6366F1]" />
                <span className="text-xs text-[#94A3B8]">AI Tutor đang phân tích & trả lời...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* 4 Suggested Chips */}
        <div className="px-4 py-2 border-t border-[#262C3A]/60 bg-[#0F1219]">
          <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
            {SUGGESTED_QUESTIONS.map((chip, idx) => (
              <button
                key={idx}
                disabled={isAsking}
                onClick={() => handleSend(chip)}
                className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium bg-[#161A23] border border-[#262C3A] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#6366F1]/50 hover:bg-[#1E2433] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-[#262C3A] bg-[#161A23] pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center space-x-2">
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isAsking}
              placeholder="Nhập câu hỏi cho AI Tutor..."
              className="flex-1 bg-[#0F1219] border border-[#262C3A] rounded-xl px-3.5 py-2.5 text-[15px] text-[#F1F5F9] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#6366F1] transition-colors disabled:opacity-50"
            />
            <button
              onClick={() => handleSend()}
              disabled={isAsking || !inputText.trim()}
              className="p-2.5 rounded-xl bg-[#6366F1] text-white hover:bg-[#5254CC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center shrink-0 shadow-md"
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
      </div>
    </div>
  );
};
