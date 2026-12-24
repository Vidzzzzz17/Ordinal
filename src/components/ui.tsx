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
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true"><path d="M16 3.5 28.5 16 16 28.5 3.5 16 16 3.5Z" stroke="currentColor" strokeWidth={strokeWidth*1.15} strokeLinejoin="round"/><path d="M16 9.2 22.8 16 16 22.8 9.2 16 16 9.2Z" fill="currentColor" opacity=".22"/><circle cx="16" cy="16" r="2.5" fill="currentColor"/></svg>;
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
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [favicon]);
  const usable = favicon && favicon !== "data:," && favicon.length > 6;
  if (loading) {
    return (
      <span className="favicon favicon-loading" style={{ width: size, height: size }}>
        <Spinner size={size - 2} />
      </span>
    );
  }
  if (usable && !failed) {
    return (
      <img
        className="favicon"
        src={favicon}
        width={size}
        height={size}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
      />
    );
  }
  const host = hostOf(url || "");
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
