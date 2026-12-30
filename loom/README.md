# Ordinal

A native browser for Windows and Android, with painted new tabs, an optional Ollama panel and private windows.

## Workspace Preview 0.6.6

### Switch and recover tabs

Use **Tab switcher** in Find or run or the phone’s More menu. Type **@recent** and keywords in the address bar to switch by recency. On Windows use **Ctrl Shift E** for the switcher or **Ctrl Shift Space** to return to the last tab. Arrow keys and Enter select matches. Ctrl Tab still follows the vertical sidebar.

Use **@closed** to search up to 25 closed web pages from this regular window. Reopen one page or all matches. Only the first loads immediately. Names, groups, pins and Windows mute settings are restored, without forms or navigation history. Clear individual entries or the entire list. This list stays in memory, is cleared with website data and is unavailable in private windows.

### Keep busy windows manageable

Open **Tab switcher → Memory saver** to review and unload background pages. They reload when selected. **Review duplicate tabs** compares full addresses and retains a copy. Both tools exclude active, pinned, loading and split tabs. Windows also excludes audible tabs. Save your work first, as unloading or closing a page stops media and discards form data and page history.

In split view, press the ratio button to cycle through 50/50, 65/35 and 35/65, or choose proportions in the Split view menu. The size applies to this window. On narrow screens the first percentage controls the top pane.

### Search inside open pages

Type **@find** followed by a phrase in the address bar. This searches up to 30 recently used loaded pages in the current window. It examines up to 100,000 characters of main-document text per page, without building an index, sending the query to a website or waking sleeping tabs. Select an excerpt to switch to the page and start Find in page. Text in frames, PDFs, images and unloaded content may be absent. Page content can change between searching and switching.

### Move your bookmarks

Open **Settings → Import from another browser**. Choose a UTF-8 bookmark HTML export from Chrome, Edge, Brave, Firefox or Safari, a Chromium Bookmarks JSON file, Arc Markdown or a OneTab text list. You can also paste web addresses, one per line. Review links before importing. Filtering the preview leaves hidden selections checked. To import only matching links, choose **Clear all** and **Select matches**. Save to Bookmarks or create a Space with up to 50 pages. For Arc collections use **Spaces → Import Arc links**.

Files are limited to 6 MB and bookmark batches to 2,000 new links. Reopen the export to process a further batch. Arc Markdown uses the Spaces limits. Ordinal keeps folder paths as labels, omits unsupported schemes and login-bearing addresses, and skips duplicates. Use **Bookmarks → Import or export bookmarks** for an HTML backup. Exports contain full addresses and may include private query strings. Only links and titles with their folder labels transfer. History, passwords, cookies, signed-in sessions and extensions are excluded.

### Vertical tabs

Use the button beside Tabs to group selected tabs, group by website, or collapse and expand groups. Open a tab’s menu to rename or move it. On Windows drag within the sidebar or press Alt+Up or Alt+Down on a focused tab. Moving onto a different group joins it. Pinned tabs stay separate. Windows session recovery retains names and groups when enabled. Android groups last for this window.

### Research desk

Open **Spaces → Research desk**. Collect up to 20 sources into a selectable list with local page notes. Use **@notes** followed by keywords to find notes. Notes are stored in regular local browser storage with the source title and full address. Windows can insert selected page text. Notes are limited to 200 pages and 5,000 characters per page. Keep independent copies of important notes as clearing app storage may delete them.

With one to three sources, prepare an editable research brief, decision table, action list or study prompt. Windows attaches the chosen page text when you send. Including the displayed links and notes in the draft is optional. Android drafts use the displayed links and notes only. Ask requires a configured model and user submission. Private windows cannot import, use notes or send Ask requests.

Use **Settings → Sidebar shortcuts** to change the six existing shortcuts or restore their original icons. **Tab options → Add to sidebar** pre-fills the page. Custom shortcuts use local initials and never fetch a favicon. Private windows show only the default shortcuts.

