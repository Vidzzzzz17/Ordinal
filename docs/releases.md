# Ordinal release status

## Verified GitHub distribution (2026-12-31)

| Public prerelease | Artifacts |
| --- | --- |
| [Desktop preview](https://github.com/Vidzzzzz17/Ordinal/releases/tag/desktop-preview) | Windows x64 NSIS, macOS universal DMG/ZIP, SHA-256 manifest. Unsigned evaluation builds. |
| [Android preview 19](https://github.com/Vidzzzzz17/Ordinal/releases/tag/android-preview-19) | Preview APK and separate unsigned release APK; stable signing key required for reliable updates. |

The default branch is version 0.2.0. The repository also has newer development work on separate branches. Published artifact names and release descriptions do not establish that every recent source change is shipped. Review build provenance for the exact asset.

The desktop release includes two distinct Windows files. The historical Windows package `Ordinal-0.2.0-win-x64-setup.exe` was verified in source workflow run [51722488983](https://github.com/Vidzzzzz17/Ordinal/actions/runs/51722488983); its GitHub release asset digest is:

```text
96b57ae0f17e886309c7bb7782b81d6ae8718e1de6d5dd8f1c9654b275150b22
```

The separately named `Ordinal-Windows-x64-setup.exe` is a different artifact, listed in the current release checksum manifest. Its SHA-256 is:

```text
9b1901f0bfc70f8c871eeb3f516be5668504fced8a40d646824c362f0daf738f
```

[Read-only verification run 52867527916](https://github.com/Vidzzzzz17/Ordinal/actions/runs/52867527916) downloaded both Windows files and confirmed their exact digests. The current manifest contains `Ordinal-Windows-x64-setup.exe` and the two macOS files, but omits the historical `Ordinal-0.2.0-win-x64-setup.exe`. Use the independently verified historical digest above for that older file; never interchange these hashes. No release artifacts or checksum manifests were replaced.

## Verify your download

Download the appropriate installer and matching `SHA256SUMS.txt` from the same desktop release. Compare the digest for the exact file:

```powershell
Get-FileHash .\Ordinal-0.2.0-win-x64-setup.exe -Algorithm SHA256
```

Do not disable Windows or macOS security protections or install an unsigned APK as a stable update. The release verification workflow is manual and read-only; it does not overwrite existing artifacts.

## Stable public release gates

- [ ] Confirm signed artifacts, exact source commits, dependency and license inventory, digests and provenance.
- [ ] Review CodeQL, dependency and secret-scanning findings; test browser isolation and private-session boundaries.
- [ ] Physical Windows, macOS and Android install/upgrade/rollback, security prompts, and supported device workflows.
- [ ] Evaluate ad/tracker filtering using controlled reproducible tests; report site-specific limitations rather than promising Brave equivalence.
- [ ] Confirm stable Android signing and upgrade compatibility.
- [ ] Update website links only to deliberately published, verified releases.
