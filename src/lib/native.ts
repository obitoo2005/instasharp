import { Capacitor } from '@capacitor/core';
import { downloadBlob } from './download';

/** True when running inside the Capacitor Android shell (not a mobile browser). */
export function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function nativePlatform(): string {
  try {
    return Capacitor.getPlatform();
  } catch {
    return 'web';
  }
}

/** Applies native chrome (dark status bar, hide splash) once on startup. */
export async function initNative(): Promise<void> {
  if (!isNative()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
    if (nativePlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#070b14' });
      await StatusBar.setOverlaysWebView({ overlay: false });
    }
  } catch (error) {
    console.warn('[instasharp] Status bar setup skipped', error);
  }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch (error) {
    console.warn('[instasharp] Splash hide skipped', error);
  }
}

/** Registers the Android hardware back button. Returns an unsubscribe fn. */
export async function onNativeBack(handler: () => boolean): Promise<() => void> {
  if (!isNative()) return () => undefined;
  try {
    const { App } = await import('@capacitor/app');
    const listener = await App.addListener('backButton', () => {
      const handled = handler();
      if (!handled) void App.exitApp();
    });
    return () => {
      void listener.remove();
    };
  } catch {
    return () => undefined;
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

function safeNativeName(fileName: string): string {
  return fileName.replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-') || 'instasharp-export.mp4';
}

export type SaveResult = 'saved' | 'shared' | 'downloaded';

/**
 * Saves an export. On the web this is a normal browser download. In the
 * Android shell it writes to public Documents/InstaSharp via the Filesystem
 * plugin and falls back to the system share sheet if that is not permitted.
 */
export async function saveExport(
  blob: Blob,
  fileName: string,
  _mime: string,
  title: string,
): Promise<SaveResult> {
  if (!isNative()) {
    downloadBlob(blob, fileName);
    return 'downloaded';
  }
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const data = await blobToBase64(blob);
  const name = safeNativeName(fileName);
  try {
    await Filesystem.writeFile({
      path: `InstaSharp/${name}`,
      data,
      directory: Directory.Documents,
      recursive: true,
    });
    return 'saved';
  } catch (error) {
    console.warn('[instasharp] Documents write failed, falling back to share sheet', error);
    const { Share } = await import('@capacitor/share');
    const cached = await Filesystem.writeFile({
      path: name,
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({
      title,
      text: 'Exported with InstaSharp',
      files: [cached.uri],
      dialogTitle: 'Save or share your export',
    });
    return 'shared';
  }
}

/**
 * Shares an export through the platform share sheet. On the web this uses
 * the Web Share API when file sharing is available; otherwise it downloads.
 */
export async function shareExport(
  blob: Blob,
  fileName: string,
  mime: string,
  title: string,
  text: string,
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  if (isNative()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const data = await blobToBase64(blob);
    const name = safeNativeName(fileName);
    const cached = await Filesystem.writeFile({
      path: name,
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({ title, text, files: [cached.uri], dialogTitle: 'Share export' });
    return 'shared';
  }
  const file = new File([blob], fileName, { type: mime });
  const supported =
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] });
  if (!supported) {
    downloadBlob(blob, fileName);
    return 'downloaded';
  }
  try {
    await navigator.share({ files: [file], title, text });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    throw error;
  }
}
