# Architecture

Ordinal is a desktop application built around Electron, Chromium, React, and TypeScript. The repository keeps privileged operating-system access in the Electron main process and presents the browser/workspace interface in a local renderer.

## Runtime boundaries

```text
┌─────────────────────────────────────────────────────────────┐
│ Electron main process                                       │
│ window lifecycle · IPC validation · session policy          │
│                                                             │
│  ┌──────────────────────┐       ┌────────────────────────┐  │
│  │ Local application    │       │ Remote website content │  │
│  │ React + TypeScript   │       │ Chromium webview       │  │
│  │ narrow preload API   │       │ isolated session       │  │
│  └──────────────────────┘       └────────────────────────┘  │
│             │                              │                 │
│             ▼                              ▼                 │
│  ┌──────────────────────┐       permission and navigation   │
│  │ Application services │       policy enforced by main     │
│  │ AI · settings · data │                                      │
│  └──────────────────────┘                                      │
└─────────────────────────────────────────────────────────────┘
```

The local renderer uses a context-isolated preload bridge. Remote web content is untrusted: it does not receive the local preload API or Node.js integration. Privileged IPC handlers validate that requests originate from the trusted local application frame.

## Main areas

- `electron/main.mjs`: window creation, navigation policy, session configuration, website permissions, IPC authorization, and smoke-test orchestration.
- `electron/preload.cjs`: the narrow `window.loom` bridge retained for compatibility with existing renderer code and profile integrations.
- `electron/services/ai.mjs`: provider selection, request construction, streaming, cancellation, and model metadata.
- `electron/services/settings.mjs`: preferences, provider credentials, endpoint validation, and site-protection settings.
- `electron/services/secure-json.mjs`: encrypted application-profile serialization and legacy-data migration.
- `electron/services/store.mjs`: history, conversations, memory, projects, and usage data.
- `src/components/`: browser chrome, tabs, tasks, settings, and profile interface.
- `src/hooks/`: stateful task and conversation behavior.
- `src/lib/`: intent routing, skills, rendering helpers, and shared utilities.

## Data flow

1. The renderer calls a typed method exposed by the preload bridge. Browser migration is initiated by a native file picker, parsed in the main process, held as a short-lived preview, and committed only after the user confirms. Imported URLs are restricted to HTTP(S); no browser credentials or session databases are read.
2. The main process verifies the sender and applies the relevant policy.
3. A focused service performs the operation and validates external inputs.
4. Results return through the bridge; remote pages do not gain access to application services.

## Compatibility

The public product name is Ordinal. The existing `window.loom` bridge, `persist:loom` browser partition, and legacy profile-directory detection remain in place to avoid breaking existing user profiles during the rebrand. They are implementation compatibility identifiers, not the product name.
