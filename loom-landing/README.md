# Ordinal download page

Run `node generate.cjs` to regenerate the static pages and `node check.cjs` to verify routes, assets, and anchor targets. Run `node preview.cjs` and open http://127.0.0.1:3087. Serve the site over HTTPS in production. The browser uses the Web Crypto API to verify downloads, which requires a secure context such as HTTPS or localhost.

## Prepare a release

1. Build the Windows and Android apps in the sibling `loom` folder.
2. Run `node ../loom/scripts/package-downloads.cjs` here to split the two apps into 8 MiB files and update both manifests.
3. Run `node prepare-downloads.cjs` to validate byte counts and SHA-256 hashes before serving `dist`.
4. For a source-only deployment, first publish the release parts to your own HTTPS file host and set `ORDINAL_DOWNLOAD_BASE` to the URL of that directory. Deploying a prepared `dist` directly needs no external file host.

The tour shows screenshots of the app rendered at desktop and phone widths. The mobile view is a layout preview.

The site follows the main page types and navigation of [Dia](https://www.diabrowser.com/) with original Ordinal content, platform guides and release history. The controls and transitions take cues from [Skiper UI](https://skiper-ui.com/components) and [Bluma](https://bluma.design/). Pip is an original SVG illustration inspired by the black-and-white artwork at [Notioly](https://www.notioly.com/). Icon and font notices are in `dist/credits.txt`.

