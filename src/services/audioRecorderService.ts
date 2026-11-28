export const MAX_RECORDING_SECONDS = 30;
export const MIN_RECORDING_MS = 1000;
export const SILENCE_PEAK_RMS_THRESHOLD = 0.012;

const SAFARI_MIME_CANDIDATES: readonly string[] = ['audio/mp4', 'audio/aac'];

const STANDARD_MIME_CANDIDATES: readonly string[] = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
];

export type AudioRecorderErrorCode =
  | 'PERMISSION_DENIED'
  | 'NO_MICROPHONE'
  | 'UNSUPPORTED'
  | 'TOO_SHORT'
  | 'SILENT'
  | 'RECORDER_FAILED';

export class AudioRecorderError extends Error {
  readonly code: AudioRecorderErrorCode;

  constructor(code: AudioRecorderErrorCode, message: string) {
    super(message);
    this.name = 'AudioRecorderError';
    this.code = code;
  }
}

export interface RecordedAudioOutput {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  peakRms: number;
}

export interface RecorderCallbacks {
  onRemainingSeconds?: (seconds: number) => void;
  onLevel?: (level: number) => void;
  onAutoStop?: (output: RecordedAudioOutput) => void;
  onAutoStopError?: (error: AudioRecorderError) => void;
}

interface WebkitAudioWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.AudioContext === 'function') {
    return window.AudioContext;
  }
  const webkitCtor = (window as WebkitAudioWindow).webkitAudioContext;
  return typeof webkitCtor === 'function' ? webkitCtor : null;
}

export function isAppleWebKitSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIosDevice = /iPad|iPhone|iPod/i.test(ua);
  const isIpadDesktopMode =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  const isSafari =
    /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/i.test(ua);
  return isIosDevice || isIpadDesktopMode || isSafari;
}

export function detectSupportedRecorderMimeType(
  isSafariPlatform: boolean = isAppleWebKitSafari(),
): string {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }
  if (typeof window.MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }

  const candidates = isSafariPlatform ? SAFARI_MIME_CANDIDATES : STANDARD_MIME_CANDIDATES;
  for (const candidate of candidates) {
    try {
      if (window.MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser-specific isTypeSupported quirks
    }
  }
  return '';
}

function mapMediaDeviceError(err: unknown): AudioRecorderError {
  const domErr = err as { name?: unknown; message?: unknown } | null;
  const name = typeof domErr?.name === 'string' ? domErr.name : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return new AudioRecorderError(
      'PERMISSION_DENIED',
      'Trình duyệt đang chặn quyền Micro. Trên Safari iPad: chạm biểu tượng "aA" trên thanh địa chỉ → Cài đặt trang web → Micro → Cho phép. Trên Chrome Android: chạm biểu tượng ổ khóa/cài đặt cạnh URL → Quyền → Micro → Cho phép.',
    );
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return new AudioRecorderError(
      'NO_MICROPHONE',
      'Không tìm thấy micro khả dụng trên thiết bị. Hãy kiểm tra tai nghe hoặc micro rồi thử lại.',
    );
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return new AudioRecorderError(
      'RECORDER_FAILED',
      'Micro đang bận do ứng dụng khác sử dụng. Hãy đóng ứng dụng kia và thử thu âm lại.',
    );
  }

  return new AudioRecorderError(
    'RECORDER_FAILED',
    'Không thể khởi động trình thu âm lúc này. Vui lòng thử lại.',
  );
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const raw = reader.result;
      if (typeof raw !== 'string') {
        reject(new Error('Không thể đọc dữ liệu âm thanh.'));
        return;
      }
      const commaIdx = raw.indexOf(',');
      resolve(commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Không thể chuyển đổi bản thu âm.'));
    reader.readAsDataURL(blob);
  });
}

