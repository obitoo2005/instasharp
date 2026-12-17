/**
 * Generates on-brand Android launcher icons and splash screens from the
 * InstaSharp SVG logo (public/icon.svg + public/icon-maskable.svg).
 * Run after `npx cap add android`: `node scripts/generate-android-assets.mjs`.
 */
import sharp from 'sharp';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const resDir = join(root, 'android', 'app', 'src', 'main', 'res');
const icon = await readFile(join(root, 'public', 'icon.svg'), 'utf8');
const maskable = await readFile(join(root, 'public', 'icon-maskable.svg'), 'utf8');

const densities = [
  ['mdpi', 1],
  ['hdpi', 1.5],
  ['xhdpi', 2],
  ['xxhdpi', 3],
  ['xxxhdpi', 4],
];

const glowDefs = `
    <radialGradient id="glow" cx=".5" cy=".42" r=".62">
      <stop offset="0" stop-color="#dcc7a1" stop-opacity=".2"/>
      <stop offset="1" stop-color="#dcc7a1" stop-opacity="0"/>
    </radialGradient>`;

const markShapes = `
    <path d="M256 92 L412 256 L256 420 L100 256Z" fill="none" stroke="url(#silver)" stroke-width="13" stroke-opacity=".8" stroke-linejoin="round"/>
    <path d="M256 92 L412 256 L256 420Z" fill="url(#gold)"/>
    <path d="M256 92 L256 420" stroke="#070b14" stroke-opacity=".5" stroke-width="10"/>
    <path d="M256 180 L332 256 L256 332 L180 256Z" fill="#0a101c"/>
    <path d="M256 180 L332 256 L256 332 L180 256Z" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="8"/>`;

// 1. Adaptive foreground: transparent 108dp canvas with the prism inside the
//    66dp safe zone (the launcher masks it and composites the background color).
const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="silver" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6f8fb"/>
      <stop offset=".55" stop-color="#b9c3d1"/>
      <stop offset="1" stop-color="#6f7c90"/>
    </linearGradient>
    <linearGradient id="gold" x1=".15" y1="0" x2=".85" y2="1">
      <stop offset="0" stop-color="#f7efdf"/>
      <stop offset=".5" stop-color="#dcc7a1"/>
      <stop offset="1" stop-color="#a98b5a"/>
    </linearGradient>
  </defs>
  <g transform="translate(256 256) scale(1.18) translate(-256 -256)">
    ${markShapes}
  </g>
</svg>`;

// 2. Legacy round icon: circular navy tile with the prism.
const roundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1a2537"/>
      <stop offset=".5" stop-color="#0b1220"/>
      <stop offset="1" stop-color="#060a12"/>
    </linearGradient>
    <linearGradient id="silver" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6f8fb"/>
      <stop offset=".55" stop-color="#b9c3d1"/>
      <stop offset="1" stop-color="#6f7c90"/>
    </linearGradient>
    <linearGradient id="gold" x1=".15" y1="0" x2=".85" y2="1">
      <stop offset="0" stop-color="#f7efdf"/>
      <stop offset=".5" stop-color="#dcc7a1"/>
      <stop offset="1" stop-color="#a98b5a"/>
    </linearGradient>
  </defs>
  <circle cx="256" cy="256" r="256" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="250" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="12"/>
  <g transform="translate(256 256) scale(0.84) translate(-256 -256)">
    ${markShapes}
  </g>
</svg>`;

for (const [name, scale] of densities) {
  const dir = join(resDir, `mipmap-${name}`);
  await mkdir(dir, { recursive: true });
  const legacy = Math.round(48 * scale);
  await sharp(Buffer.from(icon), { density: 384 }).resize(legacy, legacy).png().toFile(join(dir, 'ic_launcher.png'));
  await sharp(Buffer.from(roundSvg), { density: 384 }).resize(legacy, legacy).png().toFile(join(dir, 'ic_launcher_round.png'));
  const fg = Math.round(108 * scale);
  await sharp(Buffer.from(foregroundSvg), { density: 384 }).resize(fg, fg).png().toFile(join(dir, 'ic_launcher_foreground.png'));
  console.log('mipmap', name, legacy, fg);
}

// Remove the template vector foreground (API 24+) so the PNG mipmap is used.
await import('node:fs/promises')
  .then(({ rm }) => rm(join(resDir, 'drawable-v24', 'ic_launcher_foreground.xml'), { force: true }))
  .catch(() => undefined);

// 3. Splash screens: deep navy gradient + centered prism mark sized to the asset.
async function splashSvg(width, height) {
  const min = Math.min(width, height);
  const size = Math.round(min * 0.3);
  const x = Math.round((width - size) / 2);
  const y = Math.round((height - size) / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#0d1626"/>
        <stop offset=".55" stop-color="#070b14"/>
        <stop offset="1" stop-color="#04070d"/>
      </linearGradient>
      ${glowDefs}
      <linearGradient id="silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f6f8fb"/>
        <stop offset=".55" stop-color="#b9c3d1"/>
        <stop offset="1" stop-color="#6f7c90"/>
      </linearGradient>
      <linearGradient id="gold" x1=".15" y1="0" x2=".85" y2="1">
        <stop offset="0" stop-color="#f7efdf"/>
        <stop offset=".5" stop-color="#dcc7a1"/>
        <stop offset="1" stop-color="#a98b5a"/>
      </linearGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#bg)"/>
    <rect width="${width}" height="${height}" fill="url(#glow)"/>
    <g transform="translate(${x} ${y}) scale(${size / 512})">
      <rect x="0" y="0" width="512" height="512" rx="136" fill="#0c1422" stroke="#fff" stroke-opacity=".12" stroke-width="6"/>
      ${markShapes}
    </g>
  </svg>`;
}

for (const folder of await readdir(resDir)) {
  if (!folder.startsWith('drawable')) continue;
  const dir = join(resDir, folder);
  let files;
  try {
    files = await readdir(dir);
  } catch {
    continue;
  }
  if (!files.includes('splash.png')) continue;
  const target = join(dir, 'splash.png');
  const meta = await sharp(target).metadata();
  const svg = await splashSvg(meta.width ?? 480, meta.height ?? 320);
  // Render at 2x then downsample for crisper small splash variants.
  await sharp(Buffer.from(svg), { density: 192 })
    .resize(meta.width ?? 480, meta.height ?? 320)
    .png()
    .toFile(target);
  console.log('splash', folder, meta.width, meta.height);
}

// 4. Adaptive icon background color (deep navy instead of template white).
const valuesDir = join(resDir, 'values');
await mkdir(valuesDir, { recursive: true });
await import('node:fs/promises').then(({ writeFile }) =>
  writeFile(
    join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0B1220</color>
</resources>
`,
  ),
);
console.log('done');
