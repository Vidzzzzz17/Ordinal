# Ordinal website

This folder contains the recovered static Ordinal Browser website.

## Local development

Run `node generate.cjs` to regenerate the static pages, then `node check.cjs` to validate routes, local links, assets and anchor targets. Run `node preview.cjs` and open http://127.0.0.1:3087.

## Downloads

The website links to the canonical [Ordinal GitHub Releases](https://github.com/Vidzzzzz17/Ordinal/releases) page for published Windows and macOS installers. The site does not host stale installer binaries or rely on an old split-file manifest. Add a platform download to a release only when its asset has been built and verified.

## Deployment

Vercel builds the static routes with `node generate.cjs && node check.cjs` and serves `dist`. Installer packaging is intentionally not part of the website build; browser release workflows remain separate.

## Design credits

The site contains original Ordinal copy and artwork. Icon and font notices are in `dist/credits.txt`.
