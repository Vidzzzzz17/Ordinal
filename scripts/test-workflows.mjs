import assert from "node:assert/strict";
import { normalizeWorkflowSteps } from "../src/lib/workflows.ts";

const normalized = normalizeWorkflowSteps([
  { url: "https://example.com/research", title: "Research" },
  { url: "https://example.com/research", title: "Duplicate" },
  { url: "javascript:alert(1)", title: "Unsafe scheme" },
  { url: "file:///etc/passwd", title: "Local file" },
  { url: "https://user:password@example.com/", title: "Embedded credentials" },
  { url: "not a url", title: "Malformed" },
  { url: "http://localhost:3000/", title: "Local development" },
]);

assert.deepEqual(normalized.map(item => item.url), [
  "https://example.com/research",
  "http://localhost:3000/",
]);
assert.equal(normalized[0].title, "Research");

const capped = normalizeWorkflowSteps(Array.from({ length: 25 }, (_, index) => ({
  url: `https://example.com/${index}`,
  title: "x".repeat(240),
})));
assert.equal(capped.length, 20);
assert.equal(capped[0].title.length, 200);

assert.deepEqual(normalizeWorkflowSteps(null), []);
assert.deepEqual(normalizeWorkflowSteps({ url: "https://example.com" }), []);

console.log("USER-APPROVED WORKFLOW VALIDATION TESTS OK");
