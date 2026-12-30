<div align="center">

# Ordinal

**A browser built for focus, privacy and intelligent work.**

Browse the web. Keep context close. Choose what you share.

[Website](https://ordinal-browser.vercel.app/) · [Desktop previews](https://github.com/Vidzzzzz17/Ordinal/releases/tag/desktop-preview) · [Android preview](https://github.com/Vidzzzzz17/Ordinal/releases/tag/android-preview-19) · [Documentation](docs/README.md)

[![CI](https://github.com/Vidzzzzz17/Ordinal/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Vidzzzzz17/Ordinal/actions)
[![MIT license](https://img.shields.io/badge/license-MIT-222222?style=flat-square)](LICENSE)
[![Release channel](https://img.shields.io/badge/release-preview-527b92?style=flat-square)](https://github.com/Vidzzzzz17/Ordinal/releases)

<img width="603" height="413" alt="Ordinal product preview" src="https://github.com/user-attachments/assets/cec3329a-3fe3-4d01-a6ec-3f19ca39516b" />

<img width="45%" alt="Ordinal browser interface" src="https://github.com/user-attachments/assets/47ce1b58-d3f0-4faf-abeb-2bfa98e5e7bb" /> <img width="45%" alt="Ordinal workspace preview" src="https://github.com/user-attachments/assets/31d05481-7412-4976-ab37-c7962d08c3cb" />

</div>

## Your browser, your workspace.

Ordinal is an open-source desktop browser by **Substrate and Vidit Sharma**, built with Electron, Chromium, React and TypeScript. It puts a dedicated AI workspace beside real web pages rather than requiring a separate research app.

> **Release status:** Windows, macOS and Android evaluation downloads are available as GitHub prereleases. Desktop installers are unsigned. Newer development branches are not necessarily represented by public binaries. [Read the release guide](docs/releases.md) before installing.

## What Ordinal does

| Feature | Current default-branch experience |
| --- | --- |
| **Real browsing** | Chromium tabs, navigation, history, find-in-page, zoom, favicons and controlled popup handling. |
| **AI workspace** | Ask questions with page context, reference other tabs and organize related work in tasks. |
| **Model choice** | Local Ollama, supported hosted providers and user-selected endpoints. Hosted providers may receive prompts and context. |
| **Network protection** | EasyList and EasyPrivacy-based filtering with per-site controls. Blocking coverage varies by site and filter update. |
| **Private sessions** | Isolated, temporary private windows; regular application history, conversations and projects are not saved from private sessions. |
| **Permission controls** | Website permissions denied by default; supported requests require secure origins and explicit user approval. |
| **Projects and memory** | Store reusable notes, instructions, tasks and related context in the application profile. |
| **Protected profile** | AES-256-GCM application-profile encryption and OS-backed key protection where supported. |

No browser guarantees that every ad, tracker or threat is blocked. The default branch does not establish Brave-level blocking parity, an integrated VPN, continuous private anonymity, or all features of newer branches. See [security model](docs/security-model.md).

## Get started

| Platform | Preview |
| --- | --- |
| Windows x64 | [Desktop preview](https://github.com/Vidzzzzz17/Ordinal/releases/tag/desktop-preview) |
| macOS universal | [Desktop preview](https://github.com/Vidzzzzz17/Ordinal/releases/tag/desktop-preview) |
| Android | [Preview APK](https://github.com/Vidzzzzz17/Ordinal/releases/tag/android-preview-19) |

Download only the intended artifact. The desktop release lists several distinct assets and a SHA-256 manifest. Read the release notes and verify the matching digest. Do not disable OS security protections for unsigned software. For Android, stable signing and upgrade compatibility remain release gates.

### Build from source

Use Node.js 22.12+ and npm, with an appropriate OS credential store.

```bash
git clone https://github.com/Vidzzzzz17/Ordinal.git
cd Ordinal
npm ci
npm run dev
```

```bash
npm run typecheck
npm run build
npm start
```

To configure AI, open **Settings → Intelligence**. Ollama can use loopback HTTP; remote endpoints require HTTPS. OpenRouter and Vercel AI Gateway require compatible credentials and provider availability. See [development](docs/development.md).

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl/⌘ K | Command bar |
| Ctrl/⌘ T / W | New task / close tab |
| Ctrl/⌘ L | Address bar |
| Ctrl/⌘ B | Toggle task rail |
| Ctrl/⌘ Shift N | Private window |
| Ctrl/⌘ Shift T | Reopen closed tab |
| Ctrl/⌘ 1–9 | Switch tabs |
| Ctrl/⌘ [ / ] | Back / forward |
| Ctrl/⌘ + / - | Zoom |
| F5 / Ctrl R | Reload |
| Ctrl , | Settings |
| @ in composer | Reference a tab |
| Esc | Dismiss overlays |

## Repository structure

```text
Ordinal/
├── electron/             # Browser sessions, main process and secure services
├── src/                  # React browser chrome and AI workspace
│   ├── components/
│   ├── hooks/
│   └── lib/
├── scripts/              # Development, smoke and documentation checks
├── docs/                 # Architecture, release information and threat model
└── .github/              # CI, dependency policy and community templates
```

```bash
npm ci
npm run typecheck
npm run build
npm run smoke
npm audit --audit-level=high
node scripts/check-docs.mjs
```

CI exercises the Linux desktop with a temporary credential store and ad-blocking smoke checks. Physical-device and release-specific validation remain separate. The original `LOOM_SMOKE_*` identifiers are retained for compatibility.

## Security and privacy

Remote pages are untrusted and do not receive the privileged local preload API or Node.js integration. Application profile encryption is distinct from Chromium-managed cookies and site storage. Private browsing does not hide IP addresses or browsing connections from websites or network operators. Hosted AI sends the context selected for a request to its configured provider.

Linux users should use a supported OS keyring; the weaker `basic_text` fallback is surfaced. Keep browser and OS components updated.

[Threat model](docs/security-model.md) · [Security policy](SECURITY.md) · [Responsible disclosure](https://github.com/Vidzzzzz17/Ordinal/security)

## Documentation and community

| Learn | Contribute |
| --- | --- |
| [Architecture](docs/architecture.md) | [Contribution guide](CONTRIBUTING.md) |
| [Development](docs/development.md) | [Code of conduct](CODE_OF_CONDUCT.md) |
| [Release status](docs/releases.md) | [Governance](GOVERNANCE.md) |
| [Changelog](CHANGELOG.md) | [Support](SUPPORT.md) |

## License

Ordinal's project-owned source is available under the [MIT License](LICENSE). Third-party libraries, filter lists and other assets retain their respective licenses and notices. See [NOTICE](NOTICE) and [licensing](docs/licensing.md).

<div align="center">

**Built by Substrate · Maintained by [Vidit Sharma](https://github.com/Vidzzzzz17)**

</div>
