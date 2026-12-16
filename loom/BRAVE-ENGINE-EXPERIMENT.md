# Ordinal desktop: Brave network engine experiment

This is a source-only evaluation of [Brave's adblock-rust](https://github.com/brave/adblock-rust) (MPL-2.0), **not** a Brave Shields port. The normal installers and Android are unchanged; no filter subscription is downloaded by Ordinal at runtime.

## Run from source

In a disposable checkout, install the repo dependencies. Install a Rust toolchain and a host linker before building the pinned Node binding. Do not use an unreviewed filter source.

```powershell
npm ci
npm install --no-save --package-lock=false adblock-rs@0.13.7
$env:ORDINAL_TEST_BRAVE_ENGINE = "1"
npm test
$env:ORDINAL_BRAVE_LIST_DIR = Join-Path $PWD ("brave-snapshot-" + (Get-Date -Format yyyyMMdd-HHmmss))
node scripts/prepare-brave-snapshot.cjs $env:ORDINAL_BRAVE_LIST_DIR
npm start
```

The explicit preparation step fetches 24 desktop text sources from the ad, privacy, and first-party entries in [Brave’s upstream catalog](https://github.com/brave/adblock-resources/blob/b5bca2ff2c8f1ab34ca2c173a8f2ba44a5058b68/filter_lists/list_catalog.json). It includes [EasyList and EasyPrivacy](https://easylist.to/pages/licence.html), [uBlock Origin assets](https://github.com/uBlockOrigin/uAssets), and [Brave’s site-specific lists and exceptions](https://github.com/brave/adblock-lists). URLhaus and the Android-only list are excluded. GitHub sources are commit-pinned; EasyList and EasyPrivacy are recorded with hashes from the time the snapshot is made. Runtime verifies the manifest, source names, sizes, and SHA-256 digests before using it. This checks integrity, not a Brave signature. The source lists retain their respective licenses and are not redistributed here.

Confirm “Brave engine with an upstream list snapshot” in Ads & trackers. The earlier two-file EasyList/EasyPrivacy setup is still supported for fixtures. Unset the variable or use the ordinary build to return to the built-in matcher.

Standard uses the default network rules for third-party requests and the designated first-party lists for first-party requests. Aggressive checks both; Off bypasses them. The engine also uses site-specific, ordinary cosmetic selectors (including their exceptions); it does not run scriptlets or procedural actions, redirect requests, use Brave’s signed component updates, or import broader tracking and fingerprinting protections. The app does not download filters while browsing.

Fixture coverage checks that ad and analytics requests can be blocked while the YouTube player endpoint and an ordinary video media URL remain reachable. This does **not** prove that live YouTube pre-roll or mid-roll ads are removed.

## Release gates

- Build and launch the native addon under the exact Windows Electron version and verify it on a real Windows machine before enabling the experiment in a package.
- Add a separate Android integration. An Android WebView cannot be assumed to expose the Chromium hooks used by Brave.
- Compare with a current Brave build under identical conditions: third-party requests, first-party requests, switching windows, rule exceptions, site breakage, startup time, memory, and repeated live YouTube sessions. Report pre-roll, mid-roll, and sponsored cards separately. Do not infer ad-free YouTube from fixture tests.
