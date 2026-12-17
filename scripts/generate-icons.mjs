import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
await mkdir(outDir, { recursive: true });

const main = await readFile(join(root, 'public', 'icon.svg'));
const maskable = await readFile(join(root, 'public', 'icon-maskable.svg'));

const jobs = [
  [main, 192, 'icon-192.png'],
  [main, 512, 'icon-512.png'],
  [main, 64, 'favicon-64.png'],
  [maskable, 192, 'icon-maskable-192.png'],
  [maskable, 512, 'icon-maskable-512.png'],
  [maskable, 180, 'apple-touch-icon.png'],
];

for (const [svg, size, name] of jobs) {
  await sharp(svg, { density: 384 }).resize(size, size).png().toFile(join(outDir, name));
  console.log('generated', name);
}
