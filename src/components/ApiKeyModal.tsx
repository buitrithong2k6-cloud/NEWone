import { CheckCircle2, Eye, EyeOff, KeyRound, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  clearStoredGeminiApiKey,
  getStoredGeminiApiKey,
  saveStoredGeminiApiKey,
} from '../services/geminiDictionary';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (hasKey: boolean) => void;
}

export function ApiKeyModal({ isOpen, onClose, onSaved }: ApiKeyModalProps) {
  const [inputKey, setInputKey] = useState<string>('');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [hasExistingKey, setHasExistingKey] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const stored = getStoredGeminiApiKey();
    setInputKey(stored);
    setHasExistingKey(stored.length > 0);
    setShowKey(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = () => {
    const trimmed = inputKey.trim();
    saveStoredGeminiApiKey(trimmed);
    onSaved(trimmed.length > 0);
    onClose();
  };

  const handleClear = () => {
    clearStoredGeminiApiKey();
    setInputKey('');
    setHasExistingKey(false);
    onSaved(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1005] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md mx-3 sm:mx-auto bg-surface border border-border-hairline rounded-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-[var(--es-shadow-float)] space-y-4 max-h-[85dvh] overflow-y-auto studio-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 id="api-key-modal-title" className="text-base font-semibold text-ink">
                Cài đặt Gemini API Key
              </h2>
              <p className="text-xs text-ink-subtle">Lưu cục bộ trên trình duyệt của bạn</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt API Key"
            className="es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:text-ink hover:bg-surface-inset/70 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-ink-muted leading-relaxed">
          Nhập Gemini API Key cá nhân (ưu tiên sử dụng cho tra từ theo ngữ cảnh và bóc tách thuật
          ngữ y khoa). Nếu để trống, ứng dụng tự động dùng key mặc định từ biến môi trường của hệ
          thống.
        </p>

        <div className="space-y-2">
          <label htmlFor="gemini-api-key-input" className="block text-xs font-medium text-ink-muted">
            Gemini API Key (AIza...)
          </label>
          <div className="relative">
            <input
              id="gemini-api-key-input"
              type={showKey ? 'text' : 'password'}
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="Dán API Key cá nhân tại đây..."
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[42px] rounded-xl bg-surface-inset/70 border border-border-hairline focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 pl-3.5 pr-12 py-2 text-xs font-mono text-ink placeholder:text-ink-subtle"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
              className="es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:text-ink hover:bg-surface-inset/70 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {hasExistingKey && (
            <p className="flex items-center gap-1.5 text-[11px] text-pastel-mint-fg bg-pastel-mint border border-border-hairline px-2.5 py-1.5 rounded-xl">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Đang sử dụng API Key cá nhân đã lưu trong trình duyệt.</span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          {hasExistingKey ? (
            <button
              type="button"
              onClick={handleClear}
              className="es-pressable min-h-[40px] px-3.5 py-2 rounded-xl bg-pastel-rose text-pastel-rose-fg hover:opacity-90 border border-pastel-rose/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa Key</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-surface-inset/70 hover:bg-surface border border-border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="es-pressable min-h-[40px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-cta-fg text-xs font-semibold cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Lưu Key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
