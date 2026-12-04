import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Share,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import type { UseAuthSyncReturn } from '../hooks/useAuthSync';
import type { PwaInstallState } from '../hooks/usePwaInstall';
import {
  exportBackupJsonFile,
  importBackupJsonFile,
  SyncServiceError,
  type SyncMergeSummary,
} from '../services/syncService';

interface SyncBackupModalProps {
  isOpen: boolean;
  pwa: PwaInstallState;
  authSync: UseAuthSyncReturn;
  onClose: () => void;
  onDataMerged: (summary: SyncMergeSummary, sourceLabel: string) => Promise<void>;
  onNotify: (message: string) => void;
}

type BusyAction = null | 'google' | 'sync' | 'signout' | 'export' | 'import' | 'install';

interface InlineFeedback {
  tone: 'success' | 'error';
  message: string;
}

function formatSyncTime(timestamp: number | null): string {
  if (!timestamp) return 'Chưa đồng bộ trong phiên này';
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}

export function SyncBackupModal({
  isOpen,
  pwa,
  authSync,
  onClose,
  onDataMerged,
  onNotify,
}: SyncBackupModalProps) {
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [feedback, setFeedback] = useState<InlineFeedback | null>(null);
  const [avatarFailed, setAvatarFailed] = useState<boolean>(false);
  const [showOfflineSection, setShowOfflineSection] = useState<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const user = authSync.user;
  const avatarUrl =
    typeof user?.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : typeof user?.user_metadata?.picture === 'string'
        ? user.user_metadata.picture
        : null;
  const displayName =
    typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : user?.email || 'Người dùng Google';
  const avatarInitial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const isSyncingCloud = authSync.syncStatus === 'syncing';
  const isBusy = busyAction !== null || isSyncingCloud;

  const handleGoogleSignIn = async () => {
    if (!authSync.isConfigured) {
      setFeedback({
        tone: 'error',
        message: 'Chưa cấu hình biến môi trường Supabase để đăng nhập Google.',
      });
      return;
    }
    setBusyAction('google');
    setFeedback(null);
    try {
      await authSync.signInWithGoogle();
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Không thể khởi tạo đăng nhập Google lúc này. Vui lòng thử lại.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncNow = async () => {
    setBusyAction('sync');
    setFeedback(null);
    try {
      await authSync.syncNow('pull');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setFeedback({
          tone: 'error',
          message: 'Thiết bị đang ngoại tuyến. Dữ liệu vẫn được lưu an toàn trên máy.',
        });
      } else {
        setFeedback({
          tone: 'success',
          message: 'Đã kiểm tra và đồng bộ dữ liệu với Google Cloud.',
        });
      }
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Không thể đồng bộ ngay lúc này. Vui lòng thử lại sau.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOut = async () => {
    setBusyAction('signout');
    setFeedback(null);
    try {
      await authSync.signOut();
      setFeedback({
        tone: 'success',
        message: 'Đã đăng xuất. Toàn bộ dữ liệu học trên máy vẫn được giữ nguyên.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJson = async () => {
    setBusyAction('export');
    setFeedback(null);
    try {
      const exported = await exportBackupJsonFile();
      const msg = `Đã xuất file ${exported.filename} (${exported.vocabCount} thẻ từ · ${exported.practiceCount} câu nói · ${exported.writingCount} bài viết).`;
      setFeedback({ tone: 'success', message: msg });
      onNotify(msg);
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Không thể xuất tệp sao lưu lúc này. Vui lòng thử lại.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusyAction('import');
    setFeedback(null);
    try {
      const summary = await importBackupJsonFile(file);
      await onDataMerged(summary, 'file sao lưu');
      setFeedback({
        tone: 'success',
        message: `Đã nhập & gộp tệp: +${summary.vocabAdded} mới / ${summary.vocabUpdated} cập nhật từ vựng · +${summary.practiceAdded} câu nói · +${summary.writingAdded} bài viết.`,
      });
    } catch (err) {
      const message =
        err instanceof SyncServiceError
          ? err.message
          : 'Không thể nhập tệp sao lưu đã chọn. Vui lòng kiểm tra định dạng JSON.';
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

  const statusBadge = (() => {
    switch (authSync.syncStatus) {
      case 'syncing':
        return {
          label: 'Đang đồng bộ...',
          dotClass: 'bg-amber-400 animate-pulse',
          pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
        };
      case 'offline':
        return {
          label: 'Ngoại tuyến',
          dotClass: 'bg-zinc-400',
          pillClass: 'bg-surface text-ink-muted border border-border-hairline',
        };
      case 'error':
        return {
          label: 'Lỗi kết nối',
          dotClass: 'bg-rose-500',
          pillClass: 'bg-pastel-rose text-pastel-rose-fg',
        };
      default:
        return {
          label: 'Đã đồng bộ',
          dotClass: 'bg-emerald-500',
          pillClass: 'bg-pastel-mint text-pastel-mint-fg',
        };
    }
  })();

  return (
    <div
      data-no-lookup="true"
      className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-backup-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto studio-scroll bg-surface border border-border-hairline rounded-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-pastel-lavender text-pastel-lavender-fg flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="sync-backup-modal-title" className="text-base font-semibold text-ink">
                Tài khoản &amp; Đồng bộ dữ liệu
              </h2>
              <p className="text-xs text-ink-subtle">
                Đồng bộ đa thiết bị qua Google và sao lưu ngoại tuyến an toàn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại đồng bộ"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-subtle hover:text-ink hover:bg-surface-inset transition-all duration-150 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inline status / error feedback */}
        {feedback && (
          <div
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            className={`rounded-2xl px-3.5 py-2.5 border text-xs leading-relaxed flex items-start gap-2 ${
              feedback.tone === 'success'
                ? 'bg-pastel-mint text-pastel-mint-fg border-pastel-mint/40'
                : 'bg-pastel-rose text-pastel-rose-fg border-pastel-rose/40'
            }`}
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-pastel-mint-fg shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-pastel-rose-fg shrink-0 mt-0.5" />
            )}
            <p className="flex-1 break-words">{feedback.message}</p>
          </div>
        )}

        {/* ==================== PHẦN 1 (CHÍNH): GOOGLE ACCOUNT & CLOUD SYNC ==================== */}
        <section className="rounded-2xl bg-surface-inset border border-border-hairline p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">
              Tài khoản Google &amp; Đồng bộ đám mây
            </h3>
            {user && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusBadge.pillClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
                <span>{statusBadge.label}</span>
              </span>
            )}
          </div>

          {!user ? (
            <div className="space-y-3">
              <p className="text-xs text-ink-muted leading-relaxed">
                Đăng nhập Google để tự động gộp và đồng bộ từ vựng SRS, điểm phát âm và bài Writing
                trên mọi thiết bị.
              </p>

              <button
                type="button"
                disabled={isBusy || authSync.isAuthLoading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover active:scale-[0.99] text-cta-fg text-sm font-semibold transition-all duration-150 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {busyAction === 'google' || authSync.isAuthLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                )}
                <span>Tiếp tục với Google</span>
              </button>

              {!authSync.isConfigured && (
                <p className="text-[11px] text-ink-subtle leading-relaxed">
                  Chế độ khách đang hoạt động: dữ liệu vẫn được lưu tự động trên trình duyệt máy
                  này.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* User profile card */}
              <div className="rounded-2xl bg-surface border border-border-hairline p-3 flex items-center gap-3">
                {avatarUrl && !avatarFailed ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-border-hairline"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-pastel-lavender text-pastel-lavender-fg font-bold text-sm flex items-center justify-center shrink-0">
                    {avatarInitial}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-ink truncate">{displayName}</div>
                  <div className="text-[11px] text-ink-muted truncate">{user.email}</div>
                  <div className="text-[11px] text-ink-subtle mt-0.5">
                    Đồng bộ gần nhất: {formatSyncTime(authSync.lastSyncedAt)}
                  </div>
                </div>
              </div>

              {/* Optional API Key sync toggle (default OFF) */}
              <div className="rounded-2xl bg-surface border border-border-hairline p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <KeyRound className="w-4 h-4 text-accent shrink-0" />
                    <span className="text-xs font-semibold text-ink">
                      Đồng bộ kèm Gemini API Key cá nhân
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={authSync.syncApiKeyEnabled}
                    aria-label="Đồng bộ kèm Gemini API Key cá nhân"
                    onClick={() => authSync.setSyncApiKeyEnabled(!authSync.syncApiKeyEnabled)}
                    className={`relative w-11 h-6 rounded-full transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      authSync.syncApiKeyEnabled ? 'bg-accent' : 'bg-border-hairline'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-xs transform transition-transform duration-150 mt-0.5 ${
                        authSync.syncApiKeyEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-[11px] text-ink-subtle leading-relaxed">
                  Mặc định <strong>TẮT</strong> để bảo mật. Chỉ bật khi bạn dùng thiết bị cá nhân
                  tin cậy và muốn dùng chung API Key riêng trên iPad / điện thoại khác.
                </p>
              </div>

              {/* Sync Now + Sign Out */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSyncNow()}
                  className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-cta hover:bg-cta-hover active:scale-[0.98] text-cta-fg text-xs sm:text-sm font-semibold transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  {busyAction === 'sync' || isSyncingCloud ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>Đồng bộ ngay</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSignOut()}
                  className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs sm:text-sm font-semibold text-ink-muted hover:text-ink transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'signout' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogOut className="w-4 h-4" />
                  )}
                  <span>Đăng xuất</span>
                </button>
              </div>

              <p className="text-[11px] text-ink-subtle leading-relaxed">
                Khi đăng xuất, toàn bộ từ vựng, điểm Speaking và bài viết trên máy này vẫn được giữ
                nguyên an toàn.
              </p>
            </div>
          )}
        </section>

        {/* ==================== PHẦN 2 (PHỤ): JSON BACKUP & PWA INSTALL ==================== */}
        <section className="rounded-2xl bg-surface-inset border border-border-hairline overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOfflineSection((prev) => !prev)}
            aria-expanded={showOfflineSection}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-surface/40 transition-all duration-150 cursor-pointer"
          >
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-ink">
                Sao lưu ngoại tuyến JSON &amp; Cài đặt App PWA
              </h3>
              <p className="text-[11px] text-ink-subtle">
                Dự phòng file .json cá nhân và cài đặt ứng dụng lên màn hình chính
              </p>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-ink-subtle shrink-0 transition-transform duration-150 ${
                showOfflineSection ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showOfflineSection && (
            <div className="px-4 pb-4 pt-1 space-y-3.5 border-t border-border-hairline/60">
              <div className="space-y-2.5 pt-2">
                <p className="text-[11px] text-ink-subtle leading-relaxed">
                  Xuất file để cất lên iCloud / Google Drive bảo vệ vĩnh viễn kho thẻ SRS, điểm
                  luyện nói và bài Writing. Khi nhập sẽ tự động gộp thông minh, không ghi đè mất dữ
                  liệu đang có.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleExportJson()}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'export' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 text-accent" />
                    )}
                    <span>Xuất tệp JSON</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-surface hover:bg-surface-inset border border-border-hairline text-xs font-semibold text-ink transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'import' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4 text-pastel-mint-fg" />
                    )}
                    <span>Nhập tệp JSON</span>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </div>

              {!pwa.isStandalone && (
                <div className="rounded-2xl bg-surface border border-border-hairline p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-accent shrink-0" />
                    <h4 className="text-xs font-semibold text-ink">
                      Cài đặt App (PWA) lên màn hình chính
                    </h4>
                  </div>

                  {pwa.canPromptInstall ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-ink-subtle leading-relaxed">
                        Mở English Studio toàn màn hình như ứng dụng gốc, phản hồi cảm ứng mượt mà
                        hơn.
                      </p>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTriggerInstall()}
                        className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover active:scale-[0.98] text-cta-fg text-xs font-semibold transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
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
                    <div className="space-y-1 text-[11px] text-ink-muted leading-relaxed">
                      <p className="font-semibold text-ink flex items-center gap-1.5">
                        <Share className="w-3.5 h-3.5 text-accent" />
                        <span>Hướng dẫn cài đặt trên Safari iPadOS / iOS:</span>
                      </p>
                      <ol className="list-decimal list-inside space-y-0.5 text-ink-muted">
                        <li>
                          Chạm biểu tượng <strong className="text-ink">Chia sẻ</strong> trên thanh
                          công cụ Safari.
                        </li>
                        <li>
                          Chọn <strong className="text-ink">&quot;Thêm vào MH chính&quot;</strong>{' '}
                          rồi bấm <strong className="text-ink">Thêm</strong>.
                        </li>
                      </ol>
                    </div>
                  ) : (
                    <p className="text-[11px] text-ink-subtle leading-relaxed">
                      Mở menu trình duyệt (⋮ hoặc biểu tượng cài đặt trên thanh địa chỉ Chrome/Edge)
                      và chọn <strong className="text-ink">Cài đặt ứng dụng / Thêm vào MH chính</strong>{' '}
                      để dùng toàn màn hình trên iPad hoặc Android.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
