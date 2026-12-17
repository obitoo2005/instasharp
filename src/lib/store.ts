import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_PRESET_OVERRIDES,
  DEFAULT_SETTINGS,
  PRESET_BY_ID,
} from './constants';
import {
  clearHistoryBlobs,
  deleteHistoryBlob,
  loadHistoryThumb,
  requestPersistentStorage,
  saveHistoryBlob,
} from './history';
import type {
  Analysis,
  AspectChoice,
  EngineState,
  HistoryEntry,
  JobState,
  OutputVideo,
  PlanSettings,
  PresetId,
  PresetOverride,
  Settings,
  SourceVideo,
  ToastKind,
  ToastMessage,
} from './types';

export type AnalysisState = 'idle' | 'loading' | 'ready' | 'error';

export const DEFAULT_PLAN_SETTINGS: PlanSettings = {
  mode: 'auto',
  presetId: 'reels',
  quality: 'balanced',
  framing: 'fill',
  resolution: '1080',
  fps: 'source',
  aspect: 'source',
  useCustomBitrate: false,
  bitrateCapMbps: 8,
  audioBitrate: 192,
  codec: 'h264',
};

const MAX_STORED_BYTES = 400 * 1024 * 1024;
const MAX_HISTORY_ENTRIES = 60;

let toastCounter = 0;

export interface AppStore {
  source: SourceVideo | null;
  analysis: Analysis | null;
  analysisState: AnalysisState;
  analysisError: string | null;
  planSettings: PlanSettings;
  job: JobState | null;
  output: OutputVideo | null;
  engine: EngineState;
  settings: Settings;
  history: HistoryEntry[];
  toast: ToastMessage | null;

  setSource: (source: SourceVideo) => void;
  clearSource: () => void;
  newProject: () => void;
  setAnalysisState: (state: AnalysisState, error?: string | null) => void;
  setAnalysis: (analysis: Analysis | null) => void;
  setPlanSettings: (partial: Partial<PlanSettings>) => void;
  setPlanMode: (mode: 'auto' | 'manual') => void;
  applyPreset: (presetId: PresetId) => void;
  setJob: (job: JobState | null) => void;
  setOutput: (output: OutputVideo | null) => void;
  setEngine: (engine: EngineState) => void;
  updateSettings: (partial: Partial<Settings>) => void;
  updatePresetOverride: (presetId: PresetId, partial: Partial<PresetOverride>) => void;
  resetPresetOverride: (presetId: PresetId) => void;
  resetAllPresetOverrides: () => void;
  addHistory: (entry: HistoryEntry, blob: Blob) => Promise<void>;
  removeHistoryEntry: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  hydrateHistoryThumbs: () => Promise<void>;
  showToast: (kind: ToastKind, message: string) => void;
  dismissToast: (id: number) => void;
}

function revokeUrl(url?: string | null): void {
  if (url) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }
}

function manualDefaultsFor(presetId: PresetId, overrides: Record<PresetId, PresetOverride>): PlanSettings {
  const preset = PRESET_BY_ID[presetId];
  const override = overrides[presetId] ?? DEFAULT_PRESET_OVERRIDES[presetId];
  return {
    ...DEFAULT_PLAN_SETTINGS,
    presetId,
    quality: override.quality,
    framing: override.framing,
    resolution: override.resolution,
    aspect: preset.ratio as AspectChoice,
  };
}

