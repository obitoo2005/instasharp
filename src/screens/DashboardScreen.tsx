import { useState, type ReactNode } from 'react';
import {
  ChevronRight,
  Film,
  Gauge,
  Info,
  LayoutGrid,
  Lock,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
  WandSparkles,
  WifiOff,
  Zap,
} from 'lucide-react';
import { HistoryRow } from '../components/HistoryRow';
import { assetUrl } from '../components/Logo';
import { StorageCard } from '../components/StorageCard';
import { ChevronLink } from '../components/ui';
import { DEFAULT_PRESET_OVERRIDES, PRESETS, QUALITY_LABELS } from '../lib/constants';
import { formatBytes, formatFps, timeAgo } from '../lib/format';
import { loadHistoryBlob } from '../lib/history';
import { downloadBlob } from '../lib/download';
import { feedback } from '../lib/feedback';
import { navigate, routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';
import type { HistoryEntry, PresetId, RouteName } from '../lib/types';

function ActivityItem({
  icon,
  children,
  time,
}: {
  icon: ReactNode;
  children: ReactNode;
  time?: string;
}) {
  return (
    <div className="activity-item">
      {icon}
      <span>{children}</span>
      {time ? <time>{time}</time> : null}
    </div>
  );
}

export function DashboardScreen() {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const analysisState = useAppStore((state) => state.analysisState);
  const output = useAppStore((state) => state.output);
  const history = useAppStore((state) => state.history);
  const engine = useAppStore((state) => state.engine);
  const settings = useAppStore((state) => state.settings);
  const showToast = useAppStore((state) => state.showToast);
  const newProject = useAppStore((state) => state.newProject);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const startWithPreset = (presetId: PresetId) => {
    const state = useAppStore.getState();
    state.setPlanMode('auto');
    state.applyPreset(presetId);
    navigate('upload');
  };

  const handleDownload = async (entry: HistoryEntry) => {
    if (downloadingId) return;
    setDownloadingId(entry.id);
    try {
      const blob = await loadHistoryBlob(entry.id);
      if (!blob) {
        showToast(
          'error',
          'That export’s file copy is no longer stored on this device. Only its details remain in History.',
        );
        feedback('warn');
        return;
      }
      downloadBlob(blob, entry.fileName);
      showToast('success', `Downloading ${entry.fileName}`);
      feedback('tap');
    } finally {
      setDownloadingId(null);
    }
  };

  const resumeRoute: RouteName = output
    ? 'export'
    : analysis
      ? 'optimize'
      : analysisState === 'loading'
        ? 'upload'
        : 'analyze';
  const resumeLabel = output
    ? 'Open export'
    : analysis
      ? 'Continue to optimize'
      : analysisState === 'loading'
        ? 'View import progress'
        : 'Analyze your video';

  const engineNote =
    engine.status === 'ready'
      ? `FFmpeg ${engine.capabilities?.version ?? ''} ready on this device`.replace('  ', ' ')
      : engine.status === 'loading'
        ? 'FFmpeg engine starting…'
        : engine.status === 'error'
          ? 'Engine failed to start — see Settings'
          : 'Engine idle — starts on first use';

  return (
    <div className="page">
      <section className="hero glass" aria-labelledby="hero-title">
        <div className="hero__copy">
          <div className="eyebrow">Local-first video studio</div>
          <h1 className="hero__title" id="hero-title">
            Every frame.
            <br />
            <em>Every detail.</em>
          </h1>
          <p className="hero__lede">
            InstaSharp measures your clip with FFmpeg, shapes it for Instagram Reels, Stories or Feed, and proves
            the result with a before-and-after comparison — all on this device. Your original is never modified and
            nothing is uploaded.
          </p>
          <div className="hero__actions">
            {source ? (
              <a className="btn btn--primary btn--lg" href={routeHref(resumeRoute)}>
                <WandSparkles size={16} aria-hidden="true" /> {resumeLabel}
              </a>
            ) : (
              <a className="btn btn--primary btn--lg" href="#/upload">
                <Upload size={16} aria-hidden="true" /> Import a video
              </a>
            )}
            <a className="btn btn--secondary btn--lg" href="#/presets">
              <LayoutGrid size={15} aria-hidden="true" /> Explore presets
            </a>
          </div>
          <div className="hero__trust">
            <span>
              <ShieldCheck size={13} aria-hidden="true" /> 100% on-device
            </span>
            <span>
              <WifiOff size={13} aria-hidden="true" /> Works offline
            </span>
            <span>
              <Lock size={13} aria-hidden="true" /> Originals untouched
            </span>
          </div>
        </div>

        <div className="hero__visual" aria-hidden="true">
          <div className="hero__halo" />
          <div className="hero-phone">
            <div className="hero-phone__screen">
              <img
                src={assetUrl('icon.svg')}
                alt=""
                draggable={false}
                style={{
                  position: 'absolute',
                  width: '54%',
                  height: '54%',
                  left: '23%',
                  top: '20%',
                  objectFit: 'contain',
                  filter: 'drop-shadow(0 22px 30px rgba(0, 0, 0, 0.55))',
                }}
              />
              <div className="hero-phone__overlay">
                <div className="hero-phone__top">
                  <span>Reels · 9:16</span>
                  <span>H.264</span>
                </div>
                <div className="hero-phone__frame" />
                <div className="hero-phone__brand" style={{ alignSelf: 'center', textAlign: 'center' }}>
                  <strong>Every frame.</strong>
                  <span>Every detail.</span>
                </div>
                <div className="hero-phone__bottom">
                  <span>1080 × 1920</span>
                  <span>CRF 21</span>
                </div>
              </div>
            </div>
          </div>
          <div className="hero-spec hero-spec--one">
            <Gauge size={12} aria-hidden="true" />
            <span>
              <strong>1080×1920</strong> · 30 fps
            </span>
          </div>
          <div className="hero-spec hero-spec--two">
            <Zap size={12} aria-hidden="true" />
            <span>
              CRF 21 · <strong>H.264</strong>
            </span>
          </div>
          <div className="hero-spec hero-spec--three">
            <ShieldCheck size={12} aria-hidden="true" />
            <span>
              <strong>Local</strong> encode
            </span>
          </div>
        </div>
      </section>

      <div className="dash-grid" style={{ marginTop: 16 }}>
        <div className="stack gap-16">
          {source ? (
            <div className="glass card" style={{ padding: 16 }}>
              <div className="row gap-12 wrap">
                <div className="history-thumb" style={{ width: 52, height: 52 }} aria-hidden="true">
                  {source.thumbnail ? (
                    <img src={source.thumbnail} alt="" />
                  ) : (
                    <span className="history-thumb__play">
                      <Film size={18} />
                    </span>
                  )}
                </div>
                <div className="grow">
                  <div className="eyebrow" style={{ marginBottom: 4 }}>
                    Current project
                  </div>
                  <div className="truncate" style={{ fontWeight: 550, color: 'var(--silver-050)' }}>
                    {source.name}
                  </div>
                  <div className="tiny dim">
                    {formatBytes(source.size)}
                    {analysis ? ` · ${analysis.displayWidth}×${analysis.displayHeight} · ${formatFps(analysis.fps)} fps` : ''}
                    {output ? ` · export ready (${formatBytes(output.size)})` : ''}
                  </div>
                </div>
                <a className="btn btn--primary btn--sm" href={routeHref(resumeRoute)}>
                  {resumeLabel} <ChevronRight size={14} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    newProject();
                    navigate('upload');
                  }}
                >
                  New project
                </button>
              </div>
            </div>
          ) : null}

          <section className="glass card" aria-labelledby="quick-presets-title">
            <div className="card-head">
              <div>
                <div className="card-title" id="quick-presets-title">
                  Quick presets
                </div>
                <div className="card-sub">
                  Pick a target canvas — Smart Optimize starts from it on your next import.
                </div>
              </div>
              <ChevronLink href="#/presets">Edit defaults</ChevronLink>
            </div>
            <div className="quick-presets">
              {PRESETS.map((preset) => {
                const override = settings.presetOverrides[preset.id] ?? DEFAULT_PRESET_OVERRIDES[preset.id];
                return (
                  <a
                    key={preset.id}
                    className="quick-preset"
                    href="#/upload"
                    onClick={() => startWithPreset(preset.id)}
                    aria-label={`Start with ${preset.name}: ${preset.width} by ${preset.height}, ${QUALITY_LABELS[override.quality].label} quality`}
                  >
                    <span className="quick-preset__frame" aria-hidden="true">
                      {preset.ratio}
                    </span>
                    <span className="quick-preset__copy">
                      <strong>{preset.name}</strong>
                      <span>
                        {preset.width}×{preset.height} · {QUALITY_LABELS[override.quality].label} ·{' '}
                        {override.resolution}p
                      </span>
                    </span>
                    <ChevronRight className="quick-preset__arrow" size={16} aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </section>

          <section className="glass card" aria-labelledby="recent-exports-title">
            <div className="card-head">
              <div>
                <div className="card-title" id="recent-exports-title">
                  Recent exports
                </div>
                <div className="card-sub">Stored locally on this device — nothing is synced anywhere.</div>
              </div>
              <ChevronLink href="#/history">View all</ChevronLink>
            </div>
            {history.length === 0 ? (
              <div className="info-strip">
                <Info size={15} aria-hidden="true" />
                <div>
                  No exports yet. Import a clip to run your first on-device optimization — results land here
                  automatically.
                </div>
              </div>
            ) : (
              <div className="history-list">
                {history.slice(0, 4).map((entry) => (
                  <HistoryRow
                    key={entry.id}
                    entry={entry}
                    onDownload={handleDownload}
                    busy={downloadingId === entry.id}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="dash-side">
          <StorageCard refreshKey={history.length} />

          <section className="glass card" aria-labelledby="activity-title">
            <div className="card-head" style={{ marginBottom: 12 }}>
              <div>
                <div className="card-title" id="activity-title">
                  Studio activity
                </div>
                <div className="card-sub">Live state of this device.</div>
              </div>
            </div>
            <div className="activity-list">
              <ActivityItem icon={<Sparkles size={13} aria-hidden="true" />} time="on-device">
                {engineNote}
              </ActivityItem>
              {source ? (
                <ActivityItem icon={<Film size={13} aria-hidden="true" />} time={timeAgo(source.addedAt)}>
                  Imported <strong>{source.name}</strong>
                </ActivityItem>
              ) : (
                <ActivityItem icon={<Film size={13} aria-hidden="true" />}>No video imported yet</ActivityItem>
              )}
              {analysis ? (
                <ActivityItem icon={<ScanLine size={13} aria-hidden="true" />} time={timeAgo(analysis.analyzedAt)}>
                  Measured {analysis.displayWidth}×{analysis.displayHeight} · {formatFps(analysis.fps)} fps
                </ActivityItem>
              ) : analysisState === 'loading' ? (
                <ActivityItem icon={<ScanLine size={13} aria-hidden="true" />}>Measuring source…</ActivityItem>
              ) : (
                <ActivityItem icon={<ScanLine size={13} aria-hidden="true" />}>Awaiting measurements</ActivityItem>
              )}
              {history[0] ? (
                <ActivityItem icon={<ShieldCheck size={13} aria-hidden="true" />} time={timeAgo(history[0].createdAt)}>
                  Exported <strong>{history[0].fileName}</strong>
                </ActivityItem>
              ) : (
                <ActivityItem icon={<ShieldCheck size={13} aria-hidden="true" />}>No exports yet</ActivityItem>
              )}
            </div>
          </section>

          <section className="glass card" aria-labelledby="privacy-promo-title">
            <div className="row between gap-8" style={{ marginBottom: 10 }}>
              <span className="avatar avatar--gold" aria-hidden="true">
                <ShieldCheck size={16} />
              </span>
              <ChevronLink href="#/privacy">Privacy policy</ChevronLink>
            </div>
            <div className="card-title" id="privacy-promo-title">
              Your footage stays yours.
            </div>
            <p className="small dim" style={{ marginTop: 6, lineHeight: 1.6 }}>
              No uploads, accounts, analytics or trackers. Video is decoded and encoded in a Web Worker on this
              device, and exports stay in this browser until you remove them.
            </p>
          </section>
        </div>
      </div>

      <section className="cta-band" style={{ marginTop: 16 }} aria-labelledby="cta-title">
        <div>
          <h2 id="cta-title">Ready when you are.</h2>
          <p>Import a clip, read the measured report, then shape it for the right Instagram canvas.</p>
        </div>
        <div className="cta-band__actions">
          <a className="btn btn--primary" href="#/upload">
            <Upload size={15} aria-hidden="true" /> Import a video
          </a>
          <a className="btn btn--secondary" href="#/privacy">
            <ShieldCheck size={15} aria-hidden="true" /> How privacy works
          </a>
        </div>
      </section>

      <p className="page-footnote">InstaSharp · Every Frame. Every Detail. · Local-first · Not affiliated with Instagram or Meta</p>
    </div>
  );
}
