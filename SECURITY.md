# Security Policy

## Supported versions and scope

Ordinal is a Windows-first desktop browser built on Electron and Chromium, with separate public Windows, macOS and Android prerelease assets. Security fixes are considered for the default branch and active release candidates. No formal LTS, bounty or remediation deadline is promised. See [release status](docs/releases.md).

## Reporting a vulnerability

**Do not publish exploit details, private browsing data, credentials, or security findings in public issues.**

Private vulnerability reporting is enabled. Use [GitHub Security](https://github.com/Vidzzzzz17/Ordinal/security) → **Report a vulnerability** as a community reporter. If unavailable, contact the repository owner through a verified private channel to arrange secure disclosure. Include the affected version/commit, OS, impact, and a minimal safe reproduction using disposable profiles and websites you are authorized to test. Redact sensitive information.

Maintainers assess reports as practical and coordinate disclosure after investigation.

## Security boundaries and invariants

| Surface | Required security property |
| --- | --- |
| Remote website renderer | No Node integration or privileged application preload. Enforce context isolation, web security, nested-webview blocking, safe navigation and popup handling. |
| Local renderer → Electron main | Validate sender frame/origin, arguments and capability scope. Untrusted page content must never invoke the local privileged bridge. |
| Permission requests | Deny by default; supported requests require a secure top-level origin and explicit user grant. Private or unrelated sites must not inherit unintended permissions. |
| Ordinary vs private sessions | Temporary private sessions must not leak browsing data, cookies, history, AI conversations, projects or usage into the normal profile. Clear temporary state on closure. |
| Encrypted profile and credentials | Preserve authenticated encryption, recover/migrate existing data safely, protect the profile key with OS-backed secure storage, and fail closed on unlock failure. |
| AI and context | Treat provider output and website text as untrusted. Use only explicit user-selected page context and approved actions; validate endpoint restrictions and avoid leaking private content or credentials. |
| Network filtering | Maintain accurate, session-specific filter state and explicit per-site settings. Filter failure must be visible; never imply total blocking, anonymity or VPN routing. |
| Build/release integrity | Pin/review dependencies, verify source and artifact hashes, preserve signing and release-channel distinctions. No silent replacement of public preview assets. |

## Reportable findings

Report renderer escapes, unauthorized IPC, privilege escalation, unsafe external navigation/popup handling, permission bypass, cross-session data leakage, profile/key corruption or plaintext exposure, unexpected AI data transmission, filter-policy bypass with meaningful security impact, and dependency/update-integrity failures. Evaluate reachability, severity and impact. Tests and documentation are not proof of prevention.

## Repository security controls

Private vulnerability reporting, dependency graph, Dependabot alerts, secret scanning, push protection and default CodeQL scanning are enabled. Review automated findings; scanners are not an independent security audit or proof of safety.

## Known limitations

- Private browsing is not anonymity; websites and network providers may observe connections.
- Chromium-managed cookies and site storage are not all covered by encrypted JSON profile storage.
- Blocking depends on filter coverage and updates. No promise is made to suppress all ads or trackers or equal Brave.
- Linux fallback credential storage may be weaker; hosted provider data follows provider policies.
- Public desktop installers are unsigned previews, and Android stable signing/upgrade validation remains outstanding. Independent security review and physical platform testing remain release gates.

See [Security model](docs/security-model.md) for implementation details. These limitations do not exclude unexpected boundary failures from reporting.
