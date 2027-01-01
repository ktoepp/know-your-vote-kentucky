import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { runSummaryBackfill, type BackfillOptions, type SummaryUpdate } from "./ai-summary-backfill";
import { rowInputHash, summaryCandidateDecision, type SummaryFlags, type SummaryRow } from "./ai-summary-candidates";
import { createBillTextStore, type NewBillText, type StoredBillText } from "./bill-text-store";
import type { LrcDocumentResult } from "./lrc-document-fetch";
import type { BillSummaryInputV2 } from "./ky-content-generation";

const S = "2027 Regular Session";
const TEXT = "y".repeat(600);
const TEXT_SHA = "sha-of-stored-text";

function row(n: number, over: Partial<SummaryRow> = {}): SummaryRow {
  return {
    id: `id${n}`,
    bill_number: `HB${n}`,
    session: S,
    title: `AN ACT relating to ${n}.`,
    description: "Official description.",
    status: "Introduced",
    last_action: null,
    ai_summary: null,
    ai_summary_basis: null,
    ai_summary_text_doc_id: null,
    ai_summary_prompt_version: null,
    ai_summary_input_hash: null,
    editor_notes: null,
    legiscan_texts: [{ doc_id: n, type: "Introduced", date: "0000-00-00", state_link: `https://x/${n}.pdf` }],
    legiscan_history: [],
    ...over,
  } as SummaryRow;
}
const legacy = (n: number, over: Partial<SummaryRow> = {}) =>
  row(n, { ai_summary: "Old summary.", ai_summary_input_hash: "v1", ...over });
function v2FromText(n: number, over: Partial<SummaryRow> = {}) {
  const r = row(n, {
    ai_summary: "Text summary.",
    ai_summary_basis: "bill_text",
    ai_summary_text_doc_id: n,
    ai_summary_prompt_version: 2,
  });
  return { ...r, ai_summary_input_hash: rowInputHash(r, TEXT_SHA), ...over };
}
const storedText = (docId: number): StoredBillText => ({
  doc_id: docId,
  text_type: "Introduced",
  text_date: null,
  sha256: TEXT_SHA,
  char_count: TEXT.length,
  extracted_text: TEXT,
});

async function run(
  rows: SummaryRow[],
  opts: Partial<BackfillOptions> = {},
  extra: { stored?: number[]; fetched?: LrcDocumentResult; costUsd?: number; text?: string } = {},
) {
  const db = new Map<number, StoredBillText>((extra.stored ?? []).map((d) => [d, storedText(d)]));
  const calls: BillSummaryInputV2[] = [];
  const saved = new Map<string, SummaryUpdate>();
  const alerts: string[] = [];
  const logs: string[] = [];
  let fetches = 0;
  const options: BackfillOptions = {
    flags: {},
    mode: "live",
    limit: Infinity,
    maxUsd: 5,
    maxTextFetches: 50,
    model: "claude-sonnet-4-6",
    ...opts,
  };
  const isSessionEligible = (s: string | null) => s === S;
  const result = await runSummaryBackfill(rows, options, {
    store: createBillTextStore({
      db: {
        getByDocId: async (id) => db.get(id) ?? null,
        insert: async (r: NewBillText) => void db.set(r.doc_id, r),
      },
      fetchDoc: async () => {
        fetches += 1;
        return extra.fetched ?? { kind: "ok", bytes: new Uint8Array() };
      },
      extract: async () => {
        const text = extra.text ?? TEXT;
        return { text, chars: text.length, pages: 1, printedType: null };
      },
      isSessionEligible,
      maxFetches: options.maxTextFetches,
    }),
    storedTexts: new Map([...db].map(([id]) => [id, { sha256: TEXT_SHA, overCap: false }])),
    isSessionEligible,
    generate: async (input) => {
      calls.push(input);
      return {
        aiSummary: "New summary.",
        basis: input.text ? "bill_text" : "description",
        costUsd: extra.costUsd ?? 0.01,
      };
    },
    save: async (id, update) => {
      saved.set(id, update);
      return null;
    },
    notifyFetchFailure: async (m) => void alerts.push(m),
    forEach: async (items, fn) => {
      for (const item of items) await fn(item);
    },
    log: (l) => logs.push(l),
  });
  return { result, calls, saved, alerts, logs, fetches };
}

