import { useEffect, useState } from "react";
import { ArrowUpRight, LoaderCircle, ShieldAlert, X } from "lucide-react";
import type { Tab } from "../types";

type Props = { tab: Tab; onClose: () => void; onOpen: () => void };

/** A lightweight, isolated preview. The opaque iframe origin prevents access to the browser UI. */
export function PeekPreview({ tab, onClose, onOpen }: Props) {
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  let safeUrl = "";
  try {
    const parsed = new URL(tab.url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") safeUrl = parsed.toString();
  } catch { /* Invalid URLs are never embedded. */ }

  return <div className="ordinal-peek-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ordinal-peek-panel" role="dialog" aria-modal="true" aria-label="Peek page preview">
      <header className="ordinal-peek-header">
        <div><span>ORDINAL / PEEK</span><b>{tab.title || "Page preview"}</b><small>{safeUrl || "Unsupported address"}</small></div>
        <div><button onClick={onOpen} disabled={!safeUrl} aria-label="Open in new tab"><ArrowUpRight size={16}/> Open tab</button><button onClick={onClose} aria-label="Close preview"><X size={17}/></button></div>
      </header>
      {!safeUrl ? <div className="ordinal-peek-message"><ShieldAlert size={22}/>This address cannot be previewed.</div> : <>
        {loading && !blocked && <div className="ordinal-peek-loading"><LoaderCircle size={17}/> Loading preview…</div>}
        {blocked && <div className="ordinal-peek-message"><ShieldAlert size={22}/>This website blocked an embedded preview. Open it in a regular tab instead.</div>}
        <iframe
          key={safeUrl}
          src={safeUrl}
          title={tab.title || "Page preview"}
          sandbox="allow-scripts allow-forms allow-popups"
          referrerPolicy="no-referrer"
          onLoad={() => setLoading(false)}
          onError={() => { setLoading(false); setBlocked(true); }}
        />
      </>}
      <footer>Preview runs in an isolated frame. Some websites do not allow embedded previews.</footer>
    </section>
  </div>;
}
