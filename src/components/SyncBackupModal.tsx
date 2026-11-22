import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Share,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import type { PwaInstallState } from '../hooks/usePwaInstall';
import {
  exportBackupJsonFile,
  generateFriendlySyncPin,
  getSavedSyncPin,
  importBackupJsonFile,
  isValidSyncPin,
  normalizeClientPin,
  pullAndMergeByPin,
  pushSyncByPin,
  SyncServiceError,
  type SyncMergeSummary,
} from '../services/syncService';

interface SyncBackupModalProps {
  isOpen: boolean;
  pwa: PwaInstallState;
  onClose: () => void;
  onDataMerged: (summary: SyncMergeSummary, sourceLabel: string) => Promise<void>;
  onNotify: (message: string) => void;
}

type BusyAction = null | 'push' | 'pull' | 'export' | 'import' | 'install';

interface InlineFeedback {
  tone: 'success' | 'error';
  message: string;
}

export function SyncBackupModal({
  isOpen,
  pwa,
  onClose,
  onDataMerged,
  onNotify,
}: SyncBackupModalProps) {
  const [pinInput, setPinInput] = useState<string>('');
  const [copiedPin, setCopiedPin] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [feedback, setFeedback] = useState<InlineFeedback | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const saved = getSavedSyncPin();
    setPinInput(saved || generateFriendlySyncPin());
    setCopiedPin(false);
    setFeedback(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const isBusy = busyAction !== null;
  const normalizedPin = normalizeClientPin(pinInput);
  const pinValid = isValidSyncPin(normalizedPin);

  const handleGeneratePin = () => {
    const nextPin = generateFriendlySyncPin();
    setPinInput(nextPin);
    setCopiedPin(false);
    setFeedback(null);
  };

  const handleCopyPin = async () => {
    if (!normalizedPin) return;
    try {
      await navigator.clipboard.writeText(normalizedPin);
      setCopiedPin(true);
      onNotify(`Đã sao chép Mã PIN: ${normalizedPin}`);
      window.setTimeout(() => setCopiedPin(false), 2000);
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Trình duyệt chưa cấp quyền sao chép tự động. Hãy chọn và chép Mã PIN thủ công.',
      });
    }
  };

  const handlePush = async () => {
    if (!pinValid) {
      setFeedback({
        tone: 'error',
        message: 'Mã PIN phải dài 6–24 ký tự (chữ in hoa, số hoặc dấu gạch ngang "-").',
      });
      return;
    }

    setBusyAction('push');
    setFeedback(null);
    try {
      const result = await pushSyncByPin(normalizedPin);
      setPinInput(result.pin);
      const msg = `Đã đẩy lên Mã PIN ${result.pin} (${result.vocabCount} thẻ từ vựng · ${result.practiceCount} câu luyện nói).`;
      setFeedback({ tone: 'success', message: msg });
      onNotify(msg);
    } catch (err) {
      const message =
        err instanceof SyncServiceError
          ? err.message
          : 'Không thể đẩy dữ liệu đồng bộ lúc này. Vui lòng thử lại.';
      setFeedback({ tone: 'error', message });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePull = async () => {
    if (!pinValid) {
      setFeedback({
        tone: 'error',
        message: 'Mã PIN phải dài 6–24 ký tự (chữ in hoa, số hoặc dấu gạch ngang "-").',
      });
      return;
    }

    setBusyAction('pull');
    setFeedback(null);
    try {
      const summary = await pullAndMergeByPin(normalizedPin);
      await onDataMerged(summary, `Mã PIN ${normalizedPin}`);
      setFeedback({
        tone: 'success',
        message: `Đã gộp từ ${normalizedPin}: +${summary.vocabAdded} mới / ${summary.vocabUpdated} cập nhật từ vựng · +${summary.practiceAdded} mới / ${summary.practiceUpdated} cập nhật luyện nói.`,
      });
    } catch (err) {
      const message =
        err instanceof SyncServiceError
          ? err.message
          : 'Không thể kéo dữ liệu đồng bộ lúc này. Vui lòng thử lại.';
      setFeedback({ tone: 'error', message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJson = async () => {
    setBusyAction('export');
    setFeedback(null);
    try {
      const exported = await exportBackupJsonFile();
      const msg = `Đã xuất file ${exported.filename} (${exported.vocabCount} thẻ từ · ${exported.practiceCount} câu luyện nói).`;
      setFeedback({ tone: 'success', message: msg });
      onNotify(msg);
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Không thể xuất file sao lưu lúc này. Vui lòng thử lại.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input value so selecting the same filename twice still triggers onChange
    event.target.value = '';
    if (!file) return;

    setBusyAction('import');
    setFeedback(null);
    try {
      const summary = await importBackupJsonFile(file);
      await onDataMerged(summary, 'file sao lưu');
      setFeedback({
        tone: 'success',
        message: `Đã nhập & gộp file: +${summary.vocabAdded} mới / ${summary.vocabUpdated} cập nhật từ vựng · +${summary.practiceAdded} mới / ${summary.practiceUpdated} cập nhật luyện nói.`,
      });
    } catch (err) {
      const message =
        err instanceof SyncServiceError
          ? err.message
          : 'Không thể nhập file sao lưu đã chọn. Vui lòng kiểm tra định dạng JSON.';
      setFeedback({ tone: 'error', message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTriggerInstall = async () => {
    setBusyAction('install');
    try {
      const accepted = await pwa.triggerInstall();
      if (accepted) {
        onNotify('Đang cài đặt English Studio lên màn hình chính.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-backup-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto studio-scroll bg-[#161A23] border border-[#262C3A] rounded-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 text-[#A5B4FC] flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="sync-backup-modal-title" className="text-base font-semibold text-white">
                Đồng bộ &amp; Sao lưu dữ liệu
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Chuyển tiến độ giữa iPad, Android và sao lưu an toàn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại đồng bộ"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#262C3A] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inline status / error feedback */}
        {feedback && (
          <div
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            className={`rounded-xl px-3.5 py-2.5 border text-xs leading-relaxed flex items-start gap-2 ${
              feedback.tone === 'success'
                ? 'bg-[#10B981]/10 border-[#10B981]/35 text-[#A7F3D0]'
                : 'bg-[#F43F5E]/10 border-[#F43F5E]/35 text-[#FECDD3]'
            }`}
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
            )}
            <p className="flex-1 break-words">{feedback.message}</p>
          </div>
        )}

        {/* ==================== BLOCK 1: PIN SYNC ==================== */}
        <section className="rounded-xl bg-[#12151B] border border-[#262C3A] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              1. Đồng bộ nhanh qua Mã PIN (iPad ↔ Android)
            </h3>
            <span className="text-[11px] font-mono text-[#7B8499]">Lưu 7 ngày</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.toUpperCase());
                setFeedback(null);
              }}
              placeholder="VD: ES-7K4M9"
              maxLength={24}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-label="Mã PIN đồng bộ"
              className="flex-1 min-w-[140px] min-h-[44px] rounded-xl bg-[#161A23] border border-[#262C3A] focus:border-[#6366F1] px-3.5 py-2 font-mono text-sm font-semibold tracking-wider text-white placeholder:text-[#64748B] focus:outline-none"
            />

            <button
              type="button"
              disabled={isBusy}
              onClick={handleGeneratePin}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#161A23] hover:bg-[#1F2533] border border-[#262C3A] text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Tạo mã mới</span>
            </button>

            <button
              type="button"
              disabled={!normalizedPin || isBusy}
              onClick={() => void handleCopyPin()}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#161A23] hover:bg-[#1F2533] border border-[#262C3A] text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {copiedPin ? (
                <Check className="w-3.5 h-3.5 text-[#34D399]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedPin ? 'Đã chép' : 'Sao chép'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isBusy || !pinValid}
              onClick={() => void handlePush()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'push' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>Đẩy dữ liệu lên</span>
            </button>

            <button
              type="button"
              disabled={isBusy || !pinValid}
              onClick={() => void handlePull()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/40 active:scale-[0.98] text-[#34D399] text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'pull' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudDownload className="w-4 h-4" />
              )}
              <span>Kéo dữ liệu về</span>
            </button>
          </div>

          <p className="text-[11px] text-[#94A3B8] leading-relaxed">
            Mã PIN dùng để chuyển nhanh Từ vựng SRS &amp; Điểm luyện nói giữa các thiết bị (không gồm
            API Key và file video máy). Dữ liệu chính luôn lưu trên máy bạn.
          </p>
        </section>

        {/* ==================== BLOCK 2: JSON BACKUP ==================== */}
        <section className="rounded-xl bg-[#12151B] border border-[#262C3A] p-3.5 sm:p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              2. Sao lưu tệp an toàn (.json)
            </h3>
            <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-relaxed">
              Xuất file để cất lên iCloud / Google Drive bảo vệ vĩnh viễn kho thẻ SRS &amp; điểm
              luyện nói. Khi nhập sẽ tự động gộp thông minh, không làm mất dữ liệu đang có.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleExportJson()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#161A23] hover:bg-[#1F2533] border border-[#262C3A] text-xs font-semibold text-[#E2E8F0] hover:text-white transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'export' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-[#A5B4FC]" />
              )}
              <span>Xuất file sao lưu (.json)</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#161A23] hover:bg-[#1F2533] border border-[#262C3A] text-xs font-semibold text-[#E2E8F0] hover:text-white transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'import' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4 text-[#34D399]" />
              )}
              <span>Nhập &amp; Gộp từ file</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </section>

        {/* ==================== BLOCK 3: PWA INSTALL (HIDDEN WHEN STANDALONE) ==================== */}
        {!pwa.isStandalone && (
          <section className="rounded-xl bg-[#12151B] border border-[#262C3A] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#7C83FF] shrink-0" />
              <h3 className="text-sm font-semibold text-white">
                3. Cài đặt App (PWA) lên màn hình chính
              </h3>
            </div>

            {pwa.canPromptInstall ? (
              <div className="space-y-2">
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  Mở English Studio toàn màn hình như ứng dụng gốc, phản hồi cảm ứng mượt mà hơn.
                </p>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleTriggerInstall()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] active:scale-[0.98] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'install' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Cài đặt English Studio</span>
                </button>
              </div>
            ) : pwa.isIosSafari ? (
              <div className="rounded-lg bg-[#161A23] border border-[#262C3A] p-3 space-y-1.5 text-xs text-[#CBD5E1] leading-relaxed">
                <p className="font-semibold text-white flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-[#7C83FF]" />
                  <span>Hướng dẫn cài đặt trên Safari iPadOS / iOS:</span>
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[#CBD5E1]">
                  <li>
                    Chạm biểu tượng <strong className="text-white">Chia sẻ</strong> trên thanh công
                    cụ Safari.
                  </li>
                  <li>
                    Chọn <strong className="text-white">&quot;Thêm vào MH chính&quot;</strong> rồi
                    bấm <strong className="text-white">Thêm</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Mở menu trình duyệt (⋮ hoặc biểu tượng cài đặt trên thanh địa chỉ Chrome/Edge) và
                chọn <strong className="text-[#E2E8F0]">Cài đặt ứng dụng / Thêm vào MH chính</strong>{' '}
                để dùng toàn màn hình trên iPad hoặc Android.
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
