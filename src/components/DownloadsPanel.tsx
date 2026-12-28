import { Download, FolderOpen, X, CircleAlert, CheckCircle2, LoaderCircle, Ban } from "lucide-react";
import type { DownloadRecord } from "../bridge";

interface DownloadsPanelProps {
  downloads: DownloadRecord[];
  onClose: () => void;
  onCancel: (id: string) => void;
  onReveal: (id: string) => void;
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function statusLabel(download: DownloadRecord) {
  if (download.state === "completed") return "Completed";
  if (download.state === "interrupted") return "Interrupted";
  if (download.state === "cancelled") return "Cancelled";
  if (download.state === "started") return "Starting";
  if (download.totalBytes > 0) return `${Math.min(100, Math.round(download.receivedBytes / download.totalBytes * 100))}%`;
  return "Downloading";
}

export function DownloadsPanel({ downloads, onClose, onCancel, onReveal }: DownloadsPanelProps) {
  return (
    <div className="downloads-overlay" onMouseDown={onClose}>
      <section className="downloads-panel" role="dialog" aria-modal="true" aria-label="Downloads" onMouseDown={(event) => event.stopPropagation()}>
        <header className="downloads-head">
          <div className="downloads-heading">
            <span className="downloads-mark"><Download size={16} /></span>
            <div><h2>Downloads</h2><p>Your recent files on this device</p></div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close downloads" onClick={onClose}><X size={16} /></button>
        </header>
        <div className="downloads-list">
          {downloads.length === 0 ? (
            <div className="downloads-empty">
              <Download size={25} />
              <strong>No downloads yet</strong>
              <span>Files you save from the browser will appear here.</span>
            </div>
          ) : downloads.map((download) => {
            const active = ["started", "progress"].includes(download.state);
            const percent = download.totalBytes > 0 ? Math.min(100, Math.round(download.receivedBytes / download.totalBytes * 100)) : 0;
            return (
              <article className="download-row" key={download.id}>
                <span className={`download-state-icon ${download.state}`}>
                  {download.state === "completed" ? <CheckCircle2 size={16} /> : download.state === "interrupted" ? <CircleAlert size={16} /> : download.state === "cancelled" ? <Ban size={16} /> : <LoaderCircle size={16} className="spin" />}
                </span>
                <div className="download-info">
                  <strong title={download.filename}>{download.filename}</strong>
                  <div className="download-meta">
                    <span>{statusLabel(download)}</span>
                    <span>{formatBytes(download.receivedBytes)}{download.totalBytes > 0 ? ` / ${formatBytes(download.totalBytes)}` : ""}</span>
                    <span>{new Date(download.startedAt).toLocaleDateString()}</span>
                  </div>
                  {active && <div className="download-progress"><span style={{ width: `${percent}%` }} /></div>}
                </div>
                <div className="download-actions">
                  {active ? (
                    <button type="button" className="download-action" onClick={() => onCancel(download.id)}>Cancel</button>
                  ) : download.state === "completed" ? (
                    <button type="button" className="download-action" title="Show in folder" onClick={() => onReveal(download.id)}><FolderOpen size={14} /><span>Show</span></button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
        <footer className="downloads-foot"><span>Recent downloads are kept for this app session.</span><kbd>Ctrl J</kbd></footer>
      </section>
    </div>
  );
}
