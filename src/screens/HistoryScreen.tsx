import { useState } from 'react';
import { History, Info, Lock, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { HistoryRow } from '../components/HistoryRow';
import { PageHead } from '../components/PageHead';
import { StorageCard } from '../components/StorageCard';
import { ChevronLink, Chip, EmptyState } from '../components/ui';
import { downloadBlob } from '../lib/download';
import { feedback } from '../lib/feedback';
import { formatBytes } from '../lib/format';
import { loadHistoryBlob } from '../lib/history';
import { isNative, saveExport } from '../lib/native';
import { routeHref } from '../lib/router';
import { useAppStore } from '../lib/store';
import type { HistoryEntry } from '../lib/types';

export function HistoryScreen() {
  const history = useAppStore((state) => state.history);
  const removeHistoryEntry = useAppStore((state) => state.removeHistoryEntry);
  const clearHistory = useAppStore((state) => state.clearHistory);
  const showToast = useAppStore((state) => state.showToast);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const storedCount = history.filter((entry) => entry.stored).length;
  const storedBytes = history.reduce((sum, entry) => sum + (entry.stored ? entry.outputBytes : 0), 0);

  const handleDownload = async (entry: HistoryEntry) => {
    if (downloadingId) return;
    setDownloadingId(entry.id);
    feedback('tap');
    try {
      const blob = await loadHistoryBlob(entry.id);
      if (!blob) {
        showToast(
          'error',
          'That export’s file copy is no longer stored on this device. Only its details remain in History — re-encode from the source to get a fresh copy.',
        );
        feedback('warn');
        return;
      }
      const mime = entry.format === 'webm' ? 'video/webm' : 'video/mp4';
      if (isNative()) {
        const result = await saveExport(blob, entry.fileName, mime, entry.fileName);
        showToast(
          result === 'saved' ? 'success' : 'info',
          result === 'saved'
            ? `Saved to Documents/InstaSharp/${entry.fileName}`
            : 'The share sheet opened so you can choose where to save the export.',
        );
      } else {
        downloadBlob(blob, entry.fileName);
        showToast('success', `Downloading ${entry.fileName}`);
      }
      feedback('success');
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'The stored export could not be downloaded.');
      feedback('error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (entry: HistoryEntry) => {
    if (deletingId) return;
    setDeletingId(entry.id);
    feedback('tap');
    try {
      await removeHistoryEntry(entry.id);
      showToast('info', `Removed ${entry.fileName} from History and deleted its stored copy from this device.`);
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'That history entry could not be removed.');
      feedback('error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClear = async () => {
    if (clearing) return;
    setClearing(true);
    feedback('tap');
    try {
      await clearHistory();
      setConfirmingClear(false);
      showToast('success', 'History cleared. All stored export copies were deleted from this device.');
      feedback('success');
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'History could not be cleared.');
      feedback('error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Library"
        title={
          <>
            Export <em>history.</em>
          </>
        }
        lede="Every finished export gets a local copy and a compact record here. Copies stay in this browser on this device until you delete them — nothing is synced, and originals are never listed or touched."
      >
        <a className="btn btn--primary btn--sm" href={routeHref('upload')}>
          <Upload size={14} aria-hidden="true" /> Import a video
        </a>
      </PageHead>

      <div className="history-page-grid">
        <section className="glass card" aria-labelledby="history-title">
          <div className="card-head">
            <div>
              <div className="card-title" id="history-title">
                Saved exports
              </div>
              <div className="card-sub">
                {history.length === 0
                  ? 'No exports yet — finish an optimization to see it here.'
                  : `${history.length} ${history.length === 1 ? 'export' : 'exports'} · ${storedCount} with a stored file copy (${formatBytes(storedBytes)})`}
              </div>
            </div>
            {history.length > 0 ? (
              <div className="history-toolbar">
                {confirmingClear ? (
                  <>
                    <span className="tiny" style={{ color: 'var(--warning-400)' }}>
                      Delete all {history.length} {history.length === 1 ? 'entry' : 'entries'}?
                    </span>
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      onClick={() => void handleClear()}
                      disabled={clearing}
                    >
                      <Trash2 size={13} aria-hidden="true" /> {clearing ? 'Clearing…' : 'Yes, clear all'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setConfirmingClear(false)}
                      disabled={clearing}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost btn--danger btn--sm"
                    onClick={() => {
                      setConfirmingClear(true);
                      feedback('tap');
                    }}
                  >
                    <Trash2 size={13} aria-hidden="true" /> Clear all
                  </button>
                )}
              </div>
            ) : null}
          </div>

          {history.length === 0 ? (
            <div className="history-empty">
              <EmptyState
                icon={<History size={24} />}
                title="No exports saved yet"
                description="Import a clip, choose a preset or manual settings, and run a local encode. Finished exports appear here with their real size, codec and a download button."
                actionLabel="Import a video"
                href={routeHref('upload')}
              />
            </div>
          ) : (
            <div className="history-list">
              {history.map((entry) => (
                <HistoryRow
                  key={entry.id}
                  entry={entry}
                  onDownload={handleDownload}
                  onDelete={handleDelete}
                  busy={downloadingId === entry.id || deletingId === entry.id}
                />
              ))}
            </div>
          )}

          {history.some((entry) => !entry.stored) ? (
            <div className="info-strip" style={{ marginTop: 14 }}>
              <Info size={14} aria-hidden="true" />
              <div>
                Rows marked “metadata only” kept their details but not a file copy — usually because the browser’s
                storage was full or IndexedDB was unavailable. The original source is never affected.
              </div>
            </div>
          ) : null}

          <p className="analysis-panel__note">
            Up to 60 entries are listed, and about 400 MB of export copies are kept (oldest evicted first). Export
            copies live in IndexedDB for this site only. Removing an entry or clearing history deletes its stored copy
            permanently.
          </p>
        </section>

        <aside className="stack gap-16" aria-label="History storage details">
          <StorageCard refreshKey={history.length} />

          <section className="glass card" style={{ padding: 20 }}>
            <div className="row gap-10" style={{ marginBottom: 10 }}>
              <span className="avatar avatar--gold" aria-hidden="true">
                <Lock size={15} />
              </span>
              <div>
                <div className="card-title">Stored only here</div>
                <div className="card-sub">This browser profile on this device</div>
              </div>
            </div>
            <p className="small dim" style={{ lineHeight: 1.6 }}>
              History is a convenience shelf, not a cloud drive. There is no account, sync or backup, so clearing site
              data or uninstalling the app removes every stored copy.
            </p>
            <div className="row wrap gap-8" style={{ marginTop: 10 }}>
              <Chip tone="gold">IndexedDB copies</Chip>
              <Chip tone="muted">Local metadata</Chip>
              <Chip tone="success">No uploads</Chip>
            </div>
            <div style={{ marginTop: 12 }}>
              <ChevronLink href={routeHref('privacy')}>How your data is handled</ChevronLink>
            </div>
          </section>

          <section className="glass card" style={{ padding: 20 }}>
            <div className="row gap-8" style={{ marginBottom: 8 }}>
              <ShieldCheck size={15} aria-hidden="true" style={{ color: 'var(--champagne-300)' }} />
              <strong style={{ fontSize: 13, color: 'var(--silver-100)' }}>Your original is never listed</strong>
            </div>
            <p className="small dim" style={{ lineHeight: 1.6 }}>
              History stores exports you created, not your source files. InstaSharp never copies the original into
              History, never modifies it and never uploads it. Re-import the original whenever you want to try another
              preset.
            </p>
            <div className="source-actions" style={{ marginTop: 10 }}>
              <a className="btn btn--secondary btn--sm" href={routeHref('settings')}>
                Storage &amp; data settings
              </a>
            </div>
          </section>
        </aside>
      </div>

      <p className="page-footnote">
        InstaSharp · Every Frame. Every Detail. · {formatBytes(storedBytes)} of exports stored locally · History never leaves this device
      </p>
    </div>
  );
}
