import { useState } from "react";
import { ShieldCheck, ArrowRight } from "lucide-react";
import type { SettingsData } from "../types";

type SearchEngine = SettingsData["searchEngine"];

const engines: { id: SearchEngine; name: string; detail: string; mark: string }[] = [
  { id: "duckduckgo", name: "DuckDuckGo", detail: "Privacy-first search, without building an advertising profile.", mark: "D" },
  { id: "google", name: "Google", detail: "Broad results and familiar search tools.", mark: "G" },
  { id: "brave", name: "Brave Search", detail: "An independent search index with privacy-focused defaults.", mark: "B" },
  { id: "bing", name: "Bing", detail: "Microsoft web search.", mark: "M" },
];

export function SetupWizard({ initialEngine, onComplete }: { initialEngine: SearchEngine; onComplete: (engine: SearchEngine) => void }) {
  const [selected, setSelected] = useState<SearchEngine>(initialEngine);
  const [saving, setSaving] = useState(false);
  const finish = async () => {
    if (saving) return;
    setSaving(true);
    try { await onComplete(selected); } finally { setSaving(false); }
  };

  return (
    <div className="setup-overlay" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <div className="setup-panel">
        <div className="setup-brand"><img className="setup-mark" src="./mark.svg" alt="" /><span>Ordinal Browser</span></div>
        <div className="setup-kicker">A browser that belongs to you</div>
        <h1 id="setup-title">Choose your search engine.</h1>
        <p className="setup-copy">This is where searches from your address bar will go. You can change it any time in Settings.</p>
        <div className="setup-options" role="radiogroup" aria-label="Search engine">
          {engines.map((engine) => (
            <button
              type="button"
              role="radio"
              aria-checked={selected === engine.id}
              className={`setup-option ${selected === engine.id ? "is-selected" : ""}`}
              key={engine.id}
              onClick={() => setSelected(engine.id)}
            >
              <span className={`setup-engine-mark mark-${engine.id}`}>{engine.mark}</span>
              <span className="setup-engine-copy"><strong>{engine.name}</strong><small>{engine.detail}</small></span>
              <span className="setup-radio" aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="setup-footnote"><ShieldCheck size={14} /> Your choice is stored locally and can be changed later.</div>
        <button className="setup-continue" type="button" onClick={() => void finish()} disabled={saving}>
          {saving ? "Saving…" : "Continue"} <ArrowRight size={16} />
        </button>
        <div className="setup-step">01 <span /> 01 · PERSONALISE YOUR BROWSER</div>
      </div>
    </div>
  );
}
