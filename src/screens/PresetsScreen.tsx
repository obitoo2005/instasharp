import { useState } from 'react';
import {
  Info,
  LayoutGrid,
  Lock,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { Field, Note, Segmented } from '../components/ui';
import {
  DEFAULT_PRESET_OVERRIDES,
  FRAMING_LABELS,
  PRESETS,
  QUALITY_LABELS,
  RESOLUTION_LABELS,
} from '../lib/constants';
import { feedback } from '../lib/feedback';
import { useAppStore } from '../lib/store';
import type { Framing, PresetOverride, QualityTier } from '../lib/types';

const QUALITY_OPTIONS: Array<{ value: QualityTier; label: string }> = [
  { value: 'high', label: QUALITY_LABELS.high.label },
  { value: 'balanced', label: QUALITY_LABELS.balanced.label },
  { value: 'smaller', label: QUALITY_LABELS.smaller.label },
];

const FRAMING_OPTIONS: Framing[] = ['fill', 'fit', 'blur'];
const RESOLUTION_OPTIONS: Array<PresetOverride['resolution']> = ['1080', '720', '1440'];

export function PresetsScreen() {
  const storedOverrides = useAppStore((state) => state.settings.presetOverrides);
  const updatePresetOverride = useAppStore((state) => state.updatePresetOverride);
  const resetPresetOverride = useAppStore((state) => state.resetPresetOverride);
  const resetAllPresetOverrides = useAppStore((state) => state.resetAllPresetOverrides);
  const showToast = useAppStore((state) => state.showToast);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const overridesFor = (presetId: (typeof PRESETS)[number]['id']): PresetOverride =>
    storedOverrides[presetId] ?? DEFAULT_PRESET_OVERRIDES[presetId];

  const customizedIds = PRESETS.filter((preset) => {
    const current = overridesFor(preset.id);
    const baseline = DEFAULT_PRESET_OVERRIDES[preset.id];
    return (
      current.quality !== baseline.quality ||
      current.framing !== baseline.framing ||
      current.resolution !== baseline.resolution
    );
  }).map((preset) => preset.id);

  const handleResetAll = () => {
    resetAllPresetOverrides();
    setConfirmResetAll(false);
    showToast('success', 'All five presets are back to their built-in defaults.');
    feedback('success');
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Library"
        title={
          <>
            Tune your <em>presets.</em>
          </>
        }
        lede="Smart Optimize starts from these tuned defaults for each Instagram destination. Adjust quality, framing and resolution target once, and every future project that uses the preset picks them up automatically."
      >
        {confirmResetAll ? (
          <>
            <span className="tiny" style={{ color: 'var(--warning-400)', alignSelf: 'center' }}>
              Reset all {customizedIds.length} customized presets?
            </span>
            <button type="button" className="btn btn--danger btn--sm" onClick={handleResetAll}>
              <RotateCcw size={14} aria-hidden="true" /> Yes, reset all
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmResetAll(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              setConfirmResetAll(true);
              feedback('tap');
            }}
            disabled={customizedIds.length === 0}
          >
            <RotateCcw size={14} aria-hidden="true" /> Reset all presets
          </button>
        )}
      </PageHead>

      <div className="stack gap-16">
        <section className="glass card" style={{ padding: 20 }} aria-labelledby="presets-how-title">
          <div className="row gap-12 wrap" style={{ alignItems: 'flex-start' }}>
            <span className="avatar avatar--gold" aria-hidden="true">
              <Sparkles size={16} />
            </span>
            <div className="grow" style={{ minWidth: 'min(100%, 320px)' }}>
              <div className="card-title" id="presets-how-title">
                How tuned presets work
              </div>
              <p className="small dim" style={{ marginTop: 4, lineHeight: 1.65, maxWidth: '78ch' }}>
                Each preset sets the destination canvas (ratio and full-size target). Your tuning supplies the default{' '}
                <strong style={{ color: 'var(--silver-200)' }}>quality</strong>,{' '}
                <strong style={{ color: 'var(--silver-200)' }}>framing</strong> and{' '}
                <strong style={{ color: 'var(--silver-200)' }}>resolution target</strong> when Smart Optimize builds a
                plan. The canvas still adapts to each source so the picture is never upscaled, and bitrate ceilings stay
                automatic.
              </p>
              <div className="row wrap gap-8" style={{ marginTop: 10 }}>
                <span className="chip chip--gold">
                  <WandSparkles size={12} aria-hidden="true" /> {customizedIds.length} of {PRESETS.length} presets
                  customized
                </span>
                <span className="chip">
                  <Lock size={12} aria-hidden="true" /> Saved only on this device
                </span>
                <span className="chip chip--muted">
                  <ShieldCheck size={12} aria-hidden="true" /> Originals never touched
                </span>
              </div>
            </div>
            <a className="btn btn--ghost btn--sm" href="#/optimize">
              <SlidersHorizontal size={14} aria-hidden="true" /> Open Optimize
            </a>
          </div>
        </section>

        <div className="preset-editor-grid">
          {PRESETS.map((preset) => {
            const override = overridesFor(preset.id);
            const baseline = DEFAULT_PRESET_OVERRIDES[preset.id];
            const customized =
              override.quality !== baseline.quality ||
              override.framing !== baseline.framing ||
              override.resolution !== baseline.resolution;

            const change = (partial: Partial<PresetOverride>) => {
              updatePresetOverride(preset.id, partial);
              feedback('tap');
            };

            return (
              <section
                key={preset.id}
                className="glass card preset-editor"
                aria-labelledby={`preset-title-${preset.id}`}
              >
                <div className="preset-editor__head">
                  <div style={{ minWidth: 0 }}>
                    <h2 className="preset-editor__title" id={`preset-title-${preset.id}`}>
                      {preset.name}
                    </h2>
                    <div className="preset-editor__ratio" style={{ marginTop: 5 }}>
                      {preset.ratio} · {preset.tagline}
                    </div>
                    <p className="small dim" style={{ marginTop: 6, lineHeight: 1.55 }}>
                      {preset.description}
                    </p>
                  </div>
                  <div
                    className="preset-editor__dims"
                    aria-label={`Full-size canvas ${preset.width} by ${preset.height}`}
                  >
                    <span>{preset.width}</span>
                    <span>× {preset.height}</span>
                  </div>
                </div>

                <div className="preset-editor__fields">
                  <div style={{ gridColumn: '1 / -1' }}>
                    <Field
                      label="Default quality"
                      hint={`${QUALITY_LABELS[override.quality].description} Encoder CRF ${QUALITY_LABELS[override.quality].crf}.`}
                    >
                      <Segmented
                        block
                        label={`Default quality for ${preset.name}`}
                        value={override.quality}
                        options={QUALITY_OPTIONS}
                        onChange={(quality) => change({ quality })}
                      />
                    </Field>
                  </div>

                  <Field
                    label="Default framing"
                    htmlFor={`preset-framing-${preset.id}`}
                    hint={FRAMING_LABELS[override.framing].description}
                  >
                    <select
                      id={`preset-framing-${preset.id}`}
                      className="select"
                      value={override.framing}
                      onChange={(event) => change({ framing: event.target.value as Framing })}
                    >
                      {FRAMING_OPTIONS.map((framing) => (
                        <option key={framing} value={framing}>
                          {FRAMING_LABELS[framing].label}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    label="Resolution target"
                    htmlFor={`preset-resolution-${preset.id}`}
                    hint="Short-edge target. Never upscales beyond the measured source."
                  >
                    <select
                      id={`preset-resolution-${preset.id}`}
                      className="select"
                      value={override.resolution}
                      onChange={(event) =>
                        change({ resolution: event.target.value as PresetOverride['resolution'] })
                      }
                    >
                      {RESOLUTION_OPTIONS.map((resolution) => (
                        <option key={resolution} value={resolution}>
                          {RESOLUTION_LABELS[resolution]} short edge
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <div className="preset-editor__foot">
                  <span className="row gap-6" style={{ minWidth: 0 }}>
                    <span
                      className="dot"
                      style={{
                        color: customized ? 'var(--champagne-400)' : 'var(--text-tertiary)',
                        boxShadow: 'none',
                      }}
                      aria-hidden="true"
                    />
                    <span>
                      {customized
                        ? `Customized · ${QUALITY_LABELS[override.quality].label} · ${FRAMING_LABELS[override.framing].short} · ${override.resolution}p`
                        : 'Using the built-in default tuning'}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => {
                      resetPresetOverride(preset.id);
                      showToast('info', `${preset.name} reset to its built-in defaults.`);
                      feedback('tap');
                    }}
                    disabled={!customized}
                    aria-label={`Reset ${preset.name} to built-in defaults`}
                  >
                    <RotateCcw size={13} aria-hidden="true" /> Reset
                  </button>
                </div>
              </section>
            );
          })}
        </div>

        <section className="glass card" style={{ padding: 20 }} aria-labelledby="presets-manual-title">
          <div className="row between wrap gap-12">
            <div className="row gap-12" style={{ alignItems: 'flex-start' }}>
              <span className="avatar" aria-hidden="true">
                <LayoutGrid size={16} />
              </span>
              <div>
                <div className="card-title" id="presets-manual-title">
                  Need a one-off ratio, frame rate or codec?
                </div>
                <p className="small dim" style={{ marginTop: 4, lineHeight: 1.6, maxWidth: '72ch' }}>
                  Presets are the Smart Optimize starting point. For a custom aspect ratio, 30/60 fps conversion,
                  HEVC or VP9, a specific audio bitrate or a custom peak-bitrate ceiling, switch Optimize to{' '}
                  <strong style={{ color: 'var(--silver-200)' }}>Manual</strong> for that project. Manual overrides
                  never change these saved preset tunings.
                </p>
              </div>
            </div>
            <a className="btn btn--secondary btn--sm" href="#/optimize">
              <SlidersHorizontal size={14} aria-hidden="true" /> Choose Manual in Optimize
            </a>
          </div>
        </section>

        <Note tone="gold" icon={<Info size={15} aria-hidden="true" />}>
          <strong>Presets are InstaSharp’s practical guidance, not official Instagram specifications.</strong> Instagram
          still re-encodes every upload with its own current settings. These tunings shape the strongest practical file
          you hand to it — they do not guarantee how Instagram will process it.
        </Note>
      </div>

      <p className="page-footnote">
        Preset tuning is stored in this browser only · No account or sync · InstaSharp · Every Frame. Every Detail.
      </p>
    </div>
  );
}
