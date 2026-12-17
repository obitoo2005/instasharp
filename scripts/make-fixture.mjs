/**
 * Generates the deterministic 4 s 720x1280@30 H.264/AAC test clip used by the
 * Playwright end-to-end run: `node scripts/make-fixture.mjs`.
 * Requires `ffmpeg` (and libx264) on PATH. The output is gitignored.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'tests', 'fixtures', 'sample.mp4');
mkdirSync(dirname(target), { recursive: true });

if (process.argv.includes('--force') || !existsSync(target)) {
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=4',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=4',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
    '-movflags', '+faststart',
    '-shortest',
    target,
  ];
  const run = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (run.error || run.status !== 0) {
    console.error('ffmpeg is required to generate tests/fixtures/sample.mp4.');
    process.exit(run.status ?? 1);
  }
}

console.log(`fixture ready: ${target} (${(statSync(target).size / 1024 / 1024).toFixed(2)} MB)`);
