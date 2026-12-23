# Security Policy

## Supported versions

Security fixes are developed against the latest supported Loom release and the
default branch. Preview builds may contain incomplete security work and should
not be treated as production-hardened releases.

## Reporting a vulnerability

Please do not publish exploit details in a public issue. Use GitHub's private
vulnerability reporting / Security Advisories feature for this repository when
available, and include the affected Loom version, operating system, impact,
and steps needed for the maintainers to reproduce the issue safely.

## Scope and limitations

Loom embeds Electron and Chromium. Security depends on keeping Electron,
Chromium, Node.js, npm dependencies, and the host operating system updated.
A successful automated test run is not a security certification. Private
browsing does not provide anonymity from websites, network operators, or
internet providers.
