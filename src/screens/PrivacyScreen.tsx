import {
  CircleAlert,
  Cpu,
  Database,
  ExternalLink,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { Chip } from '../components/ui';
import { APP_NAME, APP_TAGLINE, APP_VERSION, PRIVACY_LAST_UPDATED } from '../lib/constants';
import { routeHref } from '../lib/router';

export function PrivacyScreen() {
  return (
    <div className="page">
      <PageHead
        eyebrow="Privacy"
        title={
          <>
            Your footage stays <em>yours.</em>
          </>
        }
        lede="InstaSharp is a local-first video quality studio. Your videos, measurements, exports and preferences stay on this device unless you deliberately download, share or upload them yourself."
      />

      <article className="glass card legal" aria-labelledby="privacy-body-title">
        <p className="lede" id="privacy-body-title">
          The short version: there is no InstaSharp server, no account, no analytics, no ads, no trackers and no
          uploads. Every analysis and encode runs in your browser or app on your own hardware.
        </p>

        <div className="legal-meta">
          <Chip tone="gold" icon={<ShieldCheck size={13} aria-hidden="true" />}>
            Local-first by design
          </Chip>
          <Chip tone="success" icon={<Lock size={13} aria-hidden="true" />}>
            No account · No cloud
          </Chip>
          <Chip tone="muted">Last updated {PRIVACY_LAST_UPDATED}</Chip>
          <Chip tone="muted">Version {APP_VERSION}</Chip>
        </div>

        <div className="prose">
          <h2>1. What InstaSharp does with your videos</h2>
          <p>
            When you import a clip, the file is read directly into the page or app on your device. Analysis,
            optimization and comparison are performed by FFmpeg compiled to WebAssembly, running locally in a Web
            Worker. Your source file is never modified, never overwritten and never copied into an upload queue.
          </p>
          <ul>
            <li>
              <strong>No uploads.</strong> InstaSharp does not send videos, frames, thumbnails, audio, filenames or
              analysis results to any server — including ours, because there is none.
            </li>
            <li>
              <strong>No accounts.</strong> There is nothing to sign up for and no identity to link your work to.
            </li>
            <li>
              <strong>No analytics, ads or trackers.</strong> The app bundles no telemetry SDKs, advertising pixels,
              fingerprinting scripts or third-party network calls at runtime.
            </li>
            <li>
              <strong>No Instagram connection.</strong> InstaSharp never talks to Instagram or Meta. You upload your
              finished export to Instagram yourself, under your own account.
            </li>
          </ul>

          <h2>2. What is stored on your device</h2>
          <p>
            To make the studio work offline and remember your choices, InstaSharp keeps the following data locally in
            your browser profile (or the Android app&apos;s private WebView storage):
          </p>
          <ul>
            <li>
              <strong>Preferences &amp; history metadata</strong> in <code>localStorage</code>: display name, default
              preset, tunable preset values, accessibility and haptics choices, and compact records of past exports
              (filename, dimensions, sizes, codec, quality, timestamps).
            </li>
            <li>
              <strong>Export copies &amp; thumbnails</strong> in IndexedDB for this site or app origin: finished
              exports you created (up to about 400 MB, oldest evicted first, capped at 60 history entries) so you can
              re-download them from History. Your original source file is never stored here.
            </li>
            <li>
              <strong>Offline cache</strong> in Cache Storage (PWA installs): the app shell, icons, fonts and the FFmpeg
              WebAssembly core (~32 MB) so the engine can load without re-downloading.
            </li>
            <li>
              <strong>In-memory session data</strong>: the video you are currently working on, its object URL and
              generated previews live only in the active page until you close, reload or start a new project.
            </li>
          </ul>
          <p>
            None of this local data is synced or transmitted anywhere. There is no server-side copy to access, sell or
            lose in a breach.
          </p>

          <h2>3. When data leaves your device</h2>
          <p>InstaSharp itself never transmits your data. Information leaves the device only when you choose to:</p>
          <ul>
            <li>
              <strong>Download the export</strong> — your browser (or the Android app via <code>Documents/InstaSharp</code>)
              saves the finished file locally.
            </li>
            <li>
              <strong>Share the export</strong> — on Android or browsers with Web Share, the system share sheet hands
              the file to the app or destination you pick. That destination&apos;s own privacy policy applies.
            </li>
            <li>
              <strong>Copy details</strong> — a text summary of the export is written to your clipboard so you can
              paste it elsewhere.
            </li>
            <li>
              <strong>Upload to Instagram</strong> — you deliberately post the export using Instagram&apos;s app. Once
              you do, Instagram&apos;s and Meta&apos;s privacy policies govern what happens to it. Instagram re-encodes
              every upload.
            </li>
          </ul>
          <p>
            Loading the website or installing the app necessarily fetches its static files (HTML, JavaScript, CSS,
            icons, fonts and the FFmpeg core) from the hosting provider serving this site, which may receive standard
            request data such as your IP address in ordinary server logs. The same applies to opening the project&apos;s
            GitHub repository. Those hosts have their own privacy policies.
          </p>

          <h2>4. Android app shell</h2>
          <p>
            The Android build packages the same local studio in a Capacitor WebView. It adds native Filesystem and
            Share plugins used only when you tap <strong>Save</strong> or <strong>Share</strong>. The app does not
            request camera, microphone or contacts access, and it does not upload media. Its network permission exists
            only for the WebView itself where applicable; all video processing remains on-device.
          </p>

          <h2>5. Your controls and retention</h2>
          <ul>
            <li>
              <strong>Delete individual exports</strong> in History or clear all history in Settings — this removes
              both the metadata and the stored file copies from this device permanently.
            </li>
            <li>
              <strong>Clear all site data</strong> from your browser&apos;s settings (or uninstall the Android app) to
              remove preferences, history, export copies and cached engine files in one step. Because InstaSharp keeps
              no server-side data, nothing remains elsewhere.
            </li>
            <li>
              <strong>Request persistent storage</strong> in Settings so the browser resists evicting your local
              exports under storage pressure, subject to browser policy.
            </li>
            <li>
              <strong>Your originals</strong> are read-only inputs. Deleting app data never touches the original files
              in your gallery or file system.
            </li>
          </ul>

          <h2>6. Honest limitations</h2>
          <ul>
            <li>
              <strong>Instagram still re-encodes.</strong> Presets here shape the best practical file you hand to
              Instagram; they are not official Instagram specifications and cannot guarantee Instagram&apos;s output.
            </li>
            <li>
              <strong>HDR handling depends on the engine build.</strong> When HDR sources are detected, tone mapping to
              SDR BT.709 runs only if the local FFmpeg core exposes <code>zscale</code> and <code>tonemap</code>;
              otherwise InstaSharp says so plainly rather than pretending.
            </li>
            <li>
              <strong>Single-thread WebAssembly</strong> encoding is slower than native desktop or mobile encoders and
              runs inside your device&apos;s memory limits. Files above the hard limit (2 GiB) are rejected with an
              explanation.
            </li>
            <li>
              <strong>No magic upscaling or invented scores.</strong> The studio never upscales beyond the measured
              source and labels measured values separately from heuristic estimates.
            </li>
          </ul>

          <h2>7. Not affiliated with Instagram or Meta</h2>
          <p>
            {APP_NAME} is an independent open-source project. &ldquo;Instagram&rdquo; and &ldquo;Reels&rdquo; are
            referenced only to describe practical export targets. This project is not affiliated with, endorsed by or
            sponsored by Instagram or Meta Platforms, Inc.
          </p>

          <h2>8. Open source &amp; contact</h2>
          <p>
            InstaSharp is released under the MIT License. You can inspect every line of the privacy-relevant code,
            file issues or contribute on{' '}
            <a
              className="text-link"
              href="https://github.com/obitoo2005/instasharp"
              target="_blank"
              rel="noreferrer noopener"
            >
              github.com/obitoo2005/instasharp
            </a>
            .
          </p>
        </div>

        <div className="info-strip" style={{ marginTop: 22 }}>
          <CircleAlert size={14} aria-hidden="true" />
          <div>
            {APP_NAME} {APP_VERSION} · {APP_TAGLINE} · This policy describes the build in this repository. If you
            self-host or modify it, you are responsible for your own deployment.
          </div>
        </div>
      </article>

      <div className="analysis-grid" style={{ marginTop: 18 }}>
        <section className="glass card" style={{ padding: 20 }} aria-labelledby="privacy-device-title">
          <div className="row gap-10" style={{ marginBottom: 10 }}>
            <span className="avatar avatar--gold" aria-hidden="true">
              <Database size={15} />
            </span>
            <div>
              <div className="card-title" id="privacy-device-title">
                Where your data lives
              </div>
              <div className="card-sub">All local, all yours to delete</div>
            </div>
          </div>
          <div className="row wrap gap-8">
            <Chip tone="gold" icon={<Database size={12} aria-hidden="true" />}>
              IndexedDB exports
            </Chip>
            <Chip icon={<Cpu size={12} aria-hidden="true" />}>localStorage settings</Chip>
            <Chip icon={<Smartphone size={12} aria-hidden="true" />}>Cached engine files</Chip>
            <Chip tone="success" icon={<Lock size={12} aria-hidden="true" />}>
              No uploads
            </Chip>
          </div>
          <p className="small dim" style={{ marginTop: 12, lineHeight: 1.65 }}>
            Want to wipe it? Open Settings to clear history and manage storage, or clear this site&apos;s data from
            your browser.
          </p>
          <div className="row wrap gap-8" style={{ marginTop: 12 }}>
            <a className="btn btn--secondary btn--sm" href={routeHref('settings')}>
              Open storage settings
            </a>
            <a
              className="btn btn--ghost btn--sm"
              href="https://github.com/obitoo2005/instasharp"
              target="_blank"
              rel="noreferrer noopener"
            >
              <ExternalLink size={14} aria-hidden="true" /> View source · MIT
            </a>
          </div>
        </section>

        <aside className="stack gap-16">
          <section className="glass card" style={{ padding: 20 }} aria-labelledby="privacy-promise-title">
            <div className="row gap-10" style={{ marginBottom: 8 }}>
              <ShieldCheck size={17} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
              <h2 className="card-title" id="privacy-promise-title">
                Our local-first promise
              </h2>
            </div>
            <ul className="prose" style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
              <li>No account, email or sign-in.</li>
              <li>No server-side processing of your media.</li>
              <li>No analytics, trackers or advertising.</li>
              <li>No selling or sharing of data — we never receive it.</li>
              <li>Export copies stay until you delete them.</li>
            </ul>
          </section>

          <div className="info-strip">
            <Lock size={14} aria-hidden="true" />
            <div>
              This page is static documentation inside the app. It loads no third-party scripts or trackers.
            </div>
          </div>
        </aside>
      </div>

      <p className="page-footnote">
        {APP_NAME} · {APP_TAGLINE} · Last updated {PRIVACY_LAST_UPDATED} · Not affiliated with Instagram or Meta
      </p>
    </div>
  );
}
