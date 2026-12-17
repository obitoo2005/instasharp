import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, Terminal, X } from 'lucide-react';
import { useTicker } from '../lib/hooks';
import { cancelOptimize } from '../lib/pipeline';
import { useAppStore } from '../lib/store';

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, ms) / 1000;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(totalSeconds < 10 ? 1 : 0)}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

const RUNNING_PHASES = new Set(['preparing', 'encoding', 'finalizing', 'analyzing']);

/**
 * Modal progress dialog for real FFmpeg work. Shows determinate progress once
 * the encoder reports it, the engine's download progress while loading the
 * core for the first time, and an expandable encoder log for transparency.
 */
export function ProgressOverlay() {
  const job = useAppStore((state) => state.job);
  const engine = useAppStore((state) => state.engine);
  const setJob = useAppStore((state) => state.setJob);
  const [showLogs, setShowLogs] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const phase = job?.phase ?? 'idle';
  const active = RUNNING_PHASES.has(phase);
  const isError = phase === 'error';
  const isCancelled = phase === 'cancelled';
  const isPreparing = phase === 'preparing';
  const now = useTicker(Boolean(active), 300);
  const visible = Boolean(job);

  useEffect(() => {
    if (!visible) return;
    setShowLogs(false);
    const focusTimer = window.setTimeout(() => cardRef.current?.focus(), 30);
    return () => window.clearTimeout(focusTimer);
    // Reset the log drawer whenever a new job phase begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === 'error', phase === 'cancelled', visible]);

  const logText = useMemo(() => {
    if (!job) return '';
    const lines = job.logs.slice(-48);
    return lines.length > 0 ? lines.join('\n') : 'Waiting for encoder output…';
  }, [job]);

  if (!job || phase === 'idle' || phase === 'done') return null;

  const elapsedMs = active ? Math.max(0, now - (job.startedAt ?? now)) : job.elapsedMs;
  const percent = Math.min(100, Math.max(0, Math.round(job.progress * 100)));
  const enginePercent = engine.status === 'loading' ? Math.round(engine.progress * 100) : 0;
  const preparingLabel =
    engine.status === 'loading'
      ? `${enginePercent}%`
      : job.progress > 0.02
        ? `${percent}%`
        : '···';
  const showCancel = active && job.cancellable;
  const heading = isError
    ? 'Encoding failed.'
    : isCancelled
      ? 'Optimization cancelled.'
      : isPreparing
        ? 'Preparing the encoder.'
        : phase === 'encoding'
          ? 'Encoding locally.'
          : 'Packaging your export.';

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="On-device video processing">
      <div className="overlay__card" ref={cardRef} tabIndex={-1} style={{ outline: 'none' }}>
        <div className="processing-head">
          <div
            className={`processing-icon${active ? ' processing-icon--spinning' : ''}`}
            style={isError ? { color: 'var(--danger-400)', borderColor: 'rgba(205,111,104,.3)', background: 'rgba(205,111,104,.1)' } : undefined}
            aria-hidden="true"
          >
            {isError ? <AlertTriangle size={20} /> : isCancelled ? <X size={20} /> : <RefreshCw size={20} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow" style={{ marginBottom: 7 }}>
              {isError ? 'Job stopped' : isCancelled ? 'Nothing was changed' : 'On-device engine'}
            </div>
            <div className="processing-title">{heading}</div>
          </div>
        </div>

        {active ? (
          <>
            <div className="row between" style={{ alignItems: 'flex-end', marginBottom: 12, gap: 12 }}>
              <div className="processing-percent" aria-hidden="true">
                {isPreparing ? preparingLabel : `${percent}%`}
              </div>
              <div className="dim tiny tabular" style={{ textAlign: 'right', lineHeight: 1.65 }}>
                {formatElapsed(elapsedMs)} elapsed
                <br />
                {phase === 'encoding'
                  ? 'FFmpeg.wasm · Web Worker'
                  : isPreparing
                    ? 'Loading encoder & input'
                    : 'Writing MP4 container'}
              </div>
            </div>
            <div
              className={`progress${isPreparing && job.progress <= 0.03 ? ' progress--indeterminate' : ''}`}
              role="progressbar"
              aria-label="Encoding progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={isPreparing && job.progress <= 0.03 ? undefined : percent}
            >
              <div
                className="progress__fill"
                style={isPreparing && job.progress <= 0.03 ? undefined : { width: `${Math.max(4, percent)}%` }}
              />
            </div>
            <p className="small muted" style={{ marginTop: 14, lineHeight: 1.6 }}>
              {isPreparing
                ? engine.status === 'loading'
                  ? `${engine.message} The 32 MB core is cached by the browser after the first run.`
                  : 'Copying your video into the engine’s in-memory file system. Nothing leaves this device.'
                : phase === 'encoding'
                  ? `${job.message} You can cancel at any time — your original file is untouched.`
                  : 'Finishing the container, fast-start flags and a local copy for History…'}
            </p>
            <div className="info-strip" style={{ marginTop: 14 }}>
              <AlertTriangle size={14} aria-hidden="true" />
              <div>
                Keep this tab or app in the foreground while encoding. Phones may pause background work; encoding
                speed depends on your device and clip length.
              </div>
            </div>
          </>
        ) : null}

        {isError ? (
          <>
            <p className="small muted" style={{ lineHeight: 1.6 }}>
              The encoder stopped before a usable file was produced. Your original is unchanged and nothing was
              uploaded.
            </p>
            {job.error ? (
              <div className="note note--danger" style={{ marginTop: 14 }}>
                <AlertTriangle size={15} aria-hidden="true" />
                <div>
                  <strong>FFmpeg reported:</strong> {job.error}
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {isCancelled ? (
          <p className="small muted" style={{ lineHeight: 1.6 }}>
            {job.message || 'The job was stopped on your request.'} No output was saved and your original file is
            exactly as it was. You can change the plan and start again whenever you like.
          </p>
        ) : null}

        {job.logs.length > 0 || active ? (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setShowLogs((value) => !value)}
              aria-expanded={showLogs}
            >
              <Terminal size={14} /> {showLogs ? 'Hide encoder log' : 'Show encoder log'}
            </button>
            {showLogs ? (
              <pre className="log" style={{ marginTop: 8 }} aria-label="Encoder log">
                {logText}
              </pre>
            ) : null}
          </div>
        ) : null}

        <div className="row gap-8" style={{ marginTop: 20, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {showCancel ? (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                cancelOptimize();
              }}
            >
              <X size={15} /> Cancel encoding
            </button>
          ) : null}
          {isError || isCancelled ? (
            <button type="button" className="btn btn--primary" onClick={() => setJob(null)}>
              Back to plan
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
