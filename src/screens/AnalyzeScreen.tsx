import { useMemo } from 'react';
import {
  Activity,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Film,
  Gauge,
  HardDrive,
  Info,
  RefreshCw,
  RotateCw,
  ScanLine,
  Timer,
  TriangleAlert,
  Upload,
  Volume2,
  VolumeX,
  WandSparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { Badge, Chip, EmptyState, FlowSteps, Metric, Note } from '../components/ui';
import {
  assessBitrateDensity,
  audioChannelsLabel,
  buildReadiness,
  codecDisplayName,
  containerDisplayName,
  matrixDisplayName,
  primariesDisplayName,
  transferDisplayName,
} from '../lib/analyzer';
import { feedback } from '../lib/feedback';
import {
  aspectLabel,
  formatBitrate,
  formatBytes,
  formatDuration,
  formatFps,
  formatTimecode,
} from '../lib/format';
import { analyzeSource } from '../lib/pipeline';
import { routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';
import type { Analysis } from '../lib/types';

function colourSummary(analysis: Analysis): string {
  if (analysis.hdr) {
    return `${transferDisplayName(analysis.colorTransfer, true)} · ${primariesDisplayName(analysis.colorPrimaries)}`;
  }
  if (analysis.wideGamut) return `Wide gamut · ${primariesDisplayName(analysis.colorPrimaries)}`;
  return transferDisplayName(analysis.colorTransfer, false);
}

function ReadinessIcon({ kind }: { kind: 'good' | 'warn' | 'bad' }) {
  if (kind === 'good') return <CheckCircle2 size={15} aria-hidden="true" />;
  if (kind === 'warn') return <TriangleAlert size={15} aria-hidden="true" />;
  return <XCircle size={15} aria-hidden="true" />;
}

function AnalysisLoading() {
  const engine = useAppStore((state) => state.engine);
  const loadingEngine = engine.status === 'loading';
  return (
    <section className="glass card analysis-panel" role="status" aria-live="polite">
      <div className="row gap-12" style={{ alignItems: 'flex-start' }}>
        <span
          className="analysis-status__spinner"
          style={{ width: 22, height: 22, marginTop: 2 }}
          aria-hidden="true"
        />
        <div>
          <div className="card-title">Measuring the source with FFmpeg…</div>
          <div className="card-sub">
            Reading stream headers, dimensions, frame rate, bitrates, colour tags and audio layout on this device.
          </div>
        </div>
      </div>
      <div className="metric-grid" style={{ marginTop: 20 }} aria-hidden="true">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="skeleton" style={{ height: 82, borderRadius: 15 }} />
        ))}
      </div>
      <div className="info-strip" style={{ marginTop: 16 }}>
        <Info size={14} aria-hidden="true" />
        <div>
          {loadingEngine
            ? `${engine.message} ${Math.round(engine.progress * 100)}% — the 32 MB FFmpeg core is cached after this first load.`
            : 'The core is loaded. FFmpeg inspects the file inside this tab; nothing is uploaded.'}
        </div>
      </div>
    </section>
  );
}

