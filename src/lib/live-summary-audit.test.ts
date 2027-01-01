import { test } from "node:test";
import assert from "node:assert/strict";
import { auditLiveSummary, buildSummaryAuditRequest, formatSummaryAudit } from "./live-summary-audit";

type Client = Parameters<typeof auditLiveSummary>[2];
const input = {
  billNumber: "HB 9999",
  title: "AN ACT relating to trucks.",
  description: "Allow blue lights.",
  text: { body: "A wrecker may be equipped with flashing {+green+} lights.", versionLabel: "Engrossed", date: null },
};
const claim = {
  claim: "Allows blue lights",
  evidence: "equipped with flashing green lights",
  explanation: "The bill says green",
  verdict: "wrong",
};
const client = (claims: unknown, onCall = () => {}) =>
  ({
    messages: {
      create: async () => {
        onCall();
        return {
          stop_reason: "tool_use",
          content: [{ type: "tool_use", id: "a", name: "record_summary_audit", input: { claims } }],
          usage: { input_tokens: 10_000, output_tokens: 500 },
        };
      },
    },
  }) as unknown as Client;

test("sends the published summary, the bill text and no cache write", () => {
  const req = buildSummaryAuditRequest(input, "It allows blue lights.");
  assert.ok(String(req.messages[0].content).includes("It allows blue lights."));
  assert.ok(JSON.stringify(req.system).includes("{+green+}"));
  assert.ok(!JSON.stringify(req).includes("cache_control"));
});
test("reports the worst verdict and lists only flagged claims", async () => {
  const fine = { ...claim, claim: "Covers wreckers", verdict: "supported", explanation: null };
  const r = await auditLiveSummary(input, "x", client([fine, claim, { ...claim, verdict: "minor", evidence: "an invented quote here" }]));
  assert.ok("verdict" in r);
  assert.equal(r.verdict, "wrong");
  assert.equal(r.costUsd, 0.0375);
  const log = formatSummaryAudit(r);
  assert.ok(log.startsWith("AUDIT WRONG (3 claims, 2 flagged)"));
  assert.ok(!log.includes("Covers wreckers"));
  assert.equal(log.match(/NOT FOUND/g)?.length, 1);
});
test("is unavailable, not clean, without text or a usable reply", async () => {
  let calls = 0;
  assert.ok("unavailable" in (await auditLiveSummary({ ...input, text: null }, "x", client([claim], () => calls++))));
  assert.equal(calls, 0);
  assert.ok("unavailable" in (await auditLiveSummary(input, "x", client([]))));
  assert.ok("unavailable" in (await auditLiveSummary(input, "x", client([{ ...claim, verdict: "ok" }]))));
});
