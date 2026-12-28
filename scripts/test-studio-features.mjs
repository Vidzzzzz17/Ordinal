import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [app, studio, titleBar, privacy, types, workflow, styles, host, verticalRail] = await Promise.all([
  read("../src/App.tsx"),
  read("../src/components/OrdinalStudio.tsx"),
  read("../src/components/TitleBar.tsx"),
  read("../src/components/PrivacyDashboard.tsx"),
  read("../src/types.ts"),
  read("../src/lib/workflows.ts"),
  read("../src/styles-additions.css"),
  read("../src/components/WebViewHost.tsx"),
  read("../src/components/VerticalTabRail.tsx"),
]);

// Workflow execution is constrained to reviewed, ordinary web navigation.
assert.match(workflow, /url\.protocol !== "https:" && url\.protocol !== "http:"/);
assert.match(workflow, /url\.username \|\| url\.password/);
assert.match(workflow, /input\.slice\(0, 20\)/);
assert.match(studio, /USER APPROVAL REQUIRED/);
assert.match(studio, /Approve &amp; run/);
assert.match(studio, /onRunWorkflow\(normalizeWorkflowSteps\(pendingWorkflow\.steps\)\)/);
assert.match(app, /normalizeWorkflowSteps\(steps\)/);

// Workspaces retain separate tab identities, keep inactive webviews mounted,
// and restore saved URLs only when a workspace has no live tabs.
assert.match(types, /workspaceId\?: string/);
assert.match(app, /const visibleTabs = tabs\.filter/);
assert.match(app, /setActiveSpaceId\(spaceId\)/);
assert.match(app, /normalizeWorkflowSteps\(savedTabs\)/);
assert.match(app, /tabs=\{tabs\}/);
assert.match(host, /tabs\.filter\(\(tab\) => tab\.kind === "web"\)/);
assert.match(studio, /ordinal\.spaces\.v2/);
assert.match(studio, /activeSpaceId: string/);
assert.match(app, /ordinal\.active-space\.v1/);
assert.match(studio, /didHydrateSpaces/);
assert.ok(studio.includes('"ordinal.read-later.v1"'));
assert.ok(studio.includes("Save current page for later"));
assert.ok(studio.includes("setReadLater(current => current.some"));
assert.ok(studio.includes('privateMode ? [] : read("ordinal.read-later'));
assert.ok(studio.includes("Rename workspace"));
assert.ok(studio.includes("Research across open tabs"));
assert.ok(studio.includes("Extract key points"));
assert.ok(studio.includes("Explain simply"));
assert.ok(studio.includes("onOpenImport"));
assert.ok(app.includes("onOpenImport={() => { setSettingsInitialSection"));
assert.match(studio, /onSwitchWorkspace\(initial\.id, normalizeWorkflowSteps\(initial\.tabs\)\)/);
assert.match(app, /hasLiveWebTabs/);
assert.match(studio, /onSwitchWorkspace\(item\.id, item\.tabs\)/);
assert.match(studio, /onDeleteWorkspace\(item\.id\)/);

