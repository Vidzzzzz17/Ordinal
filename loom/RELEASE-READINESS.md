# Ordinal 0.6.0 release gates

This is for Ordinal in `loom/`, not the separate Loom AI-task browser at the repository root. The existing Vercel production project should not be switched to a different root or branch.

## What CI checks

- Reconstructs the actual public Windows EXE and Android APK from the website, then matches the checked-in manifest's lengths and SHA-256 checksums before running either app.
- On Windows x64, opens that executable and checks that the browser window stays open. Separately runs the source-level Windows browser smoke with local fixtures.
- On Android 15 x86_64, verifies the APK signature, installs the same public APK, opens its launcher and checks that it stays in the foreground. This is not a physical phone, private-mode, or real-world browsing check.
- Uses no developer keys or personal profiles and publishes nothing.

## Before an official release

1. Run the candidate on a real Windows 11 PC and Android phone with disposable profiles. Check new tab, HTTPS navigation, back/forward, split view, bookmarks, permission denials, and a private cookie check. Verify that private cookies do not cross to regular browsing after closing and reopening a private window. Check one fresh install and one update with existing non-sensitive test data.
2. Choose a distribution path. The current Windows EXE is an unsigned portable preview, not a signed installer. Give official Windows releases a trusted signing identity or use an approved Store path. Do not ask visitors to bypass SmartScreen.
3. Replace Android debug signing with a release signing identity kept outside the repository. If retaining the same application ID, the release-signed APK cannot upgrade the debug-signed APK in place; test that transition safely and document the data impact before launch. If choosing Play, verify the current target API, app signing, account and testing requirements first, then ship a signed release AAB through the selected track. Do not revoke or replace anyone's existing keys as part of preview checks.
4. Set an update owner and security cadence for Electron and Android System WebView. Check the exact Electron version in the lockfile, not just a version range. Explain how users learn about a newer build and replace this version. No automatic update claims today.
5. Before making a preview public announcement, label the current binaries as preview builds. Link the privacy notes and provide a way to report issues; keep real-provider validation separate from local fixtures.

References: [Electron code signing](https://www.electronjs.org/docs/latest/tutorial/code-signing), [Android signing](https://developer.android.com/studio/publish/app-signing), [Google Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878).