Type **@tabs budget**, **@saved budget** or **@read budget** in the web search box or address bar to search this window, bookmarks or the reading list locally. Private windows allow @tabs, @recent and @find within the current window. In Bookmarks, use the options button to rename or remove a bookmark without loading it.

On Android open **More → Find in page** to search within the current tab. **Copy clean link** and **Share clean link** show the address before copying or opening the system share sheet. These commands preserve the current page. Check the address for sensitive data, especially signed links. Clipboard and share destinations are outside Ordinal, including in private mode.

Open the tab options menu on Windows or Android to pin or duplicate a tab. Use **Bookmarks → Reading list** to save, search, mark or remove links. Only titles, links and read status are stored in regular shell storage on this device. This is not an offline copy. Clearing WebView data on Android may erase saved items. Private windows have no reading list.

On Windows use **Ctrl Shift R** for local text-only Reader view with font controls. It works best on articles with paragraphs. **Ctrl Shift D** saves a link, **Ctrl D** toggles a bookmark, **Ctrl M** mutes a tab and **Ctrl 1–9** switches tabs with 9 selecting the last tab.

**Settings → Session recovery** is off by default. With your permission it uses Windows protected storage for up to 50 regular web addresses and their titles, including query strings, pin and mute state and the selected split panes. URLs can contain private information. Review the previous window before restoring it. The active page and split partner reload first. The other tabs load when selected. This saves no form state, page contents or navigation stack. Turning recovery off or clearing website data removes the snapshot. A newer window replaces the stored snapshot as you browse.

Run commands from the **loom** folder with Node 22.12 or later. Install dependencies with `npm ci`, run `npm test`, then use `npm start` for the Windows browser. For isolated desktop QA, run `npm start -- --smoke-test`. Build the separate Windows portable preview with `npm run dist:workspace-preview`. For Android, run `gradle -PordinalWorkspacePreview=true assembleDebug` inside **loom/android** using Gradle 8.9, JDK 17 and Android SDK 35.

Windows shortcuts include Ctrl+F to search the current page, Enter and Shift+Enter to step through results, Ctrl+Tab and Ctrl+Shift+Tab to switch tabs, Ctrl+Shift+N for a private window and Ctrl+plus, Ctrl+minus or Ctrl+0 for zoom. Open Ctrl+K or the shield menu and choose **Copy clean link** to drop common campaign tags from a copy. Inspect the result before sharing. Signed and authentication links can still contain private information.

## Earlier 0.6.0 builds

Windows: open `release/Ordinal-Windows-0.6.0.exe` when the build is available. It is a portable, unsigned early preview.

Android: install `release/Ordinal-Android-0.6.0.apk` when available. This is a debug-signed test build for Android 9 or newer, not a Play Store release.

## Included

- On a new tab, choose the picture button to switch between Coral Reef, Wild Garden, High Tide and the original backgrounds. The three new paintings already contain the white O. The separate vector mark appears on the other backgrounds.
- Pip opens About Ordinal. Miso reads in empty Bookmarks and Fig appears in Ask. The illustrations are original SVG artwork bundled for offline use.

- Open two websites and select Split view in the toolbar or the phone's More menu. The headers switch focus. Swap the panes or exit without closing either tab.
- Find or run (Ctrl K) filters tabs, bookmarks and actions. Ctrl Shift T reopens the most recently closed website address in a regular window. This list stays in memory and clears with website data.
- Ask → Saved prompts inserts an editable draft. Custom prompts persist locally until removed. Private windows cannot use Ask.

