import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { buildLegislatorExternalLinks, replaceDeadUpstreamLink } from "./legislator-link-normalize";

const DEAD = "https://governor.ky.gov/contact/contact-us";
const LIVE = "https://ppc.ky.gov/cservices/constituent-services";

describe("dead upstream link replacement", () => {
  test("the governor's dead contact page maps to the current webform, with or without a trailing slash", () => {
    assert.equal(replaceDeadUpstreamLink(DEAD), LIVE);
    assert.equal(replaceDeadUpstreamLink(`${DEAD}/`), LIVE);
  });

  test("other URLs pass through unchanged", () => {
    assert.equal(replaceDeadUpstreamLink("https://governor.ky.gov/"), "https://governor.ky.gov/");
    assert.equal(replaceDeadUpstreamLink("https://governor.ky.gov/contact/scheduling-requests"), "https://governor.ky.gov/contact/scheduling-requests");
  });

  test("buildLegislatorExternalLinks swaps the dead URL, keeps its note, and recomputes the host", () => {
    // Governor Beshear's Open States links[] as synced on 2026-11-30.
    const links = buildLegislatorExternalLinks([
      { url: "https://governor.ky.gov/" },
      { url: DEAD, note: "webform" },
    ]);
    assert.deepEqual(links, [
      { url: "https://governor.ky.gov/", category: "other", host: "governor.ky.gov" },
      { url: LIVE, note: "webform", category: "other", host: "ppc.ky.gov" },
    ]);
  });

  test("dedupes when Open States already carries the replacement too", () => {
    const links = buildLegislatorExternalLinks([{ url: DEAD, note: "webform" }, { url: LIVE }]);
    assert.equal(links.length, 1);
    assert.equal(links[0]?.url, LIVE);
  });
});
