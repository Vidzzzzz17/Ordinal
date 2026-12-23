import { ArrowUpRight, Check, Sparkles, X } from "lucide-react";

interface WhatsNewPanelProps {
  onClose: () => void;
}

const updates = [
  {
    date: "Latest in this build",
    title: "Downloads Manager",
    description: "See active and recent downloads, follow progress, cancel transfers, and reveal completed files in their folder. Private-window downloads stay out of the regular list.",
    tags: ["Downloads", "Privacy"],
  },
  {
    date: "Ordinal v0.2.0",
    title: "Ordinal Passport",
    description: "A local browser profile card with editable details, avatar preview, encrypted profile storage, export and reset controls.",
    tags: ["Profile", "Local data"],
  },
  {
    date: "Ordinal v0.2.0",
    title: "Bring your browser data with you",
    description: "Import supported bookmarks and recent per-site history metadata from Chrome, Edge, Brave, Firefox and Arc, with a review step before importing.",
    tags: ["Migration", "Import"],
  },
  {
    date: "Ordinal v0.2.0",
    title: "Stronger privacy controls",
    description: "Private-session separation, default-deny website permissions, per-site protection controls, and network filtering using maintained filter lists.",
    tags: ["Privacy", "Protection"],
  },
  {
    date: "Ordinal v0.2.0",
    title: "A more bounded AI workspace",
    description: "Explicit page context, request and output limits, concurrency caps, provider validation, and redirect rejection help keep AI requests controlled.",
    tags: ["AI workspace", "Safety"],
  },
  {
    date: "Ordinal v0.2.0",
    title: "Background app updates",
    description: "Packaged Windows and macOS builds can check for updates and download them in the background. Update controls are available in Settings → About.",
    tags: ["Updates", "Windows", "macOS"],
  },
];

export function WhatsNewPanel({ onClose }: WhatsNewPanelProps) {
  return (
    <div className="whats-new-overlay" onMouseDown={onClose}>
      <section className="whats-new-panel" role="dialog" aria-modal="true" aria-label="What’s new in Ordinal" onMouseDown={(event) => event.stopPropagation()}>
        <header className="whats-new-head">
          <div className="whats-new-heading">
            <span className="whats-new-mark"><Sparkles size={17} /></span>
            <div>
              <p className="whats-new-eyebrow">ORDINAL / CHANGELOG</p>
              <h2>What’s new</h2>
              <p>Recent improvements and features in your browser.</p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close what’s new" onClick={onClose}><X size={16} /></button>
        </header>
        <div className="whats-new-list">
          {updates.map((update, index) => (
            <article className="whats-new-item" key={update.title}>
              <div className="whats-new-marker">{index === 0 ? <Sparkles size={13} /> : <Check size={13} />}</div>
              <div className="whats-new-copy">
                <p className="whats-new-date">{update.date}</p>
                <h3>{update.title}</h3>
                <p className="whats-new-description">{update.description}</p>
                <div className="whats-new-tags">
                  {update.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>
              </div>
            </article>
          ))}
        </div>
        <footer className="whats-new-foot">
          <span>Windows and macOS are the supported desktop release targets.</span>
          <a href="https://github.com/Vidzzzzz17/Ordinal/releases" target="_blank" rel="noreferrer">Release notes <ArrowUpRight size={12} /></a>
        </footer>
      </section>
    </div>
  );
}