async function pruneStoredBlobs(): Promise<void> {
  const { history } = useAppStore.getState();
  let total = 0;
  const evict: string[] = [];
  for (const entry of history) {
    if (!entry.stored) continue;
    if (total + entry.outputBytes > MAX_STORED_BYTES) {
      evict.push(entry.id);
    } else {
      total += entry.outputBytes;
    }
  }
  if (evict.length === 0) return;
  await Promise.all(evict.map((id) => deleteHistoryBlob(id)));
  useAppStore.setState((state) => ({
    history: state.history.map((entry) => (evict.includes(entry.id) ? { ...entry, stored: false } : entry)),
  }));
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      source: null,
      analysis: null,
      analysisState: 'idle',
      analysisError: null,
      planSettings: { ...DEFAULT_PLAN_SETTINGS },
      job: null,
      output: null,
      engine: {
        status: 'idle',
        progress: 0,
        message: 'Engine idle',
        capabilities: null,
        error: null,
      },
      settings: { ...DEFAULT_SETTINGS, presetOverrides: { ...DEFAULT_PRESET_OVERRIDES } },
      history: [],
      toast: null,

      setSource: (source) => {
        const state = get();
        const previous = state.source;
        const previousOutput = state.output;
        const overrides = state.settings.presetOverrides;
        // Keep whichever preset is currently selected (e.g. chosen from the
        // dashboard quick presets) and reset its tuning to auto defaults.
        const presetId = state.planSettings.presetId;
        set({
          source,
          analysis: null,
          analysisState: 'idle',
          analysisError: null,
          job: null,
          output: null,
          planSettings: { ...manualDefaultsFor(presetId, overrides), mode: 'auto', presetId },
        });
        if (previous && previous.url !== source.url) revokeUrl(previous.url);
        if (previousOutput) revokeUrl(previousOutput.url);
      },

      clearSource: () => {
        const { source, output } = get();
        revokeUrl(source?.url);
        revokeUrl(output?.url);
        set({
          source: null,
          analysis: null,
          analysisState: 'idle',
          analysisError: null,
          job: null,
          output: null,
          planSettings: { ...get().planSettings, mode: 'auto' },
        });
      },

      newProject: () => {
        const state = get();
        revokeUrl(state.source?.url);
        revokeUrl(state.output?.url);
        const overrides = state.settings.presetOverrides;
        set({
          source: null,
          analysis: null,
          analysisState: 'idle',
          analysisError: null,
          job: null,
          output: null,
          planSettings: manualDefaultsFor(state.settings.defaultPreset, overrides),
        });
      },

      setAnalysisState: (analysisState, error = null) => set({ analysisState, analysisError: error }),

      setAnalysis: (analysis) =>
        set({ analysis, analysisState: analysis ? 'ready' : 'idle', analysisError: null }),

      setPlanSettings: (partial) => set((state) => ({ planSettings: { ...state.planSettings, ...partial } })),

      setPlanMode: (mode) =>
        set((state) => {
          if (mode === 'auto') {
            return { planSettings: { ...state.planSettings, mode: 'auto' } };
          }
          if (state.planSettings.mode === 'manual') return state;
          const seeded = manualDefaultsFor(state.planSettings.presetId, state.settings.presetOverrides);
          return {
            planSettings: {
              ...state.planSettings,
              ...seeded,
              presetId: state.planSettings.presetId,
              mode: 'manual',
            },
          };
        }),

      applyPreset: (presetId) =>
        set((state) => {
          if (state.planSettings.mode === 'manual') {
            return {
              planSettings: {
                ...state.planSettings,
                ...manualDefaultsFor(presetId, state.settings.presetOverrides),
                mode: 'manual',
              },
            };
          }
          return { planSettings: { ...state.planSettings, presetId } };
        }),

      setJob: (job) => set({ job }),

      setOutput: (output) => {
        const previous = get().output;
        set({ output });
        if (previous && previous.url !== output?.url) revokeUrl(previous.url);
      },

      setEngine: (engine) => set({ engine }),

      updateSettings: (partial) => set((state) => ({ settings: { ...state.settings, ...partial } })),

      updatePresetOverride: (presetId, partial) =>
        set((state) => ({
          settings: {
            ...state.settings,
            presetOverrides: {
              ...state.settings.presetOverrides,
              [presetId]: {
                ...(state.settings.presetOverrides[presetId] ?? DEFAULT_PRESET_OVERRIDES[presetId]),
                ...partial,
              },
            },
          },
        })),

      resetPresetOverride: (presetId) =>
        set((state) => ({
          settings: {
            ...state.settings,
            presetOverrides: {
              ...state.settings.presetOverrides,
              [presetId]: { ...DEFAULT_PRESET_OVERRIDES[presetId] },
            },
          },
        })),

      resetAllPresetOverrides: () =>
        set((state) => ({
          settings: {
            ...state.settings,
            presetOverrides: { ...DEFAULT_PRESET_OVERRIDES },
          },
        })),

      addHistory: async (entry, blob) => {
        let stored = false;
        try {
          stored = await saveHistoryBlob(entry.id, blob, entry.thumbnail);
          if (stored) void requestPersistentStorage();
        } catch (error) {
          console.warn('[instasharp] history blob was not stored', error);
        }
        const finalEntry: HistoryEntry = { ...entry, stored };
        const next = [finalEntry, ...get().history];
        const dropped = next.slice(MAX_HISTORY_ENTRIES);
        set({ history: next.slice(0, MAX_HISTORY_ENTRIES) });
        if (dropped.length > 0) {
          await Promise.all(dropped.map((old) => deleteHistoryBlob(old.id)));
        }
        if (stored) await pruneStoredBlobs();
      },

      removeHistoryEntry: async (id) => {
        await deleteHistoryBlob(id);
        set((state) => ({ history: state.history.filter((entry) => entry.id !== id) }));
      },

      clearHistory: async () => {
        await clearHistoryBlobs();
        set({ history: [] });
      },

      hydrateHistoryThumbs: async () => {
        const missing = get().history.filter((entry) => !entry.thumbnail);
        if (missing.length === 0) return;
        const pairs = await Promise.all(
          missing.map(async (entry) => [entry.id, await loadHistoryThumb(entry.id)] as const),
        );
        const found = new Map<string, string>();
        for (const [id, thumb] of pairs) {
          if (thumb) found.set(id, thumb);
        }
        if (found.size === 0) return;
        set((state) => ({
          history: state.history.map((entry) => {
            const thumb = found.get(entry.id);
            return thumb && !entry.thumbnail ? { ...entry, thumbnail: thumb } : entry;
          }),
        }));
      },

      showToast: (kind, message) => {
        toastCounter += 1;
        set({ toast: { id: toastCounter, kind, message } });
      },

      dismissToast: (id) => {
        if (get().toast?.id === id) set({ toast: null });
      },
    }),
    {
      name: 'instasharp-studio-v1',
      version: 1,
      partialize: (state) =>
        ({
          settings: state.settings,
          // Blob copies and thumbnails are kept in IndexedDB; localStorage only
          // holds compact metadata so the 5 MB JSON quota is never at risk.
          history: state.history.map(({ thumbnail: _thumbnail, ...entry }) => entry),
        }) as unknown as AppStore,
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<AppStore>;
        const storedSettings = stored.settings;
        const settings: Settings = {
          ...DEFAULT_SETTINGS,
          ...storedSettings,
          presetOverrides: {
            ...DEFAULT_PRESET_OVERRIDES,
            ...(storedSettings?.presetOverrides ?? {}),
          },
        };
        const history: HistoryEntry[] = Array.isArray(stored.history)
          ? stored.history
              .filter((entry): entry is HistoryEntry => Boolean(entry && typeof entry.id === 'string'))
              .map((entry) => ({ ...entry, thumbnail: undefined }))
          : [];
        return {
          ...current,
          settings,
          history,
          planSettings: manualDefaultsFor(settings.defaultPreset, settings.presetOverrides),
        };
      },
    },
  ),
);
