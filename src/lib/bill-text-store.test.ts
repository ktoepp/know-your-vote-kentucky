import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createBillTextStore, type NewBillText, type StoredBillText } from "./bill-text-store";
import type { LrcDocumentResult } from "./lrc-document-fetch";

const S = "2027 Regular Session";
const bill = (docId: number, session = S) => ({
  id: `b${docId}`,
  session,
  legiscan_texts: [{ doc_id: docId, type: "Introduced", date: "0000-00-00", state_link: `https://x/${docId}.pdf` }],
});

function setup(opts: { maxFetches?: number; maxChars?: number; chars?: number; fetched?: LrcDocumentResult } = {}) {
  const rows = new Map<number, StoredBillText>();
  const inserted: NewBillText[] = [];
  let fetches = 0;
  const store = createBillTextStore({
    db: {
      getByDocId: async (id) => rows.get(id) ?? null,
      insert: async (row) => {
        inserted.push(row);
        rows.set(row.doc_id, row);
      },
    },
    fetchDoc: async () => {
      fetches += 1;
      return opts.fetched ?? { kind: "ok", bytes: new Uint8Array() };
    },
    extract: async () => {
      const text = "x".repeat(opts.chars ?? 500);
      return { text, chars: text.length, pages: 2, printedType: "Engrossed" };
    },
    isSessionEligible: (s) => s === S,
    maxFetches: opts.maxFetches ?? 10,
    maxChars: opts.maxChars,
  });
  return { store, inserted, fetches: () => fetches };
}

describe("ensureBillText", () => {
  test("fetches and stores once, then reuses", async () => {
    const h = setup();
    const first = await h.store.ensureBillText(bill(1), "live");
    assert.equal(first.kind, "stored");
    assert.equal((await h.store.ensureBillText(bill(1), "live")).kind, "existing");
    assert.equal(h.fetches(), 1);
    assert.equal(h.inserted[0].text_type, "Engrossed", "the printed version wins over LegiScan's label");
    assert.equal(h.inserted[0].text_date, null, "0000-00-00 is not a date");
  });
  test("plan never fetches", async () => {
    const h = setup();
    assert.equal((await h.store.ensureBillText(bill(1), "plan")).kind, "would_fetch");
    assert.equal(h.fetches(), 0);
  });
  test("dry fetches but never inserts", async () => {
    const h = setup();
    assert.equal((await h.store.ensureBillText(bill(1), "dry")).kind, "fetched_dry");
    assert.equal(h.inserted.length, 0);
  });
  test("no document, and other sessions, are never fetched", async () => {
    const h = setup();
    assert.equal((await h.store.ensureBillText({ id: "a", session: S, legiscan_texts: [] }, "live")).kind, "no_doc");
    assert.equal((await h.store.ensureBillText(bill(1, "2024 Regular Session"), "live")).kind, "ineligible");
    assert.equal(h.fetches(), 0);
  });
  test("stops at the fetch budget, even for concurrent calls", async () => {
    const h = setup({ maxFetches: 2 });
    const kinds = (await Promise.all([1, 2, 3].map((n) => h.store.ensureBillText(bill(n), "live")))).map((r) => r.kind);
    assert.deepEqual(kinds, ["stored", "stored", "budget"]);
    assert.equal(h.fetches(), 2);
  });
  test("an over-cap text is stored, reported, and not fetched again", async () => {
    const h = setup({ maxChars: 400 });
    assert.equal((await h.store.ensureBillText(bill(1), "live")).kind, "over_cap");
    assert.equal((await h.store.ensureBillText(bill(1), "live")).kind, "over_cap");
    assert.equal(h.fetches(), 1);
  });
  test("a scan with no text layer is an error and is not stored", async () => {
    const h = setup({ chars: 20 });
    assert.equal((await h.store.ensureBillText(bill(1), "live")).kind, "error");
    assert.equal(h.inserted.length, 0);
  });
  test("three host errors stop further fetches", async () => {
    const h = setup({ fetched: { kind: "failed", message: "HTTP 503" } });
    for (const n of [1, 2, 3, 4, 5]) await h.store.ensureBillText(bill(n), "live");
    assert.equal(h.fetches(), 3);
    assert.equal(h.store.stats.breakerTripped, true);
  });
  test("missing documents count as errors but do not stop the run", async () => {
    const h = setup({ fetched: { kind: "absent" } });
    for (const n of [1, 2, 3, 4]) await h.store.ensureBillText(bill(n), "live");
    assert.equal(h.fetches(), 4);
    assert.deepEqual(h.store.stats, { fetched: 4, fetchErrors: 4, breakerTripped: false });
  });
});
