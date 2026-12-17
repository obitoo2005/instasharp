export type PresetId = 'reels' | 'stories' | 'portrait' | 'square' | 'landscape';
export type QualityTier = 'high' | 'balanced' | 'smaller';
export type Framing = 'fit' | 'fill' | 'blur';
export type ResolutionChoice = 'source' | '720' | '1080' | '1440';
export type FpsChoice = 'source' | 30 | 60;
export type AspectChoice = 'source' | '9:16' | '4:5' | '1:1' | '16:9';
export type CodecId = 'h264' | 'hevc' | 'vp9';
export type FormatId = 'mp4' | 'webm';
export type AudioCodecId = 'aac' | 'opus';

export interface SourceVideo {
  file: File;
  url: string;
  name: string;
  size: number;
  mime: string;
  width: number;
  height: number;
  duration: number;
  thumbnail?: string;
  addedAt: number;
}

export interface Analysis {
  width: number;
  height: number;
  displayWidth: number;
  displayHeight: number;
  rotation: number;
  duration: number;
  fps: number;
  fpsRaw: string;
  videoCodec: string;
  videoProfile?: string;
  pixFmt?: string;
  overallBitrate: number;
  videoBitrate?: number;
  audioCodec?: string;
  audioChannels?: number;
  audioSampleRate?: number;
  audioBitrate?: number;
  hasAudio: boolean;
  container: string;
  colorPrimaries?: string;
  colorTransfer?: string;
  colorSpace?: string;
  hdr: boolean;
  wideGamut: boolean;
  size: number;
  rawLog: string;
  analyzedAt: number;
}

export interface Preset {
  id: PresetId;
  name: string;
  shortName: string;
  width: number;
  height: number;
  ratio: string;
  aspect: number;
  tagline: string;
  description: string;
  defaultQuality: QualityTier;
  defaultFraming: Framing;
  fpsCap: number;
}

export interface PresetOverride {
  quality: QualityTier;
  framing: Framing;
  resolution: Exclude<ResolutionChoice, 'source'>;
}

export interface PlanSettings {
  mode: 'auto' | 'manual';
  presetId: PresetId;
  quality: QualityTier;
  framing: Framing;
  resolution: ResolutionChoice;
  fps: FpsChoice;
  aspect: AspectChoice;
  useCustomBitrate: boolean;
  bitrateCapMbps: number;
  audioBitrate: 128 | 192 | 256;
  codec: CodecId;
}

export interface EncodePlan {
  mode: 'auto' | 'manual';
  presetId: PresetId | null;
  presetName: string;
  width: number;
  height: number;
  aspectLabel: string;
  aspectRatio: number;
  framing: Framing;
  fps: number;
  sourceFps: number;
  fpsOverride: string | null;
  quality: QualityTier;
  crf: number;
  videoBitrateCap: number;
  estimatedVideoBitrate: number;
  estimatedBytes: number;
  audioBitrate: number;
  includeAudio: boolean;
  codec: CodecId;
  format: FormatId;
  audioCodec: AudioCodecId;
  duration: number;
  sourceWidth: number;
  sourceHeight: number;
  sourceBitrate?: number;
  tonemap: boolean;
  hdrSource: boolean;
  scaleFactor: number;
  warnings: string[];
  reasons: Array<{ title: string; detail: string }>;
}

export interface CodecCapabilities {
  h264: boolean;
  hevc: boolean;
  vp9: boolean;
  aac: boolean;
  opus: boolean;
  tonemap: boolean;
  version: string;
  encoders: string[];
  filters: string[];
}

export interface OutputVideo {
  blob: Blob;
  url: string;
  name: string;
  size: number;
  width: number;
  height: number;
  duration: number;
  fps: number;
  format: FormatId;
  codec: CodecId;
  audioCodec: string;
  bitrate: number;
  createdAt: number;
  thumbnail?: string;
  plan: EncodePlan;
  elapsedMs: number;
}

export interface HistoryEntry {
  id: string;
  fileName: string;
  sourceName: string;
  createdAt: number;
  originalBytes: number;
  outputBytes: number;
  width: number;
  height: number;
  fps: number;
  duration: number;
  format: FormatId;
  codec: CodecId;
  quality: QualityTier;
  presetId: PresetId | null;
  thumbnail?: string;
  stored: boolean;
}

export interface Settings {
  displayName: string;
  defaultPreset: PresetId;
  reducedMotion: boolean;
  haptics: boolean;
  autoAnalyze: boolean;
  highestQualityReminder: boolean;
  presetOverrides: Record<PresetId, PresetOverride>;
}

export type JobPhase =
  | 'idle'
  | 'preparing'
  | 'analyzing'
  | 'encoding'
  | 'finalizing'
  | 'done'
  | 'error'
  | 'cancelled';

export interface JobState {
  phase: JobPhase;
  progress: number;
  message: string;
  startedAt: number | null;
  elapsedMs: number;
  error: string | null;
  logs: string[];
  cancellable: boolean;
}

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  message: string;
}

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface EngineState {
  status: EngineStatus;
  progress: number;
  message: string;
  capabilities: CodecCapabilities | null;
  error: string | null;
}

export type RouteName =
  | 'dashboard'
  | 'upload'
  | 'analyze'
  | 'optimize'
  | 'compare'
  | 'export'
  | 'history'
  | 'presets'
  | 'settings'
  | 'privacy';
