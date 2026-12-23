# Ordinal release signing setup

This guide is for the authorised Ordinal release maintainer. The repository workflow is wired for Windows Authenticode and macOS Developer ID signing/notarization. The maintainer must obtain the signing identities and add the values below to GitHub Actions. No certificate, password, API private key, or encoded secret belongs in Git.

## 1. GitHub configuration

Open **Vidzzzzz17/Ordinal → Settings → Secrets and variables → Actions → New repository secret**. Add the exact names in sections 2 and 3. Do not put values in workflow YAML, repository variables, issues, pull requests, or chat.

Ordinary branch and pull-request builds are unsigned validation builds. A version tag (for example, v0.2.0) or a manual workflow run with its signing input enabled requires all platform credentials and fails closed if a required value is missing. A manual signed run validates both platforms but does not publish a release. Publishing is reserved for a successful version-tag run.

## 2. Windows Authenticode

The maintainer or organisation must obtain a trusted Windows code-signing certificate from a certificate authority. It must:
- Be valid at build time and chain to a trusted root.
- Include the **Code Signing** Enhanced Key Usage.
- Include its private key and be exportable as a password-protected PFX file.
- Identify the publisher consistently with the legal publisher name shown to users.

Export the certificate and private key to a password-protected PFX using the certificate provider's approved process. Keep the PFX and password in the organisation's secure credential store. Encode the PFX as one line of Base64 on a trusted workstation:

PowerShell:
    [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path '.\Ordinal-CodeSigning.pfx'))) |
      Set-Content -NoNewline '.\ordinal-codesign.base64'

Add these GitHub Actions repository secrets:

| Secret | Exact value |
| --- | --- |
| WIN_CSC_LINK | One-line Base64 contents of the password-protected PFX |
| WIN_CSC_KEY_PASSWORD | Password used when exporting the PFX |

The Windows job passes these to electron-builder and forces signing on tagged/manual signed builds. It checks the installer and packaged Ordinal.exe with PowerShell Get-AuthenticodeSignature, requires Status = Valid, and checks the signer's Code Signing EKU.

**Certificate size:** electron-builder documents a Windows environment-variable size limit of 8,192 characters. Keep the Base64 PFX below that limit. If the certificate bundle exceeds it, do not truncate it; the maintainer must arrange a supported managed signing integration and deliberately update the workflow.

## 3. macOS Developer ID signing and notarization

The organisation needs an active Apple Developer Program membership with access to Developer ID distribution and App Store Connect API keys. For direct distribution outside the Mac App Store, use a **Developer ID Application** certificate—not an Apple Distribution or Mac App Store certificate.

### Export the signing identity

On an authorised Mac:
1. Create or use the organisation's Developer ID Application certificate in the Apple Developer account.
2. Ensure the corresponding private key is present in Keychain Access.
3. Export the certificate with its private key as a password-protected P12 file.
4. Base64-encode that file as one line:

    base64 -i Ordinal-Developer-ID-Application.p12 | tr -d '\n' > ordinal-mac-codesign.base64

Add these GitHub Actions repository secrets:

| Secret | Exact value |
| --- | --- |
| MAC_CSC_LINK | One-line Base64 contents of the password-protected Developer ID Application P12 |
| MAC_CSC_KEY_PASSWORD | Password used when exporting the P12 |
| APPLE_TEAM_ID | The organisation's 10-character Apple Developer Team ID |

### Create the notarization API key

For CI, use an App Store Connect API key rather than an Apple ID password. In App Store Connect → Users and Access → Integrations/Keys (navigation labels may vary):
1. Create an API key with the Developer role or the minimum role Apple currently permits for notarization.
2. Download the P8 private key once and store the original in the organisation's secure credential manager. Apple does not let you download that private key again.
3. Record the Key ID and Issuer ID. The Issuer ID is a UUID; it is not the 10-character Team ID.
4. Base64-encode the P8 file as one line:

    base64 -i AuthKey_KEYID.p8 | tr -d '\n' > ordinal-notary-key.base64

Add these GitHub Actions repository secrets:

| Secret | Exact value |
| --- | --- |
| APPLE_API_KEY_P8_BASE64 | One-line Base64 contents of the App Store Connect P8 private key |
| APPLE_API_KEY_ID | App Store Connect API Key ID |
| APPLE_API_ISSUER | App Store Connect Issuer ID (UUID) |

The workflow writes the decoded key to a temporary file under the macOS runner's temporary directory with restrictive permissions, sets APPLE_API_KEY to that path for electron-builder, and removes it with the runner at job end. The workflow uses the existing mac.notarize: true and hardened-runtime configuration. electron-builder signs the app, submits it to Apple's notary service, waits for the result, and staples the ticket to the app bundle.

The macOS verification step checks:
- A valid nested code signature.
- The Developer ID Application authority.
- The app's TeamIdentifier matches APPLE_TEAM_ID.
- Gatekeeper accepts the app.
- xcrun stapler validate confirms the app's notarization ticket is stapled.
- The DMG container and ZIP archive are structurally readable.

## 4. Run a signed validation before tagging

After all secrets are configured:
1. Open **Actions → Release installers → Run workflow**.
2. Select branch feat/passport-profile-backend.
3. Set signing to true.
4. Run the workflow and inspect both native-platform jobs.
5. Confirm both jobs pass their signature checks and upload signed validation artifacts.

This manual run does not publish a GitHub release. Do not create or push a version tag until the authorised maintainer has reviewed the signed artifacts and confirmed the publisher identities.

For the public release, the tag must match package.json (currently v0.2.0) and a matching docs/releases/v0.2.0.md release-notes file must exist. The publish job runs only after both signed platform jobs pass.

## 5. Maintainer handoff checklist

- [ ] Organisation/legal publisher identity approved for Windows signing.
- [ ] Valid Windows PFX and its export password stored securely.
- [ ] Windows two GitHub secrets added with exact names.
- [ ] Active Apple Developer Program team with Developer ID Application certificate.
- [ ] Developer ID P12 and export password stored securely.
- [ ] App Store Connect API key created; original P8 stored securely.
- [ ] Five macOS GitHub secrets added with exact names.
- [ ] Manual signed validation run passes on both native runners.
- [ ] Maintainer reviews signer subject, Apple TeamIdentifier, notarization and checksums.
- [ ] Only then is the matching version tag pushed and the public release published.

Never paste any of these secret values into a conversation or issue. If a credential is exposed, revoke/rotate it through its issuing service and replace the GitHub secret.
