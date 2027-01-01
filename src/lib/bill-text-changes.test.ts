import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { quoteShowsChange } from "./bill-text-changes";

const source = `AN ACT relating to driving.
Section 1. KRS 189A.010 is amended to read as
follows:
(1) Any person who {+knowingly+} drives shall:
{+(b)+}[(a)] For a fourth offense, the minimum term shall be one hundred twenty (120) days.
(2) Records more than {+ten (10)+}[five (5)] years old shall be destroyed.
(3) A person shall [not ]be informed of the test.
SECTION 2. A NEW SECTION OF KRS CHAPTER 189A IS CREATED TO READ AS FOLLOWS:
The cabinet shall publish a report each year.`;

describe("quoteShowsChange", () => {
  test("rejects current law reprinted in an amended statute, even after a new list letter", () => {
    assert.ok(!quoteShowsChange("the minimum term shall be one hundred twenty (120) days", source));
    assert.ok(!quoteShowsChange("(b) For a fourth offense, the minimum term shall be", source));
  });
  test("accepts added words, and deleted words quoted or left out", () => {
    assert.ok(quoteShowsChange("Any person who knowingly drives", source));
    assert.ok(quoteShowsChange("Records more than ten (10)[five (5)] years old", source));
    assert.ok(quoteShowsChange("Records more than ten (10) years old", source));
    assert.ok(quoteShowsChange("A person shall be informed of the test", source));
  });
  test("accepts any text of a new section, and text with no sections at all", () => {
    assert.ok(quoteShowsChange("The cabinet shall publish a report", source));
    assert.ok(quoteShowsChange("cabinet shall withdraw the waiver", "The cabinet shall withdraw the waiver."));
  });
  test("checks each part of a shortened quote", () => {
    assert.ok(quoteShowsChange("minimum term shall be one hundred ... Any person who knowingly drives", source));
  });
});
