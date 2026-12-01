/**
 * Statements the weekly desk always drops, caught by fixed rules before a
 * draft is written (19 October 2026). The backtest of AI Journalist over the
 * desk's run files found two main reasons for dropping a draft: `process`
 * (23 drafts) and `grant` (5). The definitions are the desk's own
 * (docs/desk/ROUTINE.md, step 2):
 *
 * - process: a step inside government: lay an order, publish a strategy with
 *   no date, an internal reorganisation, a minor amendment to a Bill;
 * - grant: money already handed to named recipients, with nothing left to check.
 *
 * The extraction prompt asks the model to label these too (extract.ts); these
 * rules are the deterministic net behind it. Each rule is narrow on purpose:
 * packages/server/test/harvest-rules.test.ts checks that it catches the desk's
 * real dropped quotes and keeps every quote on a card published by
 * 19 October 2026. Rules read the quote only, never who said it, so they treat
 * every speaker and party the same (invariant 6).
 *
 * 1 December 2026: the November backtest found 62 quotes the desk dropped as
 * process (46) or grant (16) and none caught by these rules. The rules added
 * then (regulations laid or amended, a fund opening for applications, the
 * yearly finance settlement, "minded to", recipients sharing a sum,
 * humanitarian aid, a sum under £1 million funding one project) catch 25 of
 * them and drop no quote on any card on main that day, nor any November quote
 * the desk kept as a commitment. The other 37 are left to the model's label.
 */

export type RuleCode = "process" | "grant";

export interface Rule {
  code: RuleCode;
  /** Plain words for the PR body's dropped table. */
  label: string;
  test(quote: string): boolean;
}

const MONTH = /\b(?:January|February|March|April|June|July|August|September|October|November|December)\b|\bMay (?:19|20)\d{2}\b/;
const YEAR = /\b(?:19|20)\d{2}\b/;
const RELATIVE =
  /\b(?:by|in|from|until|before|during|this|next) (?:the )?(?:spring|summer|autumn|winter|end of (?:the|this|next) (?:year|month|Parliament|parliament))\b|\b(?:this|next) (?:year|month|week|Parliament|parliament)\b|\bwithin (?:\d+|a|one|two|three|four|five|six|eight|ten|twelve) (?:days?|weeks?|months?|years?)\b|\bChristmas\b/i;

/** True when the quote names a time: a year, a month, a season or end of a period, or "within N weeks". */
export function hasDate(quote: string): boolean {
  return YEAR.test(quote) || MONTH.test(quote) || RELATIVE.test(quote);
}

const MONEY = String.raw`£\s?\d[\d,.]*\s*(?:k|m|bn|million|billion|thousand)?\b`;
const RECIPIENTS = String.raw`(?:local authorities|councils|authorities|integrated care boards|ICBs|trusts|schools|colleges|universities|charities|organisations|projects|police forces|forces|hospitals)`;

