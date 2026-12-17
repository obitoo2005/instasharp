/**
 * Captures a poster frame from a local video URL (blob or data URL) using a
 * temporary off-screen <video>. All sources are same-origin blobs so the canvas
 * is never tainted. Returns a small JPEG data URL, or undefined on failure.
 */
export function captureThumbnail(
  url: string,
  atSeconds: number,
  width = 480,
  height = 480,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    let settled = false;

    const finish = (result?: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        /* ignore */
      }
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(undefined), 9000);

    const draw = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish(undefined);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        // Cover-crop to the requested square, centred.
        const scale = Math.max(width / vw, height / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(video, (width - dw) / 2, (height - dh) / 2, dw, dh);
        finish(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        finish(undefined);
      }
    };

    video.addEventListener('loadeddata', () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const target = duration > 0 ? Math.min(Math.max(0.05, atSeconds), Math.max(0.05, duration - 0.08)) : 0;
      try {
        video.currentTime = target;
      } catch {
        draw();
      }
    });
    video.addEventListener('seeked', draw, { once: true });
    video.addEventListener('error', () => finish(undefined), { once: true });
    video.src = url;
  });
}

/** Reads intrinsic dimensions and duration through a hidden video element. */
export function readVideoMetadata(
  file: Blob,
): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    let settled = false;

    const cleanup = () => {
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        /* ignore */
      }
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('The browser could not read this file as a video. It may be damaged or use an unsupported codec.'));
    }, 15000);

    video.addEventListener('loadedmetadata', () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const width = video.videoWidth;
      const height = video.videoHeight;
      let duration = video.duration;
      if (!Number.isFinite(duration)) duration = 0;
      cleanup();
      if (!width || !height) {
        reject(new Error('This file has no readable video track.'));
        return;
      }
      resolve({ width, height, duration });
    });

    video.addEventListener('error', () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('This video format could not be previewed by your browser. MP4 (H.264), MOV and WebM work best.'));
    });

    video.src = url;
  });
}
