/**
 * Dev utility: renders a local HTML file with Chrome (via Playwright) to a PNG.
 * Usage: node scripts/shot.mjs <file.html|url> <out.png> [width] [height]
 */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [target, out, width = '1280', height = '900'] = process.argv.slice(2);
if (!target || !out) {
  console.error('Usage: node scripts/shot.mjs <file|url> <out.png> [width] [height]');
  process.exit(1);
}
const url = /^https?:/.test(target) ? target : pathToFileURL(resolve(target)).href;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('Saved', out);
