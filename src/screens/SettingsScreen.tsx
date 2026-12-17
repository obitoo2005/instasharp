import { useState, type ChangeEvent } from 'react';
import {
  Cloud,
  Cpu,
  ExternalLink,
  HardDrive,
  History,
  Languages,
  LayoutGrid,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { LogoMark } from '../components/Logo';
import { PageHead } from '../components/PageHead';
import { StorageCard } from '../components/StorageCard';
import { Badge, Field, Note, Switch } from '../components/ui';
import {
  APP_NAME,
  APP_TAGLINE,
  APP_VERSION,
  PRESETS,
  PRESET_BY_ID,
} from '../lib/constants';
import { engine } from '../lib/engine';
import { feedback } from '../lib/feedback';
import { formatBytes, formatCount } from '../lib/format';
import { requestPersistentStorage } from '../lib/history';
import { useStorageInfo } from '../lib/hooks';
import { routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';
import type { PresetId } from '../lib/types';

const ROADMAP_ITEMS: Array<{ icon: typeof LayoutGrid; title: string; detail: string }> = [
  {
    icon: LayoutGrid,
    title: 'Batch processing',
    detail: 'Queue several clips for local encoding. Not available in this build.',
  },
  {
    icon: Save,
    title: 'Saved custom presets',
    detail: 'Your own named presets beyond the five tunable built-ins. Not in this build.',
  },
  {
    icon: Cloud,
    title: 'Optional encrypted cloud backup',
    detail: 'Off by default and not implemented — this version makes no cloud or sync calls at all.',
  },
  {
    icon: Languages,
    title: 'More languages',
    detail: 'The interface is English-only today.',
  },
  {
    icon: Users,
    title: 'Subscriptions & teams',
    detail: 'No accounts, payments, seats or paid tiers exist. This build is local and free.',
  },
];

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'IS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function activeJob(job: ReturnType<typeof useAppStore.getState>['job']): boolean {
  return Boolean(job && ['preparing', 'encoding', 'finalizing', 'analyzing'].includes(job.phase));
}

export function SettingsScreen() {
  const settings = useAppStore((state) => state.settings);
  const engineState = useAppStore((state) => state.engine);
  const history = useAppStore((state) => state.history);
  const job = useAppStore((state) => state.job);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const applyPreset = useAppStore((state) => state.applyPreset);
  const clearHistory = useAppStore((state) => state.clearHistory);
  const showToast = useAppStore((state) => state.showToast);

  const [storageTick, setStorageTick] = useState(0);
  const storageKey = `${history.length}-${storageTick}`;
  const { info } = useStorageInfo(storageKey);
  const [reloading, setReloading] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const busyJob = activeJob(job);
  const capabilities = engineState.capabilities;
  const displayName = settings.displayName.trim() || 'Your studio';
  const jobActive = busyJob;

  const handleDefaultPreset = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value as PresetId;
    if (next === settings.defaultPreset) return;
    updateSettings({ defaultPreset: next });
    applyPreset(next);
    showToast('info', `Default preset set to ${PRESET_BY_ID[next].name}. Smart Optimize starts from it on new projects.`);
    feedback('tap');
  };

  const handleReloadEngine = async () => {
    if (reloading || jobActive) return;
    setReloading(true);
    feedback('tap');
    try {
      engine.dispose();
      await engine.ensureLoaded();
      const version = engine.getState().capabilities?.version;
      showToast('success', `FFmpeg${version ? ` ${version}` : ''} restarted on this device.`);
      feedback('success');
    } catch (error) {
      showToast(
        'error',
        error instanceof Error
          ? error.message
          : 'The engine could not start. Check that the ffmpeg core files are served, then try again.',
      );
      feedback('error');
    } finally {
      setReloading(false);
    }
  };

  const handleRequestPersistent = async () => {
    if (requesting) return;
    setRequesting(true);
    feedback('tap');
    try {
      const granted = await requestPersistentStorage();
      setStorageTick((value) => value + 1);
      if (granted) {
        showToast('success', 'Persistent storage granted — the browser keeps exports until you remove them.');
        feedback('success');
      } else {
        showToast(
          'info',
          'The browser declined persistent storage. Exports remain best-effort until you delete them or clear site data.',
        );
        feedback('warn');
      }
    } catch {
      showToast('error', 'Persistent storage could not be requested in this browser.');
      feedback('error');
    } finally {
      setRequesting(false);
    }
  };

  const handleClearHistory = async () => {
    if (clearing) return;
    setClearing(true);
    feedback('tap');
    try {
      await clearHistory();
      setConfirmClear(false);
      setStorageTick((value) => value + 1);
      showToast('success', 'History cleared and all stored export copies deleted from this device.');
      feedback('success');
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'History could not be cleared.');
      feedback('error');
    } finally {
      setClearing(false);
    }
  };

  const engineBadgeTone: 'local' | 'estimate' | 'default' =
    engineState.status === 'ready' ? 'local' : engineState.status === 'loading' ? 'estimate' : 'default';
  const engineBadgeLabel =
    engineState.status === 'ready'
      ? 'Ready'
      : engineState.status === 'loading'
        ? `${Math.round(engineState.progress * 100)}%`
        : engineState.status === 'error'
          ? 'Unavailable'
          : 'Idle';

  const statusLine =
    engineState.status === 'ready'
      ? `FFmpeg ${capabilities?.version ?? ''} is loaded and ready.`.replace('  ', ' ')
      : engineState.status === 'loading'
        ? `${engineState.message} ${Math.round(engineState.progress * 100)}%`
        : engineState.status === 'error'
          ? 'The FFmpeg core failed to start.'
          : 'Idle — the engine starts the first time you analyze or encode.';

  const capValue = (available: boolean | undefined): { text: string; color: string } => {
    if (available === undefined) return { text: 'Probed on load', color: 'var(--text-tertiary)' };
    return available
      ? { text: 'Available', color: 'var(--success-400)' }
      : { text: 'Not in this build', color: 'var(--warning-400)' };
  };

  const capRows: Array<{ label: string; available: boolean | undefined }> = [
    { label: 'H.264 video (libx264)', available: capabilities?.h264 },
    { label: 'H.265 / HEVC video (libx265)', available: capabilities?.hevc },
    { label: 'VP9 video (libvpx-vp9)', available: capabilities?.vp9 },
    { label: 'AAC audio', available: capabilities?.aac },
    { label: 'Opus audio', available: capabilities?.opus },
    { label: 'HDR tone mapping (zscale + tonemap)', available: capabilities?.tonemap },
    { label: 'SSIM comparison filter', available: capabilities ? capabilities.filters.includes('ssim') : undefined },
  ];

  return (
    <div className="page">
      <PageHead
        eyebrow="Settings"
        title={
          <>
            Studio <em>preferences.</em>
          </>
        }
        lede="Everything here is saved in this browser on this device. There is no account, no sync and no server — your choices shape the local studio only."
      >
        <a className="btn btn--secondary btn--sm" href={routeHref('privacy')}>
          <ShieldCheck size={14} aria-hidden="true" /> Privacy policy
        </a>
      </PageHead>

      <div className="settings-layout">
        <div className="settings-main">
          <section className="glass card profile-card" aria-labelledby="profile-title">
            <span className="avatar avatar--gold" aria-hidden="true">
              {initials(settings.displayName)}
            </span>
            <div className="grow">
              <div className="profile-card__name" id="profile-title">
                {displayName}
              </div>
              <div className="profile-card__sub">Local profile · never uploaded · used for initials only</div>
              <div style={{ marginTop: 14, maxWidth: 340 }}>
                <Field
                  label="Studio display name"
                  htmlFor="settings-display-name"
                  hint="Purely local — there is no account behind it. Leave blank to show “Your studio”."
                >
                  <input
                    id="settings-display-name"
                    className="input"
                    type="text"
                    value={settings.displayName}
                    maxLength={32}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Your studio"
                    onChange={(event) => updateSettings({ displayName: event.target.value })}
                  />
                </Field>
              </div>
            </div>
          </section>

          <div>
            <div className="group-title">
              <span>Workflow defaults</span>
              <span>Stored locally</span>
            </div>
            <section className="glass card settings-group" aria-label="Workflow defaults">
              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Default preset</div>
                  <div className="setting-row__desc">
                    Smart Optimize starts from this preset for new projects. Choosing one here also selects it for the
                    current plan. Tune each preset’s quality, framing and resolution in Presets.
                  </div>
                </div>
                <div className="setting-row__control" style={{ width: 'min(100%, 210px)' }}>
                  <select
                    className="select"
                    aria-label="Default preset"
                    value={settings.defaultPreset}
                    onChange={handleDefaultPreset}
                  >
                    {PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name} ({preset.ratio})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Analyze automatically after import</div>
                  <div className="setting-row__desc">
                    Runs the local FFmpeg measurement as soon as a clip is imported. The first run also loads the 32 MB
                    engine core. Turn off to import first and measure on demand.
                  </div>
                </div>
                <div className="setting-row__control">
                  <Switch
                    checked={settings.autoAnalyze}
                    onChange={(next) => {
                      updateSettings({ autoAnalyze: next });
                      feedback('tap');
                      showToast(
                        'info',
                        next
                          ? 'New imports are measured automatically.'
                          : 'Auto-analysis is off — run the measurement manually on Import or Optimize.',
                      );
                    }}
                    label="Analyze automatically after import"
                  />
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Show “Upload at highest quality” reminder</div>
                  <div className="setting-row__desc">
                    Adds Instagram’s own media-quality reminder to the Export studio. InstaSharp cannot change
                    Instagram’s settings for you — this is a prompt to check the toggle inside the Instagram app.
                  </div>
                </div>
                <div className="setting-row__control">
                  <Switch
                    checked={settings.highestQualityReminder}
                    onChange={(next) => {
                      updateSettings({ highestQualityReminder: next });
                      feedback('tap');
                    }}
                    label="Show Upload at highest quality reminder on the Export screen"
                  />
                </div>
              </div>
            </section>
          </div>

          <div>
            <div className="group-title">
              <span>Experience</span>
              <span>Accessibility &amp; feedback</span>
            </div>
            <section className="glass card settings-group" aria-label="Experience">
              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Reduce motion</div>
                  <div className="setting-row__desc">
                    Shortens transitions and turns off decorative motion like floating cards and pulsing dots. Encoding
                    is not affected. Your system-wide reduced-motion preference is also respected where supported.
                  </div>
                </div>
                <div className="setting-row__control">
                  <Switch
                    checked={settings.reducedMotion}
                    onChange={(next) => {
                      updateSettings({ reducedMotion: next });
                      feedback('tap');
                    }}
                    label="Reduce motion"
                  />
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Haptic feedback</div>
                  <div className="setting-row__desc">
                    Subtle vibration on key actions where the device supports it — Android haptics in the app, the
                    Vibration API in some browsers. Does nothing on hardware without a vibration motor.
                  </div>
                </div>
                <div className="setting-row__control">
                  <Switch
                    checked={settings.haptics}
                    onChange={(next) => {
                      updateSettings({ haptics: next });
                      if (next) feedback('tap');
                    }}
                    label="Haptic feedback"
                  />
                </div>
              </div>
            </section>
          </div>

          <div>
            <div className="group-title">
              <span>Storage &amp; data</span>
              <span>This device only</span>
            </div>
            <section className="glass card settings-group" aria-label="Storage and data">
              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Export history</div>
                  <div className="setting-row__desc">
                    {history.length === 0
                      ? 'No exports saved yet. Finished encodes add a record here and a local copy of the output file when storage allows.'
                      : `${formatCount(history.length)} ${history.length === 1 ? 'record' : 'records'} · ${history.filter((entry) => entry.stored).length} stored file copies. Deleting history removes those copies from this device permanently; your original sources are never part of it.`}
                  </div>
                </div>
                <div className="setting-row__control" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {confirmClear ? (
                    <>
                      <span className="tiny" style={{ color: 'var(--warning-400)', width: '100%', textAlign: 'right' }}>
                        Delete all {history.length} {history.length === 1 ? 'entry' : 'entries'}?
                      </span>
                      <button
                        type="button"
                        className="btn btn--danger btn--sm"
                        onClick={() => void handleClearHistory()}
                        disabled={clearing}
                      >
                        <Trash2 size={13} aria-hidden="true" /> {clearing ? 'Clearing…' : 'Yes, clear all'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setConfirmClear(false)}
                        disabled={clearing}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn--ghost btn--danger btn--sm"
                        onClick={() => {
                          setConfirmClear(true);
                          feedback('tap');
                        }}
                        disabled={history.length === 0}
                      >
                        <Trash2 size={13} aria-hidden="true" /> Clear history
                      </button>
                      <a className="btn btn--ghost btn--sm" href={routeHref('history')}>
                        <History size={13} aria-hidden="true" /> Open history
                      </a>
                    </>
                  )}
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Storage use &amp; persistent storage</div>
                  <div className="setting-row__desc">
                    {info
                      ? info.supported && info.quota > 0
                        ? `${formatBytes(info.usage)} used of about ${formatBytes(info.quota)} available by the browser’s estimate (app shell, cached engine, settings and export copies). `
                        : 'Storage estimates are unavailable in this browser. '
                      : 'Estimating storage use… '}
                    {info?.persisted
                      ? 'Persistent storage is granted — the browser will keep InstaSharp data unless you remove it.'
                      : 'Without persistent storage, the browser may evict export copies if space runs low.'}
                  </div>
                </div>
                <div className="setting-row__control">
                  {info?.persisted ? (
                    <span className="badge badge--local">
                      <Lock size={12} aria-hidden="true" /> Persistent · granted
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => void handleRequestPersistent()}
                      disabled={requesting}
                    >
                      <HardDrive size={14} aria-hidden="true" /> {requesting ? 'Requesting…' : 'Request persistent storage'}
                    </button>
                  )}
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-row__copy">
                  <div className="setting-row__title">Delete everything</div>
                  <div className="setting-row__desc">
                    Clearing this browser’s site data (or uninstalling the Android app) removes settings, preset
                    tuning, history and the cached engine. Source videos are never stored by InstaSharp, so they are
                    not affected. There is no server-side copy to delete.
                  </div>
                </div>
                <div className="setting-row__control">
                  <a className="btn btn--ghost btn--sm" href={routeHref('privacy')}>
                    Read the details
                  </a>
                </div>
              </div>
            </section>
          </div>

          <section className="glass card" style={{ padding: 20 }} aria-labelledby="about-title">
            <div className="row gap-14 wrap" style={{ alignItems: 'flex-start' }}>
              <LogoMark size={44} />
              <div className="grow" style={{ minWidth: 'min(100%, 260px)' }}>
                <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
                  <h2 className="card-title" id="about-title" style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 400 }}>
                    {APP_NAME} {APP_VERSION}
                  </h2>
                  <Badge tone="estimate">MIT licensed</Badge>
                </div>
                <div className="card-sub" style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 13, marginTop: 3 }}>
                  {APP_TAGLINE}
                </div>
                <p className="small dim" style={{ marginTop: 10, lineHeight: 1.65, maxWidth: '70ch' }}>
                  A local-first video quality studio. InstaSharp measures your clip with FFmpeg, builds a transparent
                  encode plan, renders the export inside this browser or app, and lets you compare the real before and
                  after. No accounts, no analytics, no trackers, no ads and no uploads. Not affiliated with Instagram or
                  Meta.
                </p>
                <div className="row wrap gap-8" style={{ marginTop: 12 }}>
                  <span className="chip chip--gold">100% on-device</span>
                  <span className="chip">No account needed</span>
                  <span className="chip chip--muted">Open source · MIT</span>
                </div>
                <div className="row wrap gap-8" style={{ marginTop: 14 }}>
                  <a
                    className="btn btn--secondary btn--sm"
                    href="https://github.com/obitoo2005/instasharp"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    <ExternalLink size={13} aria-hidden="true" /> Source on GitHub
                  </a>
                  <a className="btn btn--ghost btn--sm" href={routeHref('presets')}>
                    Tune presets
                  </a>
                  <a className="btn btn--ghost btn--sm" href={routeHref('privacy')}>
                    Privacy policy
                  </a>
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside className="settings-side" aria-label="Engine and roadmap">
          <section className="glass card" style={{ padding: 20 }} aria-labelledby="engine-settings-title">
            <div className="analysis-panel__head" style={{ marginBottom: 10 }}>
              <h2 id="engine-settings-title">FFmpeg engine</h2>
              <Badge tone={engineBadgeTone}>{engineBadgeLabel}</Badge>
            </div>
            <p className="small dim" style={{ lineHeight: 1.6 }} role="status" aria-live="polite">
              {statusLine}
            </p>

            {engineState.status === 'error' ? (
              <Note tone="danger" icon={<TriangleAlert size={15} aria-hidden="true" />} style={{ marginTop: 12 }}>
                <strong>The engine could not start.</strong>{' '}
                {engineState.error ?? 'Try restarting it below. If it keeps failing, reload the page.'}
              </Note>
            ) : null}

            <dl className="kv" style={{ marginTop: 14 }}>
              <dt>Core version</dt>
              <dd>{capabilities?.version ?? 'Probed on load'}</dd>
              <dt>Wasm build</dt>
              <dd>Single-thread core</dd>
              {capRows.map((row) => {
                const value = capValue(row.available);
                return (
                  <FragmentRow key={row.label} label={row.label} value={value.text} color={value.color} />
                );
              })}
            </dl>

            <div className="source-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm btn--block"
                onClick={() => void handleReloadEngine()}
                disabled={reloading || jobActive}
              >
                <RefreshCw size={14} className={reloading ? 'spin' : undefined} aria-hidden="true" />
                {reloading
                  ? 'Restarting engine…'
                  : engineState.status === 'error'
                    ? 'Try restarting the engine'
                    : 'Reload engine'}
              </button>
            </div>
            <div className="info-strip" style={{ marginTop: 12 }}>
              <Cpu size={14} aria-hidden="true" />
              <div>
                FFmpeg runs in a Web Worker on this device. The first load fetches about 32 MB of WebAssembly; the
                browser caches it afterwards. Reloading releases the worker and clears encoder memory.
              </div>
            </div>
            {jobActive ? (
              <p className="analysis-panel__note">
                An encode is in progress — finish or cancel it before restarting the engine.
              </p>
            ) : null}
          </section>

          <section className="glass card" style={{ padding: 20 }} aria-labelledby="roadmap-title">
            <div className="analysis-panel__head" style={{ marginBottom: 8 }}>
              <h2 id="roadmap-title">Roadmap</h2>
              <Badge tone="estimate">Planned · not in this build</Badge>
            </div>
            <div className="readiness">
              {ROADMAP_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div className="readiness__item" key={item.title}>
                    <Icon size={15} aria-hidden="true" />
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="analysis-panel__note">
              Listed for transparency only. Nothing in this roadmap can be bought, enabled or unlocked in version{' '}
              {APP_VERSION} — there are no payments, accounts or cloud services in this build.
            </p>
          </section>

          <StorageCard refreshKey={storageKey} />
        </aside>
      </div>

      <p className="page-footnote">
        {APP_NAME} {APP_VERSION} · {APP_TAGLINE} · Settings stay on this device · No accounts or analytics
      </p>
    </div>
  );
}

function FragmentRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd style={{ color }}>{value}</dd>
    </>
  );
}