// Peek is driven by a real Electron webview capture, with metadata fallback.
assert.match(titleBar, /onPeek\(tab\.id\)/);
assert.match(titleBar, /ordinal-peek-card/);
assert.match(titleBar, /createPortal/);
assert.match(styles, /ordinal-peek-card\{position:fixed/);
assert.match(types, /capturePage\?:/);
assert.match(app, /view\.capturePage\(\)/);

// Privacy dashboard controls reflect real browser settings and history state.
assert.match(privacy, /Privacy dashboard/);
assert.match(privacy, /onToggleProtection\(!settings\.adBlockingEnabled\)/);
assert.match(privacy, /onClearHistory\(\)/);
assert.match(app, /<PrivacyDashboard/);

// Per-tab audio controls use Electron's webContents audio state and remain
// represented in the active tab model so the toolbar stays in sync.
const toolbar = await read("../src/components/ContentToolbar.tsx");
assert.match(types, /audioMuted\?: boolean/);
assert.match(types, /isAudioMuted: \(\) => boolean/);
assert.match(types, /setAudioMuted: \(muted: boolean\) => void/);
assert.match(host, /audio-state-changed/);
assert.match(host, /audioMuted: Boolean\(state\.isAudioMuted\)/);
assert.match(toolbar, /onToggleMute/);
assert.match(toolbar, /tab\.audioMuted \? <VolumeX/);

// Pinned tabs stay within the current tab strip and are not persisted in private mode.
assert.match(titleBar, /ordinal\.pinned-tabs\.v1/);
assert.match(titleBar, /if \(privateMode\) return \[\]/);
assert.match(titleBar, /if \(privateMode\) return;[\s\S]*localStorage\.setItem\("ordinal\.pinned-tabs\.v1"/);
assert.match(titleBar, /togglePinnedTab/);
assert.match(titleBar, /tab-pill-pin/);
assert.match(titleBar, /pinnedTabIds\.includes\(b\.id\)/);
assert.match(styles, /\.tab-pill-pin/);
assert.match(app, /el\.setAudioMuted\(muted\)/);
assert.match(app, /onToggleMute=\{toggleMuteActive\}/);
assert.match(styles, /ordinal-privacy-dashboard/);
assert.match(styles, /ordinal-peek-card/);

// Research collections are local, bounded, exportable, and excluded from private windows.
assert.match(studio, /ordinal\.research-collections\.v1/);
assert.match(studio, /privateMode \? \[\] : read\("ordinal\.research-collections/);
assert.match(studio, /createResearchCollection/);
assert.match(studio, /normalizeWorkflowSteps\(web\.map/);
assert.match(studio, /exportResearchCollection/);
assert.match(studio, /text\/markdown;charset=utf-8/);
assert.match(studio, /RESEARCH COLLECTIONS/);
assert.ok(studio.includes("onCompare(\"Create a source-grounded research brief"));
assert.match(styles, /ordinal-collection-row/);
// Cross-tab research only includes pages explicitly selected by the user.
assert.match(studio, /selectedSourceIds/);
assert.match(studio, /selectedSources\.length === 0/);
assert.match(studio, /Research selected sources/);
assert.match(studio, /Compare only the research sources I selected/);
assert.match(studio, /disabled=\{privateMode \|\| tab\.kind !== "web"\}/);
assert.match(styles, /ordinal-source-row/);
// Research Canvas persists locally, keeps explicit source links, and stays out of private windows.
assert.ok(studio.includes("ordinal.research-notes.v1"));
assert.ok(studio.includes("privateMode ? []"));
assert.ok(studio.includes("createResearchNote"));
assert.ok(studio.includes("attachSelectedResearchSources"));
assert.ok(studio.includes("exportResearchNote"));
assert.ok(studio.includes("RESEARCH CANVAS"));
assert.ok(studio.includes("Private windows do not access or save them"));
console.log("ORDINAL STUDIO FEATURE REGRESSION TESTS OK");


// Vertical and horizontal tab layouts are switchable, configurable, and private-window safe.
assert.match(app, /ordinal\.tab-orientation\.v1/);
assert.match(app, /tabOrientation === "vertical"/);
assert.match(app, /onToggleTabOrientation/);
assert.match(app, /<VerticalTabRail/);
assert.match(titleBar, /Use vertical tabs/);
assert.match(titleBar, /Use horizontal tabs/);
assert.match(titleBar, /tabOrientation === "horizontal" && <div className=\{\`tb-tabs/);
assert.match(verticalRail, /onWidthChange/);
assert.match(verticalRail, /onToggleCompact/);
assert.match(verticalRail, /ordinal\.pinned-tabs\.v1/);
assert.match(verticalRail, /ordinal:pinned-tabs-updated/);
assert.match(styles, /\.vertical-tab-rail/);
