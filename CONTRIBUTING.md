# Contributing

Thank you for considering a contribution to Ordinal.

## Before you begin

- Check existing issues and pull requests before starting substantial work.
- For significant changes, open an issue first to discuss scope and compatibility.
- Keep changes focused. Avoid bundling unrelated refactors with behavior changes.
- Never commit API keys, credentials, private browsing data, local profile files, or generated build output.

## Development setup

Requirements: Node.js 22.12+ and npm.

```bash
git clone https://github.com/Vidzzzzz17/loom.git Ordinal
cd Ordinal
npm ci
npm run dev
```

## Quality checks

Run the relevant checks before opening a pull request:

```bash
npm run typecheck
npm run build
npm run smoke
npm audit --audit-level=high
```

Security-sensitive changes should include tests for both allowed and denied paths. Do not weaken Electron isolation, permission defaults, IPC validation, or encrypted-storage failure handling to make a test pass.

## Pull requests

A pull request should include:

1. A concise problem statement and proposed change.
2. User-visible behavior and compatibility considerations.
3. Tests run and their results.
4. Screenshots or recordings for meaningful interface changes.
5. Security and privacy implications, including any new data collection or network access.

Keep documentation current and use conventional, descriptive commit messages where practical.
