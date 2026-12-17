import { useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Download,
  Info,
  Minus,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { VideoCompare } from '../components/VideoCompare';
import { Badge, Chip, EmptyState, FlowSteps, Note } from '../components/ui';
import {
  codecDisplayName,
  containerDisplayName,
  transferDisplayName,
} from '../lib/analyzer';
import { CODEC_LABELS } from '../lib/constants';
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
import { useEngine } from '../lib/hooks';
import { measureSsim, type SsimResult } from '../lib/pipeline';
import { routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';

type DeltaTone = 'good' | 'neutral' | 'warn';

function Delta({ tone, children }: { tone: DeltaTone; children: ReactNode }) {
  return (
    <span className={`delta delta--${tone}`}>
      {tone === 'good' ? (
        <ArrowDown size={11} aria-hidden="true" />
      ) : tone === 'warn' ? (
        <ArrowUp size={11} aria-hidden="true" />
      ) : (
        <Minus size={11} aria-hidden="true" />
      )}
      {children}
    </span>
  );
}

export function CompareScreen() {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const output = useAppStore((state) => state.output);
  const job = useAppStore((state) => state.job);
  const showToast = useAppStore((state) => state.showToast);
  const engineState = useEngine();
  const [ssim, setSsim] = useState<SsimResult | null>(null);
  const [ssimBusy, setSsimBusy] = useState(false);
  const [ssimError, setSsimError] = useState<string | null>(null);

  const steps = <FlowSteps current={3} hasSource={Boolean(source)} hasOutput={Boolean(output)} />;

  const runSsim = async () => {
    if (!source || !output || ssimBusy) return;
    setSsimBusy(true);
    setSsimError(null);
    feedback('tap');
    try {
      const result = await measureSsim(output, source, 5);
      setSsim(result);
      feedback('success');
      showToast('success', `Measured SSIM ${result.ssim.toFixed(4)} over the first ${result.sampleSeconds} s.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'SSIM could not be measured.';
      setSsimError(message);
      feedback('error');
      showToast('error', message);
    } finally {
      setSsimBusy(false);
    }
  };

  if (!source || !output) {
    return (
      <div className="page">
        <PageHead
          eyebrow="Step 04 · Compare"
          title={
            <>
              See what <em>actually changed.</em>
            </>
          }
          lede="Play the original and the finished export side by side or through a gold slider, then optionally measure similarity with FFmpeg."
        />
        {steps}
        <section className="glass card" style={{ padding: 0 }}>
          {!source ? (
            <EmptyState
              icon={<ArrowLeftRight size={24} />}
              title="Nothing to compare yet"
              description="Import a video, run an optimization, and this studio will play the original next to the export so you can inspect the real difference before uploading."
              actionLabel="Import a video"
              href={routeHref('upload')}
            />
          ) : (
            <EmptyState
              icon={<SlidersHorizontal size={24} />}
              title="No export to compare yet"
              description={`${source.name} is loaded and measured — choose a preset or manual settings and start optimizing. The comparison unlocks as soon as the export is ready.`}
              actionLabel="Go to Optimize"
              href={routeHref('optimize')}
            >
              <a className="btn btn--ghost btn--sm" href={routeHref('analyze')}>
                <ScanLine size={14} aria-hidden="true" /> Review measurements
              </a>
            </EmptyState>
          )}
        </section>
        <p className="page-footnote">InstaSharp · Every Frame. Every Detail.</p>
      </div>
    );
  }

  const srcW = analysis?.displayWidth || source.width;
  const srcH = analysis?.displayHeight || source.height;
  const srcFps = analysis?.fps || 0;
  const duration = output.duration || analysis?.duration || source.duration || 0;
  const hasSourceAudio = Boolean(analysis?.hasAudio);
  const hasOutputAudio = Boolean(output.plan.includeAudio);

  const change = sizeChange(source.size, output.size);
  const sizeTone: DeltaTone = change.direction === 'down' ? 'good' : change.direction === 'up' ? 'warn' : 'neutral';

  const sameDims = srcW === output.width && srcH === output.height;
  const pixelDeltaTone: DeltaTone = sameDims
    ? 'neutral'
    : output.width * output.height < srcW * srcH
      ? 'good'
      : 'warn';
  const pixelDeltaLabel = sameDims
    ? 'Same canvas'
    : output.width * output.height < srcW * srcH
      ? `${Math.round((output.width * output.height * 100) / (srcW * srcH))}% of source pixels`
      : 'Upscaled canvas';

  const fpsTone: DeltaTone = !srcFps
    ? 'neutral'
    : Math.abs(output.fps - srcFps) < 0.06
      ? 'neutral'
      : output.fps < srcFps
        ? 'good'
        : 'warn';
  const fpsDeltaLabel = !srcFps
    ? 'Source cadence'
    : Math.abs(output.fps - srcFps) < 0.06
      ? 'Preserved'
      : output.fps < srcFps
        ? 'Capped'
        : 'Converted';

  const hdrUnmapped = Boolean(analysis?.hdr && !output.plan.tonemap);
  const colourLabel = analysis?.hdr
    ? output.plan.tonemap
      ? 'HDR → SDR tone-mapped'
      : 'HDR source · not tone-mapped'
    : analysis?.wideGamut
      ? 'Wide gamut → SDR output'
      : 'SDR · BT.709 output';
  const colourTone: DeltaTone = hdrUnmapped ? 'warn' : 'neutral';

  const jobActive = Boolean(job && ['preparing', 'encoding', 'finalizing', 'analyzing'].includes(job.phase));
  const smoothing = engineState.status === 'error' || jobActive || ssimBusy;

  return (
    <div className="page">
      <PageHead
        eyebrow="Step 04 · Compare"
        title={
          <>
            See what <em>actually changed.</em>
          </>
        }
        lede="Both players below use the real files on this device: your untouched source and the finished export. Drag the gold divider to inspect the exact difference."
      >
        <a className="btn btn--secondary btn--sm" href={routeHref('optimize')}>
          <SlidersHorizontal size={14} aria-hidden="true" /> Adjust plan
        </a>
        <a className="btn btn--primary btn--sm" href={routeHref('export')}>
          <Download size={14} aria-hidden="true" /> Open Export studio
        </a>
      </PageHead>

      {steps}

      <div className="analysis-grid" style={{ marginTop: 0 }}>
        <div className="stack gap-16">
          <VideoCompare
            sourceUrl={source.url}
            outputUrl={output.url}
            outputWidth={output.width}
            outputHeight={output.height}
            duration={duration}
            sourceThumbnail={source.thumbnail}
            hasSourceAudio={hasSourceAudio}
            hasOutputAudio={hasOutputAudio}
          />

          <Note tone="gold" icon={<Info size={15} aria-hidden="true" />}>
            <strong>This is a true before-and-after of your files — not a preview of Instagram.</strong> The original
            is your source clip; the export is the exact file InstaSharp produced. Instagram re-encodes every upload
            again at its own settings, so use this to judge the choices made here, then upload the export at the
            highest available quality.
          </Note>

          {output.plan.warnings.length > 0 ? (
            <section className="glass card" style={{ padding: 20 }} aria-labelledby="compare-notes-title">
              <div className="analysis-panel__head" style={{ marginBottom: 8 }}>
                <h2 id="compare-notes-title">Details to keep in mind</h2>
                <Badge tone="estimate">Heuristic</Badge>
              </div>
              <div className="impact-list" style={{ marginTop: 4 }}>
                {output.plan.warnings.map((warning, index) => (
                  <div className="impact" key={index}>
                    <TriangleAlert size={14} aria-hidden="true" />
                    <div>{warning}</div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="stack gap-16" aria-label="Export comparison details">
          <section className="glass card" style={{ padding: 20 }} aria-labelledby="compare-meta-title">
            <div className="analysis-panel__head" style={{ marginBottom: 10 }}>
              <h2 id="compare-meta-title">Export vs original</h2>
              <Badge tone="measured" title="Both files exist on this device and their properties are read locally">
                Measured
              </Badge>
            </div>

            <dl className="compare-meta">
              <dt>File size</dt>
              <dd>
                {formatBytes(output.size)}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  was {formatBytes(source.size)}{' '}
                  <Delta tone={sizeTone}>{change.direction === 'same' ? 'Same size' : change.label}</Delta>
                </div>
              </dd>

              <dt>Resolution</dt>
              <dd>
                {output.width}×{output.height}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  was {srcW}×{srcH} <Delta tone={pixelDeltaTone}>{pixelDeltaLabel}</Delta>
                </div>
              </dd>

              <dt>Frame rate</dt>
              <dd>
                {formatFps(output.fps)} fps
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  {srcFps > 0 ? `was ${formatFps(srcFps)} fps` : 'source not signalled'}{' '}
                  <Delta tone={fpsTone}>{fpsDeltaLabel}</Delta>
                </div>
              </dd>

              <dt>Video codec</dt>
              <dd>
                {CODEC_LABELS[output.codec].label} · {output.format.toUpperCase()}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  source was {codecDisplayName(analysis?.videoCodec ?? 'unknown')}
                </div>
              </dd>

              <dt>Audio</dt>
              <dd>
                {hasOutputAudio
                  ? `${output.audioCodec === 'aac' ? 'AAC' : 'Opus'} · ${output.plan.audioBitrate} kbps`
                  : 'Silent (no audio track)'}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  {hasSourceAudio
                    ? `source ${codecDisplayName(analysis?.audioCodec)}${analysis?.audioBitrate ? ` · ${formatBitrate(analysis.audioBitrate)}` : ''}`
                    : 'source had no audio'}
                </div>
              </dd>

              <dt>Colour handling</dt>
              <dd>
                {colourLabel}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  {analysis
                    ? `${analysis.hdr ? 'HDR' : analysis.wideGamut ? 'Wide gamut' : 'SDR'} source · ${transferDisplayName(analysis.colorTransfer, analysis.hdr)}`
                    : 'source colour tags unavailable'}{' '}
                  <Delta tone={colourTone}>{hdrUnmapped ? 'Review' : 'Handled'}</Delta>
                </div>
              </dd>

              <dt>Duration</dt>
              <dd>
                {formatTimecode(duration)}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  {formatDuration(duration)} · {duration.toFixed(2)} s
                </div>
              </dd>

              <dt>Overall bitrate</dt>
              <dd>
                {formatBitrate(output.bitrate)}
                <div className="tiny dim" style={{ marginTop: 3 }}>
                  source {formatBitrate(analysis?.overallBitrate)}
                  {analysis?.container ? ` · ${containerDisplayName(analysis.container)}` : ''}
                </div>
              </dd>
            </dl>

            <div className="row wrap gap-6" style={{ marginTop: 12 }}>
              <Chip
                tone={change.direction === 'down' ? 'success' : change.direction === 'up' ? 'warn' : 'muted'}
              >
                {formatBytes(source.size)} → {formatBytes(output.size)}
              </Chip>
              <Chip tone="gold">Encoded in {(output.elapsedMs / 1000).toFixed(1)} s</Chip>
              <Chip tone="muted">{formatDateTime(output.createdAt)}</Chip>
            </div>
          </section>

          <section className="glass card" style={{ padding: 20 }} aria-labelledby="ssim-title">
            <div className="analysis-panel__head" style={{ marginBottom: 8 }}>
              <h2 id="ssim-title">Measured similarity</h2>
              {ssim ? (
                <Badge tone="measured" title="Computed by FFmpeg's SSIM filter on this device">
                  Measured
                </Badge>
              ) : (
                <Badge tone="estimate" title="Only shown after FFmpeg actually measures it">
                  Optional check
                </Badge>
              )}
            </div>

            <p className="small dim" style={{ lineHeight: 1.6 }}>
              Want a number instead of an impression? FFmpeg can compute SSIM (structural similarity) between the
              original and the export over the first few seconds, geometry-matched to the export canvas.
            </p>

            {ssim ? (
              <div className="quality-read" style={{ marginTop: 14, paddingTop: 12 }}>
                <div className="quality-read__head">
                  <span>Mean SSIM</span>
                  <span>1.0000 = identical pixels</span>
                </div>
                <div className="quality-read__value">
                  {ssim.ssim.toFixed(4)}
                  <span
                    style={{
                      fontFamily: 'var(--font-ui)',
                      fontSize: 11,
                      color: 'var(--text-tertiary)',
                      marginLeft: 8,
                    }}
                  >
                    first {ssim.sampleSeconds} s
                  </span>
                </div>
                <div className="quality-read__bar" role="img" aria-label={`Measured SSIM ${ssim.ssim.toFixed(4)}`}>
                  {[1, 2, 3, 4, 5].map((segment) => (
                    <span
                      key={segment}
                      className={`quality-read__seg${segment <= Math.max(1, Math.round(ssim.ssim * 5)) ? ' is-on' : ''}`}
                    />
                  ))}
                </div>
                <div className="quality-read__note">
                  Each bar maps a fifth of the 0–1 SSIM range. Scaling, cropping, quality changes and recompression
                  all lower the value; it is a signal of change, not a prediction of Instagram’s own re-encode.
                </div>
              </div>
            ) : null}

            {ssimError ? (
              <Note tone="danger" icon={<TriangleAlert size={15} aria-hidden="true" />} style={{ marginTop: 14 }}>
                <strong>The measurement did not complete.</strong> {ssimError}
              </Note>
            ) : null}

            <div className="source-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => void runSsim()}
                disabled={smoothing}
              >
                <RefreshCw size={14} className={ssimBusy ? 'spin' : undefined} aria-hidden="true" />
                {ssimBusy ? 'Measuring SSIM…' : ssim ? 'Measure again' : 'Measure SSIM'}
              </button>
              {engineState.status === 'error' ? (
                <span className="tiny dim" style={{ alignSelf: 'center' }}>
                  The engine is unavailable — reload it from Settings.
                </span>
              ) : <span className="tiny dim" style={{ alignSelf: 'center' }}>Local FFmpeg filter · a few seconds</span>}
            </div>

            <p className="analysis-panel__note" style={{ marginTop: 12 }}>
              Sample window: the first 5 seconds (or the whole clip if shorter). The filter is optional and only runs
              when you ask — nothing is measured automatically in the background.
            </p>
          </section>

          <div className="info-strip">
            <Info size={14} aria-hidden="true" />
            <div>
              Aspect {aspectLabel(output.width, output.height)} · {output.plan.mode === 'auto' ? output.plan.presetName : 'Manual encode'} ·{' '}
              {output.plan.mode === 'auto' ? 'Smart Optimize' : 'manual settings'}
            </div>
          </div>
        </aside>
      </div>

      <p className="page-footnote">
        Nothing is uploaded · Comparison uses the local source and export files · Not affiliated with Instagram or Meta
      </p>
    </div>
  );
}
