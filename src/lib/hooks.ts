import { useCallback, useEffect, useMemo, useState } from 'react';
import { engine } from './engine';
import { getStorageInfo } from './history';
import { buildPlan } from './plan';
import type { EncodePlan, EngineState } from './types';
import { useAppStore } from './store';

/** The active encode plan derived from the current source, analysis and settings. */
export function usePlan(): EncodePlan | null {
  const source = useAppStore((state) => state.source);
  const analysis = useAppStore((state) => state.analysis);
  const settings = useAppStore((state) => state.planSettings);
  const overrides = useAppStore((state) => state.settings.presetOverrides);
  const capabilities = useAppStore((state) => state.engine.capabilities);

  return useMemo(() => {
    if (!source) return null;
    const width = source.width || analysis?.displayWidth || 1080;
    const height = source.height || analysis?.displayHeight || 1880;
    const duration = analysis?.duration || source.duration || 0;
    return buildPlan({
      source: { width, height, duration, size: source.size },
      analysis,
      settings,
      overrides,
      capabilities,
    });
  }, [source, analysis, settings, overrides, capabilities]);
}

/** Live engine state from the store (kept in sync by main.tsx). */
export function useEngine(): EngineState {
  return useAppStore((state) => state.engine);
}

/** Starts the on-device engine without blocking; errors land in engine state. */
export function warmEngine(): void {
  void engine.ensureLoaded().catch(() => undefined);
}

/** localStorage-free IndexedDB / quota estimate, refreshed on demand. */
export function useStorageInfo(refreshKey: unknown = 0): {
  info: Awaited<ReturnType<typeof getStorageInfo>> | null;
  refresh: () => void;
} {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof getStorageInfo>> | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void getStorageInfo().then((result) => {
      if (!cancelled) setInfo(result);
    });
    return () => {
      cancelled = true;
    };
  }, [tick, refreshKey]);

  const refresh = useCallback(() => setTick((value) => value + 1), []);
  return { info, refresh };
}

/** Re-renders on an interval while active (used for elapsed timers). */
export function useTicker(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [active, intervalMs]);
  return now;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}
