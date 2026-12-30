// Runs in an isolated world on the chosen page. Return text only, never HTML.
function extractArticle() {
  const root = document.querySelector("article") || document.querySelector('main, [role="main"]') || document.body;
  if (!root) return null;
  const title = (root.querySelector("h1")?.innerText || document.title).trim().slice(0, 250);
  const blocks = [];
  let length = 0;
  let clipped = false;
  for (const node of root.querySelectorAll("h2,h3,p,blockquote,li,pre")) {
    if (node.closest('nav,aside,footer,form,button,dialog,[hidden],[aria-hidden="true"],[contenteditable]')) continue;
    if (node.parentElement?.closest("li,blockquote,pre") || !node.getClientRects().length) continue;
    const text = node.innerText?.trim();
    if (!text || text === title) continue;
    if (length + text.length > 100000 || blocks.length >= 500) { clipped = true; break; }
    blocks.push({ heading: node.matches("h2,h3"), text });
    length += text.length;
  }
  return { title, blocks, clipped };
}

async function readPage(tab) {
  const wc = tab?.view?.webContents;
  if (!wc || tab.loading || tab.error) return { error: "Wait for the page to finish loading." };
  const url = wc.getURL();
  const unavailable = { error: "No readable article found on this page." };
  try {
    const result = await wc.executeJavaScriptInIsolatedWorld(911, [{ code: "(" + extractArticle.toString() + ")()" }]);
    if (wc.isDestroyed() || wc.getURL() !== url || tab.loading) return { error: "The page changed. Try again." };
    if (!result?.blocks.length) return unavailable;
    const words = result.blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
    return { ...result, origin: new URL(url).hostname, minutes: Math.max(1, Math.ceil(words / 220)) };
  } catch { return unavailable; }
}
module.exports = { readPage };
