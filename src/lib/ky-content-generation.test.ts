import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { KYBill } from "@/types/kentucky";
// Only the pure prompt builder is imported. The module creates its Anthropic client
// lazily inside generateSummary, so importing it needs no ANTHROPIC_API_KEY and makes
// no network call.
import {
  buildBillSummaryRequestV2,
  buildBillSummaryUserPrompt,
  buildFactCheckRequest,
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
/** Answers each call with the next reply, and the last one again after that. */
function client(replies: unknown[], stop_reason = "tool_use"): Create {
  let n = 0;
  return {
    messages: {
      create: async () => {
        const reply = replies[Math.min(n++, replies.length - 1)];
        if (reply instanceof Error) throw reply;
        return { stop_reason, content: reply, usage: { input_tokens: 10_000, output_tokens: 500 } };
      },
    },
  } as unknown as Create;
}
const toolUse = (fields: object) => [{ type: "tool_use", id: "t", name: "record_bill_summary", input: fields }];
const backedAudience = {
  audience_evidence: "A nursery shall pay twenty-five dollars",
  final_who_may_affect: "nurseries",
};
const factCheck = (sentences: object[], audience: object) => [
  { type: "tool_use", id: "c", name: "record_fact_check", input: { sentences, ...audience } },
];
const checked = (...sentences: object[]) =>
  factCheck(sentences, { audience_evidence: null, final_who_may_affect: null });
const verdicts = (...v: string[]) => [
  { type: "tool_use", id: "v", name: "record_verdicts", input: { lines: v.map((verdict) => ({ source_says: "x", verdict })) } },
];
const supported = {
  evidence: ["Kentucky coffeetree and the tulip poplar"],
  problem: null,
  final_sentence: "It adds a second state tree.",
};
const good = { summary: "It adds a second state tree.", who_may_affect: "nurseries" };

describe("buildBillSummaryRequestV2", () => {
  const content = (i: Parameters<typeof buildBillSummaryRequestV2>[0]) =>
    JSON.stringify(buildBillSummaryRequestV2(i).system);

  test("asks for the tool, names the version, and sends no status", () => {
    const req = buildBillSummaryRequestV2(input);
    // The model rejects forced tools, sampling settings and turning thinking off.
    assert.equal(req.tool_choice?.type, "auto");
    assert.ok(!("temperature" in req) && !("thinking" in req));
    assert.ok(String(req.messages[0].content).includes("record_bill_summary"));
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
  test("accepts an amended passage quoted with or without its deleted words", () => {
    assert.ok(evidenceInSource("tulip poplar {+are+}[is] named the state", source));
    assert.ok(evidenceInSource("the tulip poplar are named the state trees", source));
    assert.ok(!evidenceInSource("the tulip poplar will be named the state trees", source));
  });
  test("checks each part of a shortened quote", () => {
    assert.ok(evidenceInSource("Kentucky coffeetree and the tulip poplar ... shall pay twenty-five dollars", source));
    assert.ok(!evidenceInSource("Kentucky coffeetree and the tulip poplar ... must pay twenty-five dollars", source));
  });
  test("rejects a paraphrase, a short quote and no quote", () => {
    assert.ok(!evidenceInSource("nurseries must pay twenty-five dollars", source));
    assert.ok(!evidenceInSource("A nursery", source));
    assert.ok(!evidenceInSource(null, source));
  });
});

describe("buildFactCheckRequest", () => {
  test("repeats the first call's prefix exactly, so the bill is read from the cache", () => {
    const draft = buildBillSummaryRequestV2(input);
    const check = buildFactCheckRequest(input, "It adds a second state tree.", "nurseries");
    assert.deepEqual(check.system, draft.system);
    assert.deepEqual(check.tools, draft.tools);
    assert.ok(String(check.messages[0].content).includes("record_fact_check"));
    assert.ok(String(check.messages[0].content).includes("It adds a second state tree."));
  });
});

describe("generateBillSummaryV2", () => {
  const draft = toolUse({ ...good, audience_evidence: "A nursery shall pay twenty-five dollars" });

  test("keeps an audience clause backed by a quote, and prices every call", async () => {
    const r = await generateBillSummaryV2(input, client([draft, factCheck([supported], backedAudience), verdicts("supported", "minor")]));
    assert.deepEqual(r, {
      aiSummary: "It adds a second state tree.\n\nWho it may affect: nurseries",
      basis: "bill_text",
      costUsd: 0.025 + 0.025 + 0.025,
    });
  });
  test("drops an audience clause whose quote is not in the text", async () => {
    const unbacked = { ...backedAudience, audience_evidence: "Every nursery must register with the state" };
    const r = await generateBillSummaryV2(input, client([draft, factCheck([supported], unbacked), verdicts("supported")]));
    assert.equal("aiSummary" in r && r.aiSummary, "It adds a second state tree.");
  });
  test("uses the checked audience, not the drafted one, and keeps three sentences at most", async () => {
    const r = await generateBillSummaryV2(input, client([draft, checked(supported, supported, supported, supported), verdicts(...Array(3).fill("supported"))]));
    assert.equal("aiSummary" in r && r.aiSummary, Array(3).fill("It adds a second state tree.").join(" "));
  });
  test("uses the corrected sentence and drops any without real quotes", async () => {
    const r = await generateBillSummaryV2(
      input,
      client([
        toolUse({ ...good, who_may_affect: null, audience_evidence: null }),
        checked(
          { evidence: ["A nursery shall pay twenty-five dollars"], problem: "says may", final_sentence: "A nursery must pay $25." },
          { evidence: ["Every nursery must register"], problem: null, final_sentence: "Invented quote." },
          { evidence: [], problem: null, final_sentence: "No quote." },
          { evidence: ["A nursery shall pay twenty-five dollars"], problem: "unsupported", final_sentence: null },
        ),
        verdicts("supported"),
      ]),
    );
    assert.equal("aiSummary" in r && r.aiSummary, "A nursery must pay $25.");
  });
  test("removes a sentence and an audience line judged wrong", async () => {
    const second = { ...supported, final_sentence: "A wrong sentence." };
    const r = await generateBillSummaryV2(
      input,
      client([draft, factCheck([supported, second], backedAudience), verdicts("supported", "wrong", "wrong")]),
    );
    assert.equal("aiSummary" in r && r.aiSummary, "It adds a second state tree.");
  });
  test("checks once more when the lead sentence is lost", async () => {
    const lost = checked({ ...supported, evidence: ["an invented quote, not there"] });
    for (const replies of [
      [draft, lost, checked(supported), verdicts("supported")],
      [draft, checked(supported), verdicts("wrong"), checked(supported), verdicts("supported")],
    ]) {
      const r = await generateBillSummaryV2(input, client(replies));
      assert.equal("aiSummary" in r && r.aiSummary, "It adds a second state tree.");
    }
  });
  test("returns a sentinel, never a summary or an unchecked draft", async () => {
    for (const c of [
      client([[{ type: "text", text: "Here is a summary." }]]),
      client([toolUse({ summary: "  ", who_may_affect: null, audience_evidence: null })]),
      client([draft], "max_tokens"),
      client([new Error("overloaded")]),
      client([draft, new Error("overloaded")]),
      client([draft, [{ type: "text", text: "Looks fine." }]]),
      client([draft, checked({ ...supported, final_sentence: null })]),
      // Losing the lead sentence would leave a side detail standing for the whole bill.
      client([draft, checked({ ...supported, evidence: ["an invented quote, not there"] }, supported)]),
      client([draft, checked(supported), verdicts("wrong"), checked(supported), verdicts("wrong")]),
      client([draft, checked(supported), verdicts("supported", "supported")]),
      client([draft, checked(supported), new Error("overloaded")]),
      null,
    ]) {
      assert.ok("unavailable" in (await generateBillSummaryV2(input, c)));
    }
  });
});
