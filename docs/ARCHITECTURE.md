# InstaSharp — Architecture

> Every Frame. Every Detail. A local-first Instagram video quality studio that runs real
> FFmpeg on your device.

## 1. High-level shape

```
┌─────────────────────────────────────────────────────────────────────────┐
│  React 19 SPA (Vite 8, TypeScript strict, hash router, CSS tokens)      │
│                                                                         │
│  Screens: Studio · Import · Analyze · Optimize · Compare · Export ·     │
│           History · Presets · Settings · Privacy                        │
│                                                                         │
│  Zustand store  ──  persist slice → localStorage (settings, history)    │
│       │                                                                 │
│       ▼                                                                 │
│  lib/pipeline.ts  (analyzeSource · runOptimize · measureSsim)           │
│       │                                                                 │
│       ▼                                                                 │
│  lib/engine.ts    (FFmpegEngine singleton, one job at a time)           │
│       │  Web Worker (module worker)                                     │
│       ▼                                                                 │
│  @ffmpeg/ffmpeg ──► /ffmpeg/ffmpeg-core.js + ffmpeg-core.wasm (ESM)    │
│       │                                                                 │
│       ▼                                                                 │
│  In-memory output → Blob → IndexedDB copy (best effort) + download /    │
│  capacitor Filesystem + Share                                           │
└─────────────────────────────────────────────────────────────────────────┘
        │                                      │
        ▼                                      ▼
  PWA (manifest + service worker)       Capacitor 7 Android shell
  offline shell + runtime FFmpeg cache   (same dist/ in WebView, native save/share)
```

There is **no backend**. The site is static files; the APK bundles the same static files.

## 2. Source layout

| Path | Role |
| --- | --- |
| `src/main.tsx` | Bootstraps React, mirrors engine state into the store, applies motion preference, registers the service worker in production web only, initialises native chrome. |
| `src/App.tsx` | App shell: sidebar, bottom nav, header, route switch, global overlays/toasts, Android back-button handling. |
| `src/screens/*` | One file per screen (10 total). |
| `src/components/*` | `Logo`, `Dropzone`, `VideoCompare`, `ProgressOverlay`, `HistoryRow`, `StorageCard`, `ToastViewport`, `PageHead`, and UI primitives in `ui.tsx`. |
| `src/lib/engine.ts` | Lazy-loads FFmpeg.wasm, probes codec/filter capabilities, runs one `exec` at a time, reports progress, supports cancel (terminate + reset), `dispose()` and reload. |
| `src/lib/analyzer.ts` | Parses real FFmpeg stream/format output: resolution, rotation-aware display dims, fps, duration, bitrates, codecs, colour primaries/transfer/matrix, HDR detection, audio layout. Builds heuristic readiness notes (clearly separated from measured fields). |
| `src/lib/plan.ts` | `buildPlan(analysis, preset, presetOverride, settings)` → `EncodePlan` (canvas, framing, fps cap, codec/CRF, bitrate ceiling, audio, HDR tone-map decision, size estimate, warnings). |
| `src/lib/command.ts` | Pure FFmpeg argument builders: scale/crop/pad/blur filter graphs, codec/audio/mux args, HDR tone-map chain (`zscale` → `tonemap=hable`), SSIM filter graph. |
| `src/lib/pipeline.ts` | Orchestration: probe → encode → store → history; optional SSIM measurement; synthetic sample clip. |
| `src/lib/history.ts` | IndexedDB export-copy store (cap ~400 MB / 60 entries, oldest evicted first), quota estimate, persistent-storage request. |
| `src/lib/store.ts` | Zustand store persisted to `localStorage` (settings, presets, history metadata, session/analysis/plan/job/output). |
| `src/lib/native.ts`, `download.ts` | Platform seams: browser download vs Android Filesystem + Share; Web Share API fallback. |
| `src/lib/router.ts` | Dependency-free hash router (`#/upload`, `#/analyze`, …) compatible with any static host sub-path and the Android WebView. |
| `src/styles/*` | Hand-written design system: `tokens.css`, `base.css`, `components.css`, `pages.css`. No CSS framework. |
| `public/` | `icon.svg`, `icon-maskable.svg`, generated PNG icons, `manifest.webmanifest`, `sw.js`. `public/ffmpeg/` is generated, not committed. |
| `scripts/fetch-ffmpeg-core.mjs` | Copies `ffmpeg-core.js` + `ffmpeg-core.wasm` from `@ffmpeg/core` (ESM build) into `public/ffmpeg/` before dev/build. |
| `scripts/generate-icons.mjs` | Renders PWA PNG icons from the SVG logo with sharp. |
| `scripts/generate-android-assets.mjs` | Renders Android launcher icons (legacy, round, adaptive foreground) and splash screens from the same SVGs. |
| `scripts/make-fixture.mjs` | Creates the deterministic 4 s 720×1280@30 H.264/AAC E2E fixture with system FFmpeg (committed to the repo; regenerate with `npm run fixture -- --force`). |
| `tests/e2e.mjs` | Playwright (real Chrome) end-to-end run against `vite preview`. |
| `android/` | Capacitor 7 Android project (`com.instasharp.app`). |
| `.github/workflows/` | `ci.yml` (build + browser E2E), `android.yml` (assemble debug APK + artifact), `pages.yml` (deploy web/PWA to GitHub Pages). |

## 3. The processing pipeline

### 3.1 Engine lifecycle

- `FFmpegEngine` lazily creates `new FFmpeg()` and loads:
  - `coreURL`: `<base>/ffmpeg/ffmpeg-core.js` (ESM build — required because
    `@ffmpeg/ffmpeg` loads the core with dynamic `import()` inside a module Web Worker),
  - `wasmURL`: `<base>/ffmpeg/ffmpeg-core.wasm` (~32 MB, served locally / bundled in APK).
