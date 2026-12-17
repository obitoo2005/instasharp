import {
  ASPECT_OPTIONS,
  DEFAULT_PRESET_OVERRIDES,
  FPS_LABELS,
  FRAMING_LABELS,
  PRESET_BY_ID,
  QUALITY_LABELS,
} from './constants';
import { aspectLabel, even, formatBitrate, formatFps } from './format';
import type {
  Analysis,
  CodecCapabilities,
  CodecId,
  EncodePlan,
  FormatId,
  Framing,
  PlanSettings,
  PresetId,
  PresetOverride,
  QualityTier,
  SourceVideo,
} from './types';

export interface PlanInput {
  source: Pick<SourceVideo, 'width' | 'height' | 'duration' | 'size'>;
  analysis: Analysis | null;
  settings: PlanSettings;
  overrides: Record<PresetId, PresetOverride>;
  capabilities: CodecCapabilities | null;
}

const BPP_TARGET: Record<QualityTier, number> = {
  high: 0.14,
  balanced: 0.1,
  smaller: 0.07,
};

const CAP_FACTOR: Record<QualityTier, number> = {
  high: 1,
  balanced: 0.72,
  smaller: 0.45,
};

function baseCapMbps(shortEdge: number): number {
  if (shortEdge >= 2000) return 26;
  if (shortEdge >= 1400) return 16;
  if (shortEdge >= 1000) return 10;
  if (shortEdge >= 700) return 5.5;
  if (shortEdge >= 450) return 3;
  return 1.8;
}

function fpsArg(fps: number): string {
  if (Math.abs(fps - 23.976) < 0.02) return '24000/1001';
  if (Math.abs(fps - 29.97) < 0.02) return '30000/1001';
  if (Math.abs(fps - 59.94) < 0.02) return '60000/1001';
  return String(Math.round(fps * 1000) / 1000);
}

/**
 * Chooses the output canvas for a target ratio and desired short edge while
 * never upscaling the visible picture:
 *  - fill (cover-crop) needs the canvas fully covered without upscaling;
 *  - fit / blur foreground only needs the picture to fit without upscaling.
 */
export function computeCanvas(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number,
  desiredShortEdge: number,
  framing: Framing,
): { width: number; height: number; baseWidth: number; baseHeight: number; scale: number } {
  const baseWidth = ratio >= 1 ? desiredShortEdge * ratio : desiredShortEdge;
  const baseHeight = ratio >= 1 ? desiredShortEdge : desiredShortEdge / ratio;
  const fitScale = Math.min(1, Math.max(sourceWidth / baseWidth, sourceHeight / baseHeight));
  const fillScale = Math.min(1, sourceWidth / baseWidth, sourceHeight / baseHeight);
  const scale = framing === 'fill' ? fillScale : fitScale;
  return {
    width: even(baseWidth * scale),
    height: even(baseHeight * scale),
    baseWidth,
    baseHeight,
    scale,
  };
}

function resolveCodec(
  requestedCodec: CodecId,
  capabilities: CodecCapabilities | null,
): { codec: CodecId; format: FormatId; audioCodec: 'aac' | 'opus'; warning?: string } {
  let codec = requestedCodec;
  let warning: string | undefined;

  if (capabilities) {
    if (codec === 'h264' && !capabilities.h264) {
      if (capabilities.hevc) {
        warning = 'H.264 encoding is unavailable in this engine build; HEVC is used instead.';
        codec = 'hevc';
      } else if (capabilities.vp9) {
        warning = 'H.264 encoding is unavailable in this engine build; VP9/WebM is used instead. Instagram may not accept it.';
        codec = 'vp9';
      } else {
        warning = 'No supported video encoder was found in this engine build.';
      }
    } else if (codec === 'hevc' && !capabilities.hevc) {
      warning = 'HEVC encoding is not available in this engine build; H.264 is used instead.';
      codec = 'h264';
    } else if (codec === 'vp9' && !capabilities.vp9) {
      warning = 'VP9 encoding is not available in this engine build; H.264/MP4 is used instead.';
      codec = 'h264';
    }
  } else if (codec === 'vp9') {
    // WebM/VP9 support is confirmed once capabilities load; keep requested.
  }

  const format: FormatId = codec === 'vp9' ? 'webm' : 'mp4';
  const audioCodec = format === 'webm' ? 'opus' : 'aac';
  return { codec, format, audioCodec, warning };
}

