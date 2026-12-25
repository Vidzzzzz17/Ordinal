# Changelog

Notable product and security changes in Ordinal.

## Unreleased — Passport, privacy and release preparation

### New in this development cycle
- **Quick-launch app rail:** add Gmail, Calendar, Drive, YouTube, GitHub, Notion, Slack and Figma shortcuts using the services' real site favicons; each opens in a new browser tab.
- **Ordinal Passport:** versioned, schema-validated local profile with editable name, username, bio and locale; local avatar preview; export and reset controls; encrypted persistence; and a first-run search-engine choice.
- **Browser data import:** discover local Chrome, Edge, Brave, Firefox and Arc profiles; preview and consent before importing supported bookmarks and recent per-site history; accept supported manual HTML/JSON exports; read supported SQLite databases read-only.
- **Safer migration:** enforce per-file and record limits, HTTP(S)-only URLs, credential rejection, URL-length bounds and deduplication. Source browser data is not uploaded.
- **Private-window separation:** keep Passport and migration operations out of private sessions; private sessions remain isolated and temporary.
- **Network protection:** EasyList, EasyPrivacy and selected uBlock filters, cosmetic filtering in regular sessions, cached filter fallback and per-site controls.
- **AI request hardening:** prompt/context/output/stream limits, concurrency caps, request validation and redirect rejection for provider requests.
- **Stored URL validation:** normalize permitted HTTP(S) URLs and reject unsafe schemes and embedded credentials in stored browser references.
- **Windows and macOS packaging:** build Windows x64 NSIS and universal macOS DMG/ZIP packages; Linux installer packaging has been removed.
- **Release verification:** native Windows/macOS packaging checks, macOS universal architecture checks, package integrity validation and SHA-256 manifests.

### Important privacy boundaries
- Passport and imported browser data stay in local application storage; no public profile, account, cloud sync or tracking service is introduced.
- The importer transfers bookmarks and recent per-site history metadata only. Passwords, cookies, payment methods, authentication tokens, extension data, active sessions, open tabs, downloads and autofill data are intentionally excluded.
- Hosted AI providers receive the prompts and page context a user submits to them. Private browsing is not anonymity.
- Chromium-managed cookies and website storage are not all covered by Ordinal's encrypted JSON profile store.

### Release status
- The latest CI run on the release-preparation branch passed Linux and Windows; its macOS matrix job was cancelled and requires a clean rerun.
- The latest installer workflow passed unsigned Windows x64 NSIS and macOS universal DMG/ZIP packaging validation, including package integrity checks and SHA-256 manifests.
- No public version tag or GitHub release has been published. Unsigned CI artifacts are temporary previews, not public installers.
- Public release remains gated on owner-managed Windows Authenticode and Apple Developer ID/notarization credentials, successful signed builds, and real-machine Windows/macOS install, upgrade, uninstall and runtime checks.

## Earlier work
- Rebrand the desktop application from Loom to Ordinal while preserving legacy profile and session identifiers.
- Document application architecture, security boundaries, privacy limitations and contributor workflow.
- Add structured issue and pull-request templates.
- Retain the MIT license and clarify third-party dependency licensing.

### Ordinal Studio and ambient browser lighting
- Added Ordinal Studio for tab search, workspace collections, saved tab groups, session restore and Ctrl/Command+Shift+K.
- Added opt-in page summarization and multi-tab comparison using the existing compare skill.
- Added side-by-side Split View for two live web tabs and Focus Mode that collapses the browser rail.
- Added subtle animated ambient illumination with a persistent toggle and reduced-motion support.
- Session collections are stored locally; private sessions do not read or write saved workspace collections.

- Added Ordinal Recall search across recent browsing history, opening selected results in new tabs.

- Added Reading Mode for article-focused reading and duplicate-tab cleanup.

- Added a page-aware Writing Assistant shortcut and a direct entry point to privacy controls.

- Added hover Peek cards with live Electron webview captures and title/URL fallbacks.
- Reworked Studio spaces into independent, locally persisted tab sets that restore separately.
- Added a dedicated Privacy Dashboard for protection status, current-site state, history, and secure-storage visibility.
- Added user-approved workflows that preview their steps before opening up to 20 validated HTTP(S) pages; no form submissions or background actions are performed.
- Added Studio feature regression checks.
- Upgraded Studio spaces to keep each workspace's live tab/webview set isolated in memory, restore its saved pages after restart, and support rename/delete; cleanup and AI page actions stay scoped to the active workspace.
- Hydrate the active workspace's saved page set during startup so the default workspace is restored without first switching away and back.
- Persist the last active workspace so Ordinal reopens into the same space and hydrates its saved tab set on launch.
