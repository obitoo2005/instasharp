import { useState } from 'react';
import {
  Clapperboard,
  Film,
  History,
  Info,
  Lock,
  ScanLine,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  WandSparkles,
  X,
} from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { PageHead } from '../components/PageHead';
import { ChevronLink, Chip } from '../components/ui';
import { MAX_FILE_BYTES, WARN_FILE_BYTES } from '../lib/constants';
import { feedback } from '../lib/feedback';
import { formatBytes, formatDateTime, formatDuration, formatFps } from '../lib/format';
import { analyzeSource, generateSampleClip } from '../lib/pipeline';
import { routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';
import { captureThumbnail, readVideoMetadata } from '../lib/thumbnail';
import type { SourceVideo } from '../lib/types';

function formatFromName(name: string, mime: string): string {
  const ext = name.includes('.') ? name.split('.').pop() : '';
  if (ext) return ext.toUpperCase();
  return mime || 'VIDEO';
}

function measuredLine(analysis: ReturnType<typeof useAppStore.getState>['analysis']): string {
  if (!analysis) return '';
  const parts = [`${analysis.displayWidth}×${analysis.displayHeight}`];
  if (analysis.fps > 0) parts.push(`${formatFps(analysis.fps)} fps`);
  if (analysis.duration > 0) parts.push(formatDuration(analysis.duration));
  return parts.join(' · ');
}

export function UploadScreen() {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const analysisState = useAppStore((state) => state.analysisState);
  const analysisError = useAppStore((state) => state.analysisError);
  const engine = useAppStore((state) => state.engine);
  const setSource = useAppStore((state) => state.setSource);
  const clearSource = useAppStore((state) => state.clearSource);
  const showToast = useAppStore((state) => state.showToast);
  const [busy, setBusy] = useState<'file' | 'sample' | null>(null);
  const [busyLabel, setBusyLabel] = useState('');

  const ingest = async (file: File, fromSample: boolean) => {
    setBusy(fromSample ? 'sample' : 'file');
    setBusyLabel(fromSample ? 'Generating a 3-second test clip on this device…' : 'Reading video details…');
    try {
      let meta = { width: 0, height: 0, duration: 0 };
      let previewable = true;
      try {
        meta = await readVideoMetadata(file);
      } catch {
        previewable = false;
        useAppStore
          .getState()
          .showToast(
            'info',
            'Your browser can’t preview this container, but FFmpeg can still inspect it locally.',
          );
      }

      const url = URL.createObjectURL(file);
      let thumbnail: string | undefined;
      if (previewable) {
        setBusyLabel('Capturing a poster frame…');
        const at = meta.duration > 0 ? Math.min(1.4, Math.max(0.1, meta.duration * 0.2)) : 0.3;
        thumbnail = await captureThumbnail(url, at, 480, 480).catch(() => undefined);
      }

      const next: SourceVideo = {
        file,
        url,
        name: file.name || 'video',
        size: file.size,
        mime: file.type || 'unknown',
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        thumbnail,
        addedAt: Date.now(),
      };

      setSource(next);
      feedback('success');
      showToast('success', fromSample ? 'Test clip generated on this device.' : `${next.name} added locally.`);

      if (useAppStore.getState().settings.autoAnalyze) {
        // Analysis continues on the Analyze screen so the user sees live status
        // and a clear retry path if this file cannot be decoded.
        window.location.hash = routeHref('analyze');
        void analyzeSource(next).then((result) => {
          const state = useAppStore.getState();
          if (state.source?.url !== next.url) return;
          if (result) {
            feedback('success');
          } else {
            showToast('error', state.analysisError ?? 'The video could not be analyzed.');
            feedback('error');
          }
        });
      }
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'The video could not be added.');
      feedback('error');
    } finally {
      setBusy(null);
      setBusyLabel('');
    }
  };

  const handleFile = (file: File) => {
    if (busy) return;
    feedback('tap');
    void ingest(file, false);
  };

  const handleSample = async () => {
    if (busy) return;
    feedback('tap');
    setBusy('sample');
    setBusyLabel('Generating a 3-second test clip on this device…');
    try {
      const file = await generateSampleClip();
      await ingest(file, true);
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'The sample clip could not be generated.');
      feedback('error');
      setBusy(null);
      setBusyLabel('');
    }
  };

  const runAnalysisNow = () => {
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

  const removeSource = () => {
    clearSource();
    feedback('tap');
    showToast('info', 'Source removed. Nothing was saved or uploaded.');
  };

  const portrait = Boolean(source && source.width > 0 && source.height > 0 && source.height >= source.width);
  const frameStyle = {
    aspectRatio: source && source.width > 0 && source.height > 0 ? `${source.width} / ${source.height}` : '16 / 9',
    width: source && source.width > 0 ? (portrait ? 'min(100%, 250px)' : '100%') : '100%',
    maxWidth: '100%',
    margin: '0 auto',
  };

  const analysisLoading = analysisState === 'loading';
  const canAnalyze = Boolean(source) && !analysisLoading && !busy;

  return (
    <div className="page">
      <PageHead
        eyebrow="Step 01 · Import"
        title={
          <>
            Bring in your <em>footage.</em>
          </>
        }
        lede="Choose a clip from this device. InstaSharp reads it locally, measures what is really inside the file, and keeps your original untouched."
      >
        <a className="btn btn--ghost btn--sm" href={routeHref('history')}>
          <History size={14} aria-hidden="true" /> Export history
        </a>
      </PageHead>

      <div className="upload-layout">
        <div className="upload-main stack gap-16">
          <Dropzone
            onFile={handleFile}
            onReject={(message) => {
              showToast('error', message);
              feedback('error');
            }}
            onNotice={(message) => {
              showToast('info', message);
            }}
          />

          {busy ? (
            <div className="analysis-status" role="status" aria-live="polite">
              <span className="analysis-status__spinner" aria-hidden="true" />
              <span>
                {busyLabel}
                {busy === 'sample' ? ' The first run loads the 32 MB FFmpeg core once.' : ''}
              </span>
            </div>
          ) : (
            <div className="row between wrap gap-10">
              <span className="tiny dim">
                Prefer to see it work first? Generate a short synthetic test clip with FFmpeg on this device.
              </span>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleSample()} disabled={Boolean(busy)}>
                <Sparkles size={14} aria-hidden="true" /> Try a sample clip
              </button>
            </div>
          )}

          {source ? (
            <section className="upload-preview glass card" aria-labelledby="current-source-title">
              <div className="card-head">
                <div>
                  <div className="card-title" id="current-source-title">
                    Current source
                  </div>
                  <div className="card-sub">The original file is read-only and never modified.</div>
                </div>
                <Chip tone={analysisState === 'ready' ? 'success' : analysisState === 'error' ? 'danger' : 'muted'}>
                  {analysisState === 'ready' ? 'Measured' : analysisState === 'error' ? 'Needs attention' : analysisLoading ? 'Measuring…' : 'Imported'}
                </Chip>
              </div>

              {source.width > 0 ? (
                <div className="video-frame" style={frameStyle}>
                  <video
                    src={source.url}
                    controls
                    playsInline
                    preload="metadata"
                    poster={source.thumbnail}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                </div>
              ) : (
                <div
                  className="video-frame"
                  style={{ ...frameStyle, display: 'grid', placeItems: 'center', padding: 28, textAlign: 'center' }}
                >
                  <div className="stack" style={{ alignItems: 'center', gap: 8 }}>
                    <Film size={26} aria-hidden="true" />
                    <strong style={{ fontSize: 13, color: 'var(--silver-100)' }}>No in-browser preview for this container</strong>
                    <span className="tiny dim" style={{ maxWidth: '42ch' }}>
                      Chrome cannot play this format directly, but the local FFmpeg engine can still inspect and convert it.
                    </span>
                  </div>
                </div>
              )}

              <div className="source-meta">
                <Chip tone="gold">{formatFromName(source.name, source.mime)}</Chip>
                <Chip>{formatBytes(source.size)}</Chip>
                {source.width > 0 ? (
                  <Chip>
                    {source.width}×{source.height}
                  </Chip>
                ) : (
                  <Chip tone="muted">Dimensions via FFmpeg</Chip>
                )}
                {source.duration > 0 ? <Chip>{formatDuration(source.duration)}</Chip> : null}
                {source.mime !== 'unknown' ? <Chip tone="muted">{source.mime}</Chip> : null}
              </div>

              <dl className="detail-list" style={{ marginTop: 14 }}>
                <div className="detail-row">
                  <dt>File name</dt>
                  <dd>{source.name}</dd>
                </div>
                <div className="detail-row">
                  <dt>Size</dt>
                  <dd>{formatBytes(source.size)}</dd>
                </div>
                <div className="detail-row">
                  <dt>Picture</dt>
                  <dd>
                    {source.width > 0
                      ? `${source.width}×${source.height} px${source.duration > 0 ? ` · ${formatDuration(source.duration)}` : ''}`
                      : 'Measured by FFmpeg on the Analyze screen'}
                  </dd>
                </div>
                <div className="detail-row">
                  <dt>Container reported</dt>
                  <dd>{source.mime === 'unknown' ? 'Not reported by browser' : source.mime}</dd>
                </div>
                <div className="detail-row">
                  <dt>Last modified</dt>
                  <dd>{source.file.lastModified ? formatDateTime(source.file.lastModified) : '—'}</dd>
                </div>
                <div className="detail-row">
                  <dt>Engine state</dt>
                  <dd>
                    {engine.status === 'ready'
                      ? `FFmpeg ${engine.capabilities?.version ?? ''} ready`
                      : engine.status === 'loading'
                        ? 'FFmpeg core loading…'
                        : engine.status === 'error'
                          ? 'FFmpeg failed to start'
                          : 'Starts automatically when needed'}
                  </dd>
                </div>
              </dl>

              {analysisLoading ? (
                <div className="analysis-status" role="status" aria-live="polite">
                  <span className="analysis-status__spinner" aria-hidden="true" />
                  <span>
                    {engine.status === 'loading'
                      ? `${engine.message} ${Math.round(engine.progress * 100)}%`
                      : 'FFmpeg is inspecting the file on this device…'}
                  </span>
                </div>
              ) : null}
              {analysisState === 'ready' && analysis ? (
                <div className="analysis-status analysis-status--ready">
                  <ScanLine size={14} aria-hidden="true" />
                  <span>Analysis ready — {measuredLine(analysis)}. Open Analyze for the full measured report.</span>
                </div>
              ) : null}
              {analysisState === 'error' ? (
                <div className="analysis-status analysis-status--error" role="alert">
                  <TriangleAlert size={14} aria-hidden="true" />
                  <span>{analysisError ?? 'FFmpeg could not read this file.'}</span>
                </div>
              ) : null}

              <div className="source-actions">
                {analysis ? (
                  <a className="btn btn--primary" href={routeHref('optimize')} onClick={() => feedback('tap')}>
                    <WandSparkles size={15} aria-hidden="true" /> Continue to Optimize
                  </a>
                ) : null}
                <button
                  type="button"
                  className={`btn ${analysis ? 'btn--secondary' : 'btn--primary'}`}
                  onClick={runAnalysisNow}
                  disabled={!canAnalyze}
                >
                  <ScanLine size={15} aria-hidden="true" />
                  {analysisLoading ? 'Analyzing…' : analysisState === 'error' ? 'Retry analysis' : analysis ? 'Re-analyze' : 'Analyze video'}
                </button>
                <a className="btn btn--ghost" href={routeHref('analyze')}>
                  Open Analyze
                </a>
                <button type="button" className="btn btn--ghost btn--danger" onClick={removeSource} disabled={busy !== null}>
                  <X size={15} aria-hidden="true" /> Remove source
                </button>
              </div>
            </section>
          ) : null}

          {source && analysisState === 'idle' && !busy ? (
            <div className="note">
              <Info size={15} aria-hidden="true" />
              <div>
                Auto-analysis is turned off in Settings. Your clip is loaded and ready — run the local FFmpeg measurement
                above whenever you want the report and optimization plan.
              </div>
            </div>
          ) : null}
        </div>

        <aside className="upload-side">
          <section className="glass card upload-tips" aria-labelledby="upload-tips-title">
            <h3 id="upload-tips-title">Tips for a clean import</h3>
            <div className="tip">
              <Sparkles size={14} aria-hidden="true" />
              <span>Start with your best copy. InstaSharp can preserve detail, but it can’t recover detail that was already lost.</span>
            </div>
            <div className="tip">
              <Clapperboard size={14} aria-hidden="true" />
              <span>Vertical 9:16 clips fit Reels and Stories. 4:5 or 1:1 canvases suit the feed.</span>
            </div>
            <div className="tip">
              <ScanLine size={14} aria-hidden="true" />
              <span>The first run loads a 32 MB FFmpeg core; your browser caches it for later sessions.</span>
            </div>
            <div className="tip">
              <Info size={14} aria-hidden="true" />
              <span>
                Files over {formatBytes(WARN_FILE_BYTES)} need extra memory and time. Anything over{' '}
                {formatBytes(MAX_FILE_BYTES)} is rejected before loading.
              </span>
            </div>
          </section>

          <section className="glass card" style={{ padding: 18 }} aria-labelledby="upload-local-title">
            <div className="row gap-8" style={{ marginBottom: 8 }}>
              <span className="avatar avatar--gold" aria-hidden="true">
                <Lock size={15} />
              </span>
              <strong id="upload-local-title" style={{ fontSize: 13, color: 'var(--silver-100)' }}>
                Local by design
              </strong>
            </div>
            <p className="small dim" style={{ lineHeight: 1.6 }}>
              Reading, measuring and encoding all happen inside this browser tab or app. There is no upload step, no
              account and no server copy of your footage.
            </p>
            <div style={{ marginTop: 10 }}>
              <ChevronLink href={routeHref('privacy')}>Read the privacy policy</ChevronLink>
            </div>
          </section>

          <section className="glass card" style={{ padding: 18 }} aria-labelledby="upload-supported-title">
            <div className="row gap-8" style={{ marginBottom: 10 }}>
              <ShieldCheck size={15} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
              <strong id="upload-supported-title" style={{ fontSize: 13, color: 'var(--silver-100)' }}>
                What the engine accepts
              </strong>
            </div>
            <p className="tiny dim" style={{ lineHeight: 1.65 }}>
              MP4, MOV, M4V, WebM, MKV, AVI, 3GP, MTS and TS files are decoded by the bundled FFmpeg core. Browsers
              preview some containers more readily than others; analysis does not depend on browser playback.
            </p>
          </section>
        </aside>
      </div>

      <p className="page-footnote">
        InstaSharp · Every Frame. Every Detail. · Originals stay on this device · Not affiliated with Instagram or Meta
      </p>
    </div>
  );
}
