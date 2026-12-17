import { extractFfmpegError, parseFfmpegAnalysis } from './analyzer';
import { buildEncodeArgs, buildSsimGraph, getExtension } from './command';
import { engine } from './engine';
import { safeFileName } from './format';
import { navigate } from './router';
import { useAppStore } from './store';
import { captureThumbnail } from './thumbnail';
import type {
  Analysis,
  EncodePlan,
  HistoryEntry,
  JobPhase,
  JobState,
  OutputVideo,
  SourceVideo,
} from './types';

let cancelRequested = false;

function makeJob(phase: JobPhase, message: string, extra: Partial<JobState> = {}): JobState {
  return {
    phase,
    progress: 0,
    message,
    startedAt: Date.now(),
    elapsedMs: 0,
    error: null,
    logs: [],
    cancellable: false,
    ...extra,
  };
}

function patchJob(patch: Partial<JobState>): void {
  const current = useAppStore.getState().job;
  if (!current) return;
  useAppStore.setState({ job: { ...current, ...patch } });
}

function engineMessage(error: unknown): string {
  const engineState = engine.getState();
  if (engineState.status === 'error' && engineState.error) return engineState.error;
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Reads the source with FFmpeg (-i) and parses the stream report. The file is
 * copied into the engine's in-memory FS only for the probe and deleted right
 * after; nothing is uploaded anywhere.
 */
export async function analyzeSource(source: SourceVideo): Promise<Analysis | null> {
  if (engine.isBusy) return null;
  const input = `probe-${Date.now()}.${getExtension(source.name)}`;
  useAppStore.setState({ analysis: null, analysisState: 'loading', analysisError: null });

  try {
    await engine.ensureLoaded();
    const bytes = new Uint8Array(await source.file.arrayBuffer());
    await engine.writeFile(input, bytes);
    const result = await engine.exec(['-hide_banner', '-i', input]);
    const log = result.logs.join('\n');

    if (!/Input #0/.test(log)) {
      const detail = extractFfmpegError(result.logs);
      throw new Error(
        /invalid data|moov atom|no such file|could not find codec/i.test(detail)
          ? `FFmpeg could not read this file. ${detail}`
          : 'No readable video stream was found. Try an MP4 (H.264), MOV or WebM file.',
      );
    }

    const analysis = parseFfmpegAnalysis(log, source.size, {
      width: source.width,
      height: source.height,
      duration: source.duration,
    });
    if (!analysis.width || !analysis.height) {
      throw new Error('FFmpeg found no video dimensions in this file.');
    }

    if (useAppStore.getState().source?.url !== source.url) return null;
    useAppStore.setState({ analysis, analysisState: 'ready', analysisError: null });
    return analysis;
  } catch (error) {
    if (useAppStore.getState().source?.url === source.url) {
      useAppStore.setState({ analysisState: 'error', analysisError: engineMessage(error) });
    }
    return null;
  } finally {
    await engine.deleteFile(input);
  }
}

/**
 * Encodes the source using the plan, stores a copy of the result in the
 * history, and navigates to the Export studio. The original File is never
 * modified or overwritten.
 */
export async function runOptimize(
  plan: EncodePlan,
  source: SourceVideo,
  analysis: Analysis | null,
): Promise<OutputVideo | null> {
  if (engine.isBusy) {
    useAppStore.getState().showToast('error', 'The engine is already working on a job.');
    return null;
  }

  cancelRequested = false;
  const startedAt = Date.now();
  const input = `in-${startedAt}.${getExtension(source.name)}`;
  const output = `out-${startedAt}.${plan.format}`;
  const logBuffer: string[] = [];
  let lastLogFlush = 0;
  let creatingOutputUrl: string | null = null;

  useAppStore.getState().setOutput(null);
  useAppStore.setState({
    job: makeJob('preparing', 'Preparing the on-device encoder…', { cancellable: true }),
  });

  const markCancelled = () => {
    patchJob({
      phase: 'cancelled',
      message: 'Optimization cancelled. Your original file is unchanged.',
      cancellable: false,
      elapsedMs: Date.now() - startedAt,
    });
  };

  try {
    await engine.ensureLoaded();
    if (cancelRequested) {
      markCancelled();
      return null;
    }

    patchJob({ message: 'Loading the video into encoder memory…' });
    const inputBytes = new Uint8Array(await source.file.arrayBuffer());
    await engine.writeFile(input, inputBytes);
    if (cancelRequested) {
      markCancelled();
      return null;
    }

    patchJob({
      phase: 'encoding',
      progress: 0.03,
      message: `Encoding ${plan.width}×${plan.height} · ${plan.codec === 'h264' ? 'H.264' : plan.codec === 'hevc' ? 'HEVC' : 'VP9'}`,
      cancellable: true,
      startedAt,
    });

    const built = buildEncodeArgs(plan, input, output);
    const result = await engine.exec(built.args, {
      onProgress: (ratio) => {
        const clamped = Math.max(0, Math.min(1, ratio));
        patchJob({ progress: 0.03 + clamped * 0.9 });
      },
      onLog: (line) => {
        logBuffer.push(line);
        if (logBuffer.length > 400) logBuffer.shift();
        const now = Date.now();
        if (now - lastLogFlush > 350) {
          lastLogFlush = now;
          patchJob({ logs: logBuffer.slice(-48) });
        }
      },
    });
    patchJob({ logs: logBuffer.slice(-48) });

    if (result.cancelled || cancelRequested) {
      markCancelled();
      return null;
    }
    if (result.code !== 0) {
      throw new Error(extractFfmpegError(result.logs));
    }

    patchJob({ phase: 'finalizing', progress: 0.96, message: 'Packaging the export…', cancellable: false });
    const data = await engine.readFile(output);
    if (!data || data.byteLength === 0) {
      throw new Error('The encoder finished without producing an output file.');
    }

    const mime = plan.format === 'webm' ? 'video/webm' : 'video/mp4';
    const blob = new Blob([data as BlobPart], { type: mime });
    const url = URL.createObjectURL(blob);
    creatingOutputUrl = url;

    const duration = analysis?.duration || source.duration || plan.duration || 0;
    const thumbAt = Math.min(1.2, Math.max(0.05, duration * 0.25));
    const thumbnail = await captureThumbnail(url, thumbAt, 480, 480);
    const elapsedMs = Date.now() - startedAt;

    const outputVideo: OutputVideo = {
      blob,
      url,
      name: safeFileName(source.name, plan.format),
      size: blob.size,
      width: plan.width,
      height: plan.height,
      duration,
      fps: plan.fps,
      format: plan.format,
      codec: plan.codec,
      audioCodec: plan.includeAudio ? plan.audioCodec : 'none',
      bitrate: duration > 0 ? Math.round((blob.size * 8) / duration) : 0,
      createdAt: Date.now(),
      thumbnail,
      plan,
      elapsedMs,
    };

    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: outputVideo.name,
      sourceName: source.name,
      createdAt: outputVideo.createdAt,
      originalBytes: source.size,
      outputBytes: blob.size,
      width: plan.width,
      height: plan.height,
      fps: plan.fps,
      duration,
      format: plan.format,
      codec: plan.codec,
      quality: plan.quality,
      presetId: plan.presetId,
      thumbnail,
      stored: false,
    };

    await useAppStore.getState().addHistory(entry, blob);

    // If the project was replaced while encoding, do not adopt the output.
    if (useAppStore.getState().source?.url !== source.url) {
      URL.revokeObjectURL(url);
      creatingOutputUrl = null;
      return null;
    }

    creatingOutputUrl = null;
    useAppStore.getState().setOutput(outputVideo);
    useAppStore.setState({ job: null });
    navigate('export');
    return outputVideo;
  } catch (error) {
    const message = engineMessage(error);
    patchJob({
      phase: 'error',
      message: 'Encoding failed',
      error: message,
      logs: logBuffer.slice(-48),
      cancellable: false,
      elapsedMs: Date.now() - startedAt,
    });
    return null;
  } finally {
    if (creatingOutputUrl) {
      URL.revokeObjectURL(creatingOutputUrl);
    }
    await engine.deleteFile(input);
    await engine.deleteFile(output);
  }
}

