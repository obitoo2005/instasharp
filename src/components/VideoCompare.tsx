import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowLeftRight, Film, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { formatTimecode } from '../lib/format';
import { Segmented } from './ui';

type AudioSource = 'muted' | 'before' | 'after';
type CompareMode = 'slider' | 'side';

export interface VideoCompareProps {
  sourceUrl: string;
  outputUrl: string;
  outputWidth: number;
  outputHeight: number;
  duration: number;
  sourceThumbnail?: string;
  hasSourceAudio: boolean;
  hasOutputAudio: boolean;
}

/**
 * Two real <video> elements overlaid in one stage. The export sits on top and
 * is clipped from the left by the divider, so the left side shows the original
 * and the right side shows the export. Playback of the original follows the
 * export's clock so both pictures stay on the same frame.
 */
export function VideoCompare({
  sourceUrl,
  outputUrl,
  outputWidth,
  outputHeight,
  duration: initialDuration,
  sourceThumbnail,
  hasSourceAudio,
  hasOutputAudio,
}: VideoCompareProps) {
  const [mode, setMode] = useState<CompareMode>('slider');
  const [pos, setPos] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration || 0);
  const [audio, setAudio] = useState<AudioSource>('muted');
  const [beforeError, setBeforeError] = useState(false);
  const [afterError, setAfterError] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const beforeRef = useRef<HTMLVideoElement>(null);
  const afterRef = useRef<HTMLVideoElement>(null);

  const landscape = outputWidth > outputHeight;

  const audioOptions = useMemo<AudioSource[]>(() => {
    const options: AudioSource[] = ['muted'];
    if (hasOutputAudio && !afterError) options.push('after');
    if (hasSourceAudio && !beforeError) options.push('before');
    return options;
  }, [hasOutputAudio, hasSourceAudio, beforeError, afterError]);

  // If an error removes the selected audio source, fall back to muted.
  useEffect(() => {
    if (!audioOptions.includes(audio)) setAudio('muted');
  }, [audio, audioOptions]);

  useEffect(() => {
    const before = beforeRef.current;
    const after = afterRef.current;
    if (before) before.muted = audio !== 'before';
    if (after) after.muted = audio !== 'after';
  }, [audio, mode, beforeError, afterError]);

  // Pause both players when leaving slider mode or unmounting.
  useEffect(() => {
    if (mode !== 'slider') {
      beforeRef.current?.pause();
      afterRef.current?.pause();
      setPlaying(false);
    }
    return () => {
      beforeRef.current?.pause();
      afterRef.current?.pause();
    };
  }, [mode]);

  const readDuration = useCallback(() => {
    const values = [beforeRef.current?.duration, afterRef.current?.duration, initialDuration].filter(
      (value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0,
    );
    if (values.length > 0) setDuration(Math.max(...values));
  }, [initialDuration]);

  const seek = useCallback(
    (time: number) => {
      const next = Math.max(0, Math.min(duration || time, time));
      const after = afterRef.current;
      const before = beforeRef.current;
      if (after && !afterError) {
        try {
          after.currentTime = next;
        } catch {
          /* not seekable yet */
        }
      }
      if (before && !beforeError) {
        try {
          before.currentTime = next;
        } catch {
          /* not seekable yet */
        }
      }
      setCurrentTime(next);
    },
    [duration, afterError, beforeError],
  );

  const play = useCallback(async () => {
    const before = beforeRef.current;
    const after = afterRef.current;
    if (before && !beforeError) before.muted = audio !== 'before';
    if (after && !afterError) after.muted = audio !== 'after';

    let started = false;
    if (after && !afterError) {
      if (before && !beforeError) {
        try {
          before.currentTime = after.currentTime;
        } catch {
          /* ignore */
        }
      }
      try {
        await after.play();
        started = true;
      } catch {
        /* autoplay or decode refused */
      }
    }
    if (before && !beforeError) {
      try {
        await before.play();
        started = true;
      } catch {
        /* ignore */
      }
    }
    setPlaying(started);
  }, [audio, beforeError, afterError]);

  const pause = useCallback(() => {
    beforeRef.current?.pause();
    afterRef.current?.pause();
    setPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (playing) pause();
    else void play();
  }, [playing, pause, play]);

  const restart = useCallback(() => {
    pause();
    seek(0);
    void play();
  }, [pause, seek, play]);

  const handleAfterTime = useCallback(() => {
    const after = afterRef.current;
    if (!after) return;
    setCurrentTime(after.currentTime);
    const before = beforeRef.current;
    if (before && !beforeError && !after.paused) {
      if (Math.abs(before.currentTime - after.currentTime) > 0.14) {
        try {
          before.currentTime = after.currentTime;
        } catch {
          /* ignore */
        }
      }
      if (before.paused) void before.play().catch(() => undefined);
    }
  }, [beforeError]);

  const handleBeforeTime = useCallback(() => {
    // Only drive the clock from the original if the export preview failed.
    if (!afterError) return;
    const before = beforeRef.current;
    if (!before) return;
    setCurrentTime(before.currentTime);
  }, [afterError]);

  const updateFromPointer = useCallback((clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = (clientX - rect.left) / rect.width;
    setPos(Math.round(Math.max(3, Math.min(97, ratio * 100))));
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (mode !== 'slider') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateFromPointer(event.clientX);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromPointer(event.clientX);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer capture already released */
    }
  };

  const onGripKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 10 : 2;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setPos((value) => Math.max(3, value - step));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setPos((value) => Math.min(97, value + step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setPos(3);
    } else if (event.key === 'End') {
      event.preventDefault();
      setPos(97);
    }
  };

  const cycleAudio = () => {
    if (audioOptions.length === 0) return;
    const index = audioOptions.indexOf(audio);
    setAudio(audioOptions[(index + 1) % audioOptions.length]);
  };

  const audioLabel = audio === 'muted' ? 'Sound off' : audio === 'after' ? 'Export audio' : 'Original audio';
  const progress = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  const stageStyle = {
    '--compare-pos': `${pos}%`,
    aspectRatio: 'auto',
    width: '100%',
    height: 'min(58vh, 560px)',
    maxHeight: 'none',
    maxWidth: landscape ? 820 : 460,
    margin: '0 auto',
    cursor: dragging ? 'grabbing' : 'ew-resize',
  } as CSSProperties;

  const beforeFallback = (
    <div className="compare-fallback compare-stage__before">
      {sourceThumbnail ? (
        <img src={sourceThumbnail} alt="Original preview unavailable — poster frame" />
      ) : (
        <div className="compare-fallback__msg">
          <Film size={20} aria-hidden="true" />
          <span>Original can’t be previewed in this browser</span>
        </div>
      )}
    </div>
  );

  const afterFallback = (
    <div className="compare-fallback compare-stage__after">
      <div className="compare-fallback__msg">
        <Film size={20} aria-hidden="true" />
        <span>Export preview unavailable in this browser</span>
      </div>
    </div>
  );

  return (
    <div className="glass card compare-card">
      <div className="compare-toolbar">
        <div>
          <h2 className="card-title">Before &amp; after</h2>
          <div className="card-sub">
            {mode === 'slider'
              ? 'Drag the gold divider. Both players follow the export’s clock.'
              : 'Two independent players — pause one to inspect the other.'}
          </div>
        </div>
        <Segmented
          label="Comparison layout"
          value={mode}
          onChange={(next) => setMode(next)}
          options={[
            { value: 'slider', label: 'Slider' },
            { value: 'side', label: 'Side by side' },
          ]}
        />
      </div>

      {mode === 'slider' ? (
        <>
          <div
            className="compare-stage"
            ref={stageRef}
            style={stageStyle}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {beforeError ? (
              beforeFallback
            ) : (
              <video
                ref={beforeRef}
                className="compare-stage__before"
                src={sourceUrl}
                muted
                playsInline
                preload="auto"
                loop
                onLoadedMetadata={readDuration}
                onTimeUpdate={handleBeforeTime}
                onError={() => setBeforeError(true)}
                style={{ pointerEvents: 'none' }}
              />
            )}
            {afterError ? (
              afterFallback
            ) : (
              <video
                ref={afterRef}
                className="compare-stage__after"
                src={outputUrl}
                muted
                playsInline
                preload="auto"
                loop
                onLoadedMetadata={readDuration}
                onTimeUpdate={handleAfterTime}
                onError={() => setAfterError(true)}
                style={{ pointerEvents: 'none' }}
              />
            )}
            <span className="compare-label compare-label--before">Original</span>
            <span className="compare-label compare-label--after">Export</span>
            <div className="compare-handle" style={{ left: `${pos}%` }} aria-hidden="true">
              <button
                type="button"
                className="compare-handle__grip"
                role="slider"
                tabIndex={0}
                aria-label="Comparison divider between original and export"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pos}
                aria-valuetext={`${pos}% original on the left, ${100 - pos}% export on the right`}
                onKeyDown={onGripKeyDown}
              >
                <ArrowLeftRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="compare-controls">
            <button
              type="button"
              className="btn btn--primary btn--icon btn--round"
              onClick={togglePlay}
              aria-label={playing ? 'Pause preview' : 'Play preview'}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--icon btn--round"
              onClick={restart}
              aria-label="Restart preview from the beginning"
            >
              <RotateCcw size={15} />
            </button>
            <span className="mono small compare-time" aria-hidden="true">
              {formatTimecode(currentTime)} / {formatTimecode(duration)}
            </span>
            <input
              type="range"
              className="range compare-scrub"
              min={0}
              max={Math.max(0.1, duration || 0.1)}
              step={0.01}
              value={Math.min(currentTime, duration || 0)}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label="Scrub preview time"
              style={{ '--range-progress': `${progress}%` } as CSSProperties}
            />
            {audioOptions.length > 1 ? (
              <button
                type="button"
                className="chip chip-button"
                onClick={cycleAudio}
                aria-label={`Preview audio: ${audioLabel}. Activate to switch.`}
                title="Switch which audio track plays in the preview"
              >
                {audio === 'muted' ? <VolumeX size={13} aria-hidden="true" /> : <Volume2 size={13} aria-hidden="true" />}
                <span>{audioLabel}</span>
              </button>
            ) : null}
          </div>
          {beforeError ? (
            <p className="tiny dim" style={{ marginTop: 10, textAlign: 'center' }}>
              Your browser’s decoder cannot preview the original format, so a poster or placeholder is shown on
              the left. The export plays normally on the right.
            </p>
          ) : null}
        </>
      ) : (
        <div className="compare-grid">
          <div>
            <div
              className="video-frame"
              style={{ aspectRatio: `${outputWidth} / ${outputHeight}`, background: '#04060b' }}
            >
              <span className="video-frame__tag">Original</span>
              {beforeError ? (
                sourceThumbnail ? (
                  <img className="compare-frame-img" src={sourceThumbnail} alt="Original preview poster" />
                ) : (
                  <div className="compare-fallback">
                    <Film size={20} aria-hidden="true" />
                    <span>Original can’t be previewed here</span>
                  </div>
                )
              ) : (
                <video
                  src={sourceUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onError={() => setBeforeError(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              )}
            </div>
            <div className="tiny dim" style={{ marginTop: 8 }}>
              Original file · plays with your browser’s decoder
            </div>
          </div>
          <div>
            <div
              className="video-frame"
              style={{ aspectRatio: `${outputWidth} / ${outputHeight}`, background: '#04060b' }}
            >
              <span className="video-frame__tag video-frame__tag--gold">Export</span>
              <video
                src={outputUrl}
                controls
                playsInline
                preload="metadata"
                onError={() => setAfterError(true)}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <div className="tiny dim" style={{ marginTop: 8 }}>
              Export file · the exact clip saved by InstaSharp
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
