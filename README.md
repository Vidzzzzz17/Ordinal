# Ordinal

<img width="603" height="413" alt="Screenshot 2026-12-16 074819" src="https://github.com/user-attachments/assets/cec3329a-3fe3-4d01-a6ec-3f19ca39516b" /> <img width="622" height="420" alt="Screenshot 2026-12-16 074807" src="https://github.com/user-attachments/assets/47ce1b58-d3f0-4faf-abeb-2bfa98e5e7bb" /> <img width="627" height="430" alt="Screenshot 2026-12-16 074814" src="https://github.com/user-attachments/assets/31d05481-7412-4976-ab37-c7962d08c3cb" />



**A private desktop browser with an integrated AI workspace.**

Ordinal brings everyday browsing and task-oriented AI into one focused desktop environment. Browse real websites, work with page context, and keep research, conversations, and projects alongside the pages they belong to.

Built with Electron, Chromium, React, and TypeScript.

[![CI](https://github.com/Vidzzzzz17/ordinal/actions/workflows/ci.yml/badge.svg)](https://github.com/Vidzzzzz17/ordinal/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-informational.svg)](LICENSE)

---

## Product

Ordinal's public product overview and expanded feature copy are maintained in [`docs/website-release-copy.md`](docs/website-release-copy.md). The visual identity direction for original mascots is documented in [`docs/mascot-system.md`](docs/mascot-system.md).

- **A real browser.** Chromium-powered tabs, navigation, history, find-in-page, zoom, favicons, and popup handling.
- **An AI workspace beside the page.** Ask questions grounded in the current page, bring other tabs into context, and keep work organized as tasks.
- **Provider choice.** Use a local Ollama model or connect supported hosted providers. Provider credentials are stored in the OS-backed secure-storage layer.
- **Browser actions with controls.** Ask Ordinal to open or read pages. Choose whether actions require confirmation.
- **Projects and memory.** Keep reusable instructions, notes, and related tasks together on the device.
- **Privacy controls.** Private windows use isolated, temporary sessions. Website permissions are denied by default and require an explicit prompt.
- **Network protection.** EasyList and EasyPrivacy-based filtering, including per-site controls.

## Security and privacy

Security is a design requirement, not a marketing guarantee. Ordinal applies layered protections to the Electron shell, remote website renderers, local data, and browser permissions.

- Remote website content is treated as untrusted and does not receive the application's preload bridge or Node.js integration.
- Privileged IPC is restricted to the trusted local application frame.
- Website permissions are denied by default; supported requests require a secure top-level origin and user approval.
- Application profile data and saved provider credentials are encrypted at rest with AES-256-GCM. The profile key is protected through Electron's asynchronous `safeStorage` integration with the operating-system credential store.
- Existing profile data is migrated before normal startup. If encrypted profile data cannot be unlocked, Ordinal fails closed rather than replacing it with plaintext.
- Private windows do not write browsing history, conversations, memory, projects, or usage into the regular application profile.

**Important limitations:** private browsing is not anonymity. Websites, network operators, and internet providers can still observe connections. Chromium-managed cookies and site storage are not all covered by the application's encrypted JSON profile store. Hosted AI providers receive prompts and page context sent to them and apply their own privacy policies. Automated CI is not a security certification; keep the application and operating system updated and report suspected vulnerabilities privately.

See [Security Policy](SECURITY.md) and [Security Model](docs/security-model.md).

## Getting started

### Requirements

- Node.js 22.12 or newer
- npm
- Windows 10/11 or a supported macOS release for packaged desktop use
- A supported OS credential store for protected local secrets

### Install and run

```bash
git clone https://github.com/Vidzzzzz17/ordinal.git Ordinal
cd Ordinal
npm ci
npm run dev
```

### Production installers

Ordinal's distributable installers target **Windows x64** and **macOS universal (Apple silicon and Intel)** only.

- Windows: NSIS `.exe` installer.
- macOS: universal `.dmg` installer and `.zip` application archive.

Linux installer packages are not part of the release pipeline. Linux remains available as a development/CI environment, not a supported packaged release target.

### Release signing (maintainers)

Version-tag releases are configured to fail closed unless signing credentials are present and the platform verification steps pass. Configure these as **GitHub Actions repository secrets** before creating a version tag; never commit certificates, passwords, or private keys to the repository.

- `WIN_CSC_LINK`: base64-encoded PFX/P12 Authenticode code-signing certificate.
- `WIN_CSC_KEY_PASSWORD`: password for that certificate.
- `MAC_CSC_LINK`: base64-encoded Developer ID Application certificate in P12/PFX format.
- `MAC_CSC_KEY_PASSWORD`: password for that certificate.
- `APPLE_API_KEY_P8_BASE64`: base64-encoded App Store Connect API private key (.p8).
- `APPLE_API_KEY_ID`: App Store Connect API key ID.
- `APPLE_API_ISSUER`: App Store Connect issuer UUID.

The Apple account must have the appropriate Developer ID signing capability and notarization access. A manual signed validation run verifies both platforms before a version tag is pushed. A normal pull-request build is intentionally unsigned and is not a public release.

A release maintainer with the required organisational authority must obtain and configure these credentials. Do not send signing secrets through chat, issues, or pull-request comments. Follow the [step-by-step release signing setup](docs/release-signing.md) and inspect the [release workflow](.github/workflows/release.yml).

### Production build

```bash
npm run typecheck
npm run build
npm start
```

### Importing from another browser

Open **Settings → Memory & data → Bring your browser data**. Ordinal scans standard local profile locations for Chrome, Microsoft Edge, Brave, Firefox and Arc, then lets you select the profiles to import. Chromium profiles contribute `Bookmarks` JSON and `History` SQLite files; Firefox contributes `places.sqlite`. If a profile is not detected, you can still choose Netscape bookmark HTML exports (`.html` / `.htm`) or supported JSON bookmark/history exports manually. Review the preview counts and explicitly confirm the import. Close the source browser before selecting profile databases so SQLite can provide the most complete snapshot. The database is opened read-only; Ordinal does not modify the source profile. Imported bookmarks and recent per-site history are stored locally in Ordinal's encrypted application data store. Passwords, cookies, payment methods, extension data, active sessions, open tabs and other OS-protected credentials are intentionally excluded.

## AI providers

Open **Settings → Intelligence**.

- **Ollama** — local model endpoint; loopback HTTP is supported.
- **OpenRouter** — connect with your provider API key.
- **Vercel AI Gateway** — connect with your gateway key.

Remote Ollama endpoints must use HTTPS. Ordinal does not make hosted AI local: prompts and the page context you choose to submit are sent to the selected provider.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/⌘ K` | Open command bar |
| `Ctrl/⌘ T` | New task |
| `Ctrl/⌘ L` | Focus the address bar |
| `Ctrl/⌘ W` | Close tab |
| `Ctrl/⌘ B` | Toggle task rail |
| `Ctrl/⌘ Shift N` | Open private window |
| `Ctrl/⌘ Shift T` | Reopen closed tab |
| `Ctrl/⌘ 1…9` | Switch to tab |
| `Ctrl/⌘ [` / `]` | Back / forward |
| `Ctrl/⌘ =` / `-` | Zoom |
| `F5` / `Ctrl R` | Reload |
| `Ctrl ,` | Settings |
| `@` in the composer | Reference another tab |
| `Esc` | Dismiss overlays |

## Development

```bash
npm ci
npm run typecheck
npm run build
npm run smoke
```

CI runs security and Electron smoke checks on Linux and build/type-check checks on Windows and macOS. Release installers are built and validated separately on native Windows and macOS runners.

Optional smoke scenarios use the existing `LOOM_SMOKE_*` environment variable names for compatibility with the original test harness.

## Repository map

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/     # Structured issue forms
│   ├── workflows/          # Continuous integration
│   └── dependabot.yml      # Dependency update policy
├── docs/
│   ├── architecture.md     # Application boundaries and data flow
│   └── security-model.md   # Threat model and security controls
├── electron/
│   ├── main.mjs            # Windows, IPC, sessions, browser security
│   ├── preload.cjs         # Narrow renderer bridge
│   └── services/           # AI, settings, encrypted storage
├── scripts/                # Development and smoke-test tooling
└── src/
    ├── components/         # Browser and workspace interface
    ├── hooks/              # Stateful application behavior
    └── lib/                # Intent, skills, rendering, utilities
```

See [Architecture](docs/architecture.md) and [Contributing](CONTRIBUTING.md).

## License

Ordinal is distributed under the [MIT License](LICENSE). Third-party dependencies retain their own licenses and notices.
