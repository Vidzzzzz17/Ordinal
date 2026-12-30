# Development

Use Node.js 22.12+ and npm. On Linux use an OS credential store such as GNOME Keyring or KWallet.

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
npm run smoke
npm audit --audit-level=high
node scripts/check-docs.mjs
```

## Code boundaries

- `electron/main.mjs`: windows, Chromium session policy, navigation, IPC and permissions.
- `electron/preload.cjs`: narrow local application bridge; never expose to remote web content.
- `electron/services/`: AI, settings, store and encrypted profile/key handling.
- `src/components/`: browser chrome and workspace controls.
- `src/hooks/`, `src/lib/`: conversation, actions and intent helpers.
- `scripts/`, `.github/workflows/`: development and verification tooling.

Keep `window.loom`, `persist:loom` and `LOOM_SMOKE_*` compatibility identifiers where required to preserve existing profiles. Do not rewrite published history or rename internal identifiers merely for branding.

CI runs Linux Electron with a temporary GNOME Secret Service keyring and controlled smoke checks. Windows/macOS/Android builds require their own acceptance evidence. Report tests exactly; avoid claiming Brave parity, anonymity or full cross-platform support from one runner.
