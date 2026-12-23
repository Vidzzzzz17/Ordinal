# Loom

A quiet, minimal browser with an AI companion built into the frame. Real tabs,
real pages, and an agent that works as a task beside them — locally or through a
hosted model.

![Loom](artifacts/smoke-home.png)

## What's inside

- **Real browsing** — Chromium tabs via Electron `<webview>`, per-tab history,
  favicons, find-in-page, zoom, popup handling, and a private window that wipes
  its session on close.
- **Ad and tracker protection** — EasyList and EasyPrivacy network filtering
  in regular and private sessions. Regular browsing also applies cosmetic filters;
  private sessions use their own isolated network-filter engine. Cached lists are
  refreshed weekly when Loom starts, and protection can be switched off in Settings.
- **Tasks, not a sidebar** — answers live in tasks: a left rail gathers every
  conversation, a slim tab strip keeps pages and tasks side by side, and a
  quiet, centered composer floats on the canvas. Ask from any page to open a
  page-grounded task.
- **Loom companion** — the floating bubble answers about the current page and
  expands into a task. Tasks read the page you came from, other tabs you mention
  with `@`, and thread memory; responses stream and can be stopped.
- **Multi-provider AI** — Ollama (local), OpenRouter, or Vercel AI Gateway.
  Keys are encrypted at rest with the OS credential store and never reach the
  renderer.
- **Command bar** — `Ctrl/⌘ K` for tabs, tasks, actions, and skills.
- **Natural-language omnibox** — URLs, searches, and questions are routed by
  intent; asking Loom opens a task with your question.
- **Skills** — summarize, explain, key points, find-an-answer, compare two tabs,
  extract a table, and save-to-memory. Add your own in Settings.
- **Projects** — give recurring work a home: pick a project in the composer and
  its standing instructions ride along with every task inside it. Create and
  edit projects in Your Loom.
- **Agent browser actions** — Loom can open or read pages for you. With
  **Ask first** it proposes an action card (Run or Skip) and then answers with
  the page; **Skip confirmation** runs it on its own. One action per turn keeps
  it calm and predictable.
- **A monochrome shell with motion** — strict grayscale surfaces, black primary
  actions, a conic border beam on the focused composer, a faint pinwheel on an
  empty task, shimmering headings, a magnetic send button, and spring tab
  transitions. Respects reduced-motion.
- **Your Loom** — the avatar menu opens a profile with Activity, Memory, and
  Projects. Activity shows tasks, pages, agent actions, estimated tokens, a
  12-week heatmap, most-visited sites, and recent tasks. Memory is a searchable
  notebook you can add to, edit, and prune. Everything stays local.

## Security and privacy

Loom treats website content as untrusted. Remote pages run in sandboxed webview
renderers without Node.js integration or a preload bridge. Website permissions
are denied by default; camera/microphone, geolocation, and notifications require
a top-level secure-origin request and an explicit prompt. Grants are limited to
the current browser session. Loom also applies a restrictive Content Security
Policy to its local application UI, sends Do Not Track and Global Privacy Control
signals, and trims cross-site referrers to their origin.

Browser settings, history, conversations, projects, and saved memory are
encrypted at rest with AES-256-GCM. A random profile key is wrapped by
Electron's asynchronous `safeStorage` API and the operating system credential
store. Existing plaintext and earlier encrypted JSON profiles are migrated
before the browser opens. The quality of key protection depends on the
operating system's credential-store backend; Linux installations should use a
desktop keyring rather than Electron's `basic_text` fallback. Loom warns when
that fallback is active and refuses to store hosted AI credentials without a
protected keyring. If secure storage is unavailable, Loom refuses to start
rather than silently writing profile data in plaintext.

