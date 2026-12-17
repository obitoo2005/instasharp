import { FFmpeg } from '@ffmpeg/ffmpeg';
import type { LogEvent, ProgressEvent } from '@ffmpeg/ffmpeg';
import { ENGINE_CORE_PATH, ENGINE_WASM_PATH } from './constants';
import type { CodecCapabilities, EngineState } from './types';

export class CancelledError extends Error {
  constructor() {
    super('Processing was cancelled.');
    this.name = 'CancelledError';
  }
}

export interface ExecResult {
  code: number;
  logs: string[];
  cancelled: boolean;
}

export interface ExecOptions {
  onProgress?: (ratio: number, timeMicros: number) => void;
  onLog?: (line: string) => void;
}

interface ActiveExec {
  cancelled: boolean;
  reject: (error: Error) => void;
  logs: string[];
}

const LOAD_FAILED_MESSAGE =
  'The FFmpeg engine could not start. Make sure the ffmpeg core files were served, then reload.';

function resolveAsset(path: string): string {
  return new URL(path, document.baseURI).href;
}

async function fetchAsBlobURL(
  url: string,
  mime: string,
  onProgress?: (ratio: number) => void,
): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url.split('/').pop() ?? 'engine file'} (HTTP ${response.status}).`);
  }
  const total = Number(response.headers.get('content-length') ?? 0);
  let blob: Blob;
  if (response.body && total > 0) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(Math.min(1, loaded / total));
      }
    }
    blob = new Blob(chunks as BlobPart[], { type: mime });
  } else {
    blob = new Blob([await response.arrayBuffer()], { type: mime });
    onProgress?.(1);
  }
  return URL.createObjectURL(blob);
}

const INITIAL_STATE: EngineState = {
  status: 'idle',
  progress: 0,
  message: 'Engine idle',
  capabilities: null,
  error: null,
};

/**
 * Single-threaded FFmpeg.wasm engine. Runs locally in a Web Worker; no media
 * ever leaves the device. One job at a time to keep memory bounded on phones.
 */
class FFmpegEngine {
  private ffmpeg: FFmpeg | null = null;
  private loading: Promise<void> | null = null;
  private active: ActiveExec | null = null;
  private logHandler: ((message: string) => void) | null = null;
  private progressHandler: ((event: ProgressEvent) => void) | null = null;
  private listeners = new Set<(state: EngineState) => void>();
  private state: EngineState = INITIAL_STATE;
  private blobUrls: string[] = [];

  getState(): EngineState {
    return this.state;
  }

  subscribe(listener: (state: EngineState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<EngineState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }

  get isReady(): boolean {
    return Boolean(this.ffmpeg) && this.state.status === 'ready';
  }

  get isBusy(): boolean {
    return this.active !== null;
  }

  /** Loads the engine if needed. Safe to call concurrently. */
  async ensureLoaded(): Promise<void> {
    if (this.isReady) return;
    if (this.loading) return this.loading;

    this.loading = this.loadInternal().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async loadInternal(): Promise<void> {
    this.setState({
      status: 'loading',
      progress: 0,
      message: 'Fetching FFmpeg core…',
      error: null,
    });

    const ffmpeg = new FFmpeg();
    try {
      ffmpeg.on('log', (event: LogEvent) => {
        this.logHandler?.(event.message);
      });
      ffmpeg.on('progress', (event: ProgressEvent) => {
        this.progressHandler?.(event);
      });

      const coreURL = await fetchAsBlobURL(resolveAsset(ENGINE_CORE_PATH), 'text/javascript');
      this.blobUrls.push(coreURL);
      this.setState({ progress: 0.03, message: 'Fetching FFmpeg engine (32 MB, cached after first load)…' });

      const wasmURL = await fetchAsBlobURL(resolveAsset(ENGINE_WASM_PATH), 'application/wasm', (ratio) => {
        this.setState({
          progress: 0.03 + ratio * 0.72,
          message: `Loading FFmpeg engine… ${Math.round(ratio * 100)}%`,
        });
      });
      this.blobUrls.push(wasmURL);

      this.setState({ progress: 0.78, message: 'Starting WebAssembly engine…' });
      await ffmpeg.load({ coreURL, wasmURL });
      this.ffmpeg = ffmpeg;

      this.setState({ progress: 0.9, message: 'Inspecting available codecs…' });
      const capabilities = await this.probeCapabilities();

      this.setState({
        status: 'ready',
        progress: 1,
        message: `Engine ready · FFmpeg ${capabilities.version}`,
        capabilities,
        error: null,
      });
    } catch (error) {
      // Reset so a later retry can start from a clean worker.
      try {
        ffmpeg.terminate();
      } catch {
        /* ignore */
      }
      this.ffmpeg = null;
      for (const url of this.blobUrls) URL.revokeObjectURL(url);
      this.blobUrls = [];
      const message = error instanceof Error ? error.message : String(error);
      this.setState({
        status: 'error',
        progress: 0,
        message: 'Engine failed to start',
        error: message.includes('HTTP') || message.includes('ffmpeg') ? message : LOAD_FAILED_MESSAGE,
      });
      throw error;
    }
  }

  private async probeCapabilities(): Promise<CodecCapabilities> {
    const encoderNames = new Set<string>();
    const filterNames = new Set<string>();
    let version = 'unknown';

    const versionResult = await this.rawExec(['-hide_banner', '-version']);
    const versionMatch = versionResult.logs.join('\n').match(/ffmpeg version (\S+)/i);
    if (versionMatch) version = versionMatch[1].split('-')[0];

    const encodersResult = await this.rawExec(['-hide_banner', '-encoders']);
    for (const line of encodersResult.logs) {
      const match = line.match(/^\s*[VAS][A-Z.]{5}\s+(\S+)/);
      if (match) encoderNames.add(match[1]);
    }

    const filtersResult = await this.rawExec(['-hide_banner', '-filters']);
    for (const line of filtersResult.logs) {
      const match = line.match(/^\s*\S{3}\s+(\S+)\s+[A-Z|]+->[A-Z|]+/);
      if (match) filterNames.add(match[1]);
    }

    const h264 = encoderNames.has('libx264');
    const hevc = encoderNames.has('libx265');
    const vp9 = encoderNames.has('libvpx-vp9');
    const aac = encoderNames.has('aac');
    const opus = encoderNames.has('libopus');
    const tonemap = filterNames.has('zscale') && filterNames.has('tonemap');

    return {
      h264: h264 && aac,
      hevc: hevc && aac,
      vp9: vp9 && opus,
      aac,
      opus,
      tonemap,
      version,
      encoders: [...encoderNames].sort(),
      filters: ['zscale', 'tonemap', 'gblur', 'overlay', 'ssim'].filter((name) => filterNames.has(name)),
    };
  }

  /** Executes an FFmpeg command after ensuring the engine is loaded. */
  async exec(args: string[], options: ExecOptions = {}): Promise<ExecResult> {
    await this.ensureLoaded();
    return this.rawExec(args, options);
  }

  private async rawExec(args: string[], options: ExecOptions = {}): Promise<ExecResult> {
    if (!this.ffmpeg) throw new Error('The FFmpeg engine is not loaded.');
    if (this.active) throw new Error('The FFmpeg engine is busy with another job.');
    // Note: rawExec is also used by probeCapabilities() while the engine is
    // still in the 'loading' state, before it is marked ready.

    const logs: string[] = [];
    let rejectActive: (error: Error) => void = () => undefined;
    const cancellation = new Promise<never>((_, reject) => {
      rejectActive = reject;
    });

    const active: ActiveExec = {
      cancelled: false,
      reject: rejectActive,
      logs,
    };
    this.active = active;
    this.logHandler = (message) => {
      if (logs.length < 6000) logs.push(message);
      options.onLog?.(message);
    };
    this.progressHandler = (event) => {
      options.onProgress?.(event.progress, event.time);
    };

    try {
      const code = await Promise.race([this.ffmpeg.exec(args), cancellation]);
      return { code, logs, cancelled: false };
    } catch (error) {
      if (active.cancelled || error instanceof CancelledError) {
        return { code: -1, logs, cancelled: true };
      }
      throw error;
    } finally {
      this.active = null;
      this.logHandler = null;
      this.progressHandler = null;
    }
  }

  async writeFile(path: string, data: Uint8Array | string): Promise<void> {
    if (!this.ffmpeg) throw new Error('The FFmpeg engine is not loaded.');
    await this.ffmpeg.writeFile(path, data);
  }

  async readFile(path: string): Promise<Uint8Array> {
    if (!this.ffmpeg) throw new Error('The FFmpeg engine is not loaded.');
    const data = await this.ffmpeg.readFile(path);
    if (typeof data === 'string') return new TextEncoder().encode(data);
    return data;
  }

  async deleteFile(path: string): Promise<void> {
    if (!this.ffmpeg) return;
    try {
      await this.ffmpeg.deleteFile(path);
    } catch {
      /* file may not exist */
    }
  }

  /**
   * Stops the running job. FFmpeg.wasm cannot interrupt synchronously, so the
   * worker is terminated and re-created on the next job.
   */
  cancel(): boolean {
    const active = this.active;
    if (!active) return false;
    active.cancelled = true;
    active.reject(new CancelledError());
    try {
      this.ffmpeg?.terminate();
    } catch {
      /* ignore */
    }
    this.ffmpeg = null;
    for (const url of this.blobUrls) URL.revokeObjectURL(url);
    this.blobUrls = [];
    this.setState({
      status: 'idle',
      progress: 0,
      message: 'Engine reset after cancel',
      capabilities: this.state.capabilities,
      error: null,
    });
    return true;
  }

  /** Release the worker (used before page unload or explicit reset). */
  dispose(): void {
    if (this.active) this.cancel();
    try {
      this.ffmpeg?.terminate();
    } catch {
      /* ignore */
    }
    this.ffmpeg = null;
    for (const url of this.blobUrls) URL.revokeObjectURL(url);
    this.blobUrls = [];
    this.setState({ ...INITIAL_STATE });
  }
}

export const engine = new FFmpegEngine();
