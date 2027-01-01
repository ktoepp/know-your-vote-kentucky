import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { summaryInputHash, summaryInputHashV2 } from "./ai-summary-input-hash";

// Goldens. If one of these changes, existing summaries will be regenerated and paid for.
describe("summaryInputHash (v1)", () => {
  const row = {
    title: "AN ACT relating to fixtures.",
    description: "Define fixtures.",
    topics: ["Health", "Budget"],
    legiscan_subjects: [{ subject_id: 1, subject_name: "Taxes" }, { subject_id: 2, subject_name: " Courts " }],
    editor_notes: null as string | null,
  };
  test("golden", () => assert.equal(summaryInputHash(row), "60e197836196bf680016dbb59107ffb5a40024f7"));
  test("golden with editor notes", () =>
    assert.equal(summaryInputHash({ ...row, editor_notes: " Checked. " }), "1beecc3e62aae057cb7569a6cecdec7b15c5032d"));
});

describe("summaryInputHashV2", () => {
  const base = { title: "AN ACT relating to fixtures.", description: "Define fixtures." };
  test("golden: description", () => assert.equal(summaryInputHashV2({ ...base, textSha256: null }), "5ca8fbefa3c1c26b31b1ab5ff59fbfdd7e4cd3b9"));
  test("golden: bill text", () => assert.equal(summaryInputHashV2({ ...base, textSha256: "abc" }), "ca4e47e47d8193ed2b65d29340a84358edf6f34d"));
  test("golden: bill text and editor notes", () =>
    assert.equal(summaryInputHashV2({ ...base, textSha256: "abc", editorNotes: "Checked." }), "dab356d90a8e107865d7e786c4eb5742beab2368"));
  test("the description does not matter when there is text, and blank notes never do", () => {
    const a = summaryInputHashV2({ ...base, textSha256: "abc" });
    assert.equal(summaryInputHashV2({ ...base, description: "Other", textSha256: "abc", editorNotes: " " }), a);
  });
});
