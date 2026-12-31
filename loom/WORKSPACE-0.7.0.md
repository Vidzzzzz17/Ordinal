# Ordinal Workspace Preview 0.7.0

## New browser workflows

- **Link handling (Arc-inspired):** right-click HTTP(S) links in the Windows web surface to open normally, as a sleeping background tab, or alongside the current page in Split View. The command palette also accepts a reviewed explicit URL. Back, Forward, Reload and basic selection/edit commands are available in the native context menu. Source and link identity are rechecked; no external schemes are opened.
- **Capture (Aside-inspired):** capture the visible Windows webpage, review the PNG image, then explicitly copy or save it. No screenshots are automatically captured, stored, shared or sent to AI. Captures are memory-only until export, private browsing disables capture, and save requires a new filename. Screenshot dimensions are bounded.
- **Skills (Dia-inspired):** search ten built-in reusable prompt skills, create and edit custom prompts, optionally select the current loaded page on Windows, and review/edit the Ask draft. A selected excerpt can be drafted from the native right-click menu. The selected model sees the reviewed prompt and explicitly chosen context only when Ask is submitted. Existing user prompts are preserved; mobile continues to send typed prompts only to the local runtime.
- **Task Desk (Aside-inspired):** local task projects with templates, checklists, completion counts, and selected saved source links. Reopen reviewed links lazily or prepare an editable next-step Ask draft. Task steps are user-managed; no external task actions or schedules run automatically.

## Existing foundations retained

Ordinal already has vertical tabs, pinning, folders/groups, Spaces, split views, local tab switching, sleeping tabs, reviewed migration, local history, reading lists, reader mode, page notes, research desk, ad and tracker protection, selectable search engines and optional local/connected Ask models. Existing preview profile, appearance, wallpaper art and logos remain unchanged.

## Further parity work (not implemented in this candidate)

These are substantial separate engineering milestones, not claims of functional equivalence:

- Arc/Dia: floating Peek overlay, isolated regular profiles and per-profile session import, extension support and sync, richer cross-device browsing.
- Dia: real connected apps, automatic morning brief, durable permissioned tool skills, indexing and source-aware cross-session search.
- Aside: model-driven multistep browser and desktop automation, live task steering and parallel isolated task sessions, permissioned credentials, tools/MCP, durable schedules and encrypted optional sync.
- Cross-platform: native capture and link context menu on Android, physical-device checks, signed installers and independent security evaluation.

References for design direction: [Aside Help Center](https://docs.aside.com/help/browser-basics), [Aside workflow architecture](https://docs.aside.com/help/how-aside-works), [Dia Windows updates](https://www.diabrowser.com/changelog/windows), [Arc/Dia feature transition](https://arc.net/). Original implementation, no third-party brand assets.