Ollama connections use loopback HTTP by default. Remote Ollama endpoints must
use HTTPS; plaintext HTTP to another device and URLs containing embedded
credentials are rejected. AI providers receive the prompts and page context
that the user submits to them, so hosted providers remain subject to their own
privacy policies. Private windows do not save history, chats, memory, or
projects to the regular profile, but private browsing is not anonymity: sites,
network operators, and internet providers may still observe connections.

Ad/tracker filtering uses EasyList and EasyPrivacy. Filter lists are downloaded
from their maintainers and cached locally; this feature is not a substitute
for browser-engine updates, endpoint security, or careful permission choices.

## Run it

Requires Node 22.12+ (Windows, macOS, or Linux; key storage uses the OS
credential store).

```bash
npm install
npm run dev        # Vite dev server + Electron
```

Or build once and start the packaged renderer:

```bash
npm run build
npm start
```

## AI setup

Open **Settings → Intelligence** (`Ctrl ,`).

- **Ollama** (default) — running at `http://127.0.0.1:11434`; pick an installed
  model. `qwen2.5-coder:1.5b` is a good small default.
- **OpenRouter** — paste an API key; free models are listed.
- **Vercel AI Gateway** — paste a `vck_…` key; models include GPT-5.3 Codex,
  Claude Sonnet 4.5, and Gemini 2.5 Flash.

Use **Test** on any provider to confirm connectivity.

## Shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl/⌘ K` | Command bar |
| `Ctrl/⌘ T` | New task |
| `Ctrl/⌘ L` | Focus omnibox (or open a website tab from a task) |
| `Ctrl/⌘ W` | Close tab |
| `Ctrl/⌘ B` | Toggle the task rail |
| `Ctrl/⌘ Shift N` | Private window |
| `Ctrl/⌘ Shift T` | Reopen closed tab |
| `Ctrl/⌘ 1…9` | Jump to tab |
| `Ctrl/⌘ [` / `]` | Back / forward |
| `Ctrl/⌘ =` / `-` | Zoom |
| `F5` / `Ctrl R` | Reload |
| `Ctrl ,` | Settings |
| `@` in the composer | Mention another tab |
| `Esc` | Dismiss overlays |

## Verify

```bash
npm run typecheck
npm run smoke               # boots the app, captures artifacts/*.png
LOOM_SMOKE_AI=1 npm run smoke       # also asks Loom about a page (needs Ollama)
LOOM_SMOKE_ACTION=1 npm run smoke   # also proposes and runs one agent action
LOOM_SMOKE_AUTO=1 LOOM_SMOKE_ACTION=1 npm run smoke   # auto-run the action
LOOM_SMOKE_PROFILE=1 npm run smoke  # also fills a project and a memory note
```

The smoke driver writes `artifacts/smoke-home.png`, `smoke-palette.png`,
`smoke-web.png`, `smoke-page.png`, `smoke-task.png`, `smoke-bubble.png`,
`smoke-settings.png`, `smoke-profile.png`, `smoke-profile-projects.png`,
`smoke-profile-memory.png`, `smoke-project-pop.png`, `smoke-mode-pop.png`,
`smoke-action*.png`, `smoke-dark.png`, and `smoke-dark-home.png`, and exits
non-zero if the shell doesn't render.

## Layout

```
electron/
  main.mjs            windows, IPC, webview hardening, smoke driver
  preload.cjs         contextBridge API (window.loom)
  services/
    ai.mjs            provider streaming, system prompt, context limits
    settings.mjs      encrypted keys, preferences
    store.mjs         history, threads, memory, projects, usage
src/
  App.tsx             state, tabs/tasks, shortcuts, askLoom, agent actions
  components/         TitleBar, TaskRail, TaskView, Composer,
                      ContentToolbar, WebViewHost, Bubble,
                      CommandBar, Settings, ProfilePanel
  hooks/useChat.ts    streaming chat, projects, autonomy, action parsing
  lib/                omnibox intent, skills, markdown, agent, stats
  styles.css          monochrome tokens, motion, light + dark themes
  styles-additions.css  projects, action cards, profile sheet
```
