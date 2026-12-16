# Loom

A quiet, minimal browser with an AI companion built into the frame. Real tabs,
real pages, and an agent that works as a task beside them — locally or through a
hosted model.

![Loom](artifacts/smoke-home.png)

## What's inside

- **Real browsing** — Chromium tabs via Electron `<webview>`, per-tab history,
  favicons, find-in-page, zoom, popup handling, and a private window that wipes
  its separate temporary session on close. Private windows don’t read or update
  Loom history, tasks, memory, or projects, and don’t run AI. Private browsing
  doesn’t hide activity from websites or network administrators.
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
  notebook you can add to, edit, and prune. This data is stored in the local Loom profile.

## Windows x64 test build

The **Loom Windows preview** Actions workflow builds a portable ZIP and verifies
the extracted copy on Windows. Download the ZIP and SHA-256 file only from the
Loom repository's successful workflow. Extract the whole ZIP, then launch
`Loom.exe` from the extracted folder. This is an unsigned test build, not a
public installer or an automatically updated browser.

Camera, microphone, location and notifications are disabled for websites in this
preview. Use a separate browser for sensitive or important work until Loom has
a trusted release channel and a browser security-update process.

## Data and model providers

Loom stores regular history, task data, projects, and notes in its local profile.
Browsing and search contact the websites and search provider you use. Private
windows separate browsing data from regular windows and do not add entries to
Loom's history; websites and network operators can still see your traffic.

When you use the assistant, the selected provider receives your current task
messages, page context attached to that task, and any active skill/project
instructions. Loom does not add unrelated browsing history, saved notes, or other
task titles. A loopback Ollama configuration keeps inference on the same
computer; hosted or custom remote endpoints receive the request over the network.

## Run it

Requires Node 20+ (Windows, macOS, or Linux; key storage uses the OS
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
node --test tests/*.test.mjs
LOOM_SMOKE_PRIVATE=1 npm run smoke  # tests private windows against a local page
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
