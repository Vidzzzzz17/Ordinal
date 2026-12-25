# Ordinal website copy — release update

This file is the approved content source for the Ordinal marketing website at https://ordinal-browser.vercel.app/.

## Hero

**A calmer way to browse, think and get things done.**

Ordinal brings a capable desktop browser and a focused AI workspace together. Keep the pages you're exploring, the questions you're asking and the work you're doing in one considered environment.

Primary CTA: **Explore Ordinal**
Secondary CTA: **Read the latest changes**

## What makes Ordinal different

### A browser first
A Chromium-powered desktop browser with tabs, navigation, history, find-in-page, zoom, favicons and popup handling. Websites remain real websites; the AI workspace sits alongside your browsing rather than replacing it.

### An AI workspace with choice
Bring the current page or selected tabs into a conversation, organise work into tasks and projects, and choose between a local Ollama model or supported hosted providers. Hosted providers receive the prompts and page context you choose to send.

### Ordinal Passport
A personal, locally stored browser profile. Edit your display name, username, short bio and locale; add a local avatar; export or reset your profile. Passport data is encrypted in the application profile and is not a public social profile.

### Bring your browser data
Move supported bookmarks and recent per-site history from Chrome, Edge, Brave, Firefox and Arc. Ordinal can discover standard local profiles or import supported HTML/JSON exports. Review a preview and confirm before importing. Source databases are opened read-only.

**Migration scope:** passwords, cookies, payment methods, authentication tokens, extensions, active sessions, open tabs, downloads and autofill are not imported. Close the source browser before importing for the most consistent database snapshot.

### Privacy controls
Private windows use isolated temporary sessions. Website permissions are denied by default and supported requests require explicit approval. Ordinal sends Do Not Track and Global Privacy Control signals and reduces cross-site referrer detail.

### Network protection
Filtering combines EasyList, EasyPrivacy and selected uBlock lists, with per-site controls and a local cache fallback. Filter lists are not a guarantee that every ad or tracker will be blocked.

## What's new

- **Passport:** a personal profile card with local avatar, editable details, export and reset.
- **Browser migration:** local profile discovery and consent-based import for supported browsers.
- **Safer data handling:** bounded import sizes, URL validation, credential rejection and duplicate handling.
- **Hardened AI requests:** input, output, stream and concurrency limits; provider redirects rejected.
- **Stronger browser boundaries:** narrow application IPC, untrusted remote website renderers and default-deny website permissions.
- **Windows and macOS preview installers:** Windows x64 and universal macOS packages (Apple silicon and Intel) are published as unsigned previews on the desktop-preview GitHub release. Signed Windows and notarized macOS releases remain gated on signing credentials and final platform checks. An Android installer is not available from this release channel. Linux installers are not part of the release plan.

## Downloads

Use the stable desktop-preview GitHub release as the canonical preview download destination:
- Windows x64: https://github.com/Vidzzzzz17/Ordinal/releases/download/desktop-preview/Ordinal-Windows-x64-setup.exe
- macOS universal (DMG): https://github.com/Vidzzzzz17/Ordinal/releases/download/desktop-preview/Ordinal-macOS-universal.dmg
- macOS universal (ZIP): https://github.com/Vidzzzzz17/Ordinal/releases/download/desktop-preview/Ordinal-macOS-universal.zip
- Preview notes and checksums: https://github.com/Vidzzzzz17/Ordinal/releases/tag/desktop-preview

The website download buttons link to the stable preview-release asset names, which are refreshed by the release workflow when a new preview build passes. Do not link the website to temporary GitHub Actions artifacts: those are expiring build outputs and may require GitHub authentication. When a signed, notarized versioned release is published, switch the website to that release's stable asset URLs.

Until a public release exists, label any available build as a **preview** and state whether it is unsigned. Never imply that an unsigned preview has Authenticode signing, Developer ID signing or Apple notarization.

## Trust and transparency

Ordinal is built with layered protections, but it is not an anonymity tool or a security certification. Websites, network operators and internet providers can still observe network connections. Chromium-managed cookies and website storage are not all covered by the application's encrypted JSON profile store. Hosted AI providers apply their own data policies to information sent to them. Keep Ordinal and your operating system updated.

Read the [Security Model](https://github.com/Vidzzzzz17/ordinal/blob/main/docs/security-model.md), [Security Policy](https://github.com/Vidzzzzz17/ordinal/blob/main/SECURITY.md) and [Changelog](https://github.com/Vidzzzzz17/ordinal/blob/main/CHANGELOG.md).

## Mascot and illustration direction

Use an original Ordinal illustration family: loose but deliberate pen lines, warm paper-like negative space, a limited charcoal/ivory palette and occasional restrained accent colour. Keep characters expressive through posture and small gestures rather than oversized cartoon faces. Create distinct original artwork for onboarding, empty states, migration, privacy and the AI workspace. Avoid copying Notioly or another brand's characters, poses or source files.
