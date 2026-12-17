import { isNative } from './native';
import { useAppStore } from './store';

export type FeedbackKind = 'tap' | 'success' | 'warn' | 'error';

let hapticsModule: typeof import('@capacitor/haptics') | null = null;

/**
 * Subtle tactile feedback for key actions. Uses native Haptics in the Android
 * shell, the Vibration API in supported browsers, and does nothing where the
 * device has no vibration motor. Respects the "Haptic feedback" setting.
 */
export function feedback(kind: FeedbackKind): void {
  if (!useAppStore.getState().settings.haptics) return;

  if (isNative()) {
    void (async () => {
      try {
        const mod = hapticsModule ?? (hapticsModule = await import('@capacitor/haptics'));
        if (kind === 'tap') {
          await mod.Haptics.impact({ style: mod.ImpactStyle.Light });
        } else if (kind === 'success') {
          await mod.Haptics.notification({ type: mod.NotificationType.Success });
        } else if (kind === 'warn') {
          await mod.Haptics.notification({ type: mod.NotificationType.Warning });
        } else {
          await mod.Haptics.notification({ type: mod.NotificationType.Error });
        }
      } catch {
        /* haptics unavailable */
      }
    })();
    return;
  }

  try {
    if (typeof navigator.vibrate === 'function') {
      if (kind === 'tap') navigator.vibrate(8);
      else if (kind === 'success') navigator.vibrate([14, 40, 20]);
      else if (kind === 'warn') navigator.vibrate([18, 50, 18]);
      else navigator.vibrate(45);
    }
  } catch {
    /* vibration unsupported */
  }
}
