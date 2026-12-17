import type { Analysis } from './types';
import { parseFps } from './format';

export interface FallbackMetadata {
  width: number;
  height: number;
  duration: number;
}

export function codecDisplayName(codec?: string): string {
  if (!codec) return 'Unknown';
  const map: Record<string, string> = {
    h264: 'H.264',
    hevc: 'H.265 / HEVC',
    vp9: 'VP9',
    vp8: 'VP8',
    av1: 'AV1',
    mpeg4: 'MPEG-4',
    mpeg2video: 'MPEG-2',
    prores: 'Apple ProRes',
    mjpeg: 'Motion JPEG',
    aac: 'AAC',
    mp3: 'MP3',
    opus: 'Opus',
    vorbis: 'Vorbis',
    ac3: 'Dolby Digital (AC-3)',
    eac3: 'Dolby Digital Plus',
    alac: 'Apple Lossless',
    pcm_s16le: 'PCM 16-bit',
    pcm_s24le: 'PCM 24-bit',
  };
  return map[codec.toLowerCase()] ?? codec.toUpperCase();
}

export function containerDisplayName(raw?: string): string {
  if (!raw) return 'Unknown container';
  const value = raw.toLowerCase();
  if (value.includes('mp4') || value.includes('mov') || value.includes('m4a') || value.includes('3gp')) {
    return 'MP4 / MOV family';
  }
  if (value.includes('matroska') || value.includes('webm')) return 'WebM / Matroska';
  if (value.includes('avi')) return 'AVI';
  if (value.includes('mpegts')) return 'MPEG transport stream';
  if (value.includes('ogg')) return 'Ogg';
  if (value.includes('flv')) return 'Flash Video';
  return raw;
}

export function transferDisplayName(transfer?: string, hdr = false): string {
  if (!transfer) return hdr ? 'HDR' : 'Not signalled';
  switch (transfer.toLowerCase()) {
    case 'smpte2084':
      return 'HDR10 (PQ)';
    case 'arib-std-b67':
      return 'HLG HDR';
    case 'bt709':
      return 'SDR · BT.709';
    case 'bt2020-10':
    case 'bt2020-12':
      return 'SDR · BT.2020';
    case 'iec61966-2-1':
      return 'sRGB';
    case 'smpte170m':
      return 'SDR · BT.601';
    default:
      return transfer.toUpperCase();
  }
}

export function primariesDisplayName(primaries?: string): string {
  if (!primaries) return 'Not signalled';
  switch (primaries.toLowerCase()) {
    case 'bt709':
      return 'BT.709';
    case 'bt2020':
      return 'BT.2020 (wide gamut)';
    case 'smpte432':
      return 'Display P3';
    case 'smpte170m':
      return 'BT.601 (SMPTE 170M)';
    case 'bt470bg':
      return 'BT.601 (PAL)';
    default:
      return primaries.toUpperCase();
  }
}

export function matrixDisplayName(space?: string): string {
  if (!space) return 'Not signalled';
  switch (space.toLowerCase()) {
    case 'bt709':
      return 'BT.709';
    case 'bt2020nc':
      return 'BT.2020 non-constant';
    case 'bt2020c':
      return 'BT.2020 constant';
    case 'smpte170m':
      return 'BT.601 (SMPTE 170M)';
    case 'bt470bg':
      return 'BT.601 (PAL)';
    case 'fcc':
      return 'FCC';
    default:
      return space.toUpperCase();
  }
}

export function audioChannelsLabel(count?: number): string {
  if (!count) return 'Unknown layout';
  if (count === 1) return 'Mono';
  if (count === 2) return 'Stereo';
  if (count === 6) return '5.1 surround';
  if (count === 8) return '7.1 surround';
  return `${count} channels`;
}

