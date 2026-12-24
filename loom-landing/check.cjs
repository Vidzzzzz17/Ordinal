const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "dist");
const routes = require("./dist/routes.json");
assert.ok(routes.includes("/macos/"), "macOS route must be generated");
assert.ok(!routes.includes("/android/"), "obsolete Android route must not be generated");
assert.ok(!fs.existsSync(path.join(root, "android", "index.html")), "obsolete Android page must be removed");
let checked = 0;
for (const route of routes) {
  const html = fs.readFileSync(path.join(root, route, "index.html"), "utf8");
  assert.match(html, route === "/" ? /<title>Ordinal Browser<\/title>/ : /<title>[^<]+ — Ordinal Browser<\/title>/);
  assert.match(html, /<meta property="og:site_name" content="Ordinal Browser">/);
  assert.match(html, /aria-label="Ordinal Browser home"/);
  assert.match(html, /<h1[ >]/);
  if (route === "/apps/") {
    assert.equal((html.match(/viewBox="0 0 24 24" aria-hidden="true" focusable="false"/g) || []).length, 23);
    assert.equal((html.match(/src="\/app-marks\/granola.png"/g) || []).length, 3);
    assert.doesNotMatch(html, /undefined/);
  }
  if (route === "/vpn/") {
    assert.match(html, /does not have a built-in VPN/);
    assert.match(html, /https:\/\/protonvpn\.com\/free-vpn\/windows/);
    assert.match(html, /https:\/\/protonvpn\.com\/download/);
  }
  if (route === "/apps/") assert.doesNotMatch(html, /Workspace Preview|undefined/);
  if (route === "/download/") {
    assert.match(html, /href="https:\/\/github\.com\/Vidzzzzz17\/Ordinal\/releases\/download\/desktop-preview\/Ordinal-Windows-x64-setup\.exe"/);
    assert.match(html, /href="https:\/\/github\.com\/Vidzzzzz17\/Ordinal\/releases\/download\/desktop-preview\/Ordinal-macOS-universal\.dmg"/);
    assert.match(html, /href="https:\/\/github\.com\/Vidzzzzz17\/Ordinal\/releases\/download\/android-preview-19\/Ordinal-Android-preview\.apk"/);
    assert.match(html, /Download for Windows/);
    assert.match(html, /Download for macOS/);
    assert.match(html, /Download for Android/);
  }
  assert.doesNotMatch(html, /github\.com\/vidit5791\/loom|workspace-preview|Workspace Preview/);
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = new URL(href, "https://ordinal.test" + route);
    if (url.origin !== "https://ordinal.test") continue;
    const file = path.join(
      root,
      url.pathname,
      url.pathname.endsWith("/") ? "index.html" : "",
    );
    if (url.pathname === "/downloads/manifest.json" && !fs.existsSync(file))
      continue;
    assert.ok(fs.existsSync(file), route + " missing " + href);
    if (url.hash)
      assert.ok(
        fs
          .readFileSync(file, "utf8")
          .includes('id="' + url.hash.slice(1) + '"'),
        route + " missing " + url.hash,
      );
    checked++;
  }
}
console.log(
  "Checked " +
    checked +
    " local links and assets across " +
    routes.length +
    " routes.",
);
