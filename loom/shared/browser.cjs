const hosts = require('./blocked-hosts.json');
function blocked(raw) {
  try { const h = new URL(raw).hostname.toLowerCase(); return hosts.some(d => h === d || h.endsWith('.' + d)); } catch { return false; }
}
function destination(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) { try { return new URL(s).href; } catch { return ''; } }
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^localhost:\d+/i.test(s)) return '';
  if (!/\s/.test(s) && (/^[\w-]+(\.[\w-]+)+(?:[:/].*)?$/.test(s) || /^localhost(?::\d+)?(?:\/.*)?$/.test(s))) return 'https://' + s;
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
}
module.exports = {blocked, destination};
