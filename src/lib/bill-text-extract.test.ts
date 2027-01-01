import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractBillText, printedTypeFromHeader, renderLine, restoreDeletionBrackets } from "./bill-text-extract";

const fixture = (name: string) => readFile(path.join(process.cwd(), "fixtures/lrc/bill-text", name));

describe("extractBillText on real LRC PDFs", () => {
  test("introduced bill: marks added language, keeps deleted language in brackets", async () => {
    const r = await extractBillText(await fixture("26rs-hb638-orig.pdf"));
    assert.equal(r.printedType, "Introduced");
    assert.equal(r.pages, 1);
    assert.ok(
      r.text.includes("The {+Kentucky coffeetree and the+} tulip poplar {+are+}[is] named and designated as the"),
      r.text,
    );
  });

  test("bill.pdf served under a later label reports the version it prints", async () => {
    const r = await extractBillText(await fixture("26rs-sb70-bill.pdf"));
    assert.equal(r.printedType, "Engrossed");
    assert.ok(r.text.includes("{+Five (5)+}[Four (4)] members of the General Assembly"));
    assert.ok(!/UNOFFICIAL COPY|Page \d+ of \d+/.test(r.text), "page furniture was left in");
  });

  test("Acts chapter: no version in the header, added language still marked", async () => {
    const r = await extractBillText(await fixture("26rs-acts-ch9.pdf"));
    assert.equal(r.printedType, null);
    assert.ok(r.text.startsWith("CHAPTER 9"));
    assert.ok(r.text.includes("{+"));
    assert.equal(r.text.split("{+").length, r.text.split("+}").length);
  });

  test("deletion printed without its opening bracket is still marked as deleted", async () => {
    const r = await extractBillText(await fixture("26rs-hb152-orig.pdf"));
    // The LRC printed this strike-through passage with a closing bracket only.
    assert.ok(r.text.includes("of net income+} [As used in this subsection:"), r.text.slice(0, 2500));
    assert.ok(r.text.includes("The annual process shall continue until the income tax rate is\nzero.]"));
    assert.equal(r.text.split("[").length, r.text.split("]").length);
    assert.ok(!r.text.includes("Jacketed"), "drafting footer was left in");
  });

  test("rejects bytes that are not a PDF", async () => {
    await assert.rejects(extractBillText(new TextEncoder().encode("<html></html>")));
  });
});

test("printedTypeFromHeader maps known suffixes only", () => {
  assert.equal(printedTypeFromHeader("UNOFFICIAL COPY 26 RS BR 941"), "Introduced");
  assert.equal(printedTypeFromHeader("UNOFFICIAL COPY 26 RS SB 70/GA"), "Engrossed");
  assert.equal(printedTypeFromHeader("UNOFFICIAL COPY 26 RS HB 1/EN"), "Enrolled");
  assert.equal(printedTypeFromHeader("UNOFFICIAL COPY 26 RS HB 1/VO"), null);
});

test("renderLine merges adjacent added runs and keeps spaces outside the marks", () => {
  const line = renderLine([
    { str: "The ", added: false },
    { str: "new", added: true },
    { str: " ", added: false },
    { str: "words ", added: true },
    { str: "stay", added: false },
  ]);
  assert.equal(line, "The {+new words+} stay");
});

test("restoreDeletionBrackets adds only the missing bracket", () => {
  const text = (runs: { str: string; struck?: boolean }[], open = { depth: 0, restored: false }) =>
    restoreDeletionBrackets(runs.map((r) => ({ added: false, ...r })), open).map((r) => r.str).join("");
  assert.equal(text([{ str: "a " }, { str: "old", struck: true }, { str: " b" }]), "a [old] b");
  assert.equal(text([{ str: "a [" }, { str: "old", struck: true }, { str: "] b" }]), "a [old] b");
  assert.equal(text([{ str: "a " }, { str: "[old]", struck: true }, { str: " b" }]), "a [old] b");
  assert.equal(text([{ str: "a " }, { str: "old", struck: true }, { str: "] b" }]), "a [old] b");
});
