/**
 * WS1-12: every outbound email carries the CAN-SPAM postal address (CLAUDE.md), and the
 * digest carries its unsubscribe link and one-click headers. Renders the templates
 * locally; nothing is sent and no Resend client is built.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { render } from 'react-email';
import { KYVKY_POSTAL_ADDRESS } from '@/lib/kyvky-contact';
import { BillDigestEmail } from './bill-digest-email';
import { WelcomeEmail } from './welcome-email';

const here = path.dirname(fileURLToPath(import.meta.url));
const UNSUBSCRIBE_HREF = 'https://example.com/api/unsubscribe/test-token';

async function renderBoth(el: Parameters<typeof render>[0]): Promise<{ html: string; text: string }> {
  const [html, text] = await Promise.all([render(el), render(el, { plainText: true })]);
  return { html, text };
}

function welcomeElement() {
  return createElement(WelcomeEmail, {
    displayName: 'Test Reader',
    browseBillsHref: 'https://example.com/bills',
    profileHref: 'https://example.com/profile',
    preferencesHref: 'https://example.com/preferences',
    districtMapHref: 'https://example.com/members/map',
    aboutHref: 'https://example.com/about',
    logoSrc: 'https://example.com/branding/Logo-03.png',
    homeHref: 'https://example.com/',
    privacyHref: 'https://example.com/privacy',
    termsHref: 'https://example.com/terms',
  });
}

function digestElement() {
  return createElement(BillDigestEmail, {
    previewText: 'Test digest',
    logoSrc: 'https://example.com/branding/Logo-03.png',
    homeHref: 'https://example.com/',
    heading: 'Kentucky bill digest',
    introText: 'Updates on the bills you follow.',
    sections: [
      {
        heading: 'Bills you follow',
        groups: [
          {
            billNumber: 'HB 1',
            billTitle: 'AN ACT relating to a synthetic test subject.',
            billHref: 'https://example.com/bills/test-hb-1',
            lines: [{ detail: 'Passed the House', observedAt: 'Jan 6' }],
          },
        ],
      },
    ],
    billsBrowseHref: 'https://example.com/bills',
    moreCount: 0,
    moreHref: 'https://example.com/profile',
    glossaryHref: 'https://example.com/glossary',
    preferencesHref: 'https://example.com/preferences',
    unsubscribeHref: UNSUBSCRIBE_HREF,
    privacyHref: 'https://example.com/privacy',
    termsHref: 'https://example.com/terms',
    postalAddress: KYVKY_POSTAL_ADDRESS,
  });
}

describe('WelcomeEmail compliance', () => {
  test('HTML contains the postal address', async () => {
    const { html } = await renderBoth(welcomeElement());
    assert.ok(html.includes(KYVKY_POSTAL_ADDRESS), 'welcome HTML is missing KYVKY_POSTAL_ADDRESS');
  });

  test('plain text contains the postal address', async () => {
    const { text } = await renderBoth(welcomeElement());
    assert.ok(text.includes(KYVKY_POSTAL_ADDRESS), 'welcome plain text is missing KYVKY_POSTAL_ADDRESS');
  });
});

describe('BillDigestEmail compliance', () => {
  test('HTML contains the postal address and unsubscribe link', async () => {
    const { html } = await renderBoth(digestElement());
    assert.ok(html.includes(KYVKY_POSTAL_ADDRESS), 'digest HTML is missing KYVKY_POSTAL_ADDRESS');
    assert.ok(html.includes(UNSUBSCRIBE_HREF), 'digest HTML is missing the unsubscribe link');
  });

  test('plain text contains the postal address and unsubscribe link', async () => {
    const { text } = await renderBoth(digestElement());
    assert.ok(text.includes(KYVKY_POSTAL_ADDRESS), 'digest plain text is missing KYVKY_POSTAL_ADDRESS');
    assert.ok(text.includes(UNSUBSCRIBE_HREF), 'digest plain text is missing the unsubscribe link');
  });
});

describe('email template coverage', () => {
  test('every exported *Email template in src/lib/email is rendered by this test', () => {
    const self = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const templates = new Set<string>();
    for (const file of readdirSync(here).filter((f) => f.endsWith('.tsx'))) {
      const src = readFileSync(path.join(here, file), 'utf8');
      for (const m of src.matchAll(/export function (\w+Email)\s*\(/g)) templates.add(m[1]);
    }
    assert.ok(templates.size >= 2, `expected at least 2 email templates, found ${[...templates].join(', ')}`);
    const missing = [...templates].filter((name) => !self.includes(`createElement(${name}`));
    assert.deepEqual(
      missing,
      [],
      'Add new email templates to email-compliance.test.ts (CLAUDE.md CAN-SPAM postal address).',
    );
  });
});

describe('digest send wiring', () => {
  test('the digest cron passes the postal address and one-click unsubscribe headers', () => {
    const cron = readFileSync(path.join(here, '..', 'digest', 'run-bill-digest-cron.tsx'), 'utf8');
    assert.ok(cron.includes('postalAddress={KYVKY_POSTAL_ADDRESS}'), 'digest cron must pass KYVKY_POSTAL_ADDRESS');
    assert.ok(cron.includes("'List-Unsubscribe'"), 'digest cron must set List-Unsubscribe');
    assert.ok(
      cron.includes("'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'"),
      'digest cron must set List-Unsubscribe-Post for one-click unsubscribe',
    );
  });
});
