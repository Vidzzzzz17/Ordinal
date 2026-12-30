const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "dist");
const routes = require("./dist/routes.json");
let checked = 0;
for (const route of routes) {
  const html = fs.readFileSync(path.join(root, route, "index.html"), "utf8");
  assert.match(html, route === "/" ? /<title>Ordinal Browser<\/title>/ : /<title>[^<]+ — Ordinal Browser<\/title>/);
  assert.match(html, /<meta property="og:site_name" content="Ordinal Browser">/);
  assert.match(html, /aria-label="Ordinal Browser home"/);
  assert.match(html, /<h1[ >]/);
  if (route === "/download/") {
    for (const file of Object.values(require("./release-manifest.json"))) {
      assert.ok(file.url.startsWith("https://github.com/Vidzzzzz17/Ordinal/releases/download/"));
      assert.ok(html.includes('href="' + file.url + '"'), "Missing installer " + file.name);
    }
  }
  if (route === "/apps/") {
    assert.equal((html.match(/viewBox="0 0 24 24" aria-hidden="true" focusable="false"/g) || []).length, 23);
    assert.equal((html.match(/src="\/app-marks\/granola.png"/g) || []).length, 3);
    assert.doesNotMatch(html, /undefined/);
  }
  if (route === "/vpn/") {
    assert.match(html, /does not have a built-in VPN/);
    assert.match(html, /https:\/\/protonvpn\.com\/free-vpn\/windows/);
    assert.match(html, /https:\/\/protonvpn\.com\/free-vpn\/android/);
  }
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
