import type { EncodePlan } from './types';

export function getExtension(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]{1,6})$/);
  return match ? match[1] : 'mp4';
}

const TONEMAP_CHAIN =
  'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';

function finishFilter(plan: EncodePlan): string {
  return plan.tonemap ? TONEMAP_CHAIN : 'format=yuv420p';
}

export interface VideoFilter {
  kind: 'vf' | 'complex';
  value: string;
}

/**
 * Builds the FFmpeg scale/crop/pad/blur graph for a plan. The source is
 * assumed to be auto-rotated by FFmpeg before filters run.
 */
export function buildVideoFilter(plan: EncodePlan): VideoFilter {
  const { width: W, height: H, sourceWidth: sw, sourceHeight: sh } = plan;
  const sameAspect = Math.abs(W / H - sw / sh) < 0.008;
  const finish = finishFilter(plan);

  if (sameAspect) {
    return {
      kind: 'vf',
      value: `scale=${W}:${H}:flags=lanczos,setsar=1,${finish}`,
    };
  }

  if (plan.framing === 'fill') {
    return {
      kind: 'vf',
      value: `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},setsar=1,${finish}`,
    };
  }

  if (plan.framing === 'fit') {
    return {
      kind: 'vf',
      value: `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,${finish}`,
    };
  }

  // Blurred backdrop: a quarter-resolution blurred cover copy behind the full picture.
  const graph =
    `[0:v:0]split=2[bgsrc][fgsrc];` +
    `[bgsrc]scale=${W}:${H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W}:${H},` +
    `scale=trunc(iw/4):trunc(ih/4):flags=area,gblur=sigma=6:steps=1,` +
    `eq=brightness=-0.05:saturation=0.92,scale=${W}:${H}:flags=bicubic[bg];` +
    `[fgsrc]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos[fg];` +
    `[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,setsar=1,${finish}[vout]`;
  return { kind: 'complex', value: graph };
}

export interface BuiltArgs {
  args: string[];
  usesComplex: boolean;
}

export function buildEncodeArgs(plan: EncodePlan, inputName: string, outputName: string): BuiltArgs {
  const filter = buildVideoFilter(plan);
  const gop = Math.max(12, Math.round(plan.fps * 2));
  const capKbps = Math.max(100, Math.round(plan.videoBitrateCap / 1000));
  const bufKbps = capKbps * 2;

  const args: string[] = ['-hide_banner', '-i', inputName];

  if (filter.kind === 'complex') {
    args.push('-filter_complex', filter.value, '-map', '[vout]');
  } else {
    args.push('-vf', filter.value, '-map', '0:v:0');
  }

  // Video encoder
  if (plan.codec === 'h264') {
    args.push(
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', String(plan.crf),
      '-profile:v', 'high',
      '-pix_fmt', 'yuv420p',
      '-maxrate', `${capKbps}k`,
      '-bufsize', `${bufKbps}k`,
      '-g', String(gop),
    );
  } else if (plan.codec === 'hevc') {
    args.push(
      '-c:v', 'libx265',
      '-preset', 'veryfast',
      '-crf', String(plan.crf),
      '-pix_fmt', 'yuv420p',
      '-tag:v', 'hvc1',
      '-maxrate', `${capKbps}k`,
      '-bufsize', `${bufKbps}k`,
      '-g', String(gop),
    );
  } else {
    args.push(
      '-c:v', 'libvpx-vp9',
      '-crf', String(plan.crf),
      '-b:v', '0',
      '-deadline', 'good',
      '-cpu-used', '5',
      '-row-mt', '0',
      '-pix_fmt', 'yuv420p',
      '-g', String(gop),
    );
  }

  if (plan.fpsOverride) {
    args.push('-r', plan.fpsOverride);
  }

  // Tag SDR output explicitly as BT.709. HDR sources that could not be
  // tone-mapped keep their original signalling instead of being mislabelled.
  if (!plan.hdrSource || plan.tonemap) {
    args.push('-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv');
  }

  // Audio
  if (!plan.includeAudio) {
    args.push('-an');
  } else if (plan.audioCodec === 'opus') {
    args.push('-map', '0:a:0?', '-c:a', 'libopus', '-b:a', `${plan.audioBitrate}k`, '-ar', '48000', '-vbr', 'on');
  } else {
    args.push('-map', '0:a:0?', '-c:a', 'aac', '-b:a', `${plan.audioBitrate}k`, '-ar', '48000');
  }

  args.push('-map_metadata', '-1', '-map_chapters', '-1', '-sn', '-dn');
  args.push('-max_muxing_queue_size', '2048');
  if (plan.format === 'mp4') {
    args.push('-movflags', '+faststart');
  }
  args.push(outputName);

  return { args, usesComplex: filter.kind === 'complex' };
}

/**
 * Filter graph for an optional, measured SSIM pass: compares the encoded
 * output against the original scaled to the same geometry. The reference is
 * geometry-matched, so this measures encode fidelity, not platform recompression.
 */
export function buildSsimGraph(plan: EncodePlan): string {
  const { width: W, height: H, sourceWidth: sw, sourceHeight: sh, framing } = plan;
  const sameAspect = Math.abs(W / H - sw / sh) < 0.008;
  let geometry: string;
  if (sameAspect) {
    geometry = `scale=${W}:${H}:flags=bicubic`;
  } else if (framing === 'fill') {
    geometry = `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W}:${H}`;
  } else {
    geometry = `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=bicubic,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black`;
  }
  const tail = plan.tonemap ? `${TONEMAP_CHAIN},setsar=1` : 'format=yuv420p,setsar=1';
  const rate = plan.fpsOverride && plan.fps === 60 ? '60' : String(Math.round(plan.fps * 1000) / 1000);
  return (
    `[1:v:0]${geometry},fps=${rate},${tail},setpts=N/FRAME_RATE/TB[ref];` +
    `[0:v:0]fps=${rate},format=yuv420p,setsar=1,setpts=N/FRAME_RATE/TB[main];` +
    `[main][ref]ssim`
  );
}
