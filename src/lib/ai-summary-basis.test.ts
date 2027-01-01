import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  AI_SUMMARY_DESCRIPTION_BASIS_LINE,
  aiSummaryBasisFromBill,
  aiSummaryBasisLine,
  billTextVersionLabel,
  showAudienceClause,
  stripAudienceClause,
  summaryCoversCurrentText,
} from "./ai-summary-basis";

describe("stripAudienceClause", () => {
  test("returns the text before the label, trimmed", () => {
    const summary =
      "This bill requires 60 days notice before resurfacing.\n\nWho it may affect: residents of cities across Kentucky.";
    assert.equal(stripAudienceClause(summary), "This bill requires 60 days notice before resurfacing.");
  });

  test("returns the input unchanged when the label is absent", () => {
    const summary = "This bill updates wording to gender-neutral language.  ";
    assert.equal(stripAudienceClause(summary), summary);
    assert.equal(stripAudienceClause(""), "");
  });

  test("returns an empty string when the summary is only the clause", () => {
    assert.equal(stripAudienceClause("Who it may affect: veterans."), "");
  });
});

describe("aiSummaryBasisLine", () => {
  test("description basis returns the description line", () => {
    assert.equal(aiSummaryBasisLine({ kind: "description" }), AI_SUMMARY_DESCRIPTION_BASIS_LINE);
    assert.equal(
      AI_SUMMARY_DESCRIPTION_BASIS_LINE,
      "Written by AI from the bill's title and official description, not the full bill text.",
    );
  });

  test("bill_text basis names the version, and its date when there is one", () => {
    assert.equal(
      aiSummaryBasisLine({ kind: "bill_text", versionLabel: "Enrolled", date: null }),
      "Written by AI from the Enrolled text.",
    );
    assert.equal(
      aiSummaryBasisLine({ kind: "bill_text", versionLabel: "Committee Substitute", date: "2026-02-12" }),
      "Written by AI from the Committee Substitute text dated Feb 12, 2026.",
    );
  });

  test("neither basis line contains an em dash or a semicolon", () => {
    const lines = [
      aiSummaryBasisLine({ kind: "description" }),
      aiSummaryBasisLine({ kind: "bill_text", versionLabel: "Committee Substitute", date: "2026-03-04" }),
    ];
    for (const line of lines) {
      assert.ok(!line.includes("—"), `em dash in: ${line}`);
      assert.ok(!line.includes(";"), `semicolon in: ${line}`);
    }
  });

  test("the audience clause shows only on text-based summaries", () => {
    assert.equal(showAudienceClause({ kind: "description" }), false);
    assert.equal(showAudienceClause({ kind: "bill_text", versionLabel: "Enrolled", date: null }), true);
  });
});

test("billTextVersionLabel drops the explanation from the version name", () => {
  assert.equal(billTextVersionLabel("Enrolled"), "Enrolled");
  assert.equal(billTextVersionLabel("Comm Sub"), "Committee Substitute");
  assert.equal(billTextVersionLabel("Chaptered"), "Enacted");
  assert.equal(billTextVersionLabel(null), "official");
});

test("aiSummaryBasisFromBill treats rows with no basis as description-based", () => {
  assert.deepEqual(aiSummaryBasisFromBill({}), { kind: "description" });
  assert.deepEqual(
    aiSummaryBasisFromBill({ ai_summary_basis: "bill_text", ai_summary_text_type: "Engrossed", ai_summary_text_date: null }),
    { kind: "bill_text", versionLabel: "Engrossed", date: null },
  );
});

test("summaryCoversCurrentText is true only for a summary of the current version's text", () => {
  const texts = [{ doc_id: 1, type: "Introduced" }, { doc_id: 2, type: "Enrolled" }];
  assert.ok(summaryCoversCurrentText({ ai_summary_basis: "bill_text", ai_summary_text_doc_id: 2 }, texts));
  assert.ok(!summaryCoversCurrentText({ ai_summary_basis: "bill_text", ai_summary_text_doc_id: 1 }, texts));
  assert.ok(!summaryCoversCurrentText({ ai_summary_basis: "description", ai_summary_text_doc_id: null }, texts));
});