export function AnalyzeScreen() {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const analysisState = useAppStore((state) => state.analysisState);
  const analysisError = useAppStore((state) => state.analysisError);
  const output = useAppStore((state) => state.output);
  const showToast = useAppStore((state) => state.showToast);

  const density = useMemo(() => (analysis ? assessBitrateDensity(analysis) : null), [analysis]);
  const readiness = useMemo(() => (analysis ? buildReadiness(analysis) : []), [analysis]);

  const runAnalysis = () => {
    const state = useAppStore.getState();
    const current = state.source;
    if (!current || state.analysisState === 'loading') return;
    feedback('tap');
    void analyzeSource(current).then((result) => {
      const after = useAppStore.getState();
      if (after.source?.url !== current.url) return;
      if (result) {
        feedback('success');
        showToast('success', 'Analysis complete — measurements are ready.');
      } else {
        feedback('error');
        showToast('error', after.analysisError ?? 'The video could not be analyzed.');
      }
    });
  };

  const steps = <FlowSteps current={1} hasSource={Boolean(source)} hasOutput={Boolean(output)} />;

  if (!source) {
    return (
      <div className="page">
        <PageHead
          eyebrow="Step 02 · Analyze"
          title={
            <>
              Read the <em>measurements.</em>
            </>
          }
          lede="FFmpeg inspects your source on this device and reports what the file really contains before anything is changed."
        />
        {steps}
        <section className="glass card" style={{ padding: 0 }}>
          <EmptyState
            icon={<ScanLine size={24} />}
            title="No source to measure yet"
            description="Import a video first. Analysis runs locally in a Web Worker, takes a few seconds after the engine loads, and never changes your original."
            actionLabel="Import a video"
            href={routeHref('upload')}
          />
        </section>
        <p className="page-footnote">InstaSharp · Every Frame. Every Detail.</p>
      </div>
    );
  }

  if (analysisState === 'loading' || (!analysis && analysisState !== 'error')) {
    return (
      <div className="page">
        <PageHead
          eyebrow="Step 02 · Analyze"
          title={
            <>
              Read the <em>measurements.</em>
            </>
          }
          lede="FFmpeg is inspecting the file on this device. The report will appear the moment the stream probe finishes."
        />
        {steps}
        <AnalysisLoading />
        <p className="page-footnote">Nothing is uploaded · your original file is unchanged</p>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="page">
        <PageHead
          eyebrow="Step 02 · Analyze"
          title={
            <>
              Read the <em>measurements.</em>
            </>
          }
          lede="FFmpeg inspects your source on this device and reports what the file really contains before anything is changed."
        />
        {steps}
        <section className="glass card analysis-panel" role="alert">
          <div className="analysis-panel__head" style={{ marginBottom: 10 }}>
            <h2>We couldn’t read this file</h2>
            <Badge>Analysis failed</Badge>
          </div>
          <p className="small muted" style={{ lineHeight: 1.65, marginBottom: 14 }}>
            FFmpeg could not find a readable video stream in <strong>{source.name}</strong>. The file may be damaged,
            incomplete, or wrapped in a container the bundled engine does not recognize. Your original is untouched.
          </p>
          <Note tone="danger" icon={<TriangleAlert size={15} aria-hidden="true" />}>
            <strong>FFmpeg reported:</strong> {analysisError ?? 'No readable video stream was found.'}
          </Note>
          <div className="source-actions">
            <button type="button" className="btn btn--primary" onClick={runAnalysis}>
              <RefreshCw size={15} aria-hidden="true" /> Retry analysis
            </button>
            <a className="btn btn--secondary" href={routeHref('upload')}>
              <Upload size={15} aria-hidden="true" /> Import a different video
            </a>
          </div>
          <p className="analysis-panel__note">
            If the error mentions a missing engine file, reload the page or check the engine card in Settings.
          </p>
        </section>
        <p className="page-footnote">Nothing is uploaded · your original file is unchanged</p>
      </div>
    );
  }

  const posterStyle = {
    width: '100%',
    height: '100%',
    display: 'grid',
    placeItems: 'center',
    color: 'var(--text-tertiary)',
    background: 'linear-gradient(145deg, var(--graphite-700), var(--ink-800))',
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Step 02 · Analyze"
        title={
          <>
            Read the <em>measurements.</em>
          </>
        }
        lede="Every value below was read from your file by FFmpeg on this device. Nothing was uploaded and the original still sits exactly where it was."
      />

      {steps}

      <section className="analysis-hero glass" aria-labelledby="analysis-source-name">
        <div className="analysis-hero__poster">
          {source.thumbnail ? (
            <img src={source.thumbnail} alt={`Poster frame captured from ${source.name}`} />
          ) : (
            <div style={posterStyle} aria-hidden="true">
              <Film size={26} />
            </div>
          )}
        </div>
        <div className="analysis-hero__copy">
          <div className="eyebrow">Measured source</div>
          <div className="analysis-hero__name" id="analysis-source-name">
            {source.name}
          </div>
          <div className="analysis-hero__chips">
            <Chip tone="gold">{analysis.container}</Chip>
            <Chip>
              {analysis.displayWidth}×{analysis.displayHeight} · {aspectLabel(analysis.displayWidth, analysis.displayHeight)}
            </Chip>
            {analysis.fps > 0 ? <Chip>{formatFps(analysis.fps)} fps</Chip> : null}
            <Chip>{formatDuration(analysis.duration)}</Chip>
            <Chip>{formatBytes(analysis.size)}</Chip>
            {analysis.hdr ? (
              <Chip tone="warn">HDR source</Chip>
            ) : analysis.wideGamut ? (
              <Chip tone="warn">Wide gamut</Chip>
            ) : (
              <Chip tone="success">SDR</Chip>
            )}
            {analysis.hasAudio ? (
              <Chip>{codecDisplayName(analysis.audioCodec)}</Chip>
            ) : (
              <Chip tone="muted">No audio</Chip>
            )}
            {analysis.rotation !== 0 ? <Chip tone="warn">Rotated {analysis.rotation}°</Chip> : null}
          </div>
        </div>
        <div className="analysis-hero__actions">
          <a className="btn btn--primary" href={routeHref('optimize')} onClick={() => feedback('tap')}>
            <WandSparkles size={15} aria-hidden="true" /> Optimize for Instagram
          </a>
          <a className="btn btn--secondary" href={routeHref('upload')}>
            <Upload size={15} aria-hidden="true" /> Change video
          </a>
        </div>
      </section>

      <div className="analysis-grid">
        <section className="glass card analysis-panel" aria-labelledby="measured-title">
          <div className="analysis-panel__head">
            <h2 id="measured-title">Measured by FFmpeg</h2>
            <Badge tone="measured" title="Read directly from the file by FFmpeg on this device">
              Measured
            </Badge>
          </div>

          <div className="metric-grid">
            <Metric
              icon={<Gauge size={12} aria-hidden="true" />}
              label="Resolution"
              value={`${analysis.displayWidth}×${analysis.displayHeight}`}
              sub={`${aspectLabel(analysis.displayWidth, analysis.displayHeight)} aspect${
                analysis.rotation !== 0 ? ` · ${analysis.rotation}° rotation applied` : ''
              }`}
            />
            <Metric
              icon={<Timer size={12} aria-hidden="true" />}
              label="Frame rate"
              value={analysis.fps > 0 ? `${formatFps(analysis.fps)} fps` : 'Not signalled'}
              sub={
                analysis.fps > 0
                  ? analysis.fpsRaw && analysis.fpsRaw !== formatFps(analysis.fps)
                    ? `raw ${analysis.fpsRaw} fps from stream`
                    : 'reported by the video stream'
                  : 'encoder will fall back to a standard rate'
              }
            />
            <Metric
              icon={<Clock size={12} aria-hidden="true" />}
              label="Duration"
              value={formatDuration(analysis.duration)}
              sub={`${formatTimecode(analysis.duration)} timecode · ${analysis.duration.toFixed(2)} s`}
            />
            <Metric
              icon={<HardDrive size={12} aria-hidden="true" />}
              label="File size"
              value={formatBytes(analysis.size)}
              sub="original file on disk"
            />
            <Metric
              icon={<Activity size={12} aria-hidden="true" />}
              label="Overall bitrate"
              value={formatBitrate(analysis.overallBitrate)}
              sub="video + audio + container overhead"
            />
            <Metric
              icon={<Zap size={12} aria-hidden="true" />}
              label="Video bitrate"
              value={formatBitrate(analysis.videoBitrate)}
              sub={analysis.videoBitrate ? 'reported by the video stream' : 'not stated separately in the stream'}
            />
            <Metric
              icon={<Film size={12} aria-hidden="true" />}
              label="Video codec"
              value={codecDisplayName(analysis.videoCodec)}
              sub={[analysis.videoProfile, analysis.pixFmt].filter(Boolean).join(' · ') || 'profile not stated'}
            />
            <Metric
              icon={analysis.hasAudio ? <Volume2 size={12} aria-hidden="true" /> : <VolumeX size={12} aria-hidden="true" />}
              label="Audio"
              value={analysis.hasAudio ? codecDisplayName(analysis.audioCodec) : 'None'}
              sub={
                analysis.hasAudio
                  ? [
                      audioChannelsLabel(analysis.audioChannels),
                      analysis.audioSampleRate ? `${analysis.audioSampleRate} Hz` : null,
                      analysis.audioBitrate ? formatBitrate(analysis.audioBitrate) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'video-only source · export will be silent'
              }
            />
          </div>

          <div className="eyebrow" style={{ marginTop: 22 }}>
            Colour, container &amp; tags
          </div>
          <dl className="detail-list" style={{ marginTop: 8 }}>
            <div className="detail-row">
              <dt>Container</dt>
              <dd>{analysis.container || containerDisplayName(undefined)}</dd>
            </div>
            <div className="detail-row">
              <dt>Pixel format</dt>
              <dd>{analysis.pixFmt ?? 'Not signalled'}</dd>
            </div>
            <div className="detail-row">
              <dt>Colour transfer</dt>
              <dd>{transferDisplayName(analysis.colorTransfer, analysis.hdr)}</dd>
            </div>
            <div className="detail-row">
              <dt>Colour primaries</dt>
              <dd>{primariesDisplayName(analysis.colorPrimaries)}</dd>
            </div>
            <div className="detail-row">
              <dt>Matrix / colour space</dt>
              <dd>{matrixDisplayName(analysis.colorSpace)}</dd>
            </div>
            <div className="detail-row">
              <dt>HDR signal</dt>
              <dd>{analysis.hdr ? 'Yes — HDR transfer function found' : 'No — treated as SDR'}</dd>
            </div>
            <div className="detail-row">
              <dt>Rotation metadata</dt>
              <dd>{analysis.rotation !== 0 ? `${analysis.rotation}°` : 'None'}</dd>
            </div>
            <div className="detail-row">
              <dt>Audio layout</dt>
              <dd>
                {analysis.hasAudio
                  ? `${audioChannelsLabel(analysis.audioChannels)} · ${
                      analysis.audioSampleRate ? `${analysis.audioSampleRate} Hz` : 'sample rate unknown'
                    } · ${formatBitrate(analysis.audioBitrate)}`
                  : 'No audio track found'}
              </dd>
            </div>
          </dl>

          <details style={{ marginTop: 16 }}>
            <summary className="text-link" style={{ cursor: 'pointer', listStyle: 'none' }}>
              View raw FFmpeg report ({analysis.rawLog.split('\n').length} lines)
            </summary>
            <pre className="log" style={{ marginTop: 10 }}>
              {analysis.rawLog}
            </pre>
          </details>

          <p className="analysis-panel__note">
            These values are measured directly from the file. They describe what the source contains — not how good
            the picture looks. Instagram still re-encodes every upload at its own settings.
          </p>
        </section>

        <section className="glass card analysis-panel" aria-labelledby="readiness-title">
          <div className="analysis-panel__head">
            <h2 id="readiness-title">Readiness for Instagram</h2>
            <Badge tone="estimate" title="Derived from measured values using fixed rules and thresholds">
              Derived
            </Badge>
          </div>

          <div className="readiness">
            {readiness.map((item, index) => (
              <div key={`${item.kind}-${index}`} className={`readiness__item readiness__item--${item.kind}`}>
                <ReadinessIcon kind={item.kind} />
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
              </div>
            ))}
          </div>

          {density ? (
            <div className="quality-read">
              <div className="quality-read__head">
                <span>Bitrate density · bits / pixel / frame</span>
                <Badge tone="estimate">Heuristic</Badge>
              </div>
              <div className="quality-read__value">
                {density.measured ? density.label : 'Unavailable'}
                {density.measured ? (
                  <span style={{ fontFamily: 'var(--font-ui)', fontSize: 11, color: 'var(--text-tertiary)', marginLeft: 8 }}>
                    {density.bpp.toFixed(3)} bpp
                  </span>
                ) : null}
              </div>
              <div
                className="quality-read__bar"
                role="img"
                aria-label={`Density level ${density.level} of 5: ${density.label}`}
              >
                {[1, 2, 3, 4, 5].map((segment) => (
                  <span key={segment} className={`quality-read__seg${segment <= density.level ? ' is-on' : ''}`} />
                ))}
              </div>
              <div className="quality-read__note">
                {density.note} This is a compression-density heuristic based on measured bitrate — not an aesthetic
                quality score.
              </div>
            </div>
          ) : null}

          <div className="info-strip" style={{ marginTop: 16 }}>
            <Info size={14} aria-hidden="true" />
            <div>
              Readiness guidance is derived from these measurements with fixed rules. The Compare screen shows what
              actually changed after a local export.
            </div>
          </div>
        </section>
      </div>

      <div className="row between wrap gap-12" style={{ marginTop: 16 }}>
        <div className="row gap-8 tiny dim wrap">
          <BadgeCheck size={14} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
          Measured locally by FFmpeg · {colourSummary(analysis)} · analysed {new Date(analysis.analyzedAt).toLocaleTimeString()}
        </div>
        <div className="row gap-8 wrap">
          <button type="button" className="btn btn--secondary btn--sm" onClick={runAnalysis}>
            <RotateCw size={13} aria-hidden="true" /> Re-run analysis
          </button>
          <a className="btn btn--primary btn--sm" href={routeHref('optimize')} onClick={() => feedback('tap')}>
            <WandSparkles size={14} aria-hidden="true" /> Continue to Optimize
          </a>
        </div>
      </div>

      <p className="page-footnote">
        Instagram re-encodes uploads at its own settings · InstaSharp never uploads your file · Not affiliated with Instagram or Meta
      </p>
    </div>
  );
}
