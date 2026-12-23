# Security Policy

## Supported versions

Security fixes are developed against the latest supported Ordinal release and
the default branch. Preview builds may contain incomplete security work and
must not be treated as production-hardened releases.

## Reporting a vulnerability

Please do not publish exploit details in a public issue. Use GitHub's private
vulnerability reporting or Security Advisories feature for this repository
when available. Include the affected Ordinal version, operating system, impact,
and safe reproduction steps. Do not include real credentials, personal data,
or information belonging to another person.

## Scope and limitations

Ordinal embeds Electron and Chromium. Its security depends on keeping Electron,
Chromium, Node.js, npm dependencies, and the host operating system updated.
A successful automated test run is not a security certification. Private
browsing does not provide anonymity from websites, network operators, or
internet providers. See [the security model](docs/security-model.md) for the
current trust boundaries and known limitations.
