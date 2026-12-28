# Security Model

This document describes the current security boundaries and known limitations. It is an implementation overview, not a certification or guarantee that every threat is prevented.

## Assets

Ordinal is designed to protect:

- Saved browser history, conversations, memory, projects, settings, and provider credentials.
- The local application bridge and privileged main-process operations.
- Browser session separation, including private windows.
- User choice over website permissions and per-site network protection.

## Trust boundaries

### Local application and remote websites

The local React application is trusted to present the browser interface. Website content is untrusted. Remote webviews are configured without Node.js integration or the local preload bridge, with web security enabled and nested webviews disabled. Navigation and external URL handling are constrained by main-process policy.

### IPC

Privileged IPC is intended for the trusted local application frame. Handlers validate the sender and reject blocked operations from private windows. The preload bridge exposes narrow methods rather than raw Electron objects.

### Website permissions

Permissions are denied by default. Supported secure-origin, top-level requests can prompt the user. Grants are session-scoped; unsupported permission types are denied.

### Local data at rest

Application JSON profile data is encrypted with AES-256-GCM. A randomly generated profile key is protected using Electron's asynchronous `safeStorage` API and the operating-system credential store. Writes use an atomic replacement strategy. Legacy plaintext and prior encrypted formats are migrated before normal use. If encrypted data exists but its key cannot be recovered, startup fails closed instead of silently replacing the data.

Linux users should use GNOME Keyring or KWallet. Electron's `basic_text` fallback offers weaker protection; the application surfaces this condition and does not store hosted provider credentials when the backend is not protected.

### Private windows

Private windows use isolated, non-persistent sessions and clear their session storage/cache when closed. They do not write history, conversations, memory, projects, settings, or usage into the regular application profile.

## Network and provider privacy

Ordinal sends Do Not Track and Global Privacy Control signals and reduces cross-site referrer detail. Network filtering uses EasyList, EasyPrivacy, and selected uBlock filter lists through Ghostery's Electron-compatible engine. Regular sessions also enable cosmetic filtering; private sessions use a separate network-filtering engine. Users can pause protection per site, and those exceptions are isolated from private sessions. Filter data is cached locally and refreshed when older than 24 hours; if a refresh fails, Ordinal attempts to restore the last saved engine. A first-run failure before a valid cache exists can leave filtering unavailable, which is surfaced in Settings.

Local Ollama endpoints may use loopback HTTP. Remote Ollama endpoints must use HTTPS, and URLs containing embedded credentials are rejected. AI requests enforce aggregate prompt/context limits, a four-request concurrency ceiling, a 1 MB generated-output ceiling, and a per-event stream buffer limit. Provider requests reject redirects so credentials and submitted content are not silently forwarded to a different destination. Saved browsing history, memory notes, and prior thread titles are not automatically attached to AI prompts; only the current conversation and page context explicitly attached to that request are sent. Attached page context is still transmitted to the selected provider and should be treated as shared with that provider. Browser migration limits each file to 25 MiB, the combined selection to 50 MiB, the number of files to 16, and parsed bookmarks/history to 5,000 each. Files are parsed sequentially, and non-SQLite input is read with a bounded stream. Stored visits, imported bookmarks/history, and memory page references are normalized to HTTP(S), reject embedded credentials, and have an 8 KB URL limit. When a user selects a hosted AI provider, the prompt and page context they submit are sent to that provider and are governed by its policies.

## Browser data import

Browser migration scans standard local browser profile locations for supported browser data files and exposes only opaque profile identifiers and display metadata to the renderer; file paths remain in the Electron main process. Users select detected profiles or explicitly choose files through the native file picker. The importer enforces a 100 MB per-file limit (up to sixteen files per import), caps parsed records, accepts only HTTP(S) URLs without embedded credentials, and presents a preview before committing. The importer handles Netscape bookmark HTML, supported JSON exports, Chromium-family Bookmarks JSON and History SQLite databases (Chrome, Edge, Brave and Arc), and Firefox places.sqlite. SQLite files are opened read-only and only bookmark URLs/titles plus recent per-site visit metadata are transferred. The importer does not transfer passwords, cookies, payment methods, authentication tokens, extension data, open tabs, or active sessions. Imported data is stored in the local encrypted application data file.

## Known limitations

- Private browsing is not anonymity. Websites, network operators, and internet providers can still observe connections.
- Chromium-managed cookies and website storage are not all covered by the application's encrypted JSON profile store.
- The application depends on Electron/Chromium and the host operating system; updates remain essential.
- Automated CI and smoke tests do not replace manual testing, independent security review, or penetration testing. Current CI runs the Electron runtime smoke test on Linux and build/type-check checks on Windows and macOS; it does not yet run native Electron runtime smoke tests on all three platforms.
- Windows and macOS need release-specific manual validation in addition to Linux CI.

## Security reporting

Please use GitHub's private vulnerability reporting or Security Advisories feature when available. Do not publish exploit details or secrets in public issues. See [SECURITY.md](../SECURITY.md).
