import { useEffect, type ComponentType } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  Download,
  History,
  Home,
  LayoutGrid,
  ScanLine,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  WandSparkles,
} from 'lucide-react';
import { Brand } from './components/Logo';
import { ProgressOverlay } from './components/ProgressOverlay';
import { ToastViewport } from './components/ToastViewport';
import { Meter } from './components/ui';
import { formatBytes } from './lib/format';
import { useStorageInfo } from './lib/hooks';
import { onNativeBack } from './lib/native';
import { navigate, parseRoute, routeHref, useRoute } from './lib/router';
import { useAppStore } from './lib/store';
import type { RouteName } from './lib/types';
import { AnalyzeScreen } from './screens/AnalyzeScreen';
import { CompareScreen } from './screens/CompareScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { ExportScreen } from './screens/ExportScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { OptimizeScreen } from './screens/OptimizeScreen';
import { PresetsScreen } from './screens/PresetsScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { UploadScreen } from './screens/UploadScreen';

interface NavItem {
  route: RouteName;
  label: string;
  icon: ComponentType<{ size?: number | string; strokeWidth?: number | string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

const WORKFLOW_NAV: NavItem[] = [
  { route: 'dashboard', label: 'Studio', icon: Home },
  { route: 'upload', label: 'Import', icon: Upload },
  { route: 'analyze', label: 'Analyze', icon: ScanLine },
  { route: 'optimize', label: 'Optimize', icon: SlidersHorizontal },
  { route: 'compare', label: 'Compare', icon: ArrowLeftRight },
  { route: 'export', label: 'Export', icon: Download },
];

const LIBRARY_NAV: NavItem[] = [
  { route: 'history', label: 'History', icon: History },
  { route: 'presets', label: 'Presets', icon: LayoutGrid },
  { route: 'settings', label: 'Settings', icon: Settings },
  { route: 'privacy', label: 'Privacy', icon: ShieldCheck },
];

const TITLES: Record<RouteName, string> = {
  dashboard: 'Studio',
  upload: 'Import',
  analyze: 'Analyze',
  optimize: 'Optimize',
  compare: 'Compare',
  export: 'Export',
  history: 'History',
  presets: 'Presets',
  settings: 'Settings',
  privacy: 'Privacy',
};

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'IS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function engineLabel(status: string, version?: string): string {
  if (status === 'ready') return version ? `Engine ready · FFmpeg ${version}` : 'Engine ready';
  if (status === 'loading') return 'Engine starting…';
  if (status === 'error') return 'Engine unavailable';
  return 'Engine idle · loads on first use';
}

function SidebarStorage() {
  const historyCount = useAppStore((state) => state.history.length);
  const { info } = useStorageInfo(historyCount);
  const usage = info?.usage ?? 0;
  const quota = info?.quota ?? 0;
  const ratio = quota > 0 ? Math.min(1, usage / quota) : 0;
  return (
    <div className="sidebar__storage">
      <div className="sidebar__storage-head">
        <span>Local storage</span>
        <strong>{info ? formatBytes(usage) : '—'}</strong>
      </div>
      <Meter value={ratio} label="Local browser storage used" />
      <div className="tiny dim" style={{ marginTop: 7 }}>
        {info?.persisted ? 'Persistent' : 'Best-effort'} · {historyCount}{' '}
        {historyCount === 1 ? 'export saved' : 'exports saved'}
      </div>
    </div>
  );
}

function Sidebar({ route }: { route: RouteName }) {
  const historyCount = useAppStore((state) => state.history.length);
  const settings = useAppStore((state) => state.settings);
  const engine = useAppStore((state) => state.engine);
  const displayName = settings.displayName.trim() || 'Your studio';

  return (
    <aside className="sidebar" aria-label="Sidebar">
      <div className="sidebar__brand">
        <Brand size="md" href="#/" />
      </div>
      <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', margin: '0 -4px', padding: '0 4px' }}>
        <nav className="sidebar__nav" aria-label="Workflow">
          <div className="nav-label" style={{ marginTop: 0 }}>
            Workflow
          </div>
          {WORKFLOW_NAV.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <a
                key={item.route}
                href={routeHref(item.route)}
                className={`nav-item${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                {item.label}
              </a>
            );
          })}
        </nav>
        <nav className="sidebar__nav" aria-label="Library">
          <div className="nav-label">Library</div>
          {LIBRARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <a
                key={item.route}
                href={routeHref(item.route)}
                className={`nav-item${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                {item.label}
                {item.route === 'history' && historyCount > 0 && !active ? (
                  <span className="nav-item__badge" aria-label={`${historyCount} exports`}>
                    {historyCount}
                  </span>
                ) : null}
              </a>
            );
          })}
        </nav>
      </div>
      <div className="sidebar__foot">
        <SidebarStorage />
        <a
          className="sidebar__profile"
          href={routeHref('settings')}
          aria-label={`Studio profile: ${displayName}. Open settings.`}
        >
          <span className="avatar avatar--gold" aria-hidden="true">
            {initials(settings.displayName)}
          </span>
          <span className="profile-meta">
            <strong>{displayName}</strong>
            <span>Local profile · on this device</span>
          </span>
          <ChevronRight size={14} style={{ marginLeft: 'auto', color: 'var(--text-tertiary)' }} aria-hidden="true" />
        </a>
        <div className="engine-pill" data-status={engine.status} title={engine.message}>
          <span className="dot" aria-hidden="true" />
          {engineLabel(engine.status, engine.capabilities?.version)}
        </div>
      </div>
    </aside>
  );
}

