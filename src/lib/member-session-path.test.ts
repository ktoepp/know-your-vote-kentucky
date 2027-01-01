import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { KY_BILL_SESSION_OPTIONS } from './ky-sessions';
import { legacyMemberSessionRedirect, memberSessionFromSegment, memberSessionPath } from './member-session-path';

const NEWEST = '2027 Regular Session';

describe('memberSessionPath', () => {
  test('the newest session is the plain profile URL', () => {
    assert.equal(memberSessionPath('/members/jane-doe', NEWEST, NEWEST), '/members/jane-doe');
  });

  test('every other known session round-trips through its URL', () => {
    for (const session of KY_BILL_SESSION_OPTIONS.filter((s) => s !== NEWEST)) {
      const path = memberSessionPath('/members/jane-doe', session, NEWEST);
      assert.equal(memberSessionFromSegment(path.replace('/members/jane-doe/', '')), session);
    }
  });
});

describe('legacyMemberSessionRedirect', () => {
  test('old session links move to the session URL', () => {
    assert.equal(legacyMemberSessionRedirect('/members/jane-doe', '2025 Regular Session'), '/members/jane-doe/2025rs');
    assert.equal(legacyMemberSessionRedirect('/members/jane-doe', '2022 Special Session'), '/members/jane-doe/2022ss');
  });

  test('an unrecognized session goes to the profile', () => {
    assert.equal(legacyMemberSessionRedirect('/members/jane-doe', 'nope'), '/members/jane-doe');
  });

  test('other URLs are left alone', () => {
    assert.equal(legacyMemberSessionRedirect('/members/jane-doe', null), null);
    assert.equal(legacyMemberSessionRedirect('/members/map', '2025 Regular Session'), null);
    assert.equal(legacyMemberSessionRedirect('/members', '2025 Regular Session'), null);
    assert.equal(legacyMemberSessionRedirect('/bills', '2025 Regular Session'), null);
  });
});

test('a segment that is not a session is rejected', () => {
  for (const raw of ['2025', '2025RS', 'map', '2025rs-x']) assert.equal(memberSessionFromSegment(raw), null);
});
