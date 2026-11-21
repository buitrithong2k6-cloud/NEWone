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
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#181B22] border border-[#262A34] rounded-2xl p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 text-[#818CF8] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 id="api-key-modal-title" className="text-base font-semibold text-white">
                Cài đặt Gemini API Key
              </h2>
              <p className="text-xs text-[#94A3B8]">Lưu cục bộ trên trình duyệt của bạn</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt API Key"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#262A34] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#CBD5E1] leading-relaxed">
          Nhập Gemini API Key cá nhân (ưu tiên sử dụng cho tra từ theo ngữ cảnh và bóc tách thuật
          ngữ y khoa). Nếu để trống, ứng dụng tự động dùng key mặc định từ biến môi trường của hệ
          thống.
        </p>

        <div className="space-y-2">
          <label htmlFor="gemini-api-key-input" className="block text-xs font-medium text-[#94A3B8]">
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
              className="w-full min-h-[42px] rounded-xl bg-[#12151B] border border-[#262A34] focus:border-[#6366F1] pl-3.5 pr-11 py-2 text-xs font-mono text-white placeholder:text-[#64748B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {hasExistingKey && (
            <p className="flex items-center gap-1.5 text-[11px] text-[#10B981]">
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
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F43F5E]/12 hover:bg-[#F43F5E]/20 border border-[#F43F5E]/35 text-xs font-semibold text-[#FDA4AF] flex items-center gap-1.5 cursor-pointer"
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
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#12151B] hover:bg-[#262A34] border border-[#262A34] text-xs font-semibold text-[#CBD5E1] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5457E5] text-white text-xs font-semibold cursor-pointer"
            >
              Lưu Key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