- After load, it probes capabilities by running a tiny FFmpeg command whose log lists
  encoders and filters: `version`, `h264`, `hevc`, `vp9`, `aac`, `opus`, `tonemap`, and a
  `filters[]` list (`zscale`, `tonemap`, `ssim`, `gblur`, …).
- A single job runs at a time. Progress comes from FFmpeg's `progress` events. Cancelling
  terminates the worker, rejects the active promise with `CancelledError`, and resets the
  engine so the next job loads a fresh worker.

### 3.2 Analyze

`analyzeSource(file)` copies the source into the FFmpeg in-memory FS under a unique name,
runs a probe pass, parses the real stream output (`analyzer.ts`), then deletes the input.
Nothing is uploaded and the original is never touched. Measurements are shown as
**Measured**; guidance (bitrate density, readiness) is labelled **Heuristic**.

### 3.3 Plan

Smart Optimize maps the chosen preset + source analysis to a plan: target canvas (1080×1920
Reels/Stories, 1080×1350 Feed Portrait, 1080×1080 Square, 1920×1080 Landscape), framing
(fill = scale up + centre-crop, fit = pad black, blur = blurred cover backdrop), fps cap,
H.264 default (HEVC/VP9 selectable in Manual), CRF by quality tier (High 18, Balanced 21,
Smaller 24), bitrate ceiling, audio AAC/Opus and bitrate, and HDR handling. Manual mode
exposes aspect, resolution, fps, codec and framing explicitly.

HDR sources are tone-mapped to SDR BT.709 only when the engine reports both `zscale` and
`tonemap`; otherwise the plan carries a warning and keeps the source's own colour
signalling rather than mislabelling it. Sizes shown before encoding are **estimates**
derived from bitrate × duration + audio; real output size replaces them after encoding.

### 3.4 Optimize (encode)

`runOptimize` writes the source into the FFmpeg FS, runs `buildEncodeArgs(plan, in, out)`:
libx264/libx265/libvpx-vp9, `-maxrate`/`-bufsize` guards, `-movflags +faststart` for MP4,
audio mapping (or `-an`), metadata/chapter stripping, and explicit BT.709 tags for SDR
output. Progress is streamed to the overlay; cancel is always available. On success the
output is read back, deleted from the FFmpeg FS, wrapped in a `Blob` + object URL, saved to
IndexedDB (best effort) and recorded in history metadata; the UI moves to Export. The
source in memory is kept only for Compare and is never stored in IndexedDB.

### 3.5 Compare & SSIM

Compare plays the original object URL and the export object URL in two muted-synced
`<video>` elements with a draggable divider or side-by-side layout. SSIM is **optional and
user-triggered**: `measureSsim` runs FFmpeg's `ssim` filter over the first 5 s of the
export against the original geometry-matched to the export canvas, and displays the
measured value (4 decimals). It measures encode fidelity only — not Instagram's re-encode.

### 3.6 Export, history & storage

- Export shows real measured output size, delta vs original, properties and warnings.
- **Download** uses an `<a download>` blob on web; on Android it writes
  `Documents/InstaSharp/<name>` via `@capacitor/filesystem` and falls back to the share
  sheet if that fails. **Share** uses Web Share (when file sharing exists) or the Android
  share sheet. **Copy details** writes a plain-text summary to the clipboard.
- History lists stored exports with re-download/delete and a two-step clear-all; storage
  usage is estimated via `navigator.storage.estimate()`, and "Request persistent storage"
  is available in Settings.
- The service worker precaches the built shell and runtime-caches the FFmpeg core. It
  never touches video blobs or IndexedDB.

## 4. Android shell

- `capacitor.config.ts`: appId `com.instasharp.app`, appName `InstaSharp`, `webDir: dist`,
  dark background `#070b14`, `androidScheme: https`.
- `android/` contains the Capacitor project with branded launcher icons, adaptive icon
  (navy `#0B1220` background + prism foreground), splash screens, dark themes, and
  `allowBackup="false"` with data-extraction rules excluding app data from cloud backup and
  device transfer.
- Builds happen in GitHub Actions (`android.yml`) on `ubuntu-latest`: Node 22 → `npm ci` →
  `npm run build` → `npx cap sync android` → JDK 21 (Temurin) → Android SDK
  platform 35 / build-tools 35.0.0 → `./gradlew assembleDebug --no-daemon` → artifact
  `instasharp-debug-apk` (`InstaSharp-1.0.0-debug.apk`).
- The debug APK is signed with the standard Android debug keystore and is intended for
  sideloading/testing. A Play Store release would need a private release keystore and is
  not configured here.

## 5. Verification strategy

- **Type safety:** `tsc --noEmit` with `strict`, `noUnusedLocals`, `noUnusedParameters`.
- **Production build:** `vite build` (relative `base: './'` so the same build works at a
  domain root, under a GitHub Pages sub-path, and inside the Android WebView asset loader).
- **E2E (`tests/e2e.mjs`):** boots `vite preview` on port 4173, launches real Google Chrome
  headless via Playwright, and walks the whole workflow with real FFmpeg.wasm processing:
  import fixture → measured analyze assertions (720×1280, 30 fps) → optimize plan → manual
  mode toggle → real encode with progress overlay → export ready + properties → real
  browser download → compare + measured SSIM value → history + re-download → presets
  customize/reset → settings propagation → privacy content → mobile (390×844) layout and
  horizontal-overflow checks. Any console error, page error or failed assertion fails the
  run. Screenshots and `report.json` land in `tests/artifacts/e2e/`.
- **CI:** `ci.yml` runs Chrome install + build + E2E on GitHub runners using the committed
  fixture. `android.yml` proves the APK compiles and uploads it.
