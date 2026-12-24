import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [app, studio, titleBar, privacy, types, workflow, styles] = await Promise.all([
  read("../src/App.tsx"),
  read("../src/components/OrdinalStudio.tsx"),
  read("../src/components/TitleBar.tsx"),
  read("../src/components/PrivacyDashboard.tsx"),
  read("../src/types.ts"),
  read("../src/lib/workflows.ts"),
  read("../src/styles-additions.css"),
]);

assert.match(workflow, /url\.protocol !== "https:" && url\.protocol !== "http:"/);
assert.match(workflow, /url\.username \|\| url\.password/);
assert.match(workflow, /input\.slice\(0, 20\)/);
assert.match(studio, /ordinal\.spaces\.v2/);
assert.match(studio, /onSwitchWorkspace\(normalizeWorkflowSteps\(item\.tabs\)\)/);
assert.match(app, /setTabs\(restored\)/);
assert.match(studio, /USER APPROVAL REQUIRED/);
assert.match(studio, /Approve &amp; run/);
assert.match(studio, /onRunWorkflow\(normalizeWorkflowSteps\(pendingWorkflow\.steps\)\)/);
assert.match(app, /normalizeWorkflowSteps\(steps\)/);
assert.match(titleBar, /onPeek\(tab\.id\)/);
assert.match(titleBar, /ordinal-peek-card/);
assert.match(types, /capturePage\?:/);
assert.match(app, /view\.capturePage\(\)/);
assert.match(privacy, /Privacy dashboard/);
assert.match(privacy, /onToggleProtection\(!settings\.adBlockingEnabled\)/);
assert.match(privacy, /onClearHistory\(\)/);
assert.match(app, /<PrivacyDashboard/);
assert.match(styles, /ordinal-privacy-dashboard/);
assert.match(styles, /ordinal-peek-card/);

console.log("ORDINAL STUDIO FEATURE REGRESSION TESTS OK");
