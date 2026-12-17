import { Download, Film, Trash2 } from 'lucide-react';
import { CODEC_LABELS } from '../lib/constants';
import { formatBytes, sizeChange, timeAgo } from '../lib/format';
import type { HistoryEntry } from '../lib/types';

export function HistoryRow({
  entry,
  onDownload,
  onDelete,
  busy = false,
}: {
  entry: HistoryEntry;
  onDownload?: (entry: HistoryEntry) => void;
  onDelete?: (entry: HistoryEntry) => void;
  busy?: boolean;
}) {
  const change = sizeChange(entry.originalBytes, entry.outputBytes);
  const codecLabel = CODEC_LABELS[entry.codec]?.label ?? entry.codec;
  const sizeDelta =
    change.direction === 'down'
      ? `−${change.percent.toFixed(0)}% vs original`
      : change.direction === 'up'
        ? `+${change.percent.toFixed(0)}% vs original`
        : 'same as original';

  return (
    <div className="history-row">
      <div className="history-thumb" aria-hidden="true">
        {entry.thumbnail ? (
          <img src={entry.thumbnail} alt="" />
        ) : (
          <span className="history-thumb__fallback">
            <Film size={20} />
          </span>
        )}
      </div>
      <div className="history-main">
        <div className="history-name" title={entry.fileName}>
          {entry.fileName}
        </div>
        <div className="history-meta">
          <span>{timeAgo(entry.createdAt)}</span>
          <span>·</span>
          <span>
            {entry.width}×{entry.height}
          </span>
          <span>·</span>
          <span>
            {entry.format.toUpperCase()} {codecLabel}
          </span>
          {entry.presetId ? (
            <>
              <span>·</span>
              <span>{entry.presetId}</span>
            </>
          ) : null}
          {!entry.stored ? <span className="history-meta__flag">metadata only</span> : null}
        </div>
      </div>
      <div className="history-size">
        {formatBytes(entry.outputBytes)}
        <small>{sizeDelta}</small>
      </div>
      <div className="history-actions">
        {onDownload ? (
          <button
            type="button"
            className="btn btn--ghost btn--icon btn--sm"
            onClick={() => onDownload(entry)}
            disabled={!entry.stored || busy}
            title={entry.stored ? 'Download this export' : 'The file copy is not stored on this device anymore'}
            aria-label={`Download ${entry.fileName}`}
          >
            <Download size={15} />
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            className="btn btn--ghost btn--icon btn--sm"
            onClick={() => onDelete(entry)}
            title="Remove from history"
            aria-label={`Remove ${entry.fileName} from history`}
          >
            <Trash2 size={15} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
