import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, Send, Loader2, Bot, Quote } from 'lucide-react';
import { SpeakingCoachMessage, PronunciationWordIssue } from '../types/pronunciation';
import { requestAskSpeakingCoach } from '../services/pronunciationService';

export interface SpeakingCoachDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  targetText: string;
  score?: number;
  messages?: SpeakingCoachMessage[];
  isAsking?: boolean;
  onSendQuestion?: (question: string) => Promise<void>;
  evaluation?: {
    heardTranscript?: string;
    score?: number;
    accuracyPercent?: number;
    wordIssues?: PronunciationWordIssue[];
  } | null;
}

const SUGGESTED_QUESTIONS = [
  'Từ nào trong câu này dễ đọc sai nhất?',
  'Câu này nối âm & ngắt nhịp ở đâu?',
  'Hướng dẫn đọc chậm từ khó nhất',
];

function renderFormattedCoachText(text: string) {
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

export const SpeakingCoachDrawer: React.FC<SpeakingCoachDrawerProps> = ({
  isOpen,
  onClose,
  targetText,
  score,
  evaluation,
}) => {
  const [localMessages, setLocalMessages] = useState<SpeakingCoachMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [inputText, setInputText] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalMessages([]);
    setIsLoading(false);
    setInputText('');
  }, [targetText]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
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
  }, [localMessages, isLoading, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const submitQuestion = async (rawText: string) => {
    const q = rawText.trim();
    if (!q || isLoading) return;

    setInputText('');
    const userMsg: SpeakingCoachMessage = {
      id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      role: 'user',
      text: q,
      createdAt: Date.now(),
    };

    let updatedHistory: SpeakingCoachMessage[] = [];
    setLocalMessages((prev) => {
      updatedHistory = [...prev, userMsg];
      return updatedHistory;
    });
    setIsLoading(true);

    try {
      const payload = {
        targetText,
        heardTranscript: evaluation?.heardTranscript,
        score: evaluation?.score ?? evaluation?.accuracyPercent ?? score,
        wordIssues: evaluation?.wordIssues,
        history: updatedHistory.slice(-13, -1).map((m) => ({ role: m.role, text: m.text })),
        question: q,
      };

      const answer = await requestAskSpeakingCoach(payload);

      const assistantMsg: SpeakingCoachMessage = {
        id: `assistant_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        text: answer,
        createdAt: Date.now(),
      };

      setLocalMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const errorMsg: SpeakingCoachMessage = {
        id: `error_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        text: `Không thể kết nối AI Coach: ${message}`,
        createdAt: Date.now(),
      };
      setLocalMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitQuestion(inputText);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[999] overflow-hidden flex items-end md:items-stretch md:justify-end">
      {/* Lớp nền mờ */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Khung nội dung relative z-10 */}
      <div
        className="
          relative z-10 bg-[#0F1219] flex flex-col w-full h-[82dvh] md:h-full md:w-[440px] md:max-w-[90vw]
          shadow-2xl transition-transform duration-300 ease-out rounded-t-2xl md:rounded-none
          border-t md:border-t-0 md:border-l border-[#262C3A] pt-[env(safe-area-inset-top)]
        "
        role="dialog"
        aria-modal="true"
      >
        {/* Header - shrink-0 */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-[#262C3A] bg-[#161A23]">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#6366F1]/20 border border-[#6366F1]/30 flex items-center justify-center text-[#6366F1]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">AI Coach · Phát âm</h3>
                {score !== undefined && (
                  <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#1E2433] border border-[#262C3A] text-[#94A3B8]">
                    {score}%
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#94A3B8]">Hỏi nhanh khẩu hình & nối âm (tạm trong câu)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E2433] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Sentence Banner - shrink-0 */}
        <div className="shrink-0 mx-4 mt-3 p-3 rounded-xl bg-[#161A23] border border-[#262C3A] flex items-start space-x-2.5 text-xs text-[#94A3B8]">
          <Quote className="w-4 h-4 text-[#6366F1] shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="text-[10px] font-semibold text-[#6366F1] uppercase tracking-wider mb-0.5">Câu luyện tập</div>
            <div className="text-[13.5px] font-medium text-[#F1F5F9] italic">"{targetText}"</div>
          </div>
        </div>

        {/* Message List - flex-1 overflow-y-auto min-h-0 */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {localMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#94A3B8]">
              <div className="w-12 h-12 rounded-2xl bg-[#161A23] border border-[#262C3A] flex items-center justify-center text-[#6366F1] mb-3 shadow-inner">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-medium text-[#F1F5F9] mb-1">AI Coach sẵn sàng hướng dẫn</h4>
              <p className="text-xs text-[#94A3B8] max-w-xs leading-relaxed">
                Hỏi về khẩu hình miệng, cách đặt lưỡi, nối âm hoặc hướng dẫn đọc chậm cho câu này.
              </p>
            </div>
          ) : (
            localMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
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
                        <span>AI Coach</span>
                      </div>
                    )}
                    {isUser ? (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    ) : (
                      renderFormattedCoachText(msg.text)
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-[#161A23] border border-[#262C3A] rounded-2xl rounded-tl-sm px-4 py-3 text-[#F1F5F9] flex items-center space-x-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#6366F1]" />
                <span className="text-xs text-[#94A3B8]">AI Coach đang phân tích & hướng dẫn...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* 3 Suggested Chips - shrink-0 */}
        <div className="shrink-0 px-4 py-2 border-t border-[#262C3A]/60 bg-[#0F1219]">
          <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
            {SUGGESTED_QUESTIONS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isLoading}
                onClick={() => void submitQuestion(chip)}
                className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium bg-[#161A23] border border-[#262C3A] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#6366F1]/50 hover:bg-[#1E2433] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Input Area - shrink-0 */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(inputText);
          }}
          className="shrink-0 p-4 border-t border-[#262C3A] bg-[#161A23] pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center space-x-2">
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              placeholder="Nhập câu hỏi phát âm cho AI Coach..."
              className="flex-1 bg-[#0F1219] border border-[#262C3A] rounded-xl px-3.5 py-2.5 text-[15px] text-[#F1F5F9] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#6366F1] transition-colors disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim()}
              className="p-2.5 rounded-xl bg-[#6366F1] text-white hover:bg-[#5254CC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center shrink-0 shadow-md cursor-pointer"
              aria-label="Gửi câu hỏi"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
