/**
 * Copies the single-threaded FFmpeg core into public/ so it is served locally
 * (and bundled into the Android APK) instead of being fetched from a CDN.
 * The files are intentionally not committed: they are ~32 MB and are produced
 * from the pinned @ffmpeg/core npm dependency.
 */
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// @ffmpeg/ffmpeg loads the core inside a module Web Worker, where it is
// imported with dynamic `import(coreURL)`. That requires the ESM build of the
// core (the UMD build has no default export and fails to load in a module worker).
const sourceDir = join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const targetDir = join(root, 'public', 'ffmpeg');
const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

await mkdir(targetDir, { recursive: true });

for (const file of files) {
  const source = join(sourceDir, file);
  const target = join(targetDir, file);
  try {
    const [srcStat, dstStat] = await Promise.all([
      stat(source),
      stat(target).catch(() => null),
    ]);
    if (dstStat && dstStat.size === srcStat.size && dstStat.mtimeMs >= srcStat.mtimeMs) {
      console.log(`[ffmpeg] ${file} already up to date`);
      continue;
    }
    await copyFile(source, target);
    console.log(`[ffmpeg] copied ${file} (${(srcStat.size / 1024 / 1024).toFixed(1)} MB)`);
  } catch (error) {
    console.error(`[ffmpeg] could not prepare ${file}. Run npm install first.`);
    throw error;
  }
}