async function measureBlobPeakRms(blob: Blob): Promise<number | null> {
  const AudioCtxCtor = getAudioContextConstructor();
  if (!AudioCtxCtor) return null;

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    ctx = new AudioCtxCtor();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    let peak = 0;
    const channels = audioBuffer.numberOfChannels;
    for (let ch = 0; ch < channels; ch += 1) {
      const data = audioBuffer.getChannelData(ch);
      const step = Math.max(1, Math.floor(data.length / 8000));
      for (let i = 0; i < data.length; i += step) {
        const sample = Math.abs(data[i]);
        if (sample > peak) peak = sample;
        if (peak >= SILENCE_PEAK_RMS_THRESHOLD) return peak;
      }
    }
    return peak;
  } catch {
    return null;
  } finally {
    if (ctx && ctx.state !== 'closed') {
      try {
        await ctx.close();
      } catch {
        // Ignore close errors
      }
    }
  }
}

function stopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  }
}

export class AudioRecorderController {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private chunks: Blob[] = [];
  private selectedMimeType = '';
  private startedAt = 0;
  private peakRms = 0;
  private rafId: number | null = null;
  private countdownIntervalId: number | null = null;
  private autoStopTimeoutId: number | null = null;
  private stopSafetyTimeoutId: number | null = null;
  private startSeq = 0;
  private isCancelled = false;
  private isStopping = false;
  private callbacks: RecorderCallbacks = {};
  private stopPromise: Promise<RecordedAudioOutput> | null = null;
  private rejectPendingStop: ((err: AudioRecorderError) => void) | null = null;

  get isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  async start(callbacks: RecorderCallbacks = {}): Promise<void> {
    this.dispose();
    const mySeq = ++this.startSeq;

    if (
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      throw new AudioRecorderError(
        'UNSUPPORTED',
        'Trình duyệt hiện tại không hỗ trợ thu âm trực tiếp (MediaRecorder). Hãy dùng Safari iPadOS hoặc Chrome bản mới.',
      );
    }

    this.callbacks = callbacks;
    this.chunks = [];
    this.peakRms = 0;
    this.isCancelled = false;
    this.isStopping = false;
    this.stopPromise = null;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      throw mapMediaDeviceError(err);
    }

    if (this.isCancelled || mySeq !== this.startSeq) {
      stopStreamTracks(stream);
      throw new AudioRecorderError('RECORDER_FAILED', 'Đã hủy thu âm.');
    }

    this.stream = stream;

