# Loom download website

Responsive, buildless landing page using the supplied Loom branding. Serve `dist/` with a static host, or run `node preview.cjs` for a local preview at http://127.0.0.1:3087.

Build the Windows and Android apps from `../loom`, then run `node ../loom/scripts/package-downloads.cjs` to populate the `dist/downloads` directory. App files are split into 8 MiB parts for static hosting. The website assembles the download, verifies its SHA-256 hash, and saves the original executable or APK. Large app binaries are generated artifacts and are excluded from the GitHub source export.

The interactive browser illustration is clearly labeled as a demonstration; it does not run the native browser or a model inside the website.