export const RULES: Rule[] = [
  // ---- process: a step inside government
  {
    code: "process",
    label: "lays an order, regulations or a code before Parliament",
    test: (q) =>
      /\blay (?:an?|the) (?:(?!(?:foundations?|groundwork|basis|for)\b)[\w()-]+ ){0,6}?(?:order|regulations|statutory instrument|code of practice|code)\b/i.test(q) ||
      /\b(?:bring(?:ing)?|lay(?:ing)?|put(?:ting)?)\b[^.]{0,80}\bbefore Parliament\b/i.test(q) ||
      // Passive: "Amendments to these regulations will be laid in due course" (Nov 2026), never "laid out".
      /\b(?:regulations|amendments?|orders?|instruments?|code)\b[^.]{0,60}\b(?:will|to) be laid\b(?! out)/i.test(q),
  },
  {
    code: "process",
    label: "amends named regulations, an order or legislation",
    test: (q) =>
      /\bamend(?:s|ing)? the (?:[A-Z(][\w()’'-]*,? ){1,8}(?:Regulations|Order|Rules) (?:19|20)\d{2}\b/.test(q) ||
      /\b(?:is|are) amending (?:the )?(?:[A-Z]{2,} )?(?:legislation|regulations)\b/i.test(q) ||
      /^These (?:draft )?regulations\b/i.test(q) ||
      /\bThe measure will have effect (?:from|on)\b/i.test(q),
  },
  {
    code: "process",
    label: "starts or continues a legislative or policy process",
    test: (q) =>
      /\b(?:begin|start|commence) the (?:formal )?(?:legislative|parliamentary) process\b/i.test(q) ||
      /\b(?:continue|begin|start|undertake) (?:\w+ )?policy development\b/i.test(q),
  },
  {
    code: "process",
    label: "a fund opens for applications",
    test: (q) =>
      /\bopens? for applications\b|\bwelcoming applications\b|\bwill open to (?:organisations|applicants|applications|bids)\b/i.test(q) ||
      /\bapplications? (?:for [^.]{0,120}?)?(?:will (?:open|be open)|opens?|is open|are open)\b/i.test(q),
  },
  {
    code: "process",
    label: "sets who sits on a board",
    test: (q) => /\bboards? (?:must|will|shall) (?:have|include) at least one (?:member|trustee|director|representative)\b/i.test(q),
  },
  {
    code: "process",
    label: "the yearly local government finance settlement",
    test: (q) => /\bCore Spending Power\b/.test(q),
  },
  {
    code: "process",
    label: "only minded to act",
    test: (q) => /\b(?:is|are|remains?) minded to\b/i.test(q),
  },
  {
    code: "process",
    label: "notifies a contingent liability",
    test: (q) => /\bcontingent liabilit(?:y|ies)\b/i.test(q),
  },
  {
    code: "process",
    label: "amends a Bill or a section of an Act",
    test: (q) => /\bamend(?:s|ed|ing|ments?)?\b[^.]{0,160}\b(?:in|into) the (?:[A-Z][\w’']*\s){0,5}Bill\b/.test(q) || /\bamends? (?:section|sections|schedule|regulation)s? \d+/i.test(q),
  },
  {
    code: "process",
    label: "moves work between parts of government",
    test: (q) => /\b(?:will be|to be|is being|are being) (?:centralised|centralized|merged|consolidated) (?:under|into|within|in)\b/i.test(q),
  },
  {
    code: "process",
    label: "changes an organisation's boundaries",
    test: (q) => /\bchanges? (?:to|in)\b[^.]{0,60}\bboundar(?:y|ies)\b/i.test(q),
  },
  {
    code: "process",
    label: "appoints an official",
    test: (q) => /\bappoint(?:ment of|ing|s)?\b[^.]{0,60}?\b(?:lead|champion|commissioners?|inspectors?|adviser|advisor|tsar|czar|envoy|chair|ombudsman)s?\b/i.test(q),
  },
  {
    code: "process",
    label: "finishes a review",
    test: (q) => /\b(?:complete|conclude|finish) (?:its|their|the|a|this) review\b/i.test(q),
  },
  {
    code: "process",
    label: "updates leaflets, labels or guidance, with no date",
    test: (q) => /\b(?:leaflets?|labels?|guidance|forms?|templates?)\b[^.]{0,80}\bwill be (?:updated|revised|amended)\b/i.test(q) && !hasDate(q),
  },
  {
    code: "process",
    label: "writes a strategy, guidance or tool, with no date",
    test: (q) =>
      /\b(?:publish|develop|produce|draw up)\b[^.]{0,60}\b(?:strateg(?:y|ies)|guidance|codes? of practice|framework|roadmap|route|toolkit|tool|checker|portal)\b/i.test(q) && !hasDate(q),
  },
  // ---- grant: money already handed to named recipients
  {
    code: "grant",
    label: "money shared out among a counted set of recipients",
    test: (q) =>
      new RegExp(String.raw`${MONEY}[^.]{0,120}?\b(?:to|across|through|between|among|for) (?:all (?:the )?|the \d[\d,]* |\d[\d,]* )(?:\w+ ){0,2}?${RECIPIENTS}\b`, "i").test(q) &&
      !hasDate(q),
  },
  {
    code: "grant",
    label: "money already being paid",
    test: (q) =>
      /\b(?:is|are) (?:now )?(?:funding|providing|giving|awarding|granting|donating|contributing) (?:an? )?(?:additional |extra |further |new )?£/i.test(q) ||
      /\b(?:has|have) (?:awarded|allocated|granted|given|donated|provided) (?:an? )?(?:additional |extra |further |new )?£/i.test(q),
  },
  {
    code: "grant",
    label: "named places receive repairs",
    test: (q) => /\b(?:will|to) (?:benefit from|receive) (?:restoration|repairs?|refurbishment|renovation)\b/i.test(q),
  },
  {
    code: "grant",
    label: "recipients share out a sum",
    test: (q) =>
      /\breceiv(?:e|es|ing) a share of\b[^.]{0,20}£/i.test(q) ||
      new RegExp(String.raw`\b${RECIPIENTS} (?:will )?share (?:more than |over |up to )?£`, "i").test(q) ||
      /\breceiv(?:e|es|ing) (?:their|its|a|the) (?:[\w-]+ ){0,4}?grant payments?\b/i.test(q),
  },
  {
    code: "grant",
    label: "humanitarian aid",
    test: (q) => /£[^.]{0,40}\bhumanitarian (?:assistance|aid|support|funding)\b/i.test(q),
  },
  {
    code: "grant",
    label: "a sum under £1 million funds one project",
    // "An additional £650,000 will help…", "More than £740,000 will fund…" (Nov 2026). Not fines, thresholds or limits: the sum must be what does the funding.
    test: (q) =>
      /(?:^|[.;:]\s)(?:An? (?:additional|further|extra|new) |More than |Over |Up to )?£\d{1,3},\d{3}(?![\d,]| ?(?:k|m|bn|million|billion)\b) will (?:fund|help|expand|support|go to|pay for|be (?:used|spent|invested))\b/i.test(q),
  },
];

/** The first rule a quote falls under, or null when none does. */
export function ruledOut(quote: string): Rule | null {
  const q = quote.replace(/\s+/g, " ");
  return RULES.find((r) => r.test(q)) ?? null;
}
