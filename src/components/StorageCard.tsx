import type { CSSProperties } from 'react';
import { RefreshCw } from 'lucide-react';
import { formatBytes } from '../lib/format';
import { useStorageInfo } from '../lib/hooks';

/**
 * Shows the browser's estimate of data stored for this origin (app shell,
 * cached engine, export copies). Estimates come from navigator.storage.estimate.
 */
export function StorageCard({ refreshKey = 0 }: { refreshKey?: unknown }) {
  const { info, refresh } = useStorageInfo(refreshKey);
  const usage = info?.usage ?? 0;
  const quota = info?.quota ?? 0;
  const ratio = quota > 0 ? Math.min(1, usage / quota) : 0;
  const percent = Math.round(ratio * 100);

  return (
    <div className="glass card">
      <div className="storage-card__head">
        <div>
          <div className="card-title">Device storage</div>
          <div className="card-sub">Exports &amp; app data in this browser</div>
        </div>
        <div className="ring" style={{ '--p': ratio } as CSSProperties} aria-hidden="true">
          <span>{info?.supported && quota > 0 ? `${percent}%` : '—'}</span>
        </div>
      </div>
      <div className="storage-card__value">
        {info ? formatBytes(usage) : '…'}
        <span>of {info && quota > 0 ? formatBytes(quota) : '—'} available</span>
      </div>
      <div className="storage-card__sub">
        {info?.persisted
          ? 'Persistent storage granted — exports stay until you remove them.'
          : 'Best-effort storage — the browser may evict exports if space runs low.'}
      </div>
      <div className="storage-card__foot">
        <span>{info?.supported ? 'Origin quota estimate' : 'Storage estimate unavailable here'}</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={refresh}>
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
    </div>
  );
}