export function buildPlan(input: PlanInput): EncodePlan {
  const { source, analysis, settings, overrides, capabilities } = input;
  const mode = settings.mode;
  const preset = PRESET_BY_ID[settings.presetId];
  const override = overrides[settings.presetId] ?? DEFAULT_PRESET_OVERRIDES[settings.presetId];

  const srcW = analysis?.displayWidth || source.width;
  const srcH = analysis?.displayHeight || source.height;
  const srcFps = analysis?.fps && analysis.fps > 0 ? analysis.fps : 0;
  const duration = analysis?.duration || source.duration || 0;

  // --- Desired canvas, framing, quality, fps -------------------------------
  let ratio: number;
  let desiredShort: number;
  let framing: Framing;
  let quality: QualityTier;
  let aspectText: string;

  if (mode === 'auto') {
    ratio = preset.aspect;
    desiredShort = Number(override.resolution) || 1080;
    framing = override.framing;
    quality = override.quality;
    aspectText = preset.ratio;
  } else {
    if (settings.aspect === 'source') {
      ratio = srcW / srcH;
      aspectText = aspectLabel(srcW, srcH);
    } else {
      const option = ASPECT_OPTIONS.find((item) => item.value === settings.aspect);
      ratio = option?.ratio ?? srcW / srcH;
      aspectText = option?.value ?? aspectLabel(srcW, srcH);
    }
    desiredShort =
      settings.resolution === 'source'
        ? Math.min(srcW, srcH)
        : Number(settings.resolution) || 1080;
    framing = settings.framing;
    quality = settings.quality;
  }

  const canvas = computeCanvas(srcW, srcH, ratio, desiredShort, framing);
  const width = canvas.width;
  const height = canvas.height;
  const short = Math.min(width, height);

  // Frame rate
  let fps: number;
  let fpsOverride: string | null;
  let fpsReason: { title: string; detail: string };
  if (mode === 'auto' || settings.fps === 'source') {
    if (srcFps > 60) {
      fps = 60;
      fpsOverride = '60';
      fpsReason = {
        title: 'Frame rate capped at 60 fps',
        detail: `The source runs at about ${formatFps(srcFps)} fps. 60 fps keeps motion smooth without inflating the file.`,
      };
    } else if (srcFps > 0) {
      fps = srcFps;
      fpsOverride = null;
      fpsReason = {
        title: `Frame rate preserved at ${formatFps(srcFps)} fps`,
        detail: 'Original timing and motion cadence are kept.',
      };
    } else {
      fps = 30;
      fpsOverride = null;
      fpsReason = {
        title: 'Frame rate signal unavailable',
        detail: '30 fps is used for the size estimate. The encoder keeps the source cadence.',
      };
    }
  } else {
    fps = settings.fps;
    fpsOverride = fpsArg(settings.fps);
    fpsReason = {
      title: `Frame rate set to ${FPS_LABELS[settings.fps]}`,
      detail:
        srcFps > 0 && settings.fps > srcFps + 0.5
          ? `The source is ~${formatFps(srcFps)} fps. Extra frames are duplicated and increase file size.`
          : 'The output is converted to a constant frame rate.',
    };
  }

  // Codec + container
  const requestedCodec: CodecId = mode === 'auto' ? 'h264' : settings.codec;
  const resolved = resolveCodec(requestedCodec, capabilities);
  const codec = resolved.codec;
  const format = resolved.format;
  const audioCodec = resolved.audioCodec;

  // Audio
  const hasAudio = analysis ? analysis.hasAudio : true;
  const includeAudio = hasAudio;
  const autoAudioKbps = quality === 'high' ? 256 : quality === 'balanced' ? 192 : 128;
  const audioKbps = mode === 'auto' ? autoAudioKbps : settings.audioBitrate;

  // Bitrate strategy: CRF quality target + a peak cap to bound file size.
  const crf = QUALITY_LABELS[quality].crf;
  const fpsFactor = fps > 45 ? 1.45 : fps > 33 ? 1.15 : 1;
  let capMbps = baseCapMbps(short) * fpsFactor * CAP_FACTOR[quality];
  let capLimitedBySource = false;
  const sourceVideoBps =
    analysis?.videoBitrate ??
    (analysis?.overallBitrate ? Math.max(0, analysis.overallBitrate - (analysis.audioBitrate ?? 0)) : 0);

  if (mode === 'manual' && settings.useCustomBitrate) {
    capMbps = settings.bitrateCapMbps;
  }
  if (sourceVideoBps > 0) {
    const sourceCeiling = (sourceVideoBps * 1.2) / 1_000_000;
    if (capMbps > sourceCeiling) {
      capMbps = sourceCeiling;
      capLimitedBySource = true;
    }
  }
  if (codec === 'vp9') {
    // VP9 runs constant-quality CRF without a VBV cap; keep a notional cap for estimates.
    capMbps = Math.min(capMbps, 40);
  }
  capMbps = Math.max(0.25, capMbps);

  const targetBpp = BPP_TARGET[quality];
  let estVideoMbps = Math.min(capMbps, (width * height * Math.max(fps, 1) * targetBpp) / 1_000_000);
  if (sourceVideoBps > 0) {
    estVideoMbps = Math.min(estVideoMbps, (sourceVideoBps * 1.1) / 1_000_000);
  }
  estVideoMbps = Math.max(0.15, estVideoMbps);

  const estimatedBytes = Math.max(
    1,
    Math.round(((estVideoMbps + (includeAudio ? audioKbps / 1000 : 0)) * 1_000_000 * duration) / 8),
  );

  // --- Explanations & warnings ---------------------------------------------
  const warnings: string[] = [];
  const reasons: Array<{ title: string; detail: string }> = [];
  const aspectMatchesSource = Math.abs(width / height - srcW / srcH) < 0.012;

  const contentScale =
    aspectMatchesSource
      ? width / srcW
      : framing === 'fill'
        ? Math.max(width / srcW, height / srcH)
        : Math.min(width / srcW, height / srcH);
  const scalePercent = Math.round(contentScale * 100);

  if (mode === 'auto') {
    reasons.push({
      title: `${preset.name} · ${width}×${height}`,
      detail: `${preset.description} The canvas adapts to your source so the picture is never upscaled.`,
    });
  }
  reasons.push({
    title:
      scalePercent <= 101
        ? scalePercent >= 98
          ? `Native detail · ${width}×${height}`
          : `Downscaled to ${scalePercent}% · ${width}×${height}`
        : `Resized to ${width}×${height}`,
    detail:
      scalePercent < 98
        ? `From ${srcW}×${srcH}. Lanczos resampling keeps edges clean, and the export never upscales the picture.`
        : scalePercent > 110
          ? 'The chosen aspect ratio needs the picture enlarged to cover the canvas. For maximum sharpness pick a matching ratio or a lower resolution.'
          : `Source ${srcW}×${srcH}. No upscaling is applied.`,
  });
  if (aspectMatchesSource) {
    reasons.push({
      title: 'Frame kept intact',
      detail: 'The output ratio matches the source, so no edges are cropped and no bars are added.',
    });
  } else {
    reasons.push({
      title: `${FRAMING_LABELS[framing].label} · ${aspectText}`,
      detail: FRAMING_LABELS[framing].description,
    });
  }
  reasons.push(fpsReason);
  reasons.push({
    title: `${QUALITY_LABELS[quality].label} quality · CRF ${crf}`,
    detail: `${QUALITY_LABELS[quality].description} Peak video bitrate is capped near ${formatBitrate(capMbps * 1_000_000)}.`,
  });
  reasons.push({
    title:
      codec === 'h264'
        ? 'H.264 High + AAC in MP4'
        : codec === 'hevc'
          ? 'H.265 / HEVC + AAC in MP4'
          : 'VP9 + Opus in WebM',
    detail:
      codec === 'h264'
        ? 'The most broadly compatible pairing for Instagram and Android playback.'
        : codec === 'hevc'
          ? 'Smaller files at similar quality, with a slower on-device encode and less universal playback.'
          : 'Efficient for web previews. Instagram does not accept WebM as an upload format.',
  });
  reasons.push({
    title: includeAudio ? `Audio kept · ${audioCodec === 'aac' ? 'AAC' : 'Opus'} ${audioKbps} kbps` : 'No audio in source',
    detail: includeAudio
      ? audioCodec === 'aac'
        ? `Stereo/mono layout is preserved; sample rate is standardised to 48 kHz.`
        : 'Opus at 48 kHz for the WebM container.'
      : 'The export will be silent; add music inside Instagram if needed.',
  });

  // Warnings
  if (resolved.warning) warnings.push(resolved.warning);
  if (estVideoMbps >= capMbps * 0.98 && capMbps < (width * height * Math.max(fps, 1) * 0.055) / 1_000_000) {
    warnings.push('The bitrate cap is low for this resolution; fine texture and fast motion may soften.');
  }
  if (mode === 'manual' && settings.useCustomBitrate && capLimitedBySource) {
    warnings.push(
      `Requested ${settings.bitrateCapMbps} Mbps, limited to ${formatBitrate(capMbps * 1_000_000)} (1.2× the source) so the encoder does not inflate an already-compressed file.`,
    );
  }
  if (mode === 'manual' && settings.fps !== 'source' && srcFps > 0 && settings.fps > srcFps + 0.5) {
    warnings.push(
      `Exporting at ${settings.fps} fps when the source is ~${formatFps(srcFps)} fps duplicates frames and makes the file larger without adding real motion detail.`,
    );
  }
  if (!aspectMatchesSource) {
    if (framing === 'fill') {
      warnings.push('The source aspect differs from the target. Fill crops the edges to avoid bars.');
    } else if (framing === 'fit') {
      warnings.push('The source aspect differs from the target. Fit adds black bars around the picture.');
    } else {
      warnings.push('The source aspect differs from the target. A blurred copy fills the space around the full picture.');
    }
  }
  if (codec === 'vp9' || format === 'webm') {
    warnings.push('WebM is not an Instagram upload format. Use MP4 for publishing.');
  }
  if (codec === 'hevc') {
    warnings.push('HEVC encoding is slower on-device and upload support varies by device and platform.');
  }
  if (analysis?.hdr) {
    if (capabilities?.tonemap) {
      warnings.push('HDR source detected. Tone mapping to SDR BT.709 is enabled for Instagram compatibility.');
    } else {
      warnings.push(
        'HDR source detected, but this engine build cannot tone-map. HDR-to-SDR conversion may clip highlights — compare before uploading.',
      );
    }
  } else if (analysis?.wideGamut) {
    warnings.push('Wide-gamut colour was signalled. The export is tagged/encoded as SDR; check the comparison preview.');
  }
  if (sourceVideoBps > 0 && analysis) {
    const srcDensity = sourceVideoBps / (srcW * srcH * Math.max(srcFps || fps || 30, 1));
    if (srcDensity < 0.05) {
      warnings.push('The source is already compressed at a low bitrate. A higher quality preset cannot recover detail that is not there.');
    }
  }
  if (estimatedBytes > 450 * 1024 * 1024) {
    warnings.push('The estimated export is large. Encoding will take longer and use more memory on phones.');
  }
  if (duration > 900) {
    warnings.push('Videos over 15 minutes are slow to encode on-device. Keep the screen on and the app in the foreground.');
  }
  if (duration <= 0) {
    warnings.push('The duration could not be measured; file-size estimates may be inaccurate.');
  }

  return {
    mode,
    presetId: mode === 'auto' ? settings.presetId : null,
    presetName: mode === 'auto' ? preset.name : 'Manual settings',
    width,
    height,
    aspectLabel: aspectText,
    aspectRatio: ratio,
    framing,
    fps,
    sourceFps: srcFps,
    fpsOverride,
    quality,
    crf,
    videoBitrateCap: Math.round(capMbps * 1_000_000),
    estimatedVideoBitrate: Math.round(estVideoMbps * 1_000_000),
    estimatedBytes,
    audioBitrate: includeAudio ? audioKbps : 0,
    includeAudio,
    codec,
    format,
    audioCodec,
    duration,
    sourceWidth: srcW,
    sourceHeight: srcH,
    sourceBitrate: sourceVideoBps || undefined,
    tonemap: Boolean(analysis?.hdr && capabilities?.tonemap),
    hdrSource: Boolean(analysis?.hdr),
    scaleFactor: contentScale,
    warnings,
    reasons,
  };
}
