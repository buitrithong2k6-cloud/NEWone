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
    <div className="fixed inset-0 z-[999] overflow-hidden flex items-end md:items-stretch md:justify-end select-none">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="
          relative z-10 bg-surface flex flex-col w-full h-[82dvh] md:h-full md:w-[440px] md:max-w-[90vw]
          shadow-[var(--es-shadow-float)] transition-transform duration-300 ease-out rounded-t-2xl md:rounded-none
          border-t md:border-t-0 md:border-l border-border-hairline pt-[env(safe-area-inset-top)] select-text
        "
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-border-hairline bg-surface">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-pastel-lavender border border-border-hairline flex items-center justify-center text-pastel-lavender-fg shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-ink">AI Coach · Phát âm</h3>
                {score !== undefined && (
                  <span
                    className={`px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums rounded-lg border border-border-hairline ${
                      score >= 80
                        ? 'bg-pastel-mint text-pastel-mint-fg'
                        : score >= 60
                          ? 'bg-pastel-peach text-pastel-peach-fg'
                          : 'bg-pastel-rose text-pastel-rose-fg'
                    }`}
                  >
                    {score}%
                  </span>
                )}
              </div>
              <p className="text-[11px] text-ink-subtle font-medium">Hỏi nhanh khẩu hình & nối âm (tạm trong câu)</p>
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

        {/* Target Sentence Banner */}
        <div className="shrink-0 mx-4 mt-3.5 p-3.5 rounded-xl bg-surface-inset/70 border border-border-hairline flex items-start space-x-3 text-xs text-ink-muted shadow-xs">
          <Quote className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="inline-block px-2 py-0.5 rounded-md bg-pastel-lavender text-pastel-lavender-fg text-[10px] font-bold uppercase tracking-wider mb-1">
              Câu luyện tập
            </div>
            <div className="font-en text-[14px] font-semibold text-ink italic leading-relaxed">
              &ldquo;{targetText}&rdquo;
            </div>
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 space-y-4">
          {localMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-ink-subtle">
              <div className="w-12 h-12 rounded-2xl bg-surface-inset/70 border border-border-hairline flex items-center justify-center text-accent mb-3 shadow-[var(--es-shadow-card)]">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-ink mb-1">AI Coach sẵn sàng hướng dẫn</h4>
              <p className="text-xs text-ink-muted max-w-xs leading-relaxed">
                Hỏi về khẩu hình miệng, cách đặt lưỡi, nối âm hoặc hướng dẫn đọc chậm cho câu này.
              </p>
            </div>
          ) : (
            localMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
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
              <div className="bg-surface-inset/70 border border-border-hairline rounded-2xl rounded-tl-sm px-4 py-3 text-ink flex items-center space-x-2.5 shadow-[var(--es-shadow-card)]">
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
                <span className="text-xs text-ink-muted font-medium">AI Coach đang phân tích & hướng dẫn...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* 3 Suggested Chips */}
        <div className="shrink-0 px-4 py-2 border-t border-border-hairline bg-surface select-none">
          <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
            {SUGGESTED_QUESTIONS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isLoading}
                onClick={() => void submitQuestion(chip)}
                className="es-pressable min-h-[36px] whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-semibold bg-pastel-lavender/80 border border-border-hairline text-pastel-lavender-fg hover:bg-pastel-lavender transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Input Area */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(inputText);
          }}
          className="shrink-0 p-4 border-t border-border-hairline bg-surface pb-[calc(1rem+env(safe-area-inset-bottom))]"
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
              className="flex-1 min-h-[42px] bg-surface-inset/70 border border-border-hairline rounded-xl px-4 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim()}
              className="es-pressable min-h-[42px] min-w-[42px] p-2.5 rounded-xl bg-cta text-cta-fg hover:bg-cta-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center shrink-0 shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
