# Ordinal desktop: Brave network engine experiment

This is a source-only evaluation of [Brave's adblock-rust](https://github.com/brave/adblock-rust) (MPL-2.0), **not** a Brave Shields port. The normal installers and Android are unchanged; no filter subscription is downloaded by Ordinal at runtime.

## Run from source

In a disposable checkout, install the repo dependencies. Install a Rust toolchain and a host linker before building the pinned Node binding. Do not use an unreviewed filter source.

```powershell
npm ci
npm install --no-save --package-lock=false adblock-rs@0.13.7
$env:ORDINAL_TEST_BRAVE_ENGINE = "1"
npm test
$env:ORDINAL_BRAVE_LIST_DIR = "C:\\full\\path\\to\\local-filter-snapshots"
npm start
```

Place locally saved copies of [EasyList](https://easylist.to/easylist/easylist.txt) and [EasyPrivacy](https://easylist.to/easylist/easyprivacy.txt) there, named `easylist.txt` and `easyprivacy.txt`. Each must be a nonempty file under 4 MiB. Their [licenses and attribution](https://easylist.to/pages/licence.html) apply. No upstream binary or lists are committed or redistributed here. Confirm the experiment is active in Ordinal's Ads & trackers panel. Unset the variable or use the ordinary build to return to the built-in matcher.

Standard consults the Brave engine on third-party requests; Aggressive also consults it for first-party requests. The existing focused YouTube rules remain in Standard. Site-level Off stays Off. Direct navigations are not filtered by the experiment. The engine evaluates request types and exceptions locally; this experiment does not execute scriptlets, process redirects, subscribe to dynamic lists, or import browser-level tracking/fingerprinting features.

## Release gates

- Build and launch the native addon under the exact Windows Electron version and verify it on a real Windows machine before enabling the experiment in a package.
- Add a separate Android integration. An Android WebView cannot be assumed to expose the Chromium hooks used by Brave.
- Compare with a current Brave build under identical conditions: third-party requests, first-party requests, switching windows, rule exceptions, site breakage, startup time, memory, and repeated live YouTube sessions. Report pre-roll, mid-roll, and sponsored cards separately. Do not infer ad-free YouTube from fixture tests.
