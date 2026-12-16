# Loom

A native browser for Windows and Android, inspired by the supplied warm, minimal sidebar reference.

## Use

Windows: open `release/Loom-Windows-0.2.0.exe` when the build is available. It is a portable, unsigned early preview.

Android: install `release/Loom-Android-0.2.0.apk` when available. This is a debug-signed test build for Android 9 or newer, not a Play Store release.

## Included

- Actual website browsing through Chromium on Windows and Android System WebView on Android; no iframe proxy.
- Multiple tabs, address/search bar, back/forward, reload/stop, quick links, and bookmarks.
- DuckDuckGo search, basic domain-based ad/tracker blocking, session blocked-request count, and blocker toggle.
- Private Windows windows use unique in-memory session partitions. Private Android uses a separate process and WebView data directory, clears that directory’s cookies, cache and web storage on start/exit, and blocks screenshots.
- Private tabs and bookmarks are not saved. Downloads are disabled in private mode. Windows regular-mode downloads use the native save dialog. Android downloads are not implemented yet.
- Remote websites have no access to the native app bridge. Camera, microphone, location, notifications and other site permissions are denied in this version. Android third-party cookies are disabled.

## Current limits

This is version 0.2.0, an early browser preview. It does not yet include sync, extensions, password management, default-browser integration, session restore, or automatic updates. The built-in blocklist is a small starter list, not a comprehensive or automatically refreshed filter engine. It does not remove every ad or every form of tracking, including ads served from a site’s own domain. Blocking may interfere with some websites.

## Open-source AI

Use **Ask Loom** in the sidebar. Loom discovers your installed Ollama models and uses the first one unless you select another in AI settings. Your PC already had `qwen2.5vl:7b` installed during development. The model is not bundled in either app; Ollama must be running. See [Ollama](https://ollama.com/download) and the [Qwen model family](https://github.com/QwenLM/Qwen3).

Loom supports the Ollama `/api/tags` and `/api/chat` endpoints directly, without a cloud API key. The default address is `http://127.0.0.1:11434`. On Android, this refers to the phone, not your PC. To use a PC-hosted model on your phone, configure a secure HTTPS Ollama endpoint that the phone can reach. Local Android runtimes and the emulator loopback `10.0.2.2` are also supported. Remote HTTP endpoints, URL credentials and redirects are rejected. The current client does not support authenticated remote endpoints.

Messages are held in window memory and are not saved by Loom. Model-server logging and retention are controlled by that server. Page text is sent only when **Include current page text** is checked; up to three selected tabs are supported, with 5,500 characters per tab. AI is disabled in private sessions in this version. Answers are shown as plain text, and the AI cannot execute browser commands. It may make mistakes.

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
- `shared/`: URL handling and starter blocked domains.
- `tests/`: unit and native integration checks.

Technical references: [Electron WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view), [Electron sessions](https://www.electronjs.org/docs/latest/api/session), and [Android WebView](https://developer.android.com/reference/android/webkit/WebView).
