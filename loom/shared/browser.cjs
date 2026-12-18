const {deniedHost} = require('./protection.cjs');
function blocked(raw,site,mode) { return !!deniedHost(raw,site,mode); }
function destination(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) { try { return new URL(s).href; } catch { return ''; } }
  // Explicit host:port and bracketed IPv6 addresses are navigation, never search.
  // Validate via URL before the privileged-scheme guard (which also sees dots as scheme characters).
  if (/^(?:[\w-]+(?:\.[\w-]+)+|localhost):\d+(?:[/?#].*)?$/i.test(s) || /^\[[0-9a-f:.]+\](?::\d+)?(?:[/?#].*)?$/i.test(s)) {
    try { return new URL('https://' + s).href; } catch { return ''; }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\[[^\]]*:/.test(s)) return '';
  if (!/\s/.test(s) && (/^[\w-]+(\.[\w-]+)+(?:[:/].*)?$/.test(s) || /^localhost(?::\d+)?(?:\/.*)?$/.test(s))) return 'https://' + s;
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
}
module.exports = {blocked, destination};
