# InstaSharp

### Every Frame. Every Detail.

A local-first **Instagram video quality studio** that runs **real FFmpeg on your device**.
Import a clip, measure what it actually is, build an Instagram-ready export, watch it
encode on-device, compare before/after and download the result — with no uploads, no
account and no server.

**Web/PWA:** https://obitoo2005.github.io/instasharp/
**Android APK:** [download the latest debug APK](https://github.com/obitoo2005/instasharp/releases/latest) — assembled entirely by GitHub Actions
**Docs:** [Architecture](docs/ARCHITECTURE.md) · [Privacy policy](PRIVACY.md) · [MIT License](LICENSE)

![InstaSharp Studio dashboard](docs/screenshots/studio.jpg)

## What it actually does

InstaSharp is not a mockup. Every number it shows comes from either a real FFmpeg probe,
a real encode, a real SSIM pass, or an explicitly labelled estimate.

| Screen | What is real |
| --- | --- |
| **Studio** | Workflow overview, local-storage status, recent exports, last analysis. |
| **Import** | File picker, drag & drop, or a generated sample clip. Accepts common MP4/MOV/M4V/WebM/MKV clips. Originals are read-only and never copied into storage. |
| **Analyze** | Real FFmpeg stream probe on-device: resolution (rotation-aware), aspect, fps, duration, size, overall/video bitrates, video/audio codecs, pixel format, colour transfer/primaries/matrix, HDR detection, audio channels, bitrate-density heuristic and readiness notes. Measured values and heuristics are visually separated. |
| **Optimize** | **Smart Optimize** picks a plan for the chosen preset, or **Manual** exposes aspect, resolution, fps, codec, framing and quality. The plan card previews the exact target canvas, framing, codec/CRF, audio, bitrate ceiling and size estimate. Encoding is real single-thread FFmpeg.wasm (H.264/HEVC/VP9 + AAC/Opus) with live progress and cancel. Files over 2 GiB are rejected up front. |
| **Compare** | Before/after slider or side-by-side layout with the real original and real export, synchronized playback and scrubbing. Optional **Measure SSIM** runs FFmpeg's `ssim` filter over the first 5 s and reports a real measured value (4 decimals). |
| **Export** | Finished file name, real output size vs original, measured properties and impact list. Download (or **Save to Documents** on Android), Share, Copy details. |
| **History** | Stored exports with re-download and delete, two-step clear-all, local storage usage estimate and persistent-storage request. Metadata and copies live only on this device (IndexedDB, ~400 MB cap, oldest evicted first, 60 entries max). |
| **Presets** | Five tunable presets — Reels, Stories, Feed Portrait 4:5, Square 1:1, Landscape 16:9 — with per-preset framing/quality/resolution overrides, reset single or all. |
| **Settings** | Display name, default preset, auto-analyze, highest-quality reminder, reduced motion, haptics, history controls, engine card with probed capabilities and reload, storage controls, privacy link. |
| **Privacy** | The full on-device data story, honest limitations and open-source links, mirrored in [PRIVACY.md](PRIVACY.md). |

| Analyze | Optimize |
| --- | --- |
| ![Analyze screen](docs/screenshots/analyze.jpg) | ![Optimize screen](docs/screenshots/optimize.jpg) |

| Compare + measured SSIM | Export (mobile) | History (mobile) |
| --- | --- | --- |
| ![Compare screen](docs/screenshots/compare.jpg) | ![Export mobile](docs/screenshots/export-mobile.jpg) | ![History mobile](docs/screenshots/history-mobile.jpg) |

## Local-first by construction

- **No backend, no accounts, no analytics, no trackers, no ads.**
- **FFmpeg.wasm is served from the same origin** (`public/ffmpeg/`), not a CDN — the app
  works offline once cached and the APK bundles the engine.
- **Originals are never modified or stored.** The source is read in memory only.
- **Nothing leaves the device unless you tap Download/Save, Share, Copy or upload to
  Instagram yourself.**
- **Android:** `INTERNET` is declared only because the Capacitor WebView requires it; no
  camera/microphone/storage permissions are requested. Cloud backup and device transfer
  are disabled. Exports save to `Documents/InstaSharp/` via the Filesystem plugin with a
  share-sheet fallback.
- Full details: [PRIVACY.md](PRIVACY.md) and the in-app Privacy screen.

## Honest limitations (please read)

- **Instagram still re-encodes every upload.** Presets shape the best practical file to
  hand over (canvas, framing, fps cap, codec, quality); they are not official Instagram
  specifications and cannot guarantee Instagram's final output. In the app, the highest-
  quality upload reminder is on by default.
- **Single-threaded WebAssembly is slow.** On the E2E machine a 4 s 720×1280 30 fps clip
  encoded in ~25 s (≈ 6× realtime) with libx264 `veryfast`. Larger/longer clips take
  proportionally longer and are bounded by device memory. Cancel is always available.
- **HDR handling is honest, not magic.** HDR sources are tone-mapped to SDR BT.709 only
  when the local FFmpeg core exposes `zscale` + `tonemap`; otherwise a warning is shown
  and colour signalling is left untouched instead of mislabelled.
- **No upscaling, no invented scores.** Output never exceeds the source resolution;
  bitrate-density and readiness notes are labeled as heuristics; size previews are
  estimates; only probe values and SSIM are measured.
- **SSIM measures encode fidelity**, comparing the export against the geometry-matched
  original over the first 5 s — not what Instagram does to it afterwards.
- **The APK is a debug build** signed with the standard Android debug key, intended for
  sideloading/testing (no Play Store release signing configured). It is produced by GitHub
  Actions because the build is done in CI.
- **English-only UI**, single clip at a time, 2 GiB hard limit.

## Roadmap — planned, not in this build

Shown in Settings labelled "Planned · not in this build"; none of it is purchasable or
toggleable today:

- Batch processing queue
- User-saved named custom presets (beyond tuning the five built-ins)
- Optional, off-by-default encrypted cloud backup
- More languages
- Subscriptions & teams

## Tech stack

- **React 19** + **TypeScript 5.9** (strict) + **Vite 8**, hand-written CSS design system
  (Deep Midnight Navy / Graphite / Champagne Gold, frosted glass, reduced-motion support),
  `lucide-react` icons, `zustand` state, `idb-keyval` for IndexedDB.
- **FFmpeg engine:** `@ffmpeg/ffmpeg` 0.12.15 + `@ffmpeg/core` 0.12.10 (FFmpeg 5.1.4,
  single-thread WebAssembly, ESM build served locally).
- **PWA:** web manifest, original "Split Prism" SVG logo, generated PNG icons, service
  worker caching the app shell and runtime-caching the FFmpeg core.
- **Android:** Capacitor 7 (`com.instasharp.app`), branded adaptive/round/legacy launcher
  icons and splash screens, dark system bars, Filesystem + Share plugins.
- **Testing:** Playwright 1.66 driving real Google Chrome headless against the production
  build; `tsc --noEmit`; `sharp` for icon/splash generation.

Architecture details and the exact pipeline: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```
instasharp/
├─ src/
│  ├─ screens/       10 screens (Studio → Privacy)
│  ├─ components/    Logo, Dropzone, VideoCompare, ProgressOverlay, ui primitives…
│  ├─ lib/           engine, analyzer, plan, command, pipeline, history, store, native…
│  ├─ styles/        tokens, base, components, pages
│  ├─ App.tsx, main.tsx
├─ public/           icons, manifest.webmanifest, sw.js, ffmpeg/ (generated, not committed)
├─ scripts/          fetch-ffmpeg-core, generate-icons, generate-android-assets, make-fixture
├─ tests/e2e.mjs     real-Chrome E2E (fixture + artifacts are gitignored)
├─ android/          Capacitor 7 Android project (generated assets are committed)
├─ capacitor.config.ts
├─ docs/             ARCHITECTURE.md, screenshots/
└─ .github/workflows/ ci.yml · android.yml · pages.yml
```

## Development

Requirements: **Node.js 22+**, npm, and **Google Chrome** for the E2E test. The
deterministic 4 s test clip is committed, so E2E runs offline; `ffmpeg` is only needed if
you want to regenerate it (`npm run fixture -- --force`). Building the APK locally
additionally needs JDK 21 + Android SDK platform 35 — or just use GitHub Actions.

```bash
npm install
npm run dev        # copies ffmpeg core → vite on http://localhost:5173
npm run build      # prepare:ffmpeg + tsc --noEmit + vite build → dist/
npm run preview    # serve dist/ on http://localhost:4173
npm run test:e2e   # make fixture + Playwright (real Chrome) against vite preview
```

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run prepare:ffmpeg` | Copy the ESM `ffmpeg-core.js` + `.wasm` into `public/ffmpeg/` (gitignored, ~32 MB). |
| `npm run icons` | Regenerate PWA PNG icons from the SVG logo. |
| `npm run android:icons` | Regenerate Android launcher icons + splash screens from the SVGs. |
| `npm run cap:sync` | Build the web app and sync `dist/` into the Android project. |
| `npm run android:apk` | `cap:sync` + `gradlew assembleDebug` on Windows (needs JDK/SDK). |

## Verified end-to-end

`tests/e2e.mjs` starts `vite preview`, launches real Chrome (headless, via Playwright) and
runs the entire studio with a deterministic 4 s 720×1280@30 H.264/AAC clip:

1. Studio loads (title `Studio · InstaSharp`), screenshot.
2. Import fixture → auto-navigation to Analyze → waits for real probe → asserts measured
   **720×1280** and **30 fps**.
3. Optimize: plan card for *Instagram Reels*, toggles Manual mode (fields visible),
   switches back, then **Starts optimizing** and asserts the real progress dialog appears.
4. Encode finishes; navigation lands on Export; asserts `.mp4` name, measured properties
   and poster video dimensions; triggers a **real browser download** and verifies bytes.
5. Compare: both real videos ready; clicks **Measure SSIM** and asserts a 4-decimal
   measured value.
6. History: row present with real metadata; clicks **Download** on the stored copy and
   verifies bytes match.
7. Presets: 5 editors; tunes one → "Customized" appears and Reset-all enables; Reset
   restores default.
8. Settings: changing display name propagates to the sidebar; engine pill shows FFmpeg
   ready.
9. Privacy: ≥ 6 real policy headings.
10. Mobile (390×844): screenshots of key screens and horizontal-overflow checks on six
    screens.
11. Any `console.error`, `pageerror`, failed request or failed assertion fails the run.

Last local run: passed with no console/page errors in ~87 s (4.9 s probe, 25.4 s encode,
5.0 s SSIM; measured SSIM 0.9964; export 1.5 MB, 17% smaller than the 1.8 MB source).
Report + 20 screenshots in `tests/artifacts/e2e/` (gitignored, uploaded as the
`e2e-report` artifact by `ci.yml`).

## GitHub Actions

| Workflow | Trigger | Result |
| --- | --- | --- |
| `Web CI` (`ci.yml`) | push to `main`, PRs, manual | `npm ci` → fixture → Chrome → build → real-Chrome E2E → `e2e-report` artifact |
| `Android APK` (`android.yml`) | push to `main` touching app/Android files, PRs, manual | Node 22 build → `cap sync` → JDK 21 → Android SDK 35 → `./gradlew assembleDebug` → **`instasharp-debug-apk`** artifact (`InstaSharp-1.0.0-debug.apk`) + [v1.0.0 release](https://github.com/obitoo2005/instasharp/releases/tag/v1.0.0) |
| `Deploy web app to GitHub Pages` (`pages.yml`) | push to `main` touching web files, manual | production `dist/` deployed to GitHub Pages |

To build locally on a machine with Java 21 + Android SDK 35:

```bash
npm ci && npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

## Privacy

See [PRIVACY.md](PRIVACY.md) and the in-app **Privacy** screen. Short version: all
processing is local; app data stays in this browser profile / WebView storage until you
delete it; nothing is uploaded, sold or tracked.

## Disclaimer

InstaSharp is an independent open-source project. It is **not affiliated with, endorsed by
or sponsored by Instagram or Meta**. "Instagram", "Reels" and "Stories" are trademarks of
Meta Platforms, Inc. and are used only to describe intended export canvases.

## License

App source: [MIT](LICENSE). The FFmpeg WebAssembly core bundled at build time
(`@ffmpeg/core`) is GPL-2.0-or-later — see [LICENSE](LICENSE) for details.
