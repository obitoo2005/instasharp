export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  const digits = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : decimals;
  return `${value.toFixed(digits)} ${units[index]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDurationLong(seconds: number): string {
  if (!Number.isFinite(seconds)) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins <= 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatBitrate(bitsPerSecond?: number): string {
  if (!bitsPerSecond || !Number.isFinite(bitsPerSecond) || bitsPerSecond <= 0) return '—';
  if (bitsPerSecond >= 1_000_000) {
    return `${(bitsPerSecond / 1_000_000).toFixed(bitsPerSecond >= 10_000_000 ? 1 : 2)} Mbps`;
  }
  return `${Math.round(bitsPerSecond / 1000)} kbps`;
}

export function formatFps(fps: number): string {
  if (!Number.isFinite(fps) || fps <= 0) return '—';
  const rounded = Math.round(fps * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function parseFps(raw: string): number {
  const clean = raw.trim();
  const fraction = clean.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    if (denominator > 0) return numerator / denominator;
  }
  const numeric = Number(clean);
  return Number.isFinite(numeric) ? numeric : 0;
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(timestamp);
}

export function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function aspectLabel(width: number, height: number): string {
  if (!width || !height) return '—';
  const divisor = gcd(Math.round(width), Math.round(height));
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w > 40 || h > 40) {
    const ratio = width / height;
    if (Math.abs(ratio - 9 / 16) < 0.02) return '9:16';
    if (Math.abs(ratio - 4 / 5) < 0.02) return '4:5';
    if (Math.abs(ratio - 16 / 9) < 0.02) return '16:9';
    if (Math.abs(ratio - 1) < 0.02) return '1:1';
    return ratio.toFixed(2) + ':1';
  }
  return `${w}:${h}`;
}

export function resolutionLabel(width: number, height: number): string {
  const short = Math.min(width, height);
  if (short >= 2100) return `4K · ${width}×${height}`;
  if (short >= 1400) return `1440p · ${width}×${height}`;
  if (short >= 1000) return `1080p · ${width}×${height}`;
  if (short >= 700) return `720p · ${width}×${height}`;
  if (short >= 470) return `480p · ${width}×${height}`;
  return `${width}×${height}`;
}

export function shortDimensionLabel(width: number, height: number): string {
  const short = Math.min(width, height);
  if (short >= 2100) return '4K';
  if (short >= 1400) return '1440p';
  if (short >= 1000) return '1080p';
  if (short >= 700) return '720p';
  if (short >= 470) return '480p';
  return `${width}×${height}`;
}

export function safeFileName(name: string, extension: string): string {
  const base = name
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\s.-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64) || 'video';
  return `${base}-instasharp.${extension}`;
}

export function sizeChange(originalBytes: number, outputBytes: number): {
  direction: 'down' | 'up' | 'same';
  percent: number;
  label: string;
} {
  if (!originalBytes || !outputBytes) return { direction: 'same', percent: 0, label: '—' };
  const percent = ((outputBytes - originalBytes) / originalBytes) * 100;
  if (Math.abs(percent) < 0.5) return { direction: 'same', percent: 0, label: 'Same size' };
  if (percent < 0) {
    return {
      direction: 'down',
      percent: Math.abs(percent),
      label: `${Math.abs(percent).toFixed(0)}% smaller`,
    };
  }
  return { direction: 'up', percent, label: `${percent.toFixed(0)}% larger` };
}

export function formatCount(count: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(count);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
