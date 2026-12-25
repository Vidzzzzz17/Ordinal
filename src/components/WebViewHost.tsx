import { useEffect, useRef } from "react";
import { RotateCw } from "lucide-react";
import type { Tab, WebviewElement } from "../types";

type Patch = Partial<Tab>;

interface HostProps {
  tabs: Tab[];
  activeId: string;
  splitIds?: string[];
  partition: string;
  onUpdate: (id: string, patch: Patch) => void;
  onRegister: (id: string, el: WebviewElement | null) => void;
  onRetry: (id: string) => void;
}

export function WebViewHost({ tabs, activeId, splitIds, partition, onUpdate, onRegister, onRetry }: HostProps) {
  const webTabs = tabs.filter((tab) => tab.kind === "web");
  if (!webTabs.length) return <div className="canvas-blank" />;
  return (
    <div className={"web-stack " + (splitIds?.length === 2 ? "is-split" : "")}>
      {webTabs.map((tab) => (
        <WebView
          key={tab.id}
          tab={tab}
          active={tab.id === activeId || Boolean(splitIds?.includes(tab.id))}
          splitIndex={splitIds?.indexOf(tab.id) ?? -1}
          partition={partition}
          onUpdate={onUpdate}
          onRegister={onRegister}
          onRetry={onRetry}
        />
      ))}
    </div>
  );
}

function WebView({
  tab,
  active,
  splitIndex,
  partition,
  onUpdate,
  onRegister,
  onRetry,
}: {
  tab: Tab;
  active: boolean;
  splitIndex: number;
  partition: string;
  onUpdate: (id: string, patch: Patch) => void;
  onRegister: (id: string, el: WebviewElement | null) => void;
  onRetry: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const el = document.createElement("webview") as WebviewElement;
    el.className = "webview";
    el.setAttribute("partition", partition);
    el.setAttribute("allowpopups", "");
    el.setAttribute("src", tab.src ?? "about:blank");
    container.appendChild(el);
    onRegister(tab.id, el);

    const update = (patch: Patch) => onUpdate(tab.id, patch);
    const listeners: [string, EventListener][] = [];
    const on = (name: string, handler: (event: Event) => void) => {
      const wrapped = handler as EventListener;
      el.addEventListener(name, wrapped);
      listeners.push([name, wrapped]);
    };
    const navState = () => {
      try {
        return { canBack: el.canGoBack(), canForward: el.canGoForward() };
      } catch {
        return { canBack: false, canForward: false };
      }
    };

    on("did-start-loading", () => update({ loading: true, error: undefined }));
    on("did-stop-loading", () => {
      update({ loading: false, ...navState() });
    });
    on("render-process-gone", (event) => {
      const details = (event as unknown as { details?: { reason?: string; exitCode?: number } }).details;
      const reason = details?.reason ?? "renderer process exited";
      update({
        loading: false,
        error: {
          code: details?.exitCode ?? -1,
          description: `This tab stopped unexpectedly (${reason}). Reload to recover it.`,
          url: tab.url,
        },
      });
    });
    on("unresponsive", () => {
      update({
        loading: false,
        error: { code: -2, description: "This page is not responding. Try reloading it.", url: tab.url },
      });
    });
    on("page-title-updated", (event) => {
      const title = (event as unknown as { title: string }).title;
      if (title) update({ title });
    });
    on("page-favicon-updated", (event) => {
      const favicons = ((event as unknown as { favicons: string[] }).favicons ?? []).filter(
        (icon) => typeof icon === "string" && icon.length > 6 && icon !== "data:,",
      );
      if (favicons[0]) update({ favicon: favicons[0] });
    });
    on("did-navigate", (event) => {
      const url = (event as unknown as { url: string }).url;
      update({ url, ...navState(), error: undefined });
    });
    on("did-navigate-in-page", (event) => {
      const payload = event as unknown as { url: string; isMainFrame: boolean };
      if (payload.isMainFrame) update({ url: payload.url, ...navState() });
    });
    on("did-fail-load", (event) => {
      const payload = event as unknown as {
        errorCode: number;
        errorDescription: string;
        validatedURL: string;
        isMainFrame: boolean;
      };
      if (payload.errorCode === -3 || !payload.isMainFrame) return;
      update({
        loading: false,
        error: { code: payload.errorCode, description: payload.errorDescription, url: payload.validatedURL },
      });
    });
    on("audio-state-changed", (event) => {
      const state = event as unknown as { isAudioMuted?: boolean; isCurrentlyAudible?: boolean };
      update({
        audioMuted: Boolean(state.isAudioMuted),
        audioPlaying: Boolean(state.isCurrentlyAudible),
      });
    });
    on("dom-ready", () => {
      try {
        update({ ...navState(), audioMuted: el.isAudioMuted() });
      } catch {
        update(navState());
      }
    });

    return () => {
      for (const [name, handler] of listeners) el.removeEventListener(name, handler);
      onRegister(tab.id, null);
      el.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id]);

  return (
    <div className={"tab-frame " + (active ? "is-active " : "") + (splitIndex >= 0 ? "is-split split-" + splitIndex : "")}>
      <div ref={containerRef} className="web-host" />
      {active && tab.error && (
        <div className="load-error">
          <div className="load-error-card">
            <div className="load-error-title">This page didn’t open.</div>
            <p className="load-error-sub">
              {tab.error.description || "The site couldn’t be reached."}
              {tab.error.code ? ` (${tab.error.code})` : ""}
            </p>
            <div className="load-error-actions">
              <button type="button" className="btn btn-primary" onClick={() => onRetry(tab.id)}>
                <RotateCw size={13} /> Try again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