describe("which bills are summarized", () => {
  const decide = (r: SummaryRow, flags: SummaryFlags = {}, docs: number[] = []) =>
    summaryCandidateDecision(
      r,
      flags,
      new Map(docs.map((d) => [d, { sha256: TEXT_SHA, overCap: false }])),
      (s) => s === S,
    );

  test("a bill with no summary is, and a legacy one is not", () => {
    assert.equal(decide(row(1)).action, "generate");
    assert.deepEqual(decide(legacy(1)), { action: "skip", reason: "legacy" });
  });
  test("a legacy bill is when named or with --upgrade-legacy", () => {
    assert.equal(decide(legacy(1), { bills: new Set(["HB1"]) }).action, "generate");
    assert.equal(decide(legacy(2), { bills: new Set(["HB1"]) }).action, "skip");
    assert.equal(decide(legacy(1), { upgradeLegacy: true }).action, "generate");
  });
  test("an unchanged v2 bill is not; a changed title is", () => {
    assert.equal(decide(v2FromText(1), {}, [1]).action, "skip");
    assert.equal(decide(v2FromText(1, { title: "Other" }), {}, [1]).action, "generate");
  });
  test("a new version is checked, except under --only-missing", () => {
    const r = v2FromText(1, { legiscan_texts: row(9).legiscan_texts });
    assert.deepEqual(decide(r, {}, [1]), { action: "check_text", reason: "new_version" });
    assert.equal(decide(r, { onlyMissing: true }, [1]).action, "skip");
  });
  test("--changed-enacted needs both", () => {
    const history = [{ action: "reported favorably with Committee Substitute (1)" }] as SummaryRow["legiscan_history"];
    const flags = { changedEnacted: true, upgradeLegacy: true };
    assert.equal(decide(legacy(1, { status: "Chaptered", legiscan_history: history }), flags).action, "generate");
    assert.equal(decide(legacy(1, { status: "Chaptered" }), flags).action, "skip");
    assert.equal(decide(legacy(1, { legiscan_history: history }), flags).action, "skip");
  });
});

describe("runSummaryBackfill", () => {
  test("writes a text-based summary with its source", async () => {
    const r = await run([row(1)]);
    assert.equal(r.calls[0].text?.versionLabel, "Introduced");
    const u = r.saved.get("id1");
    assert.equal(u?.ai_summary_basis, "bill_text");
    assert.equal(u?.ai_summary_text_doc_id, 1);
    assert.equal(u?.ai_summary_prompt_version, 2);
  });
  test("a bill saved by one run is unchanged for the next", async () => {
    const first = await run([row(1)]);
    const sha = first.saved.get("id1")?.ai_summary_input_hash;
    const text = (await import("node:crypto")).createHash("sha256").update(TEXT).digest("hex");
    assert.equal(sha, rowInputHash(row(1), text));
  });
  test("--plan makes no fetches, generations or writes", async () => {
    const r = await run([row(1), row(2)], { mode: "plan" });
    assert.deepEqual([r.fetches, r.calls.length, r.saved.size], [0, 0, 0]);
    assert.match(r.logs[0], /candidates=2 text_fetches=2/);
  });
  test("--dry-run generates but writes nothing", async () => {
    const r = await run([row(1)], { mode: "dry" });
    assert.deepEqual([r.calls.length, r.saved.size], [1, 0]);
  });
  test("a new version with the same text only updates the source", async () => {
    const r = await run([v2FromText(1, { legiscan_texts: row(9).legiscan_texts })], {}, { stored: [1, 9] });
    assert.equal(r.calls.length, 0);
    assert.deepEqual(r.saved.get("id1"), {
      ai_summary_text_doc_id: 9,
      ai_summary_text_type: "Introduced",
      ai_summary_text_date: null,
    });
  });
  test("falls back to the description when the text is too long", async () => {
    const r = await run([row(1)], {}, { text: "z".repeat(800_001) });
    assert.equal(r.saved.get("id1")?.ai_summary_basis, "description");
    assert.equal(r.saved.get("id1")?.ai_summary_text_doc_id, null);
  });
  test("never replaces a text-based summary with a description-based one", async () => {
    const bill = v2FromText(1, { legiscan_texts: row(9).legiscan_texts });
    const r = await run([bill], {}, { stored: [1], fetched: { kind: "failed", message: "HTTP 503" } });
    assert.deepEqual([r.calls.length, r.saved.size], [0, 0]);
  });
  test("waits when the fetch budget is spent, but 0 turns grounding off", async () => {
    const capped = await run([row(1), row(2)], { maxTextFetches: 1 });
    assert.deepEqual([capped.result.textBasis, capped.result.deferred], [1, 1]);
    const off = await run([row(1)], { maxTextFetches: 0 });
    assert.equal(off.saved.get("id1")?.ai_summary_basis, "description");
  });
  test("--max-usd stops new generations", async () => {
    const r = await run([1, 2, 3, 4].map((n) => row(n)), { maxUsd: 1 }, { costUsd: 0.5 });
    assert.equal(r.calls.length, 2);
    assert.equal(r.result.deferred, 2);
  });
  test("a model with no price stops before any call", async () => {
    await assert.rejects(run([row(1)], { model: "unpriced" }), /no price for model unpriced/);
  });
  test("alerts when fetches fail, and not when they succeed", async () => {
    assert.equal((await run([row(1)], {}, { fetched: { kind: "absent" } })).alerts.length, 1);
    assert.equal((await run([row(1)])).alerts.length, 0);
  });
  test("bills with no summary go before retries", async () => {
    const retry = row(1, { ai_summary: "From description.", ai_summary_basis: "description", ai_summary_prompt_version: 2 });
    const r = await run([{ ...retry, ai_summary_input_hash: rowInputHash(retry, null) }, row(2)], { limit: 1 });
    assert.deepEqual([...r.saved.keys()], ["id2"]);
  });
});
