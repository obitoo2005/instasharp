import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  History,
  Info,
  Minus,
  Plus,
  Share2,
  SlidersHorizontal,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { Badge, Chip, EmptyState, FlowSteps, Note } from '../components/ui';
import { codecDisplayName } from '../lib/analyzer';
import { CODEC_LABELS, FRAMING_LABELS, QUALITY_LABELS } from '../lib/constants';
import { copyText, downloadBlob, webShareFileSupported } from '../lib/download';
import { feedback } from '../lib/feedback';
import {
  aspectLabel,
  formatBitrate,
  formatBytes,
  formatDateTime,
  formatDuration,
  formatFps,
  formatTimecode,
  sizeChange,
} from '../lib/format';
import { isNative, saveExport, shareExport } from '../lib/native';
import { navigate, routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';

type BusyAction = 'download' | 'share' | 'copy' | null;

export function ExportScreen() {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const output = useAppStore((state) => state.output);
  const historyCount = useAppStore((state) => state.history.length);
  const settings = useAppStore((state) => state.settings);
  const newProject = useAppStore((state) => state.newProject);
  const showToast = useAppStore((state) => state.showToast);
  const [busy, setBusy] = useState<BusyAction>(null);

  const native = useMemo(() => isNative(), []);
  const mime = output?.format === 'webm' ? 'video/webm' : 'video/mp4';
  const shareSupported = useMemo(() => {
    if (!output) return false;
    if (native) return true;
    try {
      return webShareFileSupported(new File([output.blob], output.name, { type: mime }));
    } catch {
      return false;
    }
  }, [native, output, mime]);

  const steps = <FlowSteps current={4} hasSource={Boolean(source)} hasOutput={Boolean(output)} />;

  if (!source || !output) {
    return (
      <div className="page">
        <PageHead
          eyebrow="Step 05 · Export"
          title={
            <>
              Ready to <em>share.</em>
            </>
          }
          lede="Once an optimization finishes, the finished file, its real measured size and save or share options appear here."
        />
        {steps}
        <section className="glass card" style={{ padding: 0 }}>
          {!source ? (
            <EmptyState
              icon={<Download size={24} />}
              title="Nothing exported yet"
              description="Import a clip, measure it, and run an on-device optimization. Your finished file will be ready here to download or share — the original is never overwritten."
              actionLabel="Import a video"
              href={routeHref('upload')}
            />
          ) : (
            <EmptyState
              icon={<FileDown size={24} />}
              title="Your export will land here"
              description={`${source.name} is loaded. Choose a preset or manual settings in Optimize and press Start — when encoding finishes, this studio opens with the real file.`}
              actionLabel="Go to Optimize"
              href={routeHref('optimize')}
            >
              <a className="btn btn--ghost btn--sm" href={routeHref('history')}>
                <History size={14} aria-hidden="true" /> View past exports
              </a>
            </EmptyState>
          )}
        </section>
        <p className="page-footnote">InstaSharp · Every Frame. Every Detail.</p>
      </div>
    );
  }

  const plan = output.plan;
  const duration = output.duration || analysis?.duration || source.duration || 0;
  const landscape = output.width > output.height;
  const change = sizeChange(source.size, output.size);
  const srcW = analysis?.displayWidth || source.width;
  const srcH = analysis?.displayHeight || source.height;

  const detailsText = [
    'InstaSharp export',
    `File: ${output.name}`,
    `Format: ${output.format.toUpperCase()} · ${CODEC_LABELS[output.codec].label}`,
    `Resolution: ${output.width}×${output.height} (${aspectLabel(output.width, output.height)})`,
    `Frame rate: ${formatFps(output.fps)} fps`,
    `Duration: ${formatDuration(duration)} (${duration.toFixed(2)} s)`,
    `Size: ${formatBytes(output.size)} (original ${formatBytes(source.size)})`,
    `Overall bitrate: ${formatBitrate(output.bitrate)}`,
    `Video bitrate cap: ${formatBitrate(plan.videoBitrateCap)} · CRF ${plan.crf}`,
    `Audio: ${
      plan.includeAudio ? `${output.audioCodec === 'aac' ? 'AAC' : 'Opus'} · ${plan.audioBitrate} kbps` : 'No audio track'
    }`,
    `Plan: ${plan.mode === 'auto' ? `${plan.presetName} · Smart Optimize` : `Manual · ${FRAMING_LABELS[plan.framing].label} framing`}`,
    `Colour: ${plan.hdrSource ? (plan.tonemap ? 'HDR source tone-mapped to SDR' : 'HDR source (not tone-mapped)') : 'SDR output'}`,
    `Encoded locally in ${(output.elapsedMs / 1000).toFixed(1)} s`,
    `Created: ${formatDateTime(output.createdAt)}`,
  ].join('\n');

  const handleDownload = async () => {
    if (busy) return;
    setBusy('download');
    feedback('tap');
    try {
      if (!native) {
        downloadBlob(output.blob, output.name);
        showToast('success', `Downloading ${output.name}`);
        feedback('success');
        return;
      }
      const result = await saveExport(output.blob, output.name, mime, output.name);
      if (result === 'saved') {
        showToast('success', `Saved to Documents/InstaSharp/${output.name.replace(/[^\w.\-]+/g, '-')}`);
        feedback('success');
      } else if (result === 'shared') {
        showToast('info', 'The share sheet opened so you can pick where to save the export.');
        feedback('tap');
      } else {
        showToast('success', `Downloading ${output.name}`);
        feedback('success');
      }
    } catch (error) {
      showToast(
        'error',
        error instanceof Error ? error.message : 'The export could not be saved. Try Share or compare your browser’s download settings.',
      );
      feedback('error');
    } finally {
      setBusy(null);
    }
  };

  const handleShare = async () => {
    if (busy || !shareSupported) return;
    setBusy('share');
    feedback('tap');
    try {
      const result = await shareExport(output.blob, output.name, mime, output.name, 'Exported with InstaSharp');
      if (result === 'shared') {
        showToast('success', 'Shared through the system share sheet.');
        feedback('success');
      } else if (result === 'downloaded') {
        showToast('info', 'File sharing is not available in this browser, so the export was downloaded instead.');
        feedback('tap');
      }
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'Sharing did not complete. The export is still saved in the app.');
      feedback('error');
    } finally {
      setBusy(null);
    }
  };

  const handleCopy = async () => {
    if (busy) return;
    setBusy('copy');
    feedback('tap');
    try {
      const ok = await copyText(detailsText);
      if (ok) {
        showToast('success', 'Export details copied. Paste them into your notes or caption planner.');
        feedback('success');
      } else {
        showToast('error', 'Clipboard access is blocked here. Select the details from the summary and copy manually.');
        feedback('warn');
      }
    } finally {
      setBusy(null);
    }
  };

  const startNewProject = () => {
    newProject();
    navigate('upload');
    showToast('info', 'New project started. The previous export stays in History until you remove it.');
    feedback('tap');
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Step 05 · Export"
        title={
          <>
            Ready to <em>share.</em>
          </>
        }
        lede="Your export is finished and stored on this device. Save it, share it, or compare it against the original — then upload it to Instagram yourself."
      >
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleCopy()} disabled={busy !== null}>
          <Copy size={14} aria-hidden="true" /> {busy === 'copy' ? 'Copying…' : 'Copy details'}
        </button>
      </PageHead>

      {steps}

      <section className="glass export-hero" aria-labelledby="export-name">
        <div className="export-preview">
          <div
            className="video-frame"
            style={{
              aspectRatio: `${output.width} / ${output.height}`,
              width: landscape ? '100%' : 'min(100%, 300px)',
              maxHeight: 480,
              margin: '0 auto',
            }}
          >
            <span className="video-frame__tag video-frame__tag--gold">Export</span>
            <video
              src={output.url}
              controls
              playsInline
              loop
              preload="metadata"
              poster={output.thumbnail}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
          <div className="row center wrap gap-6" style={{ marginTop: 12 }}>
            <Chip tone="gold">
              {output.width}×{output.height}
            </Chip>
            <Chip>
              {formatFps(output.fps)} fps · {formatDuration(duration)}
            </Chip>
            <Chip tone="success">Encoded locally</Chip>
          </div>
        </div>

        <div className="export-copy">
          <div className="export-ready">
            <CheckCircle2 size={13} aria-hidden="true" /> Export ready · on-device
          </div>
          <h2 className="export-name" id="export-name">
            {output.name}
          </h2>
          <div className="small dim" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
            From {source.name} · {plan.mode === 'auto' ? `${plan.presetName} · Smart Optimize` : 'Manual encode'}
          </div>

          <div className="export-size">
            <span className="export-size__value">{formatBytes(output.size)}</span>
            {change.direction === 'down' ? (
              <span className="export-size__change export-size__change--down">
                <ArrowDown size={12} aria-hidden="true" /> {change.label}
              </span>
            ) : change.direction === 'up' ? (
              <span className="export-size__change export-size__change--up">
                <ArrowUp size={12} aria-hidden="true" /> {change.label}
              </span>
            ) : (
              <span className="export-size__change" style={{ color: 'var(--text-tertiary)', background: 'rgba(255,255,255,0.05)' }}>
                <Minus size={12} aria-hidden="true" /> Same size as original
              </span>
            )}
            <span className="tiny dim">
              Original {formatBytes(source.size)} · encoded in {(output.elapsedMs / 1000).toFixed(1)} s
            </span>
          </div>

          <div className="export-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void handleDownload()}
              disabled={busy !== null}
            >
              {busy === 'download' ? (
                <FileDown size={16} aria-hidden="true" />
              ) : (
                <Download size={16} aria-hidden="true" />
              )}
              {busy === 'download'
                ? 'Preparing…'
                : native
                  ? 'Save to Documents'
                  : 'Download export'}
            </button>
            {shareSupported ? (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => void handleShare()}
                disabled={busy !== null}
              >
                <Share2 size={15} aria-hidden="true" />
                {busy === 'share' ? 'Opening…' : 'Share'}
              </button>
            ) : null}
            <a className="btn btn--ghost" href={routeHref('compare')}>
              <ArrowLeftRight size={15} aria-hidden="true" /> Compare
            </a>
            <a className="btn btn--ghost" href={routeHref('optimize')}>
              <SlidersHorizontal size={15} aria-hidden="true" /> Adjust &amp; re-encode
            </a>
          </div>

          <div className="export-meta">
            <div className="export-meta__item">
              Resolution
              <strong>
                {output.width}×{output.height}
              </strong>
            </div>
            <div className="export-meta__item">
              Aspect ratio
              <strong>{aspectLabel(output.width, output.height)}</strong>
            </div>
            <div className="export-meta__item">
              Frame rate
              <strong>{formatFps(output.fps)} fps</strong>
            </div>
            <div className="export-meta__item">
              Video codec
              <strong>
                {CODEC_LABELS[output.codec].label} · {output.format.toUpperCase()}
              </strong>
            </div>
            <div className="export-meta__item">
              Duration
              <strong>{formatTimecode(duration)}</strong>
            </div>
            <div className="export-meta__item">
              Overall bitrate
              <strong>{formatBitrate(output.bitrate)}</strong>
            </div>
            <div className="export-meta__item">
              Audio
              <strong>
                {plan.includeAudio
                  ? `${output.audioCodec === 'aac' ? 'AAC' : 'Opus'} · ${plan.audioBitrate} kbps`
                  : 'Silent'}
              </strong>
            </div>
            <div className="export-meta__item">
              Quality
              <strong>
                {QUALITY_LABELS[plan.quality].label} · CRF {plan.crf}
              </strong>
            </div>
            <div className="export-meta__item">
              Framing
              <strong>{FRAMING_LABELS[plan.framing].label}</strong>
            </div>
          </div>
        </div>
      </section>

      <div className="analysis-grid">
        <div className="stack gap-16">
          {settings.highestQualityReminder || plan.hdrSource ? (
            <Note tone="gold" icon={<Info size={15} aria-hidden="true" />}>
              <strong>Before you upload: Instagram re-encodes every video again.</strong> This file is the strongest
              practical input built on your device — Instagram will still apply its own scaling, compression and audio
              normalisation.
              {settings.highestQualityReminder ? (
                <>
                  {' '}
                  In Instagram, open <em>Settings and privacy → Media quality</em> and switch on{' '}
                  <strong>Upload at highest quality</strong> before posting.
                </>
              ) : null}
              {plan.hdrSource ? (
                <>
                  {' '}
                  {plan.tonemap
                    ? 'Your HDR source was tone-mapped to SDR BT.709 for Instagram’s SDR pipeline — check the Compare screen for highlight clipping.'
                    : 'Your source is HDR, but this engine build cannot tone-map it, so colours and highlights may look different after upload — check Compare carefully.'}
                </>
              ) : null}
            </Note>
          ) : null}

          <section className="glass card" style={{ padding: 20 }} aria-labelledby="export-measured-title">
            <div className="analysis-panel__head" style={{ marginBottom: 10 }}>
              <h2 id="export-measured-title">What actually shipped in this file</h2>
              <Badge tone="measured" title="Read from the real output file on this device">
                Measured
              </Badge>
            </div>
            <dl className="detail-list">
              <div className="detail-row">
                <dt>Output file</dt>
                <dd>{output.name}</dd>
              </div>
              <div className="detail-row">
                <dt>Real file size</dt>
                <dd>{formatBytes(output.size)}</dd>
              </div>
              <div className="detail-row">
                <dt>Real overall bitrate</dt>
                <dd>
                  {formatBitrate(output.bitrate)}
                  <span className="dim">
                    {' '}
                    · plan estimated ~{formatBytes(plan.estimatedBytes)} before encoding
                  </span>
                </dd>
              </div>
              <div className="detail-row">
                <dt>Picture</dt>
                <dd>
                  {output.width}×{output.height} · {formatFps(output.fps)} fps · {CODEC_LABELS[output.codec].label}
                </dd>
              </div>
              <div className="detail-row">
                <dt>Size comparison</dt>
                <dd>
                  {formatBytes(source.size)} → {formatBytes(output.size)}
                  {analysis ? ` · source was ${srcW}×${srcH}` : ''}
                </dd>
              </div>
              <div className="detail-row">
                <dt>Source video codec</dt>
                <dd>{codecDisplayName(analysis?.videoCodec ?? 'unknown')}</dd>
              </div>
              <div className="detail-row">
                <dt>Chosen plan</dt>
                <dd>
                  {plan.mode === 'auto' ? `${plan.presetName} (Smart Optimize)` : 'Manual settings'} · CRF {plan.crf} ·
                  peak cap {formatBitrate(plan.videoBitrateCap)}
                </dd>
              </div>
              <div className="detail-row">
                <dt>Encoded</dt>
                <dd>
                  {formatDateTime(output.createdAt)} · {(output.elapsedMs / 1000).toFixed(1)} s on this device
                </dd>
              </div>
            </dl>
            <p className="analysis-panel__note">
              Measured values come from the actual output file. The plan estimate shown before encoding was a
              heuristic and may differ from the real size — the numbers above are the ones that count.
            </p>
          </section>

          {plan.warnings.length > 0 ? (
            <section className="glass card" style={{ padding: 20 }} aria-labelledby="export-warnings-title">
              <div className="analysis-panel__head" style={{ marginBottom: 8 }}>
                <h2 id="export-warnings-title">Plan notes worth remembering</h2>
                <Badge tone="estimate">Heuristic</Badge>
              </div>
              <div className="impact-list" style={{ marginTop: 4 }}>
                {plan.warnings.map((warning, index) => (
                  <div className="impact" key={index}>
                    <TriangleAlert size={14} aria-hidden="true" />
                    <div>{warning}</div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="stack gap-16" aria-label="Export actions and reminders">
          <section className="glass card" style={{ padding: 20 }} aria-labelledby="export-next-title">
            <div className="card-title" id="export-next-title">
              What happens next
            </div>
            <div className="readiness" style={{ marginTop: 10 }}>
              <div className="readiness__item readiness__item--good">
                <CheckCircle2 size={15} aria-hidden="true" />
                <div>
                  <strong>Saved in this app</strong>
                  <span>
                    A copy lives in History on this device (up to 400 MB of exports, oldest evicted first). Until you
                    download or share it, it never leaves the browser or app sandbox.
                  </span>
                </div>
              </div>
              <div className="readiness__item readiness__item--good">
                <CheckCircle2 size={15} aria-hidden="true" />
                <div>
                  <strong>Download or share</strong>
                  <span>
                    {native
                      ? 'The Android shell saves into Documents/InstaSharp or hands the file to the system share sheet. No server is involved.'
                      : 'Your browser saves the file straight from memory. On phones with Web Share, the Share button hands the real file to another app.'}
                  </span>
                </div>
              </div>
              <div className="readiness__item readiness__item--warn">
                <Info size={15} aria-hidden="true" />
                <div>
                  <strong>Upload it yourself</strong>
                  <span>
                    InstaSharp never connects to Instagram. Post the downloaded file in the Instagram app and turn on
                    “Upload at highest quality”. Instagram then re-encodes it once more with its own settings.
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="glass card" style={{ padding: 20 }}>
            <div className="row between wrap gap-8">
              <div>
                <div className="card-title">Keep creating</div>
                <div className="card-sub" style={{ marginTop: 3 }}>
                  Start fresh with another clip or revisit an earlier export.
                </div>
              </div>
            </div>
            <div className="source-actions" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn--secondary btn--sm" onClick={startNewProject}>
                <Plus size={14} aria-hidden="true" /> New project
              </button>
              <a className="btn btn--ghost btn--sm" href={routeHref('upload')}>
                <Upload size={14} aria-hidden="true" /> Import another
              </a>
              <a className="btn btn--ghost btn--sm" href={routeHref('history')}>
                <History size={14} aria-hidden="true" /> History ({historyCount})
              </a>
            </div>
          </section>

          <div className="info-strip">
            <Info size={14} aria-hidden="true" />
            <div>
              Works offline after the engine loads. Encoded on this device with FFmpeg.wasm — no account, no cloud,
              no upload.
            </div>
          </div>
        </aside>
      </div>

      <p className="page-footnote">
        InstaSharp · Every Frame. Every Detail. · Original untouched · Not affiliated with Instagram or Meta
      </p>
    </div>
  );
}
