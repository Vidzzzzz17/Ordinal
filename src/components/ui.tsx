import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Loader2 } from "lucide-react";
import { hostOf } from "../lib/util";

export function modKey(): string {
  return window.loom?.platform === "darwin" ? "⌘" : "Ctrl";
}

export function trackSpotlight(event: ReactMouseEvent<HTMLElement>) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (ref.current && event.target instanceof Node && !ref.current.contains(event.target)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [ref, open, onClose]);
}

export function IconButton({
  children,
  label,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button type="button" className={`icon-btn ${className}`} title={label} aria-label={label} {...rest}>
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="spin" />;
}

export function LoomGlyph({
  size = 14,
  strokeWidth = 1.8,
  className = "",
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true"><rect x="3" y="3" width="58" height="58" rx="16" fill="#242326"/><path d="M32 15c-9.4 0-17 7.6-17 17s7.6 17 17 17 17-7.6 17-17-7.6-17-17-17Zm0 7.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z" fill="#f4f2ed" fillRule="evenodd"/></svg>;
}

export function Favicon({
  url,
  favicon,
  size = 16,
  loading = false,
}: {
  url: string;
  favicon?: string;
  size?: number;
  loading?: boolean;
}) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  useEffect(() => setFailedSources([]), [favicon, url]);
  const host = (() => {
    try {
      const parsed = new URL(url || "");
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.hostname : "";
    } catch {
      return "";
    }
  })();
  const candidates = [
    favicon && favicon !== "data:," && favicon.length > 6 ? favicon : "",
    host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : "",
    host ? `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico` : "",
  ].filter((source, index, all): source is string => Boolean(source) && all.indexOf(source) === index);
  const source = candidates.find((candidate) => !failedSources.includes(candidate));
  if (loading) {
    return (
      <span className="favicon favicon-loading" style={{ width: size, height: size }}>
        <Spinner size={size - 2} />
      </span>
    );
  }
  if (source) {
    return (
      <img
        className="favicon"
        src={source}
        width={size}
        height={size}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setFailedSources((current) => [...current, source])}
      />
    );
  }
  const letter = (host || "•").charAt(0).toUpperCase();
  return (
    <span
      className="favicon favicon-letter"
      style={{ width: size, height: size, fontSize: Math.max(8, size * 0.55) }}
    >
      {letter}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? "is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-thumb" />
    </button>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="section-label">{children}</div>;
}
