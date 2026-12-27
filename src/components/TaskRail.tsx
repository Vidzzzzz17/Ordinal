import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AppWindow, Folder, SquarePen, Trash2 } from "lucide-react";
import type { Project, Tab, ThreadSummary } from "../types";
import { timeAgo } from "../lib/util";
import { trackSpotlight, Favicon } from "./ui";

interface TaskRailProps {
  open: boolean;
  threads: ThreadSummary[];
  tabs: Tab[];
  projects: Project[];
  activeId: string;
  onNewTask: () => void;
  onOpenThread: (threadId: string) => void;
  onSelectTab: (id: string) => void;
  onDeleteThread: (threadId: string) => void;
  onOpenApp: (url: string) => void;
}

interface RailItem {
  threadId: string;
  title: string;
  updatedAt: number;
  open: boolean;
  preview?: string;
  projectId?: string;
}

export function TaskRail({
  open,
  threads,
  tabs,
  projects,
  activeId,
  onNewTask,
  onOpenThread,
  onSelectTab,
  onDeleteThread,
  onOpenApp,
}: TaskRailProps) {
  const [appsOpen, setAppsOpen] = useState(false);
  const summaries = new Map(threads.map((thread) => [thread.id, thread]));
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  const order: string[] = [];
  const items = new Map<string, RailItem>();

  for (const tab of tabs) {
    if (tab.kind !== "task" || !tab.threadId) continue;
    const summary = summaries.get(tab.threadId);
    items.set(tab.threadId, {
      threadId: tab.threadId,
      title: summary?.title ?? tab.title,
      updatedAt: summary?.updatedAt ?? Number.MAX_SAFE_INTEGER,
      open: true,
      preview: summary?.preview,
      projectId: summary?.projectId,
    });
    order.push(tab.threadId);
  }
  for (const summary of threads) {
    if (items.has(summary.id)) continue;
    items.set(summary.id, {
      threadId: summary.id,
      title: summary.title,
      updatedAt: summary.updatedAt,
      open: false,
      preview: summary.preview,
      projectId: summary.projectId,
    });
    order.push(summary.id);
  }

  const apps = [
    { name: "Gmail", url: "https://mail.google.com/" },
    { name: "Calendar", url: "https://calendar.google.com/" },
    { name: "Drive", url: "https://drive.google.com/" },
    { name: "YouTube", url: "https://www.youtube.com/" },
    { name: "GitHub", url: "https://github.com/" },
    { name: "Notion", url: "https://www.notion.so/" },
    { name: "Slack", url: "https://slack.com/" },
    { name: "Figma", url: "https://www.figma.com/" },
  ];

  const list = [...items.values()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 30);

  return (
    <aside className={`rail ${open ? "is-open" : ""}`} aria-hidden={!open}>
      <div className="rail-inner">
        <div className="rail-head">
          <div className="rail-brand"><span className="rail-brand-name">Ordinal</span><span className="rail-label">Tasks</span><button type="button" className="icon-btn" aria-label="Toggle quick launch apps" title="Apps" aria-expanded={appsOpen} onClick={() => setAppsOpen((value) => !value)}><AppWindow size={14} /></button></div>
        </div>

        <button type="button" className="new-task-btn" onClick={onNewTask}>
          <SquarePen size={14} />
          New task
        </button>

        {appsOpen && <section className="rail-apps" aria-label="Quick launch apps">
          <div className="rail-section-label">Apps</div>
          <div className="rail-app-grid">
            {apps.map((app) => (
              <button
                type="button"
                key={app.name}
                className="rail-app-button"
                title={"Open " + app.name}
                aria-label={"Open " + app.name}
                onClick={() => onOpenApp(app.url)}
              >
                <span className="rail-app-icon"><Favicon url={app.url} size={20} /></span>
                <span className="rail-app-name">{app.name}</span>
              </button>
            ))}
          </div>
        </section>}

        <div className="rail-list">
          {list.length === 0 && <p className="rail-empty">Tasks you start will gather here.</p>}
          <AnimatePresence initial={false}>
            {list.map((item) => {
              const active = tabs.find((tab) => tab.id === activeId)?.threadId === item.threadId;
              return (
                <motion.div
                  key={item.threadId}
                  className={`rail-row ${active ? "is-active" : ""}`}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  onMouseMove={trackSpotlight}
                >
                  <button
                    type="button"
                    className="rail-row-main"
                    title={item.title}
                    onClick={() => {
                      const openTab = tabs.find((tab) => tab.kind === "task" && tab.threadId === item.threadId);
                      if (openTab) onSelectTab(openTab.id);
                      else onOpenThread(item.threadId);
                    }}
                  >
                    <span className="rail-row-body">
                      <span className="rail-row-title">{item.title}</span>
                      <span className="rail-row-sub">
                        {item.projectId && projectNames.get(item.projectId) && (
                          <span className="rail-row-proj">
                            <Folder size={9} />
                            {projectNames.get(item.projectId)}
                          </span>
                        )}
                        {item.updatedAt === Number.MAX_SAFE_INTEGER ? "just now" : timeAgo(item.updatedAt)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="rail-row-del"
                    aria-label="Delete task"
                    onClick={() => onDeleteThread(item.threadId)}
                  >
                    <Trash2 size={11} />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </aside>
  );
}