function Topbar({ route }: { route: RouteName }) {
  return (
    <header className="topbar">
      <Brand size="sm" href="#/" />
      <div className="topbar__right">
        <a
          className={`btn btn--ghost btn--icon btn--sm${route === 'history' ? ' is-active' : ''}`}
          href={routeHref('history')}
          aria-label="Export history"
          title="History"
          aria-current={route === 'history' ? 'page' : undefined}
        >
          <History size={17} aria-hidden="true" />
        </a>
        <a
          className="btn btn--ghost btn--icon btn--sm"
          href={routeHref('privacy')}
          aria-label="Privacy"
          title="Privacy"
        >
          <ShieldCheck size={17} aria-hidden="true" />
        </a>
        <a
          className="btn btn--ghost btn--icon btn--sm"
          href={routeHref('settings')}
          aria-label="Settings"
          title="Settings"
        >
          <Settings size={17} aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}

const BOTTOM_NAV = [
  { route: 'dashboard' as const, label: 'Studio', icon: Home },
  { route: 'upload' as const, label: 'Import', icon: Upload },
  { route: 'optimize' as const, label: 'Optimize', icon: WandSparkles, primary: true },
  { route: 'history' as const, label: 'History', icon: History },
  { route: 'settings' as const, label: 'Settings', icon: Settings },
];

function BottomNav({ route }: { route: RouteName }) {
  return (
    <nav className="bottom-nav" aria-label="Primary mobile navigation">
      {BOTTOM_NAV.map((item) => {
        const Icon = item.icon;
        const active = route === item.route;
        return (
          <a
            key={item.route}
            href={routeHref(item.route)}
            className={`bottom-nav__item${item.primary ? ' bottom-nav__item--primary' : ''}${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {item.primary ? (
              <span className="nav-fab" aria-hidden="true">
                <Icon size={18} aria-hidden="true" />
              </span>
            ) : (
              <Icon size={20} aria-hidden="true" />
            )}
            <span>{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

function Screen({ route }: { route: RouteName }) {
  switch (route) {
    case 'upload':
      return <UploadScreen />;
    case 'analyze':
      return <AnalyzeScreen />;
    case 'optimize':
      return <OptimizeScreen />;
    case 'compare':
      return <CompareScreen />;
    case 'export':
      return <ExportScreen />;
    case 'history':
      return <HistoryScreen />;
    case 'presets':
      return <PresetsScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'privacy':
      return <PrivacyScreen />;
    case 'dashboard':
    default:
      return <DashboardScreen />;
  }
}

const NATIVE_BACK_PARENT: Partial<Record<RouteName, RouteName>> = {
  upload: 'dashboard',
  analyze: 'upload',
  optimize: 'analyze',
  compare: 'optimize',
  export: 'compare',
  history: 'dashboard',
  presets: 'dashboard',
  settings: 'dashboard',
  privacy: 'settings',
};

export function App() {
  const route = useRoute();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${TITLES[route]} · InstaSharp`;
  }, [route]);

  useEffect(() => {
    void useAppStore.getState().hydrateHistoryThumbs();
  }, []);

  // Android hardware back: dismiss finished job dialogs, never interrupt an
  // active encode, otherwise step back through the workflow.
  useEffect(() => {
    let disposed = false;
    let remove: (() => void) | undefined;
    void onNativeBack(() => {
      const state = useAppStore.getState();
      const job = state.job;
      if (job && (job.phase === 'error' || job.phase === 'cancelled')) {
        state.setJob(null);
        return true;
      }
      if (job && job.cancellable) return true;
      const current = parseRoute(window.location.hash);
      if (current === 'dashboard') return false;
      navigate(NATIVE_BACK_PARENT[current] ?? 'dashboard');
      return true;
    }).then((unsubscribe) => {
      if (disposed) unsubscribe();
      else remove = unsubscribe;
    });
    return () => {
      disposed = true;
      remove?.();
    };
  }, []);

  // Skip link must not touch the hash (hash is the router) — focus main directly.
  const skipToMain = () => {
    const main = document.getElementById('main');
    if (!main) return;
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start' });
  };

  return (
    <>
      <div className="app-bg" aria-hidden="true">
        <div className="app-bg__orb app-bg__orb--gold" />
        <div className="app-bg__orb app-bg__orb--steel" />
        <div className="app-bg__orb app-bg__orb--deep" />
        <div className="app-bg__grain" />
        <div className="app-bg__vignette" />
      </div>
      <button type="button" className="skip-link" onClick={skipToMain}>
        Skip to content
      </button>
      <div className="app">
        <Sidebar route={route} />
        <Topbar route={route} />
        <main id="main" className="app-main" tabIndex={-1} style={{ outline: 'none' }}>
          <div className="app-content">
            <Screen route={route} />
          </div>
        </main>
        <BottomNav route={route} />
        <ToastViewport />
        <ProgressOverlay />
      </div>
    </>
  );
}
