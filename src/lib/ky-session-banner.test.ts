import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getSessionBannerModel } from "./ky-session-banner";

const at = (iso: string) => new Date(`${iso}T15:00:00Z`);

describe("home session banner: next session countdown", () => {
  test("names the 2027 Regular Session and its convening day during the 2026 interim", () => {
    const model = getSessionBannerModel(at("2026-12-18"));
    assert.equal(model.phase, "interim");
    assert.deepEqual(model.nextSession, {
      name: "2027 Regular Session",
      startLabel: "Tuesday, January 5, 2027",
      daysUntil: 18,
      countdownLabel: "18 days away",
    });
  });

  test("says Tomorrow the day before it convenes", () => {
    assert.equal(getSessionBannerModel(at("2027-01-04")).nextSession?.countdownLabel, "Tomorrow");
  });

  test("counts days in Frankfort time, not UTC", () => {
    // 11:30 PM Eastern on Jan 3 is already Jan 4 in UTC.
    assert.equal(getSessionBannerModel(new Date("2027-01-04T04:30:00Z")).nextSession?.daysUntil, 2);
  });

  test("drops the countdown once the session convenes", () => {
    const model = getSessionBannerModel(at("2027-01-05"));
    assert.equal(model.phase, "in_session");
    assert.equal(model.nextSession, undefined);
  });

  test("has no countdown when no next regular session is scheduled", () => {
    assert.equal(getSessionBannerModel(at("2027-06-01")).nextSession, undefined);
  });
});
