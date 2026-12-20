import type { CardView } from "@ledger/schema";
import { getSeed } from "@/lib/data";

/**
 * Government plans the ledger reads promise by promise (/promises/plan/<slug>): a page per document listing every card it
 * made and every earlier card it took up as a plan. A card belongs to a plan when it quotes the document (its current
 * version's source) or cites it as evidence on its timeline; nothing about the card itself changes. Site-only: a UK
 * Command Paper page, like the Budget pages; it moves to OpenPromises if a second site needs pages by source document.
 */
export interface PlanDocument {
  slug: string;
  /** The document's own title, as published. */
  name: string;
  /** Its full title on the cover. */
  fullTitle: string;
  /** Who presented it and how, in the document's own words. */
  presented: string;
  /** Command Paper number. */
  ref: string;
  published: string;
  url: string;
  /** The GOV.UK page that publishes it. */
  page: string;
  /** A substring every link to the document contains. */
  match: string;
  /** One plain paragraph: what the document is. */
  about: string;
}

export const PLANS: PlanDocument[] = [
  {
    slug: "hope-for-britain",
    name: "Hope for Britain",
    fullTitle: "Hope for Britain: A ten year plan to take back control",
    presented: "presented to Parliament by the Prime Minister",
    ref: "CP 1734",
    published: "2026-12-17",
    url: "https://assets.publishing.service.gov.uk/media/6b23ea91151adcdc01d0ca17/Hope_for_Britain.pdf",
    page: "https://www.gov.uk/government/publications/hope-for-britain",
    match: "6b23ea91151adcdc01d0ca17",
    about:
      "Hope for Britain is the UK government's ten-year plan, a Command Paper presented to Parliament by the Prime Minister. It sets out what the government says it will do on homes, transport, energy, health, young people, crime, nature, defence and the public finances, many with a date and a figure.",
  },
];

export const planPagePath = (p: PlanDocument) => `/promises/plan/${p.slug}`;
export const planBySlug = (slug: string) => PLANS.find((p) => p.slug === slug) ?? null;

export interface PlanCards {
  /** Promises the document made itself: the card quotes it. */
  made: CardView[];
  /** Earlier promises the document took up: the card cites it as evidence. */
  adopted: CardView[];
}

const cites = (url: string | undefined | null, p: PlanDocument) => !!url && url.includes(p.match);

export function planCards(p: PlanDocument, cards: CardView[] = getSeed().cards): PlanCards {
  const made: CardView[] = [];
  const adopted: CardView[] = [];
  for (const c of cards) {
    if (cites(c.current.source_url, p)) made.push(c);
    else if (c.file.events.some((e) => cites(e.evidence_url, p))) adopted.push(c);
  }
  return { made, adopted };
}

/** The plans that have cards, for routes and the sitemap. */
export const plansWithCards = () => PLANS.filter((p) => {
  const r = planCards(p);
  return r.made.length + r.adopted.length > 0;
});

/** Cards by the year they are due, earliest first; cards with no deadline last. */
export function byDeadlineYear(cards: CardView[]): { year: string | null; count: number }[] {
  const counts = new Map<string | null, number>();
  for (const c of cards) {
    const y = c.file.deadline ? c.file.deadline.slice(0, 4) : null;
    counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([year, count]) => ({ year, count }));
}

export const planTitle = (p: PlanDocument) => `${p.name}: the government's ten-year plan, promise by promise`;

export function planDescription(p: PlanDocument, r: PlanCards) {
  return `Every checkable promise in ${p.name} (${p.ref}), quoted word for word with its page: ${r.made.length} new promises and ${r.adopted.length} earlier ones the plan takes up, with deadlines, costs and where each stands.`;
}