/** Requests cancellation of the active optimization. */
export function cancelOptimize(): void {
  cancelRequested = true;
  const job = useAppStore.getState().job;
  if (!job) return;
  if (job.phase === 'encoding') {
    engine.cancel();
    patchJob({ message: 'Cancelling…', cancellable: false });
  } else if (job.phase === 'preparing') {
    patchJob({ message: 'Cancelling after the current step…', cancellable: false });
  }
}

export interface SsimResult {
  ssim: number;
  sampleSeconds: number;
}

/**
 * Optional, measured SSIM comparison between the export and the original,
 * geometry-matched and limited to a short sample so phones stay responsive.
 */
export async function measureSsim(
  output: OutputVideo,
  source: SourceVideo,
  sampleSeconds = 5,
): Promise<SsimResult> {
  if (engine.isBusy) {
    throw new Error('Wait for the current processing job to finish before measuring.');
  }
  const capabilities = engine.getState().capabilities;
  if (capabilities && !capabilities.filters.includes('ssim')) {
    throw new Error('This FFmpeg build does not include the SSIM filter.');
  }

  const tag = Date.now();
  const outName = `ssim-out-${tag}.${output.format}`;
  const srcName = `ssim-src-${tag}.${getExtension(source.name)}`;

  try {
    await engine.ensureLoaded();
    const outBytes = new Uint8Array(await output.blob.arrayBuffer());
    await engine.writeFile(outName, outBytes);
    const srcBytes = new Uint8Array(await source.file.arrayBuffer());
    await engine.writeFile(srcName, srcBytes);

    const graph = buildSsimGraph(output.plan);
    const result = await engine.exec([
      '-hide_banner',
      '-i',
      outName,
      '-i',
      srcName,
      '-an',
      '-filter_complex',
      graph,
      '-t',
      String(sampleSeconds),
      '-f',
      'null',
      '-',
    ]);
    if (result.code !== 0) {
      throw new Error(extractFfmpegError(result.logs));
    }
    const log = result.logs.join('\n');
    const matches = [...log.matchAll(/All:\s*([0-9.]+)/g)];
    if (matches.length === 0) {
      throw new Error('The SSIM filter did not report a result for this pair.');
    }
    const ssim = Number(matches[matches.length - 1][1]);
    if (!Number.isFinite(ssim) || ssim <= 0) {
      throw new Error('The SSIM result could not be read.');
    }
    return { ssim, sampleSeconds };
  } finally {
    await engine.deleteFile(outName);
    await engine.deleteFile(srcName);
  }
}

/** Generates a short synthetic test clip with FFmpeg (no network, no assets). */
export async function generateSampleClip(): Promise<File> {
  if (engine.isBusy) {
    throw new Error('The engine is busy. Wait for the current job to finish.');
  }
  const name = `sample-${Date.now()}.mp4`;
  try {
    await engine.ensureLoaded();
    const result = await engine.exec([
      '-hide_banner',
      '-f', 'lavfi', '-i', 'testsrc2=size=540x960:rate=30:duration=3',
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=3',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '28',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '96k',
      '-shortest',
      '-movflags', '+faststart',
      name,
    ]);
    if (result.code !== 0) {
      throw new Error(extractFfmpegError(result.logs));
    }
    const data = await engine.readFile(name);
    if (!data || data.byteLength === 0) {
      throw new Error('The sample clip could not be generated.');
    }
    const blob = new Blob([data as BlobPart], { type: 'video/mp4' });
    return new File([blob], 'instasharp-sample.mp4', { type: 'video/mp4', lastModified: Date.now() });
  } finally {
    await engine.deleteFile(name);
  }
}
