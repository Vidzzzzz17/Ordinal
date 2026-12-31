# Ordinal Workspace Preview 0.6.7

This candidate replaces the 0.6.6 Windows portable launcher with a regular per-user NSIS installer. The earlier public portable file was checksum-verified but failed to open a browser window on a physical Windows PC. The installer lets the user choose its location and creates normal Start menu and desktop shortcuts; it keeps the existing **Ordinal Workspace Preview** identity and profile, separate from stable Ordinal. It does not delete browsing data on uninstall. The executable is not signed; do not disable OS security protections.

## Search
Settings → Search provider lets users select DuckDuckGo, Google, Bing, Brave Search, Ecosia, Startpage or Yahoo on Windows and Android. The chosen provider is used for both address and new-tab searches; direct URLs are opened unchanged. Private windows inherit the last web engine and may change it for that session only. Explicit device-local search prefixes remain local. Windows retains optional Substrate Search, with no silent web fallback while its local service is stopped.

## Migration
Settings → Import from another browser → Find installed browsers discovers known Windows Chromium bookmark files (Chrome, Edge, Brave, Vivaldi, Chromium, Opera and Opera GX). No bookmark content is read until a profile is selected; review the normalized preview, select the intended bookmarks, then import. Source files are not changed, unsupported addresses and duplicates are rejected, and no pages are opened. Firefox, Safari, Arc and other exports can still be chosen manually. Passwords, cookies, history and account sessions are not imported. The 2,000-link review limit and 6 MB file limit remain.

## Reliability
State updates from native browsing events are coalesced to one per frame; unchanged and hidden native views are not repeatedly resized. Load errors and destroyed tab contents can be recovered by retry. Normal relaunches reuse the same profile-owning browser instance, and an explicit HTTP(S) startup URL opens there rather than contending for browser profile files. This is a focused reliability improvement, not a claim of benchmarked performance or complete browser parity.

## Verification gates
- Node tests and Windows source-browser smoke (includes local fixture browsing, search routing and selected bookmark import).
- Build and install the exact new unsigned installer on a clean Windows runner, launch it and verify native loopback HTTP navigation through its normal URL launch entry point; source smoke separately exercises the address bar.
- Build the Android debug preview, exercise its foreground launch and provider-selection bridge on an emulator.
- Physical Windows install/launch and browsing remain required before describing the reported user-device failure as fixed. The public 0.6.6 download and website are not replaced until this candidate has been verified.