    try {
      const isSafari = isAppleWebKitSafari();
      const preferredMime = detectSupportedRecorderMimeType(isSafari);
      const options: MediaRecorderOptions = isSafari
        ? {
            ...(preferredMime ? { mimeType: preferredMime } : {}),
          }
        : {
            audioBitsPerSecond: 32_000,
            ...(preferredMime ? { mimeType: preferredMime } : {}),
          };

      let recorder: MediaRecorder;
      try {
        recorder =
          Object.keys(options).length > 0
            ? new MediaRecorder(stream, options)
            : new MediaRecorder(stream);
      } catch {
        // Fallback without options for strict Safari iPadOS builds
        recorder = new MediaRecorder(stream);
      }

      this.recorder = recorder;
      this.selectedMimeType =
        recorder.mimeType || preferredMime || (isSafari ? 'audio/mp4' : 'audio/webm');

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data);
        }
      };

      // Skip AudioContext on Apple WebKit / Safari so WebKit never mutes MediaRecorder's audio stream
      if (!isSafari) {
        this.setupAnalyser(stream);
      }

      this.startedAt = performance.now();
      // Start without timeslice so Safari iPadOS packs one intact MP4/AAC container on stop()
      recorder.start();

      this.callbacks.onRemainingSeconds?.(MAX_RECORDING_SECONDS);
      this.startTimers();
    } catch (err) {
      this.releaseHardware();
      if (err instanceof AudioRecorderError) {
        throw err;
      }
      throw new AudioRecorderError(
        'RECORDER_FAILED',
        'Không thể bắt đầu thu âm trên thiết bị này. Vui lòng thử lại.',
      );
    }
  }

  private setupAnalyser(stream: MediaStream): void {
    const AudioCtxCtor = getAudioContextConstructor();
    if (!AudioCtxCtor) return;

    try {
      const ctx = new AudioCtxCtor();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);

      this.audioContext = ctx;
      this.sourceNode = source;
      this.analyserNode = analyser;

      const timeData = new Uint8Array(analyser.fftSize);

      const sampleFrame = () => {
        if (!this.analyserNode || this.isCancelled || this.isStopping) return;
        this.analyserNode.getByteTimeDomainData(timeData);

        let sumSquares = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const normalized = (timeData[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / timeData.length);
        if (rms > this.peakRms) {
          this.peakRms = rms;
        }

        // Visual amplitude scaled smoothly into [0, 1]
        const visualLevel = Math.min(1, rms * 5.2);
        this.callbacks.onLevel?.(visualLevel);

        this.rafId = window.requestAnimationFrame(sampleFrame);
      };

      this.rafId = window.requestAnimationFrame(sampleFrame);
    } catch {
      this.releaseAnalyserContext();
      // Allow recording to proceed cleanly even if WebAudio analyser fails
      this.peakRms = SILENCE_PEAK_RMS_THRESHOLD + 0.05;
    }
  }

  private releaseAnalyserContext(): void {
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.sourceNode = null;
    }

    if (this.analyserNode) {
      try {
        this.analyserNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.analyserNode = null;
    }

    if (this.audioContext) {
      const ctx = this.audioContext;
      this.audioContext = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }

  private startTimers(): void {
    this.countdownIntervalId = window.setInterval(() => {
      const elapsedSec = Math.floor((performance.now() - this.startedAt) / 1000);
      const remaining = Math.max(0, MAX_RECORDING_SECONDS - elapsedSec);
      this.callbacks.onRemainingSeconds?.(remaining);
    }, 250);

    this.autoStopTimeoutId = window.setTimeout(() => {
      if (!this.isRecording || this.isStopping || this.isCancelled) return;
      this.callbacks.onRemainingSeconds?.(0);
      void this.stop()
        .then((output) => {
          this.callbacks.onAutoStop?.(output);
        })
        .catch((err: unknown) => {
          const recorderErr =
            err instanceof AudioRecorderError
              ? err
              : new AudioRecorderError('RECORDER_FAILED', 'Không thể hoàn tất bản thu âm.');
          this.callbacks.onAutoStopError?.(recorderErr);
        });
    }, MAX_RECORDING_SECONDS * 1000);
  }

  private clearTimers(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.countdownIntervalId !== null) {
      window.clearInterval(this.countdownIntervalId);
      this.countdownIntervalId = null;
    }
    if (this.autoStopTimeoutId !== null) {
      window.clearTimeout(this.autoStopTimeoutId);
      this.autoStopTimeoutId = null;
    }
    if (this.stopSafetyTimeoutId !== null) {
      window.clearTimeout(this.stopSafetyTimeoutId);
      this.stopSafetyTimeoutId = null;
    }
  }

  /**
   * Mandatory hardware cleanup: stops all MediaStreamTracks & closes AudioContext
   * immediately so Safari iPadOS restores full speaker volume and releases the mic.
   */
  private releaseHardware(): void {
    this.clearTimers();
    this.releaseAnalyserContext();
    stopStreamTracks(this.stream);
    this.stream = null;
    this.recorder = null;
    this.callbacks.onLevel?.(0);
  }

  stop(): Promise<RecordedAudioOutput> {
    if (this.stopPromise) return this.stopPromise;

    const recorder = this.recorder;
    if (!recorder || recorder.state === 'inactive') {
      this.releaseHardware();
      return Promise.reject(
        new AudioRecorderError('RECORDER_FAILED', 'Không có phiên thu âm nào đang chạy.'),
      );
    }

    this.isStopping = true;
    const durationMs = Math.max(0, Math.round(performance.now() - this.startedAt));
    const capturedPeakRms = this.peakRms;
    const hadAnalyser = this.analyserNode !== null;
    const fallbackMime = this.selectedMimeType || 'audio/mp4';

    this.stopPromise = new Promise<RecordedAudioOutput>((resolve, reject) => {
      let settled = false;
      const finishReject = (err: AudioRecorderError) => {
        if (settled) return;
        settled = true;
        this.rejectPendingStop = null;
        this.stopPromise = null;
        reject(err);
      };
      const finishResolve = (out: RecordedAudioOutput) => {
        if (settled) return;
        settled = true;
        this.rejectPendingStop = null;
        this.stopPromise = null;
        resolve(out);
      };

      this.rejectPendingStop = finishReject;

      const finalize = async () => {
        const mimeType = recorder.mimeType || this.chunks[0]?.type || fallbackMime;
        const blob = new Blob(this.chunks, { type: mimeType });
        this.chunks = [];
        this.releaseHardware();

        if (this.isCancelled) {
          finishReject(new AudioRecorderError('RECORDER_FAILED', 'Đã hủy thu âm.'));
          return;
        }

        if (durationMs < MIN_RECORDING_MS) {
          finishReject(
            new AudioRecorderError(
              'TOO_SHORT',
              'Bản thu quá ngắn (dưới 1 giây). Hãy đọc trọn câu rồi bấm Dừng.',
            ),
          );
          return;
        }

        if (blob.size < 256) {
          finishReject(
            new AudioRecorderError(
              'SILENT',
              'Không thu được giọng nói, hãy nói gần micro và thử lại.',
            ),
          );
          return;
        }

        let effectivePeakRms = capturedPeakRms;
        if (!hadAnalyser) {
          const decodedPeak = await measureBlobPeakRms(blob);
          if (this.isCancelled) {
            finishReject(new AudioRecorderError('RECORDER_FAILED', 'Đã hủy thu âm.'));
            return;
          }
          if (decodedPeak !== null) {
            effectivePeakRms = decodedPeak;
            if (decodedPeak < SILENCE_PEAK_RMS_THRESHOLD) {
              finishReject(
                new AudioRecorderError(
                  'SILENT',
                  'Không thu được giọng nói, hãy nói gần micro và thử lại.',
                ),
              );
              return;
            }
          }
        } else if (capturedPeakRms < SILENCE_PEAK_RMS_THRESHOLD) {
          finishReject(
            new AudioRecorderError(
              'SILENT',
              'Không thu được giọng nói, hãy nói gần micro và thử lại.',
            ),
          );
          return;
        }

        finishResolve({
          blob,
          mimeType,
          durationMs,
          peakRms: effectivePeakRms,
        });
      };

      recorder.onstop = () => {
        void finalize();
      };
      recorder.onerror = () => {
        this.chunks = [];
        this.releaseHardware();
        finishReject(
          new AudioRecorderError(
            'RECORDER_FAILED',
            'Lỗi trong quá trình đóng gói bản thu âm. Vui lòng thử lại.',
          ),
        );
      };

      this.stopSafetyTimeoutId = window.setTimeout(() => {
        this.chunks = [];
        this.releaseHardware();
        finishReject(
          new AudioRecorderError(
            'RECORDER_FAILED',
            'Không thể hoàn tất đóng gói bản thu âm kịp thời. Vui lòng thử lại.',
          ),
        );
      }, 3000);

      try {
        recorder.stop();
      } catch {
        this.chunks = [];
        this.releaseHardware();
        finishReject(
          new AudioRecorderError(
            'RECORDER_FAILED',
            'Không thể dừng phiên thu âm. Vui lòng thử lại.',
          ),
        );
      }
    });

    return this.stopPromise;
  }

  cancel(): void {
    this.isCancelled = true;
    this.isStopping = true;
    this.startSeq += 1;

    if (this.rejectPendingStop) {
      const rejectStop = this.rejectPendingStop;
      this.rejectPendingStop = null;
      rejectStop(new AudioRecorderError('RECORDER_FAILED', 'Đã hủy thu âm.'));
    }
    this.stopPromise = null;

    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.onstop = null;
        this.recorder.ondataavailable = null;
        this.recorder.onerror = null;
        this.recorder.stop();
      } catch {
        // Ignore stop errors during cancel
      }
    }

    this.chunks = [];
    this.releaseHardware();
  }

  dispose(): void {
    this.cancel();
  }
}
