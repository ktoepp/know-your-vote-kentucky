import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * WS9-04: keep `docs/ops/` small and well-formed so it never becomes the
 * next decisions.md. Caps are per file (default below), plus a total.
 */
const OPS_DIR = path.join(process.cwd(), 'docs', 'ops');

export const OPS_DOC_LINE_CAPS: Record<string, number> = {
  'README.md': 50,
  'release.md': 70,
  'runbooks/legiscan.md': 60,
  'runbooks/sources.md': 110,
  'vendors.md': 70,
  'session-2027.md': 90,
};
export const OPS_DOC_DEFAULT_CAP = 60;
export const OPS_DOC_TOTAL_CAP = 450;
/** Uncapped: an append-only event log and a generated-style catalogue. */
export const OPS_DOC_UNCAPPED = new Set(['log.md', 'env-vars.md']);
export const OPS_DOC_EMAIL_DOMAINS = new Set(['kyvky.com', 'kyvky.org', 'example.com']);

function listMarkdown(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...listMarkdown(full, rel));
    else if (name.endsWith('.md')) out.push(rel);
  }
  return out.sort();
}

function lineCount(text: string): number {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.length;
}

const read = (rel: string) => readFileSync(path.join(OPS_DIR, rel), 'utf8');
const files = listMarkdown(OPS_DIR);

describe('docs/ops size caps', () => {
  for (const rel of files) {
    if (OPS_DOC_UNCAPPED.has(rel)) continue;
    const cap = OPS_DOC_LINE_CAPS[rel] ?? OPS_DOC_DEFAULT_CAP;
    test(`${rel} is ${cap} lines or fewer`, () => {
      const n = lineCount(read(rel));
      assert.ok(n <= cap, `${rel} has ${n} lines; cap is ${cap}`);
    });
  }

  test(`capped ops docs total ${OPS_DOC_TOTAL_CAP} lines or fewer`, () => {
    const total = files
      .filter((rel) => !OPS_DOC_UNCAPPED.has(rel))
      .reduce((sum, rel) => sum + lineCount(read(rel)), 0);
    assert.ok(total <= OPS_DOC_TOTAL_CAP, `docs/ops totals ${total} lines; cap is ${OPS_DOC_TOTAL_CAP}`);
  });
});

describe('docs/ops/log.md format', () => {
  const HEADING = /^## \d{4}-\d{2}-\d{2} · (incident|drill|check) · .+$/;

  // Drop fenced blocks (the template) before checking entries.
  const lines: string[] = [];
  let inFence = false;
  for (const line of read('log.md').split('\n')) {
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) lines.push(line);
  }

  const entries: { heading: string; length: number }[] = [];
  for (const line of lines) {
    if (line.startsWith('## ')) entries.push({ heading: line, length: 1 });
    else if (entries.length > 0 && line.trim() !== '') entries[entries.length - 1].length += 1;
  }

  test('has at least one entry', () => {
    assert.ok(entries.length > 0);
  });

  test('every entry heading matches the template', () => {
    for (const e of entries) assert.match(e.heading, HEADING);
  });

  test('entries are newest first', () => {
    const dates = entries.map((e) => e.heading.slice(3, 13));
    const sorted = [...dates].sort().reverse();
    assert.deepEqual(dates, sorted);
  });

  test('each entry is 10 lines or fewer', () => {
    for (const e of entries) assert.ok(e.length <= 10, `${e.heading} has ${e.length} lines`);
  });
});

describe('docs/ops links and contents', () => {
  const readme = read('README.md');

  for (const rel of files) {
    if (rel === 'README.md') continue;
    test(`${rel} is linked from docs/ops/README.md`, () => {
      assert.ok(readme.includes(`](${rel})`), `README.md does not link ${rel}`);
    });
  }

  const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
  for (const rel of files) {
    test(`${rel} has no email address outside the allowlist`, () => {
      for (const match of read(rel).match(EMAIL) ?? []) {
        const domain = match.split('@')[1].toLowerCase();
        assert.ok(OPS_DOC_EMAIL_DOMAINS.has(domain), `${rel} contains ${match}`);
      }
    });
  }
});
