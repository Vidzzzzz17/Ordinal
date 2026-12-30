// Separate from the deterministic suite. No browsing history or profile is used.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { NetworkFilters } = require("../desktop/filter-engine.cjs");

async function check() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ordinal-live-lists-"));
  try {
    const current = new NetworkFilters(dir, () => {});
    await current.refresh();
    assert.ok(current.status.updated, "EasyList and EasyPrivacy could not be refreshed");
    const cached = new NetworkFilters(dir, () => {});
    await cached.restore();
    const count = cached.engine.getFilters().networkFilters.length;
    assert.ok(count > 15000);
    console.log("Restored", count, "network filters after a live update.");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
