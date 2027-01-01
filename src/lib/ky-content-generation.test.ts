import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { KYBill } from "@/types/kentucky";
// Only the pure prompt builder is imported. The module creates its Anthropic client
// lazily inside generateSummary, so importing it needs no ANTHROPIC_API_KEY and makes
// no network call.
import {
  buildBillSummaryRequestV2,
  buildBillSummaryUserPrompt,
  evidenceInSource,
  generateBillSummaryV2,
} from "./ky-content-generation";

// Synthetic bill: only the fields the prompt reads are meaningful.
const bill = {
  bill_number: "HB 9999",
  title: "AN ACT relating to synthetic test fixtures.",
  description: "Create a new section of KRS Chapter 1 to define test fixtures.",
  status: "Passed House",
  chamber: "house",
  topics: ["Government"],
  legiscan_subjects: [{ subject_id: 1, subject_name: "State Government" }],
  editor_notes: null,
} as unknown as KYBill;

describe("buildBillSummaryUserPrompt", () => {
  test("contains the title and no Status line", () => {
    const prompt = buildBillSummaryUserPrompt(bill);
    assert.ok(prompt.includes("Title: AN ACT relating to synthetic test fixtures."));
    assert.ok(!prompt.includes("Status:"));
    assert.ok(!prompt.includes("Passed House"));
  });

  test("keeps the other inputs", () => {
    const prompt = buildBillSummaryUserPrompt(bill);
    assert.ok(prompt.includes("Bill Number: HB 9999"));
    assert.ok(prompt.includes("Description: Create a new section"));
    assert.ok(prompt.includes("Chamber: Kentucky House"));
    assert.ok(prompt.includes("Topics: Government"));
    assert.ok(prompt.includes("Official LegiScan subjects: State Government"));
  });
});

const input = {
  billNumber: "HB 9999",
  title: "AN ACT relating to trees.",
  description: "Name a state tree.",
  text: {
    body: "The {+Kentucky coffeetree and the+} tulip poplar {+are+}[is] named the state {+trees+}[tree]. A nursery shall pay twenty-\nfive dollars.",
    versionLabel: "Enrolled",
    date: null,
  },
};
type Create = Parameters<typeof generateBillSummaryV2>[1];
function client(reply: unknown, stop_reason = "tool_use"): Create {
  return {
    messages: {
      create: async () => {
        if (reply instanceof Error) throw reply;
        return { stop_reason, content: reply, usage: { input_tokens: 10_000, output_tokens: 500 } };
      },
    },
  } as unknown as Create;
}
const toolUse = (fields: object) => [{ type: "tool_use", id: "t", name: "record_bill_summary", input: fields }];
const good = { summary: "It adds a second state tree.", who_may_affect: "nurseries" };

describe("buildBillSummaryRequestV2", () => {
  const content = (i: Parameters<typeof buildBillSummaryRequestV2>[0]) =>
    String(buildBillSummaryRequestV2(i).messages[0].content);

  test("forces the tool, names the version, and sends no status", () => {
    const req = buildBillSummaryRequestV2(input);
    assert.deepEqual(req.tool_choice, { type: "tool", name: "record_bill_summary" });
    assert.ok(content(input).includes("Official bill text (Enrolled version):"));
    assert.ok(content(input).includes("{+Kentucky coffeetree"));
    assert.ok(!/status:/i.test(content(input)));
  });
  test("labels a description fallback as one", () => {
    const c = content({ ...input, text: null });
    assert.ok(c.includes("Source: the LRC description of the bill as introduced:"));
    // The model repeated "not available" to readers, which was untrue for bills over the length cap.
    assert.ok(!c.includes("not available"));
    assert.ok(c.includes("Name a state tree."));
  });
  test("includes editor notes only when present", () => {
    assert.ok(content({ ...input, editorNotes: "Checked." }).includes("Editor-verified notes: Checked."));
    assert.ok(!content({ ...input, editorNotes: "  " }).includes("Editor-verified notes"));
  });
});

describe("evidenceInSource", () => {
  const source = input.text.body;
  test("ignores case, spacing, change marks and line-end hyphens", () => {
    assert.ok(evidenceInSource("a NURSERY  shall pay twenty-five dollars", source));
    assert.ok(evidenceInSource("the Kentucky coffeetree and the tulip poplar", source));
  });
  test("rejects a paraphrase, a short quote and no quote", () => {
    assert.ok(!evidenceInSource("nurseries must pay twenty-five dollars", source));
    assert.ok(!evidenceInSource("A nursery", source));
    assert.ok(!evidenceInSource(null, source));
  });
});

describe("generateBillSummaryV2", () => {
  test("keeps an audience clause backed by a quote, and prices the call", async () => {
    const r = await generateBillSummaryV2(
      input,
      client(toolUse({ ...good, audience_evidence: "A nursery shall pay twenty-five dollars" })),
    );
    assert.deepEqual(r, {
      aiSummary: "It adds a second state tree.\n\nWho it may affect: nurseries",
      basis: "bill_text",
      costUsd: 0.0375,
    });
  });
  test("drops an audience clause whose quote is not in the text", async () => {
    const r = await generateBillSummaryV2(
      input,
      client(toolUse({ ...good, audience_evidence: "Every nursery must register with the state" })),
    );
    assert.equal("aiSummary" in r && r.aiSummary, "It adds a second state tree.");
  });
  test("returns a sentinel, never a summary, for a bad reply", async () => {
    const full = toolUse({ ...good, audience_evidence: null });
    for (const c of [
      client([{ type: "text", text: "Here is a summary." }]),
      client(toolUse({ summary: "  ", who_may_affect: null, audience_evidence: null })),
      client(full, "max_tokens"),
      client(new Error("overloaded")),
      null,
    ]) {
      assert.ok("unavailable" in (await generateBillSummaryV2(input, c)));
    }
  });
});
