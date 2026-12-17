# InstaSharp Privacy Policy

**Last updated:** December 17, 2026

InstaSharp ("the app", "we") is a local-first video quality studio for Instagram. This
policy explains exactly what happens to your data. The short version: **your videos never
leave your device, and InstaSharp has no servers, accounts, analytics or trackers.**

## 1. What InstaSharp does with your videos

- Every step — analysis, planning, optimization (encoding), comparison and SSIM
  measurement — runs **entirely on your device** using FFmpeg compiled to WebAssembly
  (FFmpeg.wasm). No video, frame, thumbnail, audio sample or metadata is uploaded to us or
  any third party.
- You choose a video from your gallery or file picker (or drag and drop it). The file is
  read locally in your browser/app session and kept in memory only while you work on it.
- Your original file is **read-only**: InstaSharp never modifies, overwrites, moves or
  copies your original into storage.
- The app never talks to Instagram or Meta. You upload the finished export to Instagram
  yourself, under your own account.

## 2. What is stored on your device

| Data | Where | Why | When removed |
| --- | --- | --- | --- |
| Display name, default preset, tunable preset values, accessibility/haptics choices, highest-quality reminder preference | `localStorage` (browser profile or Android WebView storage) | Remember your settings | "Delete everything" in Settings, clearing site data, or uninstalling the app |
| History metadata (filename, dimensions, sizes, codec, quality, preset, timestamps) | `localStorage` | Show export history | Deleting the entry, clearing history/all data, or uninstalling |
| Export copies and thumbnails | IndexedDB on the app's origin (cap ~400 MB, oldest evicted first, max 60 entries) | Re-download a finished export from History | Deleting the entry, clearing history, or uninstalling |
| App shell, fonts, icons, FFmpeg core (~32 MB) | Cache Storage (PWA service worker only) | Open offline and avoid re-downloading the engine | Clearing site data, or uninstalling |

Nothing in this local storage is synced or transmitted anywhere. There is no server-side
copy that could be accessed, sold or leaked in a breach.

## 3. When data leaves your device

InstaSharp itself never transmits your data. Information leaves only when **you** choose:

- **Download / Save** — your browser downloads the finished file, or on Android the app
  writes it to `Documents/InstaSharp/` via the system Filesystem plugin.
- **Share** — the system share sheet hands the file to the app or destination you pick.
  That destination's privacy policy applies.
- **Copy details** — a text summary of the export is placed on your clipboard.
- **Upload to Instagram** — you post the export yourself using Instagram's app. Instagram
  and Meta's privacy policies then govern what happens to it. Instagram re-encodes every
  upload.

Loading the website or installing the APK necessarily fetches static files (HTML, JS,
CSS, icons, fonts, the FFmpeg core) from the hosting provider (e.g. GitHub Pages), which
may receive standard request logs such as IP addresses under its own privacy policy.
The APK bundles its assets, so it fetches nothing at runtime.

## 4. Android app shell

The Android APK packages the same local studio inside a Capacitor WebView. It adds
native Filesystem and Share plugins invoked only when you tap **Save** or **Share**. The
app requests no camera, microphone, contacts or photo-library permission; the
`INTERNET` permission is declared only because the Android WebView shell requires it, and
the app makes no runtime network calls. Android cloud backup and device-to-device data
transfer are disabled for the app (`allowBackup="false"` + data extraction rules).

## 5. Your controls and retention

- **Delete individual exports** in History or clear all history in Settings — removes the
  metadata and stored file copy from this device immediately.
- **Delete everything** in Settings resets settings, history, stored exports and caches.
- **Clear site data** in your browser (or uninstall the Android app) removes preferences,
  history, export copies and cached engine files in one step.
- **Request persistent storage** in Settings asks the browser to avoid evicting local
  exports under storage pressure, subject to browser policy.
- **Your originals** are never copied into app storage; deleting app data never touches
  them.

## 6. Honest limitations

- Instagram re-encodes every upload at its own settings. Presets shape the best practical
  file to hand over; they are not official Instagram specifications and cannot guarantee
  Instagram's output quality.
- HDR-to-SDR tone mapping (`zscale` + `tonemap`) runs only if the local FFmpeg core build
  exposes those filters; the app reports clearly when it cannot tone-map.
- Single-threaded WebAssembly encoding is slower than native encoders and bounded by
  device memory. Files over 2 GiB are rejected.
- InstaSharp does not upscale, invent quality scores or fabricate measurements. Estimated
  sizes are labelled as estimates; only SSIM and probe values are measured.

## 7. Not affiliated with Instagram or Meta

InstaSharp is an independent open-source project. "Instagram", "Reels" and "Stories" are
trademarks of Meta Platforms, Inc. InstaSharp is not affiliated with, endorsed by or
sponsored by Instagram or Meta. Preset names describe intended canvases only.

## 8. Open source & contact

Source code is available under the MIT license at
https://github.com/obitoo2005/instasharp. For privacy questions or issues, open an issue
in that repository (without attaching private videos — never share personal media in a
public issue). The in-app Privacy screen mirrors this policy.
