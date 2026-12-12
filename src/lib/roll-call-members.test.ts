import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  groupRollCall,
  isUuid,
  parseRollCall,
  type RollCallLegislator,
} from "./roll-call-members";

function leg(id: number, name: string, last: string, extra: Partial<RollCallLegislator> = {}): RollCallLegislator {
  return {
    id: `uuid-${id}`,
    legiscan_id: id,
    name,
    last_name: last,
    chamber: "house",
    district: String(id),
    profile_slug: null,
    party: "Republican",
    ...extra,
  };
}

const legislators = new Map<string, RollCallLegislator>([
  ["1", leg(1, "Zed Adams", "Adams")],
  ["2", leg(2, "Amy Young", "Young")],
  ["3", leg(3, "Bo Miller", "Miller", { profile_slug: "bo-miller-hd-3" })],
  ["4", leg(4, "Cy Brown", "Brown", { party: "Democratic" })],
  ["5", leg(5, "Di Carter", "Carter", { chamber: "senate", district: "SD-005" })],
]);

describe("groupRollCall", () => {
  test("sorts each group by last name, not first name", () => {
    const g = groupRollCall(
      [
        { legislator_id: "2", vote: "Yea" },
        { legislator_id: "3", vote: "Yea" },
        { legislator_id: "1", vote: "Yea" },
      ],
      legislators,
    );
    assert.deepEqual(g.yea.map((m) => m.name), ["Zed Adams", "Bo Miller", "Amy Young"]);
  });

  test("puts unmatched members last, ordered by LegiScan id", () => {
    const g = groupRollCall(
      [
        { legislator_id: "999", vote: "Nay" },
        { legislator_id: "2", vote: "Nay" },
        { legislator_id: "500", vote: "Nay" },
        { legislator_id: "1", vote: "Nay" },
      ],
      legislators,
    );
    assert.deepEqual(g.nay.map((m) => m.name), ["Zed Adams", "Amy Young", null, null]);
    assert.deepEqual(g.nay.slice(2).map((m) => m.legiscan_people_id), [500, 999]);
    assert.equal(g.nay[2].kyvky_path, null);
  });

  test("maps Yea, Nay, NV, Absent, Excused and unknown text to buckets", () => {
    const g = groupRollCall(
      [
        { legislator_id: "1", vote: "Yea" },
        { legislator_id: "2", vote: "Nay" },
        { legislator_id: "3", vote: "NV" },
        { legislator_id: "4", vote: "Absent" },
        { legislator_id: "5", vote: "Excused" },
        { legislator_id: "6", vote: "Present" },
        { legislator_id: "7", vote: null },
      ],
      legislators,
    );
    assert.equal(g.yea.length, 1);
    assert.equal(g.nay.length, 1);
    assert.equal(g.nv.length, 1);
    assert.equal(g.absent.length, 2);
    assert.equal(g.unknown.length, 2);
  });

  test("group sizes add up to the input count", () => {
    const input = Array.from({ length: 100 }, (_, i) => ({
      legislator_id: String(i + 1),
      vote: i < 80 ? "Yea" : i < 95 ? "Nay" : i < 97 ? "NV" : "Absent",
    }));
    const g = groupRollCall(input, legislators);
    assert.equal(g.yea.length, 80);
    assert.equal(g.nay.length, 15);
    assert.equal(g.nv.length, 2);
    assert.equal(g.absent.length, 3);
    const total = g.yea.length + g.nay.length + g.nv.length + g.absent.length + g.unknown.length;
    assert.equal(total, 100);
  });

  test("builds profile paths from profile_slug when present", () => {
    const g = groupRollCall([{ legislator_id: "3", vote: "Yea" }], legislators);
    assert.equal(g.yea[0].kyvky_path, "/members/bo-miller-hd-3");
    assert.equal(g.yea[0].chamber, "house");
    assert.equal(g.yea[0].district, "3");
  });

  test("adds photo (LegiScan fallback) and initials", () => {
    const m = new Map<string, RollCallLegislator>([
      ["8", leg(8, "Eve Stone", "Stone", { first_name: "Eve", photo_url: null, legiscan_image_url: "//img.example/eve.jpg" })],
    ]);
    const g = groupRollCall([{ legislator_id: "8", vote: "Yea" }, { legislator_id: "9", vote: "Yea" }], m);
    assert.equal(g.yea[0].photo_url, "https://img.example/eve.jpg");
    assert.equal(g.yea[0].initials, "ES");
    assert.equal(g.yea[1].photo_url, null);
    assert.equal(g.yea[1].initials, null);
  });

  test("normalizes district to a bare number", () => {
    const g = groupRollCall([{ legislator_id: "5", vote: "Yea" }], legislators);
    assert.equal(g.yea[0].district, "5");
  });

  test("adds the party letter, or null when unmatched", () => {
    const g = groupRollCall(
      [
        { legislator_id: "3", vote: "Yea" },
        { legislator_id: "4", vote: "Yea" },
        { legislator_id: "999", vote: "Yea" },
      ],
      legislators,
    );
    assert.deepEqual(g.yea.map((m) => m.party_letter), ["D", "R", null]);
  });

  test("empty roll call gives empty groups", () => {
    const g = groupRollCall([], legislators);
    assert.deepEqual(g, { yea: [], nay: [], nv: [], absent: [], unknown: [] });
  });
});

describe("parseRollCall", () => {
  test("keeps well-formed entries and drops junk", () => {
    const parsed = parseRollCall([
      { legislator_id: "12", vote: "Yea" },
      { legislator_id: 13, vote: "Nay" },
      { legislator_id: "", vote: "Yea" },
      { vote: "Yea" },
      null,
      "x",
      { legislator_id: "14" },
    ]);
    assert.deepEqual(parsed, [
      { legislator_id: "12", vote: "Yea" },
      { legislator_id: "13", vote: "Nay" },
      { legislator_id: "14", vote: null },
    ]);
  });

  test("non-array input gives an empty list", () => {
    assert.deepEqual(parseRollCall(null), []);
    assert.deepEqual(parseRollCall({}), []);
  });
});

describe("isUuid", () => {
  test("accepts a UUID and rejects other strings", () => {
    assert.equal(isUuid("3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e"), true);
    assert.equal(isUuid("not-a-uuid"), false);
    assert.equal(isUuid("123"), false);
  });
});
