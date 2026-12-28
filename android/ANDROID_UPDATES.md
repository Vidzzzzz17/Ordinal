# Ordinal Android updates

Ordinal checks the repository's GitHub Releases API when the user taps **Updates**. It looks for a newer `android-preview-N` release containing the exact asset `Ordinal-Android.apk`, downloads it with Android Download Manager, and opens Android's package installer. Android always asks the user to approve the installation; Ordinal does not silently replace apps.

## One-time release signing setup

Android only accepts an in-place update when the new APK is signed with the same signing certificate as the installed app. Do not rotate or lose this key.

Generate a private upload key on a trusted maintainer computer:

```bash
keytool -genkeypair -v -keystore ordinal-upload.jks -alias ordinal -keyalg RSA -keysize 2048 -validity 10000
```

Keep `ordinal-upload.jks` and its passwords in a secure backup. Never commit the keystore to Git.

Add these repository Actions secrets under **Settings → Secrets and variables → Actions**:

- `ORDINAL_ANDROID_KEYSTORE_BASE64`: Base64 encoding of the keystore file. On macOS/Linux: `base64 < ordinal-upload.jks | tr -d '\n'`. On PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("ordinal-upload.jks"))`.
- `ORDINAL_ANDROID_KEYSTORE_PASSWORD`: the keystore password.
- `ORDINAL_ANDROID_KEY_ALIAS`: `ordinal` (or the alias chosen above).
- `ORDINAL_ANDROID_KEY_PASSWORD`: the key password.

Once configured, the Android workflow signs the release APK with this stable key and publishes it as `Ordinal-Android.apk`. The updater only offers these signed assets. Without the secrets, CI deliberately publishes preview-only APKs and the in-app updater will report no installable update.

## First signed installation

The earlier CI preview APKs are debug-signed and cannot be upgraded to the stable release-signed app. Before moving to the signed update channel, uninstall the debug preview and install the first signed `Ordinal-Android.apk` from a release. This removes the app's local browser data, so export anything important first. After that first signed install, later releases signed with the same key can be installed as updates while retaining app data.

## Release versioning

The workflow uses the GitHub Actions run number as Android `versionCode` and publishes tags in the form `android-preview-N`. The app compares that numeric value with its installed version and ignores older or same-version releases.
