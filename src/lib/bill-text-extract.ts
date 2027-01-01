/**
 * Extracts plain text from a Kentucky LRC bill PDF (WS3-08). Scripts only: `unpdf` is a
 * devDependency, so nothing under `src/app` may import this file.
 *
 * Kentucky bills print whole sections of current law and mark only the changes: new
 * language is bold italic (underlined), and deleted language is in [square brackets].
 * Plain extraction keeps the brackets but loses the bold italic, which would make
 * existing law look like something the bill does. So added language is wrapped in
 * {+ +} markers, which prompt v2 explains to the model.
 *
 * The LRC sometimes prints a deletion without its opening or closing bracket (2026 HB 152),
 * and only the line through the words shows that they are deleted. Those strike-through
 * lines are read from the page's drawing commands and used to restore a missing bracket.
 */
import { getDocumentProxy, getResolvedPDFJS } from 'unpdf';
import { ADDED_CLOSE, ADDED_OPEN } from './bill-text-markers';

export const BILL_TEXT_EXTRACTOR = 'unpdf@3.1.1/v2';

export type ExtractedBillText = {
  text: string;
  pages: number;
  chars: number;
  /**
   * The version printed in the page header, as a LegiScan text type, or null when the
   * header has none we map. The LRC serves every later version of a bill from one
   * `bill.pdf` URL, so this, not the link's label, says which version was read.
   */
  printedType: 'Introduced' | 'Engrossed' | 'Enrolled' | null;
};

type Run = { str: string; added: boolean; struck?: boolean };

/** A thin horizontal line drawn on the page: an underline or a strike-through. */
type Rule = { x1: number; x2: number; y: number };

const HEADER_RE = /^UNOFFICIAL COPY\b/;
const PAGE_FURNITURE: readonly RegExp[] = [
  HEADER_RE,
  /^Page \d+ of \d+$/,
  /^[A-Z]{2,3}\d{6}\.\d+ - \d+ - \S+/,
  /^Legislative Research Commission PDF Version$/,
  /^\d{1,4}$/,
  /^[A-Z]{2,} \d{1,2}\/\d{1,2}\/\d{4} \d{1,2}:\d{2} [AP]M\b/,
];
/** Printed line numbers sit in the left margin, left of every body line (body starts at 108). */
const LINE_NUMBER_MAX_X = 100;
/** Underlines and strike-throughs are drawn as filled boxes under 1.5 points tall. */
const RULE_MAX_HEIGHT = 2;

/** Maps the header's suffix ("26 RS SB 70/GA", "26 RS BR 941") to a LegiScan text type. */
export function printedTypeFromHeader(header: string): ExtractedBillText['printedType'] {
  if (/\bBR \d+\b/.test(header)) return 'Introduced';
  const suffix = header.match(/\b[HS](?:B|R|JR|CR) ?\d+\/([A-Z]+)\s*$/)?.[1];
  if (suffix === 'GA') return 'Engrossed';
  if (suffix === 'EN') return 'Enrolled';
  return null;
}

/**
 * Adds the bracket a struck-out passage is missing. `openDeletion` carries across lines:
 * the printed brackets open at this point, and whether the last one was added here.
 */
export function restoreDeletionBrackets(
  runs: readonly Run[],
  openDeletion: { depth: number; restored: boolean },
): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    let str = run.str;
    if (str.trim() !== '') {
      if (run.struck && openDeletion.depth === 0 && !str.includes('[') && !/^\s*\]/.test(str)) {
        str = `[${str}`;
        openDeletion.restored = true;
      } else if (!run.struck && openDeletion.restored && !/^\s*\]/.test(str)) {
        // The struck-out passage ended without a printed closing bracket.
        str = `]${str}`;
      }
      for (const c of str) {
        if (c === '[') openDeletion.depth++;
        else if (c === ']' && openDeletion.depth > 0) openDeletion.depth--;
      }
      if (openDeletion.depth === 0) openDeletion.restored = false;
    }
    out.push({ ...run, str });
  }
  return out;
}

