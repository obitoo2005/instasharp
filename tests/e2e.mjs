/**
 * End-to-end verification against the production build served by `vite preview`.
 * Runs real Chrome through the full local workflow: import → analyze → optimize →
 * export/download → compare/SSIM → history → presets → settings → privacy, plus
 * mobile-width screenshots from the same live state.
 *
 * Usage: npm run build && npm run test:e2e
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = join(root, 'tests', 'artifacts', 'e2e');
const fixture = join(root, 'tests', 'fixtures', 'sample.mp4');
const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}/`;

if (!existsSync(fixture)) {
  console.error(`Missing fixture: ${fixture}`);
  process.exit(1);
}
mkdirSync(artifacts, { recursive: true });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const startedAt = Date.now();
const log = (...args) => console.log(`[${((Date.now() - startedAt) / 1000).toFixed(1)}s]`, ...args);

async function waitForServer(url, timeoutMs = 30000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error(`Preview server did not start at ${url}`);
}

const server = spawn(
  process.execPath,
  [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
  { cwd: root, stdio: 'ignore' },
);

let browser;
const result = { errors: [], warnings: [], steps: {} };

try {
  await waitForServer(BASE);
  log('vite preview is up');

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  page.on('console', (message) => {
    if (message.type() === 'error') {
      result.errors.push(`console: ${message.text()}`);
    } else if (message.type() === 'warning') {
      result.warnings.push(`console: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => result.errors.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    const url = request.url();
    const failure = request.failure()?.errorText ?? 'failed';
    // Video range probes can be cancelled by the browser during navigation.
    if (!/\.(mp4|webm)(\?|$)/i.test(url) && !failure.includes('ERR_ABORTED')) {
      result.errors.push(`requestfailed: ${url} (${failure})`);
    }
  });

  const shot = async (name) => {
    const path = join(artifacts, name);
    await page.screenshot({ path, fullPage: true });
    log('screenshot', name);
    return path;
  };

  const hashTo = async (hash, selector) => {
    await page.evaluate((next) => {
      window.location.hash = next;
    }, hash);
    await page.waitForSelector(selector, { state: 'visible' });
    await sleep(350);
  };

  // ── 1. Dashboard ────────────────────────────────────────────────────────
  log('step: dashboard');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hero__title');
  await sleep(600);
  result.steps.dashboardTitle = await page.title();
  await shot('01-dashboard-desktop.png');

  // ── 2. Import ───────────────────────────────────────────────────────────
  log('step: import');
  await page.click('.sidebar a[href="#/upload"]');
  await page.waitForSelector('.dropzone input[type="file"]', { state: 'attached' });
  await shot('02-upload-empty-desktop.png');
  const analyzeStart = Date.now();
  await page.setInputFiles('.dropzone input[type="file"]', fixture);
  await page.waitForFunction(() => window.location.hash === '#/analyze', undefined, { timeout: 30000 });

  // ── 3. Analyze ──────────────────────────────────────────────────────────
  log('step: analyze');
  await page.waitForSelector('.analysis-hero', { timeout: 180000 });
  await page.waitForSelector('.analysis-hero__chips', { timeout: 10000 });
  const analyzeMs = Date.now() - analyzeStart;
  await sleep(500);
  const heroText = await page.locator('.analysis-hero').innerText();
  const heroChips = await page.locator('.analysis-hero__chips').innerText();
  const metricsText = await page.locator('.analysis-hero + .analysis-grid, .analysis-grid').first().innerText();
  if (!heroChips.includes('720×1280')) throw new Error(`Expected measured 720×1280, got: ${heroChips}`);
  if (!/3[0.]*\s*fps/i.test(heroChips) && !heroChips.toLowerCase().includes('30 fps')) {
    throw new Error(`Expected measured 30 fps, got: ${heroChips}`);
  }
  if (!heroText.includes('sample.mp4')) throw new Error('Source filename missing from analysis hero');
  result.steps.analyze = {
    ms: analyzeMs,
    chips: heroChips.replace(/\s+/g, ' ').trim(),
    hasBitrateDensity: metricsText.includes('Bitrate density'),
    hasColourSection: metricsText.includes('Colour, container'),
  };
  await shot('03-analyze-desktop.png');

  // ── 4. Optimize ─────────────────────────────────────────────────────────
  log('step: optimize');
  await page.click('.analysis-hero__actions a[href="#/optimize"]');
  await page.waitForSelector('.plan-card', { timeout: 30000 });
  await sleep(500);
  const planDims = (await page.locator('.plan-dims').innerText()).replace(/\s+/g, ' ').trim();
  const planEstimate = (await page.locator('.plan-estimate__value').innerText()).trim();
  const planTitle = (await page.locator('#plan-title').innerText()).trim();
  result.steps.optimize = { planTitle, planDims, planEstimate };
  await shot('04-optimize-desktop.png');

  // Manual mode sanity check: switching reveals manual controls and switching
  // back restores Smart Optimize without starting an encode.
  await page.locator('[role="group"][aria-label="Optimization mode"] button', { hasText: 'Manual' }).click();
  await page.waitForSelector('#manual-codec', { timeout: 5000 });
  await page.waitForSelector('#manual-aspect', { timeout: 5000 });
  result.steps.optimize.manualControlsVisible = true;
  await shot('05-optimize-manual-desktop.png');
  await page.locator('[role="group"][aria-label="Optimization mode"] button', { hasText: 'Smart Optimize' }).click();
  await page.waitForSelector('.choice-grid .choice.is-active', { timeout: 5000 });
  await sleep(300);

  // ── 5. Encode & Export ──────────────────────────────────────────────────
  log('step: encode (this is real FFmpeg.wasm work)');
  const encodeStart = Date.now();
  await page.click('.plan-actions .btn--primary');
  // The modal overlay proves real progress UI is wired, if we catch it.
  const overlaySeen = await page
    .waitForSelector('.progress-overlay, [role="dialog"]', { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  result.steps.encode = { overlaySeen };
  await page.waitForFunction(() => window.location.hash === '#/export', undefined, { timeout: 360000 });
  await page.waitForSelector('.export-hero', { timeout: 30000 });
  const encodeMs = Date.now() - encodeStart;
  await sleep(700);
  const exportSize = (await page.locator('.export-size__value').innerText()).trim();
  const exportChange = (await page.locator('.export-size__change').innerText()).trim();
  const exportMeta = await page.locator('.export-meta').innerText();
  const exportName = (await page.locator('.export-name').innerText()).trim();
  const exportReady = (await page.locator('.export-ready').innerText()).trim();
  result.steps.encode = { ...result.steps.encode, ms: encodeMs, exportName, exportSize, exportChange, exportReady };
  if (!exportName.endsWith('.mp4')) throw new Error(`Expected an .mp4 export, got ${exportName}`);
  if (!exportMeta.includes('720×1280')) throw new Error('Export meta missing measured resolution');
  const posterVideo = await page.evaluate(() => {
    const video = document.querySelector('.export-preview video');
    return video ? { readyState: video.readyState, duration: video.duration, w: video.videoWidth, h: video.videoHeight } : null;
  });
  result.steps.encode.video = posterVideo;
  await shot('06-export-desktop.png');

  // Real download #1 — straight from the Export studio.
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.click('.export-actions .btn--primary'),
  ]);
  const downloadPath = join(artifacts, 'downloaded-export.mp4');
  await download.saveAs(downloadPath);
  const downloadedBytes = statSync(downloadPath).size;
  result.steps.download = {
    suggestedFilename: download.suggestedFilename(),
    bytes: downloadedBytes,
  };
  log('download ok', download.suggestedFilename(), downloadedBytes, 'bytes');
  await sleep(400);

  // ── 6. Compare + SSIM ───────────────────────────────────────────────────
  log('step: compare');
  await page.click('.export-actions a[href="#/compare"]');
  await page.waitForSelector('.compare-stage', { timeout: 15000 });
  await page.waitForFunction(
    () => {
      const videos = [...document.querySelectorAll('.compare-stage video')];
      return videos.length >= 2 && videos.every((video) => video.readyState >= 1);
    },
    undefined,
    { timeout: 30000 },
  );
  await sleep(600);
  const compareMetaText = await page.locator('.compare-meta').innerText();
  if (!compareMetaText.includes('File size')) throw new Error('Compare meta grid missing');
  result.steps.compare = {
    meta: compareMetaText.replace(/\s+/g, ' ').trim().slice(0, 400),
  };
  await shot('07-compare-desktop.png');

  log('step: SSIM (real FFmpeg filter)');
  const ssimStart = Date.now();
  await page.locator('button', { hasText: 'Measure SSIM' }).click();
  await page.waitForSelector('.quality-read__value', { timeout: 180000 });
  const ssimText = (await page.locator('.quality-read__value').innerText()).replace(/\s+/g, ' ').trim();
  result.steps.compare.ssim = { ms: Date.now() - ssimStart, text: ssimText };
  if (!/0\.\d{4}/.test(ssimText)) throw new Error(`SSIM value did not parse: ${ssimText}`);
  await sleep(400);
  await shot('08-compare-ssim-desktop.png');

  // ── 7. History ──────────────────────────────────────────────────────────
  log('step: history');
  await page.click('.sidebar a[href="#/history"]');
  await page.waitForSelector('.history-row', { timeout: 10000 });
  await sleep(500);
  const historyRowText = (await page.locator('.history-row').first().innerText()).replace(/\s+/g, ' ').trim();
  result.steps.history = { row: historyRowText };
  await shot('09-history-desktop.png');

  // Real download #2 — re-download the stored copy from History.
  const [historyDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.click('.history-row button[aria-label^="Download"]'),
  ]);
  const historyDownloadPath = join(artifacts, 'downloaded-from-history.mp4');
  await historyDownload.saveAs(historyDownloadPath);
  result.steps.history.redownloadBytes = statSync(historyDownloadPath).size;
  log('history re-download ok', historyDownload.suggestedFilename(), result.steps.history.redownloadBytes, 'bytes');
  await sleep(300);

  // ── 8. Presets ──────────────────────────────────────────────────────────
  log('step: presets');
  await page.click('.sidebar a[href="#/presets"]');
  await page.waitForSelector('.preset-editor', { timeout: 10000 });
  await sleep(400);
  const presetCount = await page.locator('.preset-editor').count();
  if (presetCount !== 5) throw new Error(`Expected 5 preset editors, found ${presetCount}`);
  await shot('10-presets-desktop.png');

  await page.selectOption('#preset-framing-reels', 'blur');
  await sleep(350);
  const customizedAfter = await page
    .locator('.preset-editor')
    .first()
    .locator('.preset-editor__foot')
    .innerText();
  if (!customizedAfter.includes('Customized')) throw new Error('Preset did not show Customized after tuning');
  const resetAllDisabled = await page.locator('.page-head__actions button', { hasText: 'Reset all presets' }).isDisabled();
  if (resetAllDisabled) throw new Error('Reset all presets should be enabled after customizing a preset');
  result.steps.presets = { count: presetCount, customizedFoot: customizedAfter.replace(/\s+/g, ' ').trim() };
  await shot('11-presets-customized-desktop.png');
  await page.locator('.preset-editor').first().locator('.preset-editor__foot button').click();
  await sleep(350);
  const footAfterReset = await page.locator('.preset-editor').first().locator('.preset-editor__foot').innerText();
  if (footAfterReset.includes('Customized')) throw new Error('Reset did not restore the preset default');
  result.steps.presets.resetOk = true;

  // ── 9. Settings ─────────────────────────────────────────────────────────
  log('step: settings');
  await page.click('.sidebar a[href="#/settings"]');
  await page.waitForSelector('.profile-card', { timeout: 10000 });
  await sleep(500);
  await page.fill('#settings-display-name', 'Studio North');
  await sleep(300);
  const sidebarName = (await page.locator('.sidebar__profile strong').innerText()).trim();
  if (sidebarName !== 'Studio North') throw new Error(`Display name did not propagate: ${sidebarName}`);
  const engineStatus = (await page.locator('.engine-pill').innerText()).trim();
  result.steps.settings = { sidebarName, engineStatus };
  await shot('12-settings-desktop.png');

  // ── 10. Privacy ─────────────────────────────────────────────────────────
  log('step: privacy');
  await page.click('.sidebar a[href="#/privacy"]');
  await page.waitForSelector('.legal', { timeout: 10000 });
  await sleep(400);
  const legalHeadings = await page.locator('.legal .prose h2').allInnerTexts();
  if (legalHeadings.length < 6) throw new Error('Privacy policy content missing');
  result.steps.privacy = { headings: legalHeadings };
  await shot('13-privacy-desktop.png');

  // ── 11. Mobile screenshots (same live state, phone viewport) ───────────
  log('step: mobile views');
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(400);

  await hashTo('#/', '.hero__title');
  await shot('14-dashboard-mobile.png');

  await hashTo('#/optimize', '.plan-card');
  await sleep(400);
  await shot('15-optimize-mobile.png');

  await hashTo('#/export', '.export-hero');
  await sleep(500);
  await shot('16-export-mobile.png');

  await hashTo('#/compare', '.compare-stage');
  await sleep(900);
  await shot('17-compare-mobile.png');

  await hashTo('#/history', '.history-row');
  await shot('18-history-mobile.png');

  await hashTo('#/upload', '.dropzone');
  await sleep(500);
  await shot('19-upload-mobile.png');

  await hashTo('#/settings', '.profile-card');
  await sleep(400);
  await shot('20-settings-mobile.png');

  // Check horizontal overflow at phone width on key screens.
  const overflow = {};
  for (const [name, hash, selector] of [
    ['dashboard', '#/', '.hero__title'],
    ['optimize', '#/optimize', '.plan-card'],
    ['export', '#/export', '.export-hero'],
    ['compare', '#/compare', '.compare-stage'],
    ['history', '#/history', '.history-row'],
    ['settings', '#/settings', '.profile-card'],
  ]) {
    await hashTo(hash, selector);
    await sleep(250);
    overflow[name] = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
  }
  result.steps.mobileOverflow = overflow;

  await context.close();
} catch (error) {
  result.errors.push(`test failure: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
} finally {
  if (browser) await browser.close();
  server.kill();
}

result.durationMs = Date.now() - startedAt;
await writeFile(join(artifacts, 'report.json'), JSON.stringify(result, null, 2));

console.log('\n===== E2E SUMMARY =====');
console.log(JSON.stringify(result, null, 2));

const badOverflow = Object.entries(result.steps.mobileOverflow ?? {}).filter(
  ([, value]) => value.scrollWidth > value.innerWidth + 1,
);
if (badOverflow.length > 0) {
  console.error('Horizontal overflow detected:', badOverflow);
  process.exitCode = 1;
} else if (result.errors.length > 0) {
  console.error('Errors detected — see report above.');
  process.exitCode = 1;
} else {
  console.log('\nE2E passed with no console/page errors.');
}
