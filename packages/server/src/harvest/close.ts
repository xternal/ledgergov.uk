import type { Candidate } from "./types";

/**
 * Name the card a proposed quote may already be on (1 January 2027). A third of December 2026's quotes (130 of 384)
 * repeated a card on the site in other words, which the exact match in `vet` cannot see: the same promise in a press
 * release, a speech and a statement. The desk then searched for each card by hand.
 *
 * This only points; it never drops a quote, because a restatement with new terms is a new version of its card
 * (docs/desk/ROUTINE.md, step 2). The measure is shared words, rarer ones counting more, and reads nothing but the
 * words, so every actor is treated the same.
 *
 * Checked on 584 quotes the desk had decided between October and December 2026, each against the cards on the site
 * that day: at CLOSE_SCORE it marks 86 of the 149 dropped as `existing`, and 28 of the 215 not dropped.
 */

export const CLOSE_SCORE = 0.25;

export interface KnownCard {
  id: string;
  headline: string;
  texts: string[];
}

const COMMON = new Set(
  "a an the and or of to in for on by with from at as is are be been will would we our this that these those it its their they have has had not no so which who more new than also up into over all can must may such through us i you your was were but if when where there government uk".split(" "),
);

function words(s: string): string[] {
  const found = s.toLowerCase().replace(/’/g, "'").match(/£?\d[\d,.]*\d|£?\d|[a-z]+/g) ?? [];
  return found.flatMap((raw) => {
    const w = raw.replace(/,/g, "");
    if (COMMON.has(w)) return [];
    return [/^[a-z]{5,}$/.test(w) ? w.replace(/(?:ing|ed|es|s)$/, "") : w];
  });
}

/** A function that gives the closest card to a quote, or null when none is close. */
export function closeCardFinder(cards: KnownCard[], min = CLOSE_SCORE): (quote: string) => string | null {
  const sets = cards.map((c) => ({ id: c.id, words: new Set(words([c.headline, ...c.texts, c.id.replace(/-/g, " ")].join(" "))) }));
  const df = new Map<string, number>();
  for (const c of sets) for (const w of c.words) df.set(w, (df.get(w) ?? 0) + 1);
  const weight = (w: string) => Math.log((cards.length + 1) / ((df.get(w) ?? 0) + 0.5));
  const sum = (ws: Iterable<string>) => [...ws].reduce((n, w) => n + weight(w), 0);
  const totals = sets.map((c) => sum(c.words));
  return (quote) => {
    const q = new Set(words(quote));
    const total = sum(q);
    if (!(total > 0)) return null;
    let best: { id: string; score: number } | null = null;
    sets.forEach((c, i) => {
      if (!(totals[i]! > 0)) return;
      const score = sum([...q].filter((w) => c.words.has(w))) / Math.sqrt(total * totals[i]!);
      if (score >= min && (!best || score > best.score)) best = { id: c.id, score };
    });
    return (best as { id: string } | null)?.id ?? null;
  };
}

/** Set `close` on every candidate, and every quote folded into one, that is close to a card. */
export function markCloseCards(candidates: Candidate[], cards: KnownCard[]): void {
  const find = closeCardFinder(cards);
  for (const c of candidates) for (const q of [c, ...(c.also ?? [])]) {
    const id = find(q.quote);
    if (id) q.close = id;
  }
}