- Actual website browsing through Chromium on Windows and Android System WebView on Android; no iframe proxy.
- Multiple tabs, address/search bar, back/forward, reload/stop, quick links, and bookmarks.
- DuckDuckGo search, per-site ad and tracker filtering, a live page counter and a list of blocked domains.
- Private windows on Windows use unique in-memory session partitions. Private Android uses a separate process and WebView data directory, clears that directory’s cookies, cache and web storage on start/exit, and blocks screenshots.
- Private tabs and bookmarks are not saved. Downloads are disabled in private mode. Windows regular-mode downloads use the native save dialog. Android downloads are not implemented yet.
- Remote websites have no access to the native app bridge. Camera, microphone, location, notifications and other site permissions are denied in this version. Android third-party cookies are disabled.

## Ads and trackers

Open the shield on a new tab to change the default. On a website, choose a mode and apply it to reload the page. Other open pages get updated cosmetic styles on their next load. Use default removes a site exception.

- Standard blocks known third-party advertising and tracking requests and hides common ad frames. Standard and Aggressive both block selected first-party YouTube ad requests; sponsored video playback is not guaranteed to be ad-free. Aggressive also checks first-party domains and common ad paths and hides more ad slots. Off disables these filters. Direct navigation remains available.
- Regular choices store exact hostnames on the device until reset. Private windows start on Standard and discard choices when closed. Per-page totals and the first 30 blocked domains stay in memory. Counts measure blocked requests, not the number of ads.
- Windows sends Sec-GPC on web requests. When protection is enabled it filters cross-site Cookie and Set-Cookie headers on requests associated with a tab, and reduces cross-site referrers. This does not isolate every storage API. Android disables third-party cookies independently of the shield setting.
- The Windows browser also downloads EasyList and EasyPrivacy from easylist.to on first regular startup and checks for updates daily. The host receives a network request, including the connecting IP. The filter worker sends no page addresses or cookies. The Ghostery engine evaluates network rules locally. The last successful update stays cached. Private windows share the loaded rules without starting updates. Inspect status or retry under **Ads & trackers → About these filters**.
- The bundled domain and cosmetic rules work offline on both platforms. To refresh before a build, run `node scripts/refresh-filters.cjs` and re-run tests. Review new data and terms before distribution.
- [HaGeZi Multi Light](https://github.com/hagezi/dns-blocklists) is bundled unmodified as shared/filters/light.txt under GPL v3, with the license in LICENSE-HaGeZi.txt. Ordinal reads hostname rules only. The [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat) is bundled unchanged under MPL 2.0. These datasets retain their own licenses.

## Current limits

This is an early browser preview. It does not yet include sync, extensions, password management, default-browser integration, session restore, or automatic updates. Some ads, including embedded video promotions, can still appear. Aggressive filtering can break websites.

## Open-source AI

Use **Ask** in the toolbar. Ordinal discovers installed models on your Ollama server. Select one under Settings → Ollama connection. The model is not bundled in either app; Ollama must be running. See [Ollama](https://ollama.com/download) and the [Qwen model family](https://github.com/QwenLM/Qwen3).

Ordinal supports the Ollama `/api/tags` and `/api/chat` endpoints directly, without a cloud API key. The default address is `http://127.0.0.1:11434`. On Android, this refers to the phone, not your PC. To use a PC-hosted model on your phone, configure a secure HTTPS Ollama endpoint that the phone can reach. Local Android runtimes and the emulator loopback `10.0.2.2` are also supported. Remote HTTP endpoints, URL credentials and redirects are rejected. The current client does not support authenticated remote endpoints.

Messages are held in window memory and are not saved by Ordinal. Model-server logging and retention are controlled by that server. Page text is shared only when you select **Include current page text** or **Attach tabs**. Selected attachments are cleared after sending. Each question can include up to three tabs with 5,500 characters per tab. AI is disabled in private sessions in this version. Answers are shown as plain text, and the AI cannot execute browser commands. It may make mistakes.

Private mode is local session isolation, not anonymity or a VPN. Websites and network providers can still observe connections. Android private storage is cleaned on the next private launch if the process is interrupted, so it should not be treated as forensic erasure. Both apps need further device testing and security review before everyday sensitive use. Android requires HTTPS sites in this version. Some sites may restrict embedded browsers, sign-in, or DRM media.

## Develop and build

Windows requires Node.js and npm:

```powershell
npm ci
npm start
npm test
npm start -- --smoke-test
npm run dist
```

The native smoke test uses its own test profile and local HTTP fixture. It verifies real page loading, remote-page isolation, blocking, private cookies, bookmarks, tab lifecycle, and clearing data. It writes `test-results.json` only after all checks pass.

Android requires JDK 17, Gradle 8.9, Android SDK platform 35 and build tools 35.0.0. Open the `android` folder in Android Studio and build the APK, or use `scripts/android-tools.ps1` to download project-local tools and run `assembleDebug`. Review and accept the SDK terms when prompted. No SDK tools or signing credentials are included in the source archive.

The Android build copies the shared interface and blocklist into assets. Only the trusted local interface receives the Android bridge. Remote websites use separate WebViews.

## Layout

- `ui/`: shared responsive interface.
- `desktop/`: Windows native browser host and restricted bridge.
- `android/`: Android native browser host.
- `shared/`: URL handling, network filters, cosmetic styles and third-party data.
- `tests/`: unit and native integration checks.

Technical references: [Electron WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view), [Electron sessions](https://www.electronjs.org/docs/latest/api/session), and [Android WebView](https://developer.android.com/reference/android/webkit/WebView).


### Spaces and tab context

**Spaces** (sidebar or Find or run) keeps named collections of saved web
pages on this device. Search by title, address, or Space name, and rename
Spaces without changing their links. **Export Spaces** saves a readable
Markdown backup through the system file picker. Use **Import Arc links**
to select or paste an Ordinal backup or Arc's Markdown export, review,
then explicitly save. Arc import groups supported web links by Space and
flattens folders; only the Ordinal backup format is round-trip tested.
Nothing opens or uploads on import. Spaces are not profiles or tab
sessions: they share regular cookies, do not sync, and are unavailable in
private browsing.

In **Ask Ordinal**, selected tabs appear as removable chips. With at least
two pages selected, **Compare tabs** drafts a question for review; only Send
submits it to the configured Ollama server. The attachments apply to that
submission only and are dropped when the selected page changes. Follow-up
replies may still see the earlier chat turns; **Clear chat** starts fresh.
Questions asked from the address bar do not include panel attachments.

### Tab Library and VPN setup

Open **Tab Library** from **Find or run** on Windows or the **Tools** menu on Android. Search the current window’s tabs by title or address, see their site groups and exact duplicate addresses, and switch without reopening a page.

**Settings → VPN setup** links to Proton VPN Free’s official Windows or Android instructions. Proton VPN is a separate app; Ordinal does not provide, start, or verify the tunnel. The guide is only opened when you choose its link.

Settings → VPN setup can now open device VPN settings on Windows and Android.
The operating system or a separate provider app owns the connection; Ordinal does not proxy traffic or show a VPN status indicator.

Use **Spaces → Save open tabs** to review and save links from this window as a new Space. Use **Ask → Saved prompts** to save a draft or edit a custom prompt without sending it. Both stay on this device and are unavailable in private windows.

**Restore or update a Space:** Save open tabs to a new or existing Space (duplicates are skipped), then use **Open saved pages** inside a Space to review and open up to eight URLs together. Already-open tabs in the same window aren’t duplicated. No pages open until you confirm. On Windows, **Ctrl+Shift+A** opens Tab Library even when a website has focus; on Android it remains in More options.

### Local Substrate Search 0.8 (Windows preview)

In Settings → Search provider, start the checksum-pinned Substrate Search 0.8 companion and select Use Substrate Search. The companion is optional and searches a local index (171 seeded entries on a fresh profile), not the whole web. Existing local indexes are preserved. Private windows cannot use the companion, and an unavailable local provider never silently forwards queries to web search. The verified owner-private integrated package will be staged in Substrate-Search only after test completion. Normal web search remains the default.
