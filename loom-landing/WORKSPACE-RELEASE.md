# Ordinal Workspace Preview 0.6.5: website release candidate

The public download cards link to the existing GitHub Releases. The separate /workspace-preview/ page uses the Windows and Android artifacts from this CI run. Staging checks their size and SHA-256 after reassembly over local HTTP. The public installer links are checked against the manifest only.

## Before website promotion

1. In the authorized Vercel account, verify the Ordinal project, live
   alias and previous deployment ID for rollback. Do not use the
   root-level Loom experiment.
2. If the owner approves public preview distribution, stage the exact
   Vercel Build Output API candidate under .vercel/output into a linked
   project without assigning a production domain. If hosting quota
   rejects the package, stop rather than removing older downloads or
   promoting GitHub Actions links that expire or require sign-in.
3. Check /download/, /workspace-preview/, both manifests and all chunks on
   the staged URL. Verify the files match the manifest and keep the
   existing site unchanged if any check fails. Promotion is separate.

## Not a stable release

Windows is a portable unsigned EXE. Android is debug-signed, uses a
separate application ID, and does not migrate the existing app's data.
Do not use this APK as a durable update track. Before broad release, test
physical hardware, verify trusted signing and Android key custody/update
behavior, and establish a browser security-update and rollback process.
Do not ask anyone to uninstall an earlier Ordinal build to try this one.

## Download-page reliability gate

The main page links directly to GitHub Releases. The Workspace Preview page validates the
release channel, exact installer filename and version, manifest format,
part count, each part's expected byte length, file magic, and final size
and SHA-256 before exposing a saveable file. HTTP redirects are rejected
and stale cached parts are not reused. Cancellation still prevents saving
if it occurs during checksum verification. The checksum detects inconsistent
release files; it does not authenticate an unsigned installer.

Run `node --test loom-landing/download.test.cjs` from the repository root.
When moving to a new release, update the expected version in
`loom-landing/dist/download-integrity.js` with the release manifest,
installer filenames and website labels. Do not replace the stable files
with Workspace Preview artifacts.