function parseClock(hours: string, minutes: string, seconds: string): number {
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/**
 * Parses the stderr report emitted by `ffmpeg -i <file>`. This is the same
 * information ffprobe reports; FFmpeg.wasm's core does not ship ffprobe.
 */
export function parseFfmpegAnalysis(
  log: string,
  fileSize: number,
  fallback: FallbackMetadata,
): Analysis {
  const text = log.replace(/\r/g, '');
  const lines = text.split('\n');

  const videoLine = lines.find((line) => /Stream #\d+:\d+.*Video:/.test(line)) ?? '';
  const audioLine = lines.find((line) => /Stream #\d+:\d+.*Audio:/.test(line)) ?? '';

  const containerMatch = text.match(/Input #0,\s*([^,]+),/);
  const containerRaw = containerMatch?.[1]?.trim();

  let duration = fallback.duration;
  const durationMatch = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (durationMatch) {
    const parsed = parseClock(durationMatch[1], durationMatch[2], durationMatch[3]);
    if (Number.isFinite(parsed) && parsed > 0) duration = parsed;
  }
  if (!duration || !Number.isFinite(duration)) duration = fallback.duration || 0;

  let overallBitrate = 0;
  const overallMatch = text.match(/Duration:.*?bitrate:\s*(\d+)\s*kb\/s/);
  if (overallMatch) overallBitrate = Number(overallMatch[1]) * 1000;
  if (!overallBitrate && duration > 0 && fileSize > 0) overallBitrate = (fileSize * 8) / duration;

  const vCodec = videoLine.match(/Video:\s*([a-z0-9_]+)/i)?.[1]?.toLowerCase() ?? 'unknown';
  const vProfile = videoLine.match(/Video:\s*\w+\s*\(([^)]+)\)/)?.[1];

  const resMatch = videoLine.match(/\b(\d{2,5})x(\d{2,5})\b/);
  let width = resMatch ? Number(resMatch[1]) : fallback.width;
  let height = resMatch ? Number(resMatch[2]) : fallback.height;

  let fps = 0;
  let fpsRaw = '';
  const fpsMatch = videoLine.match(/(\d+(?:\.\d+)?)\s*fps\b/);
  const tbrMatch = videoLine.match(/(\d+(?:\.\d+)?)\s*tbr\b/);
  if (fpsMatch) {
    fpsRaw = fpsMatch[1];
    fps = Number(fpsRaw);
  } else if (tbrMatch) {
    fpsRaw = tbrMatch[1];
    fps = Number(fpsRaw);
  }
  if (!Number.isFinite(fps)) fps = 0;
  // Guard against odd tbr values (e.g. 1000 tbn is not matched by tbr).
  if (fps > 240) fps = 0;

  let videoBitrate: number | undefined;
  const videoBitrateMatch = videoLine.match(/(\d+)\s*kb\/s/);
  if (videoBitrateMatch) videoBitrate = Number(videoBitrateMatch[1]) * 1000;

  // Pixel format and colour tags, e.g. "yuv420p10le(tv, bt2020nc/bt2020/smpte2084, progressive)"
  let pixFmt: string | undefined;
  let colorTransfer: string | undefined;
  let colorPrimaries: string | undefined;
  let colorSpace: string | undefined;
  const beforeResolution = resMatch && resMatch.index !== undefined ? videoLine.slice(0, resMatch.index) : videoLine;
  const pixMatch = beforeResolution.match(/([a-z0-9_]+)\(([^)]*)\)\s*$/i);
  if (pixMatch) {
    pixFmt = pixMatch[1];
    const tags = pixMatch[2]
      .split(/[,\/]/)
      .map((token) => token.trim().toLowerCase())
      .filter(Boolean);
    const knownTransfers = ['smpte2084', 'arib-std-b67', 'bt2020-10', 'bt2020-12', 'iec61966-2-1', 'log100', 'log316'];
    const knownPrimaries = ['bt2020', 'smpte432', 'bt470bg', 'smpte170m', 'bt470m'];
    const knownSpaces = ['bt2020nc', 'bt2020c', 'smpte170m', 'bt470bg', 'fcc'];
    colorTransfer = tags.find((token) => knownTransfers.includes(token));
    colorPrimaries = tags.find((token) => knownPrimaries.includes(token));
    colorSpace = tags.find((token) => knownSpaces.includes(token));
    if (tags.includes('bt709')) {
      colorTransfer = colorTransfer ?? 'bt709';
      colorPrimaries = colorPrimaries ?? 'bt709';
      colorSpace = colorSpace ?? 'bt709';
    }
  } else {
    const plain = beforeResolution.match(/,\s*([a-z0-9_]+),\s*$/i);
    if (plain) pixFmt = plain[1];
  }

  const hdr = colorTransfer === 'smpte2084' || colorTransfer === 'arib-std-b67';
  const wideGamut = colorPrimaries === 'bt2020' || colorPrimaries === 'smpte432';

  // Rotation from the display matrix side data.
  let rotation = 0;
  const rotationMatch = text.match(/rotation of\s*(-?\d+(?:\.\d+)?)\s*degrees/);
  if (rotationMatch) {
    const raw = Math.round(Number(rotationMatch[1]));
    rotation = ((raw % 360) + 360) % 360;
  }
  const swap = rotation === 90 || rotation === 270;

  let audioCodec: string | undefined;
  let audioChannels: number | undefined;
  let audioSampleRate: number | undefined;
  let audioBitrate: number | undefined;
  if (audioLine) {
    audioCodec = audioLine.match(/Audio:\s*([a-z0-9_]+)/i)?.[1]?.toLowerCase();
    const channelMatch = audioLine.match(/(\d+)\s*channels?\b/);
    if (channelMatch) audioChannels = Number(channelMatch[1]);
    else if (/\bstereo\b/.test(audioLine)) audioChannels = 2;
    else if (/\bmono\b/.test(audioLine)) audioChannels = 1;
    const rateMatch = audioLine.match(/(\d+)\s*Hz/);
    if (rateMatch) audioSampleRate = Number(rateMatch[1]);
    const audioBitrateMatch = audioLine.match(/(\d+)\s*kb\/s/);
    if (audioBitrateMatch) audioBitrate = Number(audioBitrateMatch[1]) * 1000;
  }

  if (!width || !height) {
    width = fallback.width;
    height = fallback.height;
  }

  const trimmedLog = lines.slice(-180).join('\n');

  return {
    width,
    height,
    displayWidth: swap ? height : width,
    displayHeight: swap ? width : height,
    rotation,
    duration,
    fps,
    fpsRaw,
    videoCodec: vCodec,
    videoProfile: vProfile,
    pixFmt,
    overallBitrate,
    videoBitrate,
    audioCodec,
    audioChannels,
    audioSampleRate,
    audioBitrate,
    hasAudio: Boolean(audioLine),
    container: containerDisplayName(containerRaw),
    colorPrimaries,
    colorTransfer,
    colorSpace,
    hdr,
    wideGamut,
    size: fileSize,
    rawLog: trimmedLog,
    analyzedAt: Date.now(),
  };
}

export function extractFfmpegError(logs: string[]): string {
  const cleaned = logs.map((line) => line.replace(/\r/g, '').trim()).filter(Boolean);
  const errorLines = cleaned.filter((line) =>
    /(error|invalid|failed|unable|not found|no such file|unknown encoder|unrecognized|conversion failed|out of memory|memory)/i.test(line),
  );
  if (errorLines.length > 0) return errorLines.slice(-4).join(' · ');
  const tail = cleaned.slice(-5);
  return tail.length > 0 ? tail.join(' · ') : 'FFmpeg exited with an unknown error.';
}

export interface BitrateDensity {
  bpp: number;
  level: 1 | 2 | 3 | 4 | 5;
  label: string;
  note: string;
  measured: boolean;
}

/**
 * Bits per pixel per frame, computed from measured values. It is a useful
 * compression-density signal, not an aesthetic "quality score".
 */
export function assessBitrateDensity(analysis: Analysis): BitrateDensity {
  const pixels = analysis.displayWidth * analysis.displayHeight;
  const fps = analysis.fps > 0 ? analysis.fps : 30;
  let videoBits = analysis.videoBitrate;
  if (!videoBits && analysis.overallBitrate) {
    videoBits = Math.max(0, analysis.overallBitrate - (analysis.audioBitrate ?? 0));
  }
  if (!pixels || !fps || !videoBits) {
    return {
      bpp: 0,
      level: 3,
      label: 'Unavailable',
      note: 'The stream bitrate could not be measured from the container.',
      measured: false,
    };
  }
  const bpp = videoBits / (pixels * fps);
  let level: 1 | 2 | 3 | 4 | 5 = 3;
  let label = 'Moderate';
  let note = 'Bits per pixel per frame is in the typical range for social video.';
  if (bpp < 0.035) {
    level = 1;
    label = 'Very low';
    note = 'The source is already heavily compressed. A high-bitrate export cannot recover missing detail.';
  } else if (bpp < 0.06) {
    level = 2;
    label = 'Low';
    note = 'Fine textures and fast motion may already show compression. Keep the source bitrate rather than inflating it.';
  } else if (bpp < 0.11) {
    level = 3;
    label = 'Moderate';
    note = 'A typical compression level for phone footage after platform or device encoding.';
  } else if (bpp < 0.2) {
    level = 4;
    label = 'Healthy';
    note = 'Plenty of detail per pixel. Downscaling to 1080p should preserve it comfortably.';
  } else {
    level = 5;
    label = 'Generous';
    note = 'High-detail source (camera or edited master). You can afford a lighter export without obvious loss.';
  }
  return { bpp, level, label, note, measured: true };
}

export function parseFpsToken(token: string): number {
  return parseFps(token);
}

export interface ReadinessItem {
  kind: 'good' | 'warn' | 'bad';
  title: string;
  detail: string;
}

export function buildReadiness(analysis: Analysis): ReadinessItem[] {
  const items: ReadinessItem[] = [];
  const short = Math.min(analysis.displayWidth, analysis.displayHeight);
  const long = Math.max(analysis.displayWidth, analysis.displayHeight);

  if (short > 1080) {
    items.push({
      kind: 'good',
      title: `High-resolution source (${short}p short edge)`,
      detail: 'Smart Optimize will downscale to the preset canvas and keep detail through Lanczos resampling.',
    });
  } else if (short === 1080 || (short >= 1070 && short <= 1090)) {
    items.push({
      kind: 'good',
      title: 'Ready for 1080p social export',
      detail: 'The source already matches the 1080-wide canvas used by Instagram presets.',
    });
  } else if (short >= 700) {
    items.push({
      kind: 'good',
      title: 'Good source size for social video',
      detail: 'InstaSharp will avoid upscaling and keep the native resolution.',
    });
  } else {
    items.push({
      kind: 'warn',
      title: `Small source (${short}p short edge)`,
      detail: 'No upscaling is applied, so the export keeps these dimensions.',
    });
  }

  if (long / short > 2.05) {
    items.push({
      kind: 'warn',
      title: 'Very tall or wide framing',
      detail: 'The aspect ratio is unusually narrow. Check the framing option before exporting.',
    });
  }

  if (analysis.fps > 60) {
    items.push({
      kind: 'warn',
      title: `${Math.round(analysis.fps)} fps source`,
      detail: 'Smart Optimize caps the export at 60 fps, which is plenty for social playback.',
    });
  } else if (analysis.fps > 0) {
    items.push({
      kind: 'good',
      title: `${Math.round(analysis.fps * 100) / 100} fps detected`,
      detail: 'The frame rate will be preserved by default — no duplicated or dropped frames.',
    });
  } else {
    items.push({
      kind: 'warn',
      title: 'Frame rate not signalled',
      detail: 'The engine will fall back to a standard rate unless you set one manually.',
    });
  }

  if (analysis.hdr) {
    items.push({
      kind: 'warn',
      title: 'HDR source detected',
      detail: 'Instagram expects SDR video. Check the tone-mapping status in the export plan and compare the preview.',
    });
  } else if (analysis.wideGamut) {
    items.push({
      kind: 'warn',
      title: 'Wide-gamut colour (BT.2020 / P3)',
      detail: 'Colours will be encoded as standard SDR. Review the comparison preview for shifts.',
    });
  } else if (analysis.colorTransfer) {
    items.push({
      kind: 'good',
      title: 'SDR colour tags present',
      detail: 'Colour metadata was found and will be preserved as standard BT.709 output.',
    });
  }

  if (analysis.rotation !== 0) {
    items.push({
      kind: 'good',
      title: `Rotation metadata (${analysis.rotation}°)`,
      detail: 'Frames are uprighted automatically before scaling, so the output plays the right way up.',
    });
  }

  if (analysis.audioCodec) {
    items.push({
      kind: 'good',
      title: `Audio: ${codecDisplayName(analysis.audioCodec)}`,
      detail: 'Audio is kept and re-encoded to AAC for the MP4 export.',
    });
  } else {
    items.push({
      kind: 'warn',
      title: 'No audio track',
      detail: 'The export will be video-only. Add music inside Instagram if you need sound.',
    });
  }

  const density = assessBitrateDensity(analysis);
  items.push({
    kind: density.level <= 2 ? 'warn' : 'good',
    title: `Bitrate density · ${density.label}`,
    detail: `${density.note} (Heuristic based on measured bitrate.)`,
  });

  if (analysis.duration > 900) {
    items.push({
      kind: 'warn',
      title: 'Long video (over 15 minutes)',
      detail: 'On-device encoding will take a while and needs free memory. Keep this tab or app in the foreground.',
    });
  }

  return items;
}
