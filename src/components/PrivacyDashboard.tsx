import { useEffect } from "react";
import { Activity, ArrowUpRight, Clock3, ShieldCheck, ShieldOff, Trash2, X } from "lucide-react";
import type { SettingsData, SiteProtectionState } from "../types";
import { hostOf } from "../lib/util";

interface PrivacyDashboardProps {
  settings: SettingsData;
  historyCount: number;
  activeUrl: string;
  siteProtection: SiteProtectionState | null;
  onClose: () => void;
  onToggleProtection: (enabled: boolean) => void;
  onOpenSettings: () => void;
  onClearHistory: () => void;
}

export function PrivacyDashboard({ settings, historyCount, activeUrl, siteProtection, onClose, onToggleProtection, onOpenSettings, onClearHistory }: PrivacyDashboardProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const host = hostOf(activeUrl);
  const protectionLabel = settings.adBlockingStatus === "loading" ? "Starting" : settings.adBlockingStatus === "ready" ? "Active" : settings.adBlockingStatus === "disabled" ? "Off" : "Unavailable";

  return <div className="ordinal-privacy-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ordinal-privacy-dashboard" role="dialog" aria-modal="true" aria-label="Privacy dashboard">
      <header><div><span>ORDINAL / CONTROL CENTER</span><h2>Privacy dashboard</h2><p>Your browser protection and local data, at a glance.</p></div><button aria-label="Close privacy dashboard" onClick={onClose}><X size={17}/></button></header>
      <div className="ordinal-privacy-grid">
        <article className="ordinal-privacy-card">
          <div className="ordinal-privacy-icon">{settings.adBlockingEnabled ? <ShieldCheck size={19}/> : <ShieldOff size={19}/>}</div>
          <span>AD & TRACKER PROTECTION</span><strong>{settings.adBlockingEnabled ? protectionLabel : "Off"}</strong>
          <small>{settings.adBlockingEnabled ? `${settings.adBlockingCount.toLocaleString()} blocked requests recorded by the filter` : "Filtering is currently disabled."}</small>
          <button className="ordinal-privacy-action" onClick={() => onToggleProtection(!settings.adBlockingEnabled)}>{settings.adBlockingEnabled ? "Pause protection" : "Turn on protection"}</button>
        </article>
        <article className="ordinal-privacy-card">
          <div className="ordinal-privacy-icon"><Activity size={19}/></div>
          <span>CURRENT WEBSITE</span><strong>{host || "No website selected"}</strong>
          <small>{siteProtection ? (siteProtection.allowed ? "This site is on your protection allowlist." : siteProtection.enabled ? "Protection is enabled for this site." : "Protection is paused for this site.") : "Open a website to inspect its protection state."}</small>
          <button className="ordinal-privacy-action" onClick={onOpenSettings}>Manage site permissions <ArrowUpRight size={13}/></button>
        </article>
        <article className="ordinal-privacy-card">
          <div className="ordinal-privacy-icon"><Clock3 size={19}/></div>
          <span>BROWSING HISTORY</span><strong>{historyCount.toLocaleString()} recent entries</strong>
          <small>History is stored locally by Ordinal and can be cleared at any time.</small>
          <button className="ordinal-privacy-action danger" disabled={!historyCount} onClick={() => { if (window.confirm("Clear all browsing history stored by Ordinal?")) onClearHistory(); }}><Trash2 size={13}/>Clear browsing history</button>
        </article>
        <article className="ordinal-privacy-card">
          <div className="ordinal-privacy-icon"><ShieldCheck size={19}/></div>
          <span>LOCAL STORAGE</span><strong>{settings.secureStorageProtected ? "Protected storage" : "Platform storage"}</strong>
          <small>{settings.secureStorageProtected ? "Sensitive provider credentials use the operating-system secure store." : "Credential protection depends on the current platform storage backend."}</small>
          <button className="ordinal-privacy-action" onClick={onOpenSettings}>Review privacy settings <ArrowUpRight size={13}/></button>
        </article>
      </div>
      <footer><span>Private windows keep their browsing data separate from regular history.</span><button onClick={onClose}>Done</button></footer>
    </section>
  </div>;
}