/** Joins runs into one line, wrapping consecutive added runs in a single marker pair. */
export function renderLine(runs: readonly Run[]): string {
  let out = '';
  let open = false;
  for (const run of runs) {
    // Whitespace never opens or closes a marker.
    if (run.str.trim() !== '' && run.added !== open) {
      if (run.added) {
        out += ADDED_OPEN;
      } else {
        const body = out.trimEnd();
        out = body + ADDED_CLOSE + out.slice(body.length);
      }
      open = run.added;
    }
    out += run.str;
  }
  if (open) out = out.trimEnd() + ADDED_CLOSE;
  return out.replace(/\s+/g, ' ').trim();
}

/** Merges markers that only closed because the line wrapped. */
function joinLines(lines: readonly string[]): string {
  return lines.join('\n').split(`${ADDED_CLOSE}\n${ADDED_OPEN}`).join('\n');
}

export async function extractBillText(bytes: Uint8Array): Promise<ExtractedBillText> {
  // pdf.js takes ownership of the buffer it is given, so pass a copy. fontExtraProperties
  // exposes each font's real name, which is how added language is recognized.
  const pdf = await getDocumentProxy(bytes.slice(), { fontExtraProperties: true });
  const { OPS } = await getResolvedPDFJS();
  try {
    const lines: string[] = [];
    let printedType: ExtractedBillText['printedType'] = null;
    const fontIsAdded = new Map<string, boolean>();
    const openDeletion = { depth: 0, restored: false };

    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      // Loads the page's fonts, whose real names getTextContent does not report.
      const ops = await page.getOperatorList();
      const rules: Rule[] = [];
      ops.fnArray.forEach((fn, i) => {
        if (fn !== OPS.constructPath) return;
        const box = ops.argsArray[i][2] as ArrayLike<number> | null | undefined;
        if (!box || box[3] - box[1] > RULE_MAX_HEIGHT) return;
        rules.push({ x1: box[0], x2: box[2], y: (box[1] + box[3]) / 2 });
      });
      // A strike-through crosses the letters. An underline sits below the baseline.
      const isStruck = (x: number, width: number, baseline: number): boolean =>
        rules.some(
          (r) =>
            r.y > baseline + 1 &&
            r.y < baseline + 6 &&
            r.x1 <= x + width / 2 &&
            r.x2 >= x + width / 2,
        );
      const content = await page.getTextContent();
      const isAdded = (fontName: string): boolean => {
        const known = fontIsAdded.get(fontName);
        if (known !== undefined) return known;
        const font = page.commonObjs.has(fontName)
          ? (page.commonObjs.get(fontName) as { name?: string })
          : null;
        // Without a font name, added language would silently pass as existing law.
        if (!font?.name) throw new Error(`bill PDF font ${fontName} has no readable name`);
        const added = /Bold(?:Italic|Oblique)/i.test(font.name);
        fontIsAdded.set(fontName, added);
        return added;
      };

      let runs: Run[] = [];
      let y: number | null = null;
      const flush = () => {
        const printed = renderLine(runs);
        const lineRuns = runs;
        runs = [];
        if (!printed) return;
        if (HEADER_RE.test(printed)) printedType ??= printedTypeFromHeader(printed);
        if (PAGE_FURNITURE.some((re) => re.test(printed))) return;
        lines.push(renderLine(restoreDeletionBrackets(lineRuns, openDeletion)));
      };
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const itemX = item.transform[4] as number;
        const itemY = item.transform[5] as number;
        if (itemX < LINE_NUMBER_MAX_X && /^\d{1,2}$/.test(item.str.trim())) continue;
        if (item.str !== '' && y !== null && Math.abs(itemY - y) > 2) flush();
        if (item.str !== '') y = itemY;
        runs.push({
          str: item.str,
          added: isAdded(item.fontName),
          struck: isStruck(itemX, item.width, itemY),
        });
      }
      flush();
      page.cleanup();
    }
    const text = joinLines(lines);
    return { text, pages: pdf.numPages, chars: text.length, printedType };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
