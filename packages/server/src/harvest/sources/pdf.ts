import { getDocumentProxy } from "unpdf";
import { HttpError, USER_AGENT, type FetchLike } from "./util";

/**
 * The text of a GOV.UK PDF, as paragraphs (1 January 2027). Hope for Britain came out on 17 December 2026 as a PDF
 * only, and the intake, which read HTML alone, found 15 of its 46 cards, through speeches and press releases.
 *
 * Words, spelling and punctuation are the PDF's own; only the layout goes: lines are joined into paragraphs, and
 * running headers, page numbers and footnote marks are left out. The result is stored beside the drafts like any
 * other source, and quotes are checked against it character for character.
 */

/** GOV.UK serves every attachment from here; nothing else is fetched. */
const PDF_HOST = "assets.publishing.service.gov.uk";
const MAX_BYTES = 40_000_000;
export const MAX_PDF_PAGES = 300;
const TIMEOUT_MS = 90_000;

interface Line {
  text: string;
  y: number;
  size: number;
}
interface Item {
  str: string;
  transform: number[];
  height: number;
  hasEOL: boolean;
}

/** One page's lines in the PDF's own reading order (a tagged GOV.UK PDF lists column one, then column two). */
function pageLines(items: Item[]): Line[] {
  const lines: Line[] = [];
  let cur: Line | null = null;
  for (const it of items) {
    const y = it.transform[5] ?? 0;
    const size = it.height || Math.abs(it.transform[3] ?? 0);
    if (it.str.trim()) {
      // A small raised number after a word is a footnote mark, unless it is a unit ("km2").
      if (cur && /^\d{1,3}$/.test(it.str.trim()) && size < cur.size * 0.8 && y > cur.y + 1 && !/\b[ckm]?m$/.test(cur.text)) {
        if (it.hasEOL) cur = null;
        continue;
      }
      if (!cur || Math.abs(y - cur.y) > Math.max(size, cur.size) * 0.5) {
        cur = { text: "", y, size };
        lines.push(cur);
      }
      cur.size = Math.max(cur.size, size);
    }
    if (cur) cur.text += it.str;
    if (it.hasEOL) cur = null;
  }
  return lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text);
}

const shape = (s: string) => s.replace(/\d+/g, "#").toLowerCase();

/** Lines at the top or bottom of a page that come back on many pages, whatever their number. */
function furniture(pages: Line[][]): Set<string> {
  const seen = new Map<string, number>();
  for (const p of pages) for (const s of new Set([...p.slice(0, 2), ...p.slice(-2)].map((l) => shape(l.text)))) seen.set(s, (seen.get(s) ?? 0) + 1);
  const many = Math.max(3, pages.length * 0.3);
  return new Set([...seen].filter(([, n]) => n >= many).map(([s]) => s));
}

const BULLET = /^(?:[•▪●◦–]|o\s|\d{1,2}[.)]\s|\([a-z]{1,3}\)\s)/;

/** Lines of all pages as paragraphs, separated by blank lines. */
export function paragraphs(pages: Line[][]): string {
  const repeated = furniture(pages);
  const out: string[] = [];
  let last: Line | null = null;
  pages.forEach((page) => {
    const edge = new Set([...page.slice(0, 2), ...page.slice(-2)]);
    const body = page.filter((l) => !(edge.has(l) && (/^(?:page )?\d{1,3}$/i.test(l.text) || repeated.has(shape(l.text)))));
    body.forEach((l, i) => {
      const prev = out.at(-1);
      const drop = last ? last.y - l.y : 0;
      // A new page or column: the sentence runs on unless it had ended.
      const runsOn = i === 0 || drop < 0 ? !!prev && !/[.!?:;]["”’)]*$/.test(prev) : drop <= Math.max(l.size, last?.size ?? 0) * 1.75;
      const sameSize = !!last && Math.abs(l.size - last.size) <= last.size * 0.12;
      if (prev !== undefined && runsOn && sameSize && !BULLET.test(l.text)) out[out.length - 1] = /[a-z]-$/.test(prev) ? prev + l.text : `${prev} ${l.text}`;
      else out.push(l.text);
      last = l;
    });
  });
  return out.join("\n\n");
}

export async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new Error(`PDF of ${pdf.numPages} pages is over the limit of ${MAX_PDF_PAGES}; read it by hand`);
    const pages: Line[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      pages.push(pageLines(content.items.filter((i): i is typeof i & Item => "str" in i)));
    }
    return paragraphs(pages);
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Fetch one GOV.UK PDF and read it. Throws on another host, an error answer, a file that is too big, or a scan without text. */
export async function fetchPdfText(doFetch: FetchLike, url: string): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.host !== PDF_HOST) throw new Error(`not a GOV.UK attachment: ${u.host}`);
  const res = await doFetch(url, { headers: { accept: "application/pdf", "user-agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) {
    void res.body?.cancel().catch(() => undefined);
    if (!res.ok) throw new HttpError(res.status, url);
    throw new Error("PDF is too big to read; read it by hand");
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error("PDF is too big to read; read it by hand");
  const text = await pdfText(bytes);
  if (text.length < 200) throw new Error("PDF has no readable text (a scan?); read it by hand");
  return text;
}
