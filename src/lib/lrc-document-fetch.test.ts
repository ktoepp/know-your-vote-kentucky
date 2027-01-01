import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createLrcDocumentFetcher, isLrcBillDocumentUrl } from "./lrc-document-fetch";

const URL_A = "https://apps.legislature.ky.gov/recorddocuments/bill/26RS/sb70/bill.pdf";
const pdf = () => new Response("%PDF-1.7 body");

function harness(responses: (() => Response)[]) {
  let clock = 0;
  const startedAt: number[] = [];
  const fetchDoc = createLrcDocumentFetcher({
    now: () => clock,
    sleep: async (ms) => void (clock += ms),
    fetchImpl: (async () => {
      startedAt.push(clock);
      return responses[startedAt.length - 1]();
    }) as typeof fetch,
  });
  return { fetchDoc, startedAt };
}

test("accepts only LRC bill and act PDFs over https", () => {
  assert.ok(isLrcBillDocumentUrl(URL_A));
  assert.ok(isLrcBillDocumentUrl("https://apps.legislature.ky.gov/law/acts/26RS/documents/0009.pdf"));
  for (const bad of [
    URL_A.replace("https", "http"),
    URL_A.replace("apps.legislature.ky.gov", "apps.legislature.ky.gov.example.com"),
    "https://apps.legislature.ky.gov/record/26rs/sb70.html",
    "not a url",
  ]) {
    assert.ok(!isLrcBillDocumentUrl(bad), bad);
  }
});

describe("createLrcDocumentFetcher", () => {
  test("parallel calls run one at a time, a second apart", async () => {
    const { fetchDoc, startedAt } = harness([pdf, pdf, pdf]);
    const all = await Promise.all([fetchDoc(URL_A), fetchDoc(URL_A), fetchDoc(URL_A)]);
    assert.ok(all.every((r) => r.kind === "ok"));
    assert.deepEqual(startedAt, [0, 1000, 2000]);
  });
  test("retries a 5xx once, then fails", async () => {
    const down = () => new Response("", { status: 503 });
    const h = harness([down, down, pdf]);
    assert.deepEqual(await h.fetchDoc(URL_A), { kind: "failed", message: "HTTP 503" });
    assert.equal(h.startedAt.length, 2);
  });
  test("404 is absent, and not retried", async () => {
    const h = harness([() => new Response("", { status: 404 })]);
    assert.deepEqual(await h.fetchDoc(URL_A), { kind: "absent" });
    assert.equal(h.startedAt.length, 1);
  });
  test("an HTML page served with 200 is not accepted", async () => {
    const h = harness([() => new Response("<html>")]);
    assert.equal((await h.fetchDoc(URL_A)).kind, "failed");
  });
  test("other hosts are never requested", async () => {
    const h = harness([]);
    assert.equal((await h.fetchDoc("https://example.com/a.pdf")).kind, "failed");
    assert.equal(h.startedAt.length, 0);
  });
});
