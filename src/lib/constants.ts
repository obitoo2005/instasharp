import type {
  AspectChoice,
  CodecId,
  FormatId,
  Framing,
  Preset,
  PresetId,
  PresetOverride,
  QualityTier,
  Settings,
} from './types';

export const APP_NAME = 'InstaSharp';
export const APP_TAGLINE = 'Every Frame. Every Detail.';
export const APP_VERSION = '1.0.0';

export const PRESETS: Preset[] = [
  {
    id: 'reels',
    name: 'Instagram Reels',
    shortName: 'Reels',
    width: 1080,
    height: 1920,
    ratio: '9:16',
    aspect: 9 / 16,
    tagline: 'Full-screen vertical',
    description: 'The native Reels canvas. Full-bleed vertical video with room for the interface overlay.',
    defaultQuality: 'balanced',
    defaultFraming: 'fill',
    fpsCap: 60,
  },
  {
    id: 'stories',
    name: 'Instagram Stories',
    shortName: 'Stories',
    width: 1080,
    height: 1920,
    ratio: '9:16',
    aspect: 9 / 16,
    tagline: 'Full-screen vertical',
    description: 'Same 9:16 canvas as Reels, tuned for short-lived, full-screen stories.',
    defaultQuality: 'balanced',
    defaultFraming: 'fill',
    fpsCap: 60,
  },
  {
    id: 'portrait',
    name: 'Feed Portrait',
    shortName: 'Portrait',
    width: 1080,
    height: 1350,
    ratio: '4:5',
    aspect: 4 / 5,
    tagline: 'Tall feed post',
    description: 'A taller portrait post that fills more of the feed while keeping the 4:5 ratio.',
    defaultQuality: 'balanced',
    defaultFraming: 'fill',
    fpsCap: 60,
  },
  {
    id: 'square',
    name: 'Square Post',
    shortName: 'Square',
    width: 1080,
    height: 1080,
    ratio: '1:1',
    aspect: 1,
    tagline: 'Classic grid',
    description: 'A centred square export for grid-first posts and carousels.',
    defaultQuality: 'balanced',
    defaultFraming: 'fill',
    fpsCap: 60,
  },
  {
    id: 'landscape',
    name: 'Landscape',
    shortName: 'Landscape',
    width: 1920,
    height: 1080,
    ratio: '16:9',
    aspect: 16 / 9,
    tagline: 'Wide feed video',
    description: 'A wide 16:9 export for landscape footage and in-feed video.',
    defaultQuality: 'balanced',
    defaultFraming: 'fill',
    fpsCap: 60,
  },
];

export const PRESET_BY_ID: Record<PresetId, Preset> = Object.fromEntries(
  PRESETS.map((preset) => [preset.id, preset]),
) as Record<PresetId, Preset>;

export const ASPECT_OPTIONS: Array<{ value: AspectChoice; label: string; ratio?: number }> = [
  { value: 'source', label: 'Original' },
  { value: '9:16', label: '9:16 vertical', ratio: 9 / 16 },
  { value: '4:5', label: '4:5 portrait', ratio: 4 / 5 },
  { value: '1:1', label: '1:1 square', ratio: 1 },
  { value: '16:9', label: '16:9 landscape', ratio: 16 / 9 },
];

export const QUALITY_LABELS: Record<QualityTier, { label: string; description: string; crf: number }> = {
  high: {
    label: 'High',
    description: 'Largest file, closest to the source. Best for detailed footage.',
    crf: 18,
  },
  balanced: {
    label: 'Balanced',
    description: 'The recommended default for social uploads.',
    crf: 21,
  },
  smaller: {
    label: 'Smaller file',
    description: 'Lower bitrate and a smaller upload. Fine detail may soften.',
    crf: 24,
  },
};

export const FRAMING_LABELS: Record<Framing, { label: string; short: string; description: string }> = {
  fill: {
    label: 'Fill the frame',
    short: 'Fill',
    description: 'Scales up and centre-crops to fill the target ratio. No bars.',
  },
  fit: {
    label: 'Fit entire frame',
    short: 'Fit',
    description: 'Keeps the whole picture and adds black bars where the ratios differ.',
  },
  blur: {
    label: 'Blurred backdrop',
    short: 'Blur',
    description: 'Keeps the whole picture, filling the frame with a softly blurred copy.',
  },
};

export const RESOLUTION_LABELS = {
  source: 'Original',
  '1440': '1440p',
  '1080': '1080p',
  '720': '720p',
} as const;

export const FPS_LABELS = {
  source: 'Original',
  30: '30 FPS',
  60: '60 FPS',
} as const;

export const CODEC_LABELS: Record<CodecId, { label: string; detail: string; format: FormatId }> = {
  h264: {
    label: 'H.264',
    detail: 'The most compatible choice for Instagram and every Android device.',
    format: 'mp4',
  },
  hevc: {
    label: 'HEVC / H.265',
    detail: 'Smaller files at similar quality, but slower and less universally supported.',
    format: 'mp4',
  },
  vp9: {
    label: 'VP9',
    detail: 'Efficient WebM encoding. Not accepted by Instagram — useful for local previews.',
    format: 'webm',
  },
};

export const DEFAULT_PRESET_OVERRIDES: Record<PresetId, PresetOverride> = {
  reels: { quality: 'balanced', framing: 'fill', resolution: '1080' },
  stories: { quality: 'balanced', framing: 'fill', resolution: '1080' },
  portrait: { quality: 'balanced', framing: 'fill', resolution: '1080' },
  square: { quality: 'balanced', framing: 'fill', resolution: '1080' },
  landscape: { quality: 'balanced', framing: 'fill', resolution: '1080' },
};

export const DEFAULT_SETTINGS: Settings = {
  displayName: 'Your studio',
  defaultPreset: 'reels',
  reducedMotion: false,
  haptics: true,
  autoAnalyze: true,
  highestQualityReminder: true,
  presetOverrides: DEFAULT_PRESET_OVERRIDES,
};

export const SUPPORTED_EXTENSIONS = [
  'mp4',
  'mov',
  'm4v',
  'webm',
  'mkv',
  'avi',
  '3gp',
  '3g2',
  'mts',
  'm2ts',
  'ts',
  'ogv',
];

export const SUPPORTED_MIME = 'video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi,.3gp,.3g2,.mts,.m2ts,.ts,.ogv';

/**
 * Approximate input limits for the in-browser engine. FFmpeg.wasm keeps the
 * whole input and output in WebAssembly memory, so large clips can exhaust a
 * phone's memory. Above WARN the UI warns; above the hard cap the file is
 * rejected before any work starts.
 */
export const MAX_RECOMMENDED_BYTES = 1024 * 1024 * 1024;
export const WARN_FILE_BYTES = 250 * 1024 * 1024;
export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;

export const ENGINE_CORE_PATH = 'ffmpeg/ffmpeg-core.js';
export const ENGINE_WASM_PATH = 'ffmpeg/ffmpeg-core.wasm';

export const PRIVACY_LAST_UPDATED = 'December 17, 2026';
