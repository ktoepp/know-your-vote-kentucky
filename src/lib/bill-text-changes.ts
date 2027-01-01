/**
 * Kentucky bills reprint whole statutes, so most of a bill's text can be current law. This
 * tells whether a quote shows something the bill changes, from the marks in extracted text
 * ({+added+}, [deleted]) and the section headings.
 */
import { ADDED_CLOSE, ADDED_OPEN } from './bill-text-markers';

type Word = { text: string; changed: boolean; deleted: boolean };

const SECTION_HEADING = /^(?=\s*section\s+\d+\.)/im;
const AMENDS_STATUTE = /\bamended\s+to\s+read\s+as\s+follows/i;
const WORD = /[\p{L}\p{N}$%]+/gu;
/** Shorter changed words are mostly list letters, such as a new "(b)" in front of an old rule. */
const matters = (word: string) => word.length >= 3 || /\d/.test(word);

const plainWords = (s: string) => s.replace(/-\s+/g, '-').toLowerCase().match(WORD) ?? [];

function markedWords(section: string): Word[] {
  const words: Word[] = [];
  let added = false;
  let deleted = false;
  let afterDeletion = false;
  // Keeps the marks as tokens of their own.
  for (const token of section.replace(/-\s+/g, '-').toLowerCase().match(/\{\+|\+\}|\[|\]|[\p{L}\p{N}$%]+/gu) ?? []) {
    if (token === ADDED_OPEN) added = true;
    else if (token === ADDED_CLOSE) added = false;
    else if (token === '[') deleted = true;
    else if (token === ']') deleted = false;
    else {
      const marked = (added || deleted) && matters(token);
      // The word after a deletion stands for it in a quote that leaves the deleted words out.
      words.push({ text: token, changed: marked || (afterDeletion && !deleted), deleted });
      afterDeletion = deleted && (afterDeletion || marked);
    }
  }
  return words;
}

/** Every place `quote` appears in `words`, as the words it covers. */
function matches(words: Word[], quote: string[]): Word[][] {
  const found: Word[][] = [];
  for (let i = 0; i + quote.length <= words.length; i++) {
    let n = 0;
    while (n < quote.length && words[i + n].text === quote[n]) n++;
    if (n === quote.length) found.push(words.slice(i, i + n));
  }
  return found;
}

/**
 * True when `quote` covers words the bill adds or deletes, or comes from text that amends no
 * statute, such as a new section, a budget or a resolution. Assumes the quote is in `source`.
 */
export function quoteShowsChange(quote: string, source: string): boolean {
  const parts = quote.split(/\.{3}|…/).map((p) => p.split(ADDED_OPEN).join('').split(ADDED_CLOSE).join(''));
  return source.split(SECTION_HEADING).some((section) => {
    const words = markedWords(section);
    const current = words.filter((w) => !w.deleted);
    const amends = AMENDS_STATUTE.test(section.slice(0, 400));
    return parts.some((part) => {
      const full = plainWords(part);
      if (full.length === 0) return false;
      const hits = [...matches(words, full), ...matches(current, plainWords(part.replace(/\[[^[\]]*\]/g, ' ')))];
      return hits.some((hit) => hit.length > 0 && (!amends || hit.some((w) => w.changed)));
    });
  });
}
