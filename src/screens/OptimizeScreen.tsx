import { useState } from 'react';
import {
  BadgeCheck,
  ChevronDown,
  Film,
  Info,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  TriangleAlert,
  WandSparkles,
} from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { Badge, ChevronLink, EmptyState, Field, FlowSteps, Note, Range, Segmented, Switch } from '../components/ui';
import {
  ASPECT_OPTIONS,
  CODEC_LABELS,
  DEFAULT_PRESET_OVERRIDES,
  FRAMING_LABELS,
  PRESETS,
  QUALITY_LABELS,
  RESOLUTION_LABELS,
} from '../lib/constants';
import { engine } from '../lib/engine';
import { feedback } from '../lib/feedback';
import { formatBitrate, formatBytes, formatDuration, formatFps } from '../lib/format';
import { usePlan } from '../lib/hooks';
import { analyzeSource, runOptimize } from '../lib/pipeline';
import { routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';
import type { AspectChoice, CodecId, FpsChoice, Framing, PlanSettings, QualityTier, ResolutionChoice } from '../lib/types';

const QUALITY_OPTIONS: Array<{ value: QualityTier; label: string }> = [
  { value: 'high', label: QUALITY_LABELS.high.label },
  { value: 'balanced', label: QUALITY_LABELS.balanced.label },
  { value: 'smaller', label: QUALITY_LABELS.smaller.label },
];

const FPS_OPTIONS: Array<{ value: FpsChoice; label: string }> = [
  { value: 'source', label: 'Original' },
  { value: 30, label: '30 FPS' },
  { value: 60, label: '60 FPS' },
];

const FRAMING_OPTIONS: Framing[] = ['fill', 'fit', 'blur'];

const RESOLUTION_OPTIONS: Array<{ value: ResolutionChoice; label: string }> = [
  { value: 'source', label: RESOLUTION_LABELS.source },
  { value: '1440', label: RESOLUTION_LABELS['1440'] },
  { value: '1080', label: RESOLUTION_LABELS['1080'] },
  { value: '720', label: RESOLUTION_LABELS['720'] },
];

const CODEC_OPTIONS: CodecId[] = ['h264', 'hevc', 'vp9'];

const AUDIO_OPTIONS: Array<{ value: PlanSettings['audioBitrate']; label: string }> = [
  { value: 128, label: '128 kbps' },
  { value: 192, label: '192 kbps' },
  { value: 256, label: '256 kbps' },
];

const ASPECT_HINTS: Record<AspectChoice, string> = {
  source: 'Keeps the measured source ratio — no extra crop or bars from the aspect choice.',
  '9:16': 'Forces a vertical 9:16 canvas; framing decides how the picture sits inside it.',
  '4:5': 'Forces a tall 4:5 feed canvas; framing decides how the picture sits inside it.',
  '1:1': 'Forces a square 1:1 canvas; framing decides how the picture sits inside it.',
  '16:9': 'Forces a wide 16:9 canvas; framing decides how the picture sits inside it.',
};

export function OptimizeScreen() {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const analysisState = useAppStore((state) => state.analysisState);
  const analysisError = useAppStore((state) => state.analysisError);
  const job = useAppStore((state) => state.job);
  const engineState = useAppStore((state) => state.engine);
  const planSettings = useAppStore((state) => state.planSettings);
  const presetOverrides = useAppStore((state) => state.settings.presetOverrides);
  const setPlanSettings = useAppStore((state) => state.setPlanSettings);
  const setPlanMode = useAppStore((state) => state.setPlanMode);
  const applyPreset = useAppStore((state) => state.applyPreset);
  const showToast = useAppStore((state) => state.showToast);
  const [showReasons, setShowReasons] = useState(false);
  const [reloading, setReloading] = useState(false);
  const plan = usePlan();

  const jobActive = Boolean(job && ['preparing', 'encoding', 'finalizing', 'analyzing'].includes(job.phase));
  const engineStarting = engineState.status === 'loading' || reloading;

  const update = (partial: Partial<PlanSettings>) => setPlanSettings(partial);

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
        showToast('success', 'Analysis complete — the encode plan is ready.');
      } else {
        feedback('error');
        showToast('error', after.analysisError ?? 'The video could not be analyzed.');
      }
    });
  };

  const handleStart = () => {
    const state = useAppStore.getState();
    if (!plan || !state.source || !state.analysis) return;
    if (state.engine.status === 'error' || jobActive || reloading) return;
    feedback('tap');
    void runOptimize(plan, state.source, state.analysis);
  };

  const reloadEngine = async () => {
    if (jobActive || reloading) return;
    setReloading(true);
    feedback('tap');
    try {
      engine.dispose();
      await engine.ensureLoaded();
      showToast('success', 'FFmpeg engine restarted on this device.');
      feedback('success');
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'The engine could not start.');
      feedback('error');
    } finally {
      setReloading(false);
    }
  };

  const head = (
    <PageHead
      eyebrow="Step 03 · Optimize"
      title={
        <>
          Shape it for <em>Instagram.</em>
        </>
      }
      lede="Pick a preset for Smart Optimize, or take manual control of every FFmpeg argument. The plan updates live before anything is encoded."
    />
  );

  const steps = <FlowSteps current={2} hasSource={Boolean(source)} hasOutput={false} />;

  if (!source) {
    return (
      <div className="page">
        {head}
        {steps}
        <section className="glass card" style={{ padding: 0 }}>
          <EmptyState
            icon={<SlidersHorizontal size={24} />}
            title="Nothing to optimize yet"
            description="Import a video first, then choose a preset or tune the canvas, quality and encoder yourself. Encoding happens locally and never touches your original."
            actionLabel="Import a video"
            href={routeHref('upload')}
          />
        </section>
        <p className="page-footnote">InstaSharp · Every Frame. Every Detail.</p>
      </div>
    );
  }

  if (!analysis || analysisState !== 'ready') {
    if (analysisState === 'loading') {
      return (
        <div className="page">
          {head}
          {steps}
          <section className="glass card analysis-panel" role="status" aria-live="polite">
            <div className="row gap-12" style={{ alignItems: 'flex-start' }}>
              <span className="analysis-status__spinner" style={{ width: 22, height: 22, marginTop: 2 }} aria-hidden="true" />
              <div>
                <div className="card-title">Measuring the source before planning…</div>
                <div className="card-sub">
                  Smart Optimize needs the real dimensions, frame rate and bitrate first. This takes a few seconds.
                </div>
              </div>
            </div>
            <div className="info-strip" style={{ marginTop: 16 }}>
              <Info size={14} aria-hidden="true" />
              <div>
                {engineState.status === 'loading'
                  ? `${engineState.message} ${Math.round(engineState.progress * 100)}%`
                  : 'FFmpeg is inspecting the file on this device.'}
              </div>
            </div>
          </section>
          <p className="page-footnote">Nothing is uploaded · your original file is unchanged</p>
        </div>
      );
    }

    return (
      <div className="page">
        {head}
        {steps}
        <section className="glass card analysis-panel">
          <div className="analysis-panel__head">
            <h2>{analysisState === 'error' ? 'Analysis needs another try' : 'Measure the source before optimizing'}</h2>
            <Badge tone="estimate">One step first</Badge>
          </div>
          <p className="small muted" style={{ lineHeight: 1.65, marginBottom: 14 }}>
            {analysisState === 'error'
              ? 'The last FFmpeg inspection did not finish, so there is no measured plan yet. Your source is still loaded and untouched.'
              : 'Smart Optimize builds its plan from measured values. Run the quick local FFmpeg inspection to unlock the canvas, quality and size estimate.'}
          </p>
          {analysisState === 'error' ? (
            <Note tone="danger" icon={<TriangleAlert size={15} aria-hidden="true" />}>
              <strong>FFmpeg reported:</strong> {analysisError ?? 'The file could not be read.'}
            </Note>
          ) : null}
          <div className="source-actions">
            <button type="button" className="btn btn--primary" onClick={runAnalysis}>
              <ScanLine size={15} aria-hidden="true" /> {analysisState === 'error' ? 'Retry analysis' : 'Analyze video'}
            </button>
            <a className="btn btn--secondary" href={routeHref('analyze')}>
              Open Analyze
            </a>
            <a className="btn btn--ghost" href={routeHref('upload')}>
              Change source
            </a>
          </div>
        </section>
        <p className="page-footnote">Nothing is uploaded · your original file is unchanged</p>
      </div>
    );
  }

  const capabilities = engineState.capabilities;
  const manual = planSettings.mode === 'manual';
  const colourLabel = plan
    ? plan.hdrSource
      ? plan.tonemap
        ? 'HDR → SDR tone-mapped'
        : 'HDR source · not tone-mapped'
      : analysis.wideGamut
        ? 'Wide gamut → SDR output'
        : 'SDR · BT.709 output'
    : '—';
  const startDisabled = !plan || engineState.status === 'error' || engineStarting || jobActive;
  const fpsHint =
    analysis.fps > 0
      ? `Source measures ${formatFps(analysis.fps)} fps. Choosing 60 fps on a slower source duplicates frames without adding motion detail.`
      : 'Frame rate was not signalled. “Original” keeps the source cadence; 30 or 60 fps converts to a constant rate.';
  const codecHint = capabilities
    ? CODEC_LABELS[planSettings.codec].detail
    : 'Encoder availability is probed when the engine starts. The plan falls back automatically if a codec is missing.';

  return (
    <div className="page">
      {head}
      {steps}

      <div className="optimize-layout">
        <div className="optimize-main">
          <section className="glass card optimize-panel" aria-labelledby="optimize-mode-title">
            <div className="optimize-panel__head">
              <div>
                <h2 id="optimize-mode-title">How should InstaSharp choose?</h2>
                <p>
                  {manual
                    ? 'Manual mode — every decision below feeds directly into the encode plan.'
                    : 'Smart mode — choose the destination; the preset recommends the rest.'}
                </p>
              </div>
              <Segmented
                label="Optimization mode"
                value={planSettings.mode}
                onChange={(mode) => {
                  if (mode !== planSettings.mode) {
                    setPlanMode(mode);
                    feedback('tap');
                  }
                }}
                options={[
                  { value: 'auto', label: 'Smart Optimize' },
                  { value: 'manual', label: 'Manual' },
                ]}
              />
            </div>

            {!manual ? (
              <>
                <div className="choice-grid" role="group" aria-label="Instagram preset for Smart Optimize">
                  {PRESETS.map((preset) => {
                    const override = presetOverrides[preset.id] ?? DEFAULT_PRESET_OVERRIDES[preset.id];
                    const active = planSettings.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`choice${active ? ' is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => {
                          if (!active) {
                            applyPreset(preset.id);
                            feedback('tap');
                          }
                        }}
                      >
                        <div className="choice__top">
                          <span className="choice__ratio" aria-hidden="true">
                            {preset.ratio}
                          </span>
                          {active ? (
                            <BadgeCheck size={16} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
                          ) : (
                            <span className="tiny dim">{preset.shortName}</span>
                          )}
                        </div>
                        <div>
                          <div className="choice__title">{preset.name}</div>
                          <div className="choice__meta" style={{ marginTop: 4, lineHeight: 1.5 }}>
                            {preset.width}×{preset.height} · {QUALITY_LABELS[override.quality].label} quality ·{' '}
                            {FRAMING_LABELS[override.framing].short} · {override.resolution}p
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="info-strip" style={{ marginTop: 14 }}>
                  <Info size={14} aria-hidden="true" />
                  <div>
                    Smart Optimize starts from this preset’s tuned defaults (quality, framing, resolution). It adapts the
                    canvas to your source and never upscales a smaller clip.{' '}
                    {plan ? `This clip becomes ${plan.width}×${plan.height} (${plan.aspectLabel}).` : ''}{' '}
                    <a href={routeHref('presets')} onClick={(event) => event.stopPropagation()}>
                      Tune preset defaults
                    </a>
                    .
                  </div>
                </div>
              </>
            ) : (
              <div className="info-strip">
                <Info size={14} aria-hidden="true" />
                <div>
                  Manual values started from your{' '}
                  <strong style={{ color: 'var(--silver-200)' }}>
                    {PRESETS.find((preset) => preset.id === planSettings.presetId)?.name ?? 'preset'}
                  </strong>{' '}
                  preset tuning. Switching back to Smart Optimize discards manual changes for this project and uses the
                  preset again.
                </div>
              </div>
            )}
          </section>

          {manual ? (
            <>
              <section className="glass card optimize-panel" aria-labelledby="manual-picture-title">
                <div className="optimize-panel__head">
                  <div>
                    <h2 id="manual-picture-title">Canvas &amp; quality</h2>
                    <p>Control the picture that FFmpeg builds. The plan card on the right updates instantly.</p>
                  </div>
                  <ChevronLink href={routeHref('presets')}>Edit preset defaults</ChevronLink>
                </div>

                <div className="field-grid">
                  <Field
                    label="Quality"
                    hint={`${QUALITY_LABELS[planSettings.quality].description} CRF ${QUALITY_LABELS[planSettings.quality].crf}.`}
                  >
                    <Segmented
                      block
                      label="Quality"
                      value={planSettings.quality}
                      options={QUALITY_OPTIONS}
                      onChange={(quality) => update({ quality })}
                    />
                  </Field>
                  <Field label="Frame rate" hint={fpsHint}>
                    <Segmented
                      block
                      label="Frame rate"
                      value={planSettings.fps}
                      options={FPS_OPTIONS}
                      onChange={(fps) => update({ fps })}
                    />
                  </Field>
                </div>

                <div className="field-grid" style={{ marginTop: 16 }}>
                  <Field label="Aspect ratio" htmlFor="manual-aspect" hint={ASPECT_HINTS[planSettings.aspect]}>
                    <select
                      id="manual-aspect"
                      className="select"
                      value={planSettings.aspect}
                      onChange={(event) => update({ aspect: event.target.value as AspectChoice })}
                    >
                      {ASPECT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="Target resolution"
                    htmlFor="manual-resolution"
                    hint="Caps the short edge. The canvas never grows beyond your source resolution."
                  >
                    <select
                      id="manual-resolution"
                      className="select"
                      value={planSettings.resolution}
                      onChange={(event) => update({ resolution: event.target.value as ResolutionChoice })}
                    >
                      {RESOLUTION_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <div style={{ marginTop: 16 }}>
                  <Field label="Framing" hint={FRAMING_LABELS[planSettings.framing].description}>
                    <div className="choice-grid" role="group" aria-label="Framing">
                      {FRAMING_OPTIONS.map((framing) => {
                        const active = planSettings.framing === framing;
                        return (
                          <button
                            key={framing}
                            type="button"
                            className={`choice${active ? ' is-active' : ''}`}
                            aria-pressed={active}
                            onClick={() => {
                              if (!active) {
                                update({ framing });
                                feedback('tap');
                              }
                            }}
                          >
                            <div className="choice__top">
                              <span className="choice__ratio" aria-hidden="true">
                                {FRAMING_LABELS[framing].short.toUpperCase()}
                              </span>
                              {active ? (
                                <BadgeCheck size={15} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
                              ) : null}
                            </div>
                            <div>
                              <div className="choice__title">{FRAMING_LABELS[framing].label}</div>
                              <div className="choice__meta" style={{ marginTop: 4, lineHeight: 1.5 }}>
                                {FRAMING_LABELS[framing].description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                </div>
              </section>

              <section className="glass card optimize-panel" aria-labelledby="manual-encoder-title">
                <div className="optimize-panel__head">
                  <div>
                    <h2 id="manual-encoder-title">Encoder &amp; audio</h2>
                    <p>Codec availability is probed from the bundled FFmpeg core on this device.</p>
                  </div>
                </div>

                <div className="field-grid">
                  <Field label="Video codec" htmlFor="manual-codec" hint={codecHint}>
                    <select
                      id="manual-codec"
                      className="select"
                      value={planSettings.codec}
                      onChange={(event) => update({ codec: event.target.value as CodecId })}
                    >
                      {CODEC_OPTIONS.map((codec) => {
                        const unavailable = Boolean(capabilities && !capabilities[codec]);
                        return (
                          <option key={codec} value={codec} disabled={unavailable}>
                            {CODEC_LABELS[codec].label} → {CODEC_LABELS[codec].format.toUpperCase()}
                            {unavailable ? ' — unavailable in this build' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </Field>
                  <Field
                    label="Audio bitrate"
                    hint={
                      analysis.hasAudio
                        ? 'AAC in MP4 and Opus in WebM. Channel layout is kept and the sample rate is standardised to 48 kHz.'
                        : 'No audio track was measured in this source, so the export will be silent.'
                    }
                  >
                    <Segmented
                      block
                      label="Audio bitrate"
                      value={planSettings.audioBitrate}
                      options={AUDIO_OPTIONS.map((option) => ({
                        ...option,
                        disabled: !analysis.hasAudio,
                      }))}
                      onChange={(audioBitrate) => update({ audioBitrate })}
                    />
                  </Field>
                </div>

                <div style={{ marginTop: 16 }}>
                  <Field
                    label="Peak video bitrate ceiling"
                    action={
                      <span className="row gap-8">
                        <span className="tiny tabular" style={{ color: planSettings.useCustomBitrate ? 'var(--champagne-300)' : 'var(--text-tertiary)' }}>
                          {planSettings.useCustomBitrate ? `${planSettings.bitrateCapMbps.toFixed(1)} Mbps` : 'Automatic'}
                        </span>
                        <Switch
                          checked={planSettings.useCustomBitrate}
                          onChange={(next) => {
                            update({ useCustomBitrate: next });
                            feedback('tap');
                          }}
                          label="Use a custom peak video bitrate ceiling"
                        />
                      </span>
                    }
                    hint={
                      planSettings.useCustomBitrate
                        ? 'CRF still controls quality; this only caps the peak bitrate. The encoder limits the cap to 1.2× the source bitrate so an already-compressed file is not inflated.'
                        : `Off: the ceiling is chosen from output size, frame rate and quality, never above 1.2× the source bitrate.${
                            plan ? ` Current ceiling: ${formatBitrate(plan.videoBitrateCap)}.` : ''
                          }`
                    }
                  >
                    {planSettings.useCustomBitrate ? (
                      <div>
                        <Range
                          value={planSettings.bitrateCapMbps}
                          min={2}
                          max={20}
                          step={0.5}
                          onChange={(bitrateCapMbps) => update({ bitrateCapMbps })}
                          label="Peak video bitrate ceiling in megabits per second"
                        />
                        <div className="range-scale">
                          <span>2 Mbps</span>
                          <span>{planSettings.bitrateCapMbps.toFixed(1)} Mbps ceiling</span>
                          <span>20 Mbps</span>
                        </div>
                      </div>
                    ) : null}
                  </Field>
                </div>
              </section>
            </>
          ) : null}

          {plan ? (
            <section className="glass card" style={{ padding: '10px 22px 16px' }}>
              <div className="advanced" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
                <button
                  type="button"
                  className="advanced__toggle"
                  aria-expanded={showReasons}
                  aria-controls="plan-reasons"
                  onClick={() => setShowReasons((value) => !value)}
                >
                  <span>
                    Why this plan? {plan.reasons.length} decisions · {plan.warnings.length}{' '}
                    {plan.warnings.length === 1 ? 'note' : 'notes'}
                  </span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
                {showReasons ? (
                  <div className="advanced__body" id="plan-reasons">
                    <div className="impact-list" style={{ marginTop: 0 }}>
                      {plan.reasons.map((reason, index) => (
                        <div className="impact" key={index}>
                          <BadgeCheck size={14} aria-hidden="true" />
                          <div>
                            <strong>{reason.title}</strong> — {reason.detail}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="optimize-side" aria-label="Encode plan">
          {plan ? (
            <section className="glass card plan-card" aria-labelledby="plan-title">
              <div className="plan-card__head">
                <span className="eyebrow" style={{ marginBottom: 0 }}>
                  Encode plan
                </span>
                <Badge tone="local">On-device</Badge>
              </div>
              <h2 id="plan-title" style={{ marginTop: 10, fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 400 }}>
                {plan.mode === 'auto' ? plan.presetName : 'Manual encode'}
              </h2>
              <div className="plan-dims">
                {plan.width}
                <span>×</span>
                {plan.height}
              </div>
              <div className="plan-aspect">
                {plan.aspectLabel} · {FRAMING_LABELS[plan.framing].short} framing · {QUALITY_LABELS[plan.quality].label} quality
              </div>

              <div className="plan-rows">
                <div className="plan-row">
                  <span>Format &amp; codec</span>
                  <strong>
                    {plan.format.toUpperCase()} · {CODEC_LABELS[plan.codec].label}
                  </strong>
                </div>
                <div className="plan-row">
                  <span>Quality</span>
                  <strong>
                    CRF {plan.crf} · {QUALITY_LABELS[plan.quality].label}
                  </strong>
                </div>
                <div className="plan-row">
                  <span>Frame rate</span>
                  <strong>
                    {formatFps(plan.fps)} fps{plan.fpsOverride ? ' · converted' : ''}
                  </strong>
                </div>
                <div className="plan-row">
                  <span>Audio</span>
                  <strong>
                    {plan.includeAudio
                      ? `${plan.audioCodec === 'aac' ? 'AAC' : 'Opus'} · ${plan.audioBitrate} kbps`
                      : 'Silent (no source audio)'}
                  </strong>
                </div>
                <div className="plan-row">
                  <span>Peak video bitrate</span>
                  <strong>≤ {formatBitrate(plan.videoBitrateCap)}</strong>
                </div>
                <div className="plan-row">
                  <span>Picture scale</span>
                  <strong>{Math.round(plan.scaleFactor * 100)}% of source</strong>
                </div>
                <div className="plan-row">
                  <span>Colour handling</span>
                  <strong>{colourLabel}</strong>
                </div>
                <div className="plan-row">
                  <span>Duration</span>
                  <strong>{formatDuration(plan.duration)}</strong>
                </div>
              </div>

              <div className="plan-estimate">
                <div>
                  <div className="plan-estimate__label">Estimated size</div>
                  <div className="tiny dim" style={{ marginTop: 4 }}>
                    avg ~
                    {formatBitrate(
                      plan.estimatedVideoBitrate + (plan.includeAudio ? plan.audioBitrate * 1000 : 0),
                    )}{' '}
                    total
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <Badge tone="estimate" title="Heuristic estimate from the plan, not a measured file size">
                    Estimate
                  </Badge>
                  <div className="plan-estimate__value" style={{ marginTop: 6 }}>
                    ~{formatBytes(plan.estimatedBytes)}
                  </div>
                </div>
              </div>

              <div className="plan-actions">
                {engineState.status === 'error' ? (
                  <Note tone="danger" icon={<TriangleAlert size={15} aria-hidden="true" />}>
                    <strong>Engine unavailable.</strong> {engineState.error ?? 'The FFmpeg core could not start.'}{' '}
                    <button
                      type="button"
                      className="text-link"
                      style={{ background: 'none', padding: 0 }}
                      onClick={() => void reloadEngine()}
                      disabled={reloading}
                    >
                      Try again
                    </button>
                  </Note>
                ) : null}
                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  onClick={handleStart}
                  disabled={startDisabled}
                >
                  {engineState.status === 'error' ? (
                    <TriangleAlert size={16} aria-hidden="true" />
                  ) : engineStarting ? (
                    <RefreshCw size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <WandSparkles size={16} aria-hidden="true" />
                  )}
                  {engineState.status === 'error'
                    ? 'Engine unavailable'
                    : engineStarting
                      ? 'Starting engine…'
                      : jobActive
                        ? 'Encoding in progress…'
                        : 'Start optimizing'}
                </button>
                <a className="btn btn--secondary btn--block" href={routeHref('analyze')}>
                  <ScanLine size={15} aria-hidden="true" /> Back to analysis
                </a>
              </div>

              <div className="plan-hint">
                Encodes locally in a Web Worker and can be cancelled while it runs. Keep the screen on. The size above is
                a heuristic until the real file exists.
              </div>

              {plan.warnings.length > 0 ? (
                <div
                  className="impact-list"
                  style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(255, 255, 255, 0.07)' }}
                >
                  {plan.warnings.map((warning, index) => (
                    <div className="impact" key={index}>
                      <TriangleAlert size={14} aria-hidden="true" />
                      <div>{warning}</div>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          <Note tone="gold" icon={<Info size={15} aria-hidden="true" />}>
            <strong>Instagram re-encodes every upload.</strong> This plan prepares the strongest practical file for that
            second pass. You will upload it yourself and choose “Upload at highest quality” in Instagram.
          </Note>

          <section className="glass card" style={{ padding: 18 }}>
            <div className="row gap-8" style={{ marginBottom: 8 }}>
              <Film size={15} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
              <strong style={{ fontSize: 13, color: 'var(--silver-100)' }}>Working from</strong>
            </div>
            <dl className="kv">
              <dt>Source</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{source.name}</dd>
              <dt>Measured</dt>
              <dd>
                {analysis.displayWidth}×{analysis.displayHeight}
              </dd>
              <dt>Frame rate</dt>
              <dd>{analysis.fps > 0 ? `${formatFps(analysis.fps)} fps` : 'Not signalled'}</dd>
              <dt>Bitrate</dt>
              <dd>{formatBitrate(analysis.overallBitrate)}</dd>
              <dt>Size</dt>
              <dd>{formatBytes(analysis.size)}</dd>
              <dt>Colour</dt>
              <dd>{analysis.hdr ? 'HDR source' : analysis.wideGamut ? 'Wide gamut' : 'SDR'}</dd>
            </dl>
          </section>
        </aside>
      </div>

      <p className="page-footnote">
        InstaSharp · Every Frame. Every Detail. · Encoding is real FFmpeg.wasm on this device · Originals are never overwritten
      </p>
    </div>
  );
}
