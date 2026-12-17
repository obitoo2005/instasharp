import type { RouteName } from './types';

const ROUTES: RouteName[] = [
  'dashboard',
  'upload',
  'analyze',
  'optimize',
  'compare',
  'export',
  'history',
  'presets',
  'settings',
  'privacy',
];

export function parseRoute(hash: string): RouteName {
  const clean = hash.replace(/^#\/?/, '').split(/[?/]/)[0].toLowerCase();
  if ((ROUTES as string[]).includes(clean)) return clean as RouteName;
  if (clean === '' || clean === 'home') return 'dashboard';
  return 'dashboard';
}

export function routeHref(route: RouteName): string {
  return route === 'dashboard' ? '#/' : `#/${route}`;
}

export function navigate(route: RouteName): void {
  const next = routeHref(route);
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function replaceRoute(route: RouteName): void {
  const next = routeHref(route);
  const url = `${window.location.pathname}${window.location.search}${next}`;
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): RouteName {
  // Kept as a hook so components re-render on hash changes via useSyncExternalStore.
  return useHashRoute();
}

import { useSyncExternalStore } from 'react';

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function getSnapshot(): RouteName {
  return parseRoute(window.location.hash);
}

function useHashRoute(): RouteName {
  return useSyncExternalStore(subscribe, getSnapshot, () => 'dashboard');
}
