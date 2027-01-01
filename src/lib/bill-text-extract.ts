/**
 * Extracts plain text from a Kentucky LRC bill PDF (WS3-08). Scripts only: `unpdf` is a
 * devDependency, so nothing under `src/app` may import this file.
 *
 * Kentucky bills print whole sections of current law and mark only the changes: new
 * language is bold italic (underlined), and deleted language is in [square brackets].
 * Plain extraction keeps the brackets but loses the bold italic, which would make
 * existing law look like something the bill does. So added language is wrapped in
 * {+ +} markers, which prompt v2 explains to the model.
 */
import { getDocumentProxy } from 'unpdf';
import { ADDED_CLOSE, ADDED_OPEN } from './bill-text-markers';

export const BILL_TEXT_EXTRACTOR = 'unpdf@3.1.1/v1';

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

type Run = { str: string; added: boolean };

const HEADER_RE = /^UNOFFICIAL COPY\b/;
const PAGE_FURNITURE: readonly RegExp[] = [
  HEADER_RE,
  /^Page \d+ of \d+$/,
  /^[A-Z]{2,3}\d{6}\.\d+ - \d+ - \S+/,
  /^Legislative Research Commission PDF Version$/,
  /^\d{1,4}$/,
];
/** Printed line numbers sit in the left margin, left of every body line (body starts at 108). */
const LINE_NUMBER_MAX_X = 100;

/** Maps the header's suffix ("26 RS SB 70/GA", "26 RS BR 941") to a LegiScan text type. */
export function printedTypeFromHeader(header: string): ExtractedBillText['printedType'] {
  if (/\bBR \d+\b/.test(header)) return 'Introduced';
  const suffix = header.match(/\b[HS](?:B|R|JR|CR) ?\d+\/([A-Z]+)\s*$/)?.[1];
  if (suffix === 'GA') return 'Engrossed';
  if (suffix === 'EN') return 'Enrolled';
  return null;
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
  try {
    const lines: string[] = [];
    let printedType: ExtractedBillText['printedType'] = null;
    const fontIsAdded = new Map<string, boolean>();

    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      // Loads the page's fonts, whose real names getTextContent does not report.
      await page.getOperatorList();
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
        const line = renderLine(runs);
        runs = [];
        if (!line) return;
        if (HEADER_RE.test(line)) printedType ??= printedTypeFromHeader(line);
        if (PAGE_FURNITURE.some((re) => re.test(line))) return;
        lines.push(line);
      };
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const itemX = item.transform[4] as number;
        const itemY = item.transform[5] as number;
        if (itemX < LINE_NUMBER_MAX_X && /^\d{1,2}$/.test(item.str.trim())) continue;
        if (item.str !== '' && y !== null && Math.abs(itemY - y) > 2) flush();
        if (item.str !== '') y = itemY;
        runs.push({ str: item.str, added: isAdded(item.fontName) });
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
