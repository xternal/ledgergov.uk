import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ActorFile } from "@ledger/schema";
import { DEFAULT_INTAKE_MODEL, extractFromSources, type ExtractClient } from "../src/harvest/extract";
import { hasDate, ruledOut } from "../src/harvest/rules";
import type { SourceDoc } from "../src/harvest/types";

/**
 * Process steps and grants are dropped at extraction (19 October 2026): the
 * model labels them, and fixed rules catch the ones it calls commitments.
 * Tested on the desk's own dropped drafts and on every card published by then.
 */

const fixture = <T>(name: string): T => JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "harvest", name), "utf8")) as T;
const DROPPED = fixture<{ dropped: { draft: string; code: "process" | "grant"; note: string; quote: string }[] }>("desk-dropped-process-grant.json").dropped;
const CARDS = fixture<{ quotes: { card: string; version: number; text: string }[] }>("card-quotes-2026-10-19.json").quotes;
const NOVEMBER = fixture<{
  dropped: { draft: string; quote_key: string; code: "process" | "grant"; note: string; quote: string }[];
  commitments: { draft: string; quote_key: string; code: string; quote: string }[];
}>("desk-dropped-process-grant-2026-11.json");
const CARDS_DECEMBER = fixture<{ quotes: { card: string; version: number; text: string }[]; november_branches: { card: string; version: number; text: string; branch: string }[] }>("card-quotes-2026-12-01.json");

/**
 * The November 2026 backtest: 62 of the desk's decided quotes were dropped as
 * `process` (46) or `grant` (16), and the rules of 19 October caught none.
 * The rules added on 1 December catch these 25. The other 37 are left to the
 * model's label: a fixed rule for them (a Bill measure, a governance
 * requirement, a jobs figure, a sum "announced today", a restatement "as
 * announced at Budget 2026", a dated operational target) would also catch
 * real commitments on cards.
 */
const NOVEMBER_CAUGHT = [
  "2026-11-03-govuk-outcome-government-response-to-the-public-consultation-on-proposals--1 quote",
  "2026-11-03-govuk-outcome-government-response-to-the-public-consultation-on-retirement-1 also0",
  "2026-11-03-govuk-paper-better-use-of-new-and-improved-third-party-data-to-make-it-e-1 quote",
  "2026-11-05-govuk-veteran-support-centre-network-to-more-than-double-across-th-1 quote",
  "2026-11-06-govuk-uk-veteran-support-centre-network-to-more-than-double-1 quote",
  "2026-11-13-govuk-school-tours-workshops-and-10-tickets-to-open-up-the-magic-o-1 quote",
  "2026-11-13-govuk-school-tours-workshops-and-10-tickets-to-open-up-the-magic-o-1 also1",
  "2026-11-16-govuk-paper-health-bill-supporting-joined-up-local-health-and-care-servi-1 quote",
  "2026-11-18-govuk-outcome-construction-products-reform-white-paper-government-response-1 quote",
  "2026-11-18-govuk-outcome-construction-products-reform-white-paper-government-response-1 also1",
  "2026-11-18-govuk-outcome-general-safety-requirement-for-construction-products-governm-1 quote",
  "2026-11-18-wms-hcws484-1 quote",
  "2026-11-19-govuk-environment-secretary-launches-43-million-schemes-to-test-fa-1 quote",
  "2026-11-19-govuk-government-backs-modernisation-of-gene-therapy-definitions-1 quote",
  "2026-11-19-govuk-new-mens-health-ambassador-to-help-improve-mens-health-1 quote",
  "2026-11-19-govuk-paper-individual-savings-account-changes-to-reporting-1 also0",
  "2026-11-19-govuk-sport-and-in-person-gaming-used-to-help-tackle-loneliness-am-1 quote",
  "2026-11-19-govuk-sport-and-in-person-gaming-used-to-help-tackle-loneliness-am-1 also0",
  "2026-11-20-govuk-paper-vat-drugs-and-medicines-health-and-welfare-order-2026-1 quote",
  "2026-11-23-hansard-3be43254-1 quote",
  "2026-11-26-govuk-paper-local-government-finance-policy-statement-2027-to-2028-1 also[1]",
  "2026-11-26-govuk-paper-local-government-finance-policy-statement-2027-to-2028-1 also[3]",
  "2026-11-26-govuk-paper-uk-reach-rationale-for-priorities-2026-to-2027-1 quote",
  "2026-11-26-wms-hcws510-1 quote",
  "2026-11-28-govuk-curriculum-overhaul-to-put-reading-at-its-heart-1 quote",
];

/** Dropped by the desk, but too close to real commitments for a fixed rule: left to the model's label. */
const LEFT_TO_THE_MODEL = [
  "2026-10-12-govuk-troubles-bill-reinforced-with-permanent-legal-protections-an-3", // a veteran on an advisory group
  "2026-10-14-govuk-mhra-2030-strategy-to-modernise-patient-centred-regulation-f-4", // "Establish an MHRA Centre…": a card says "establish a new centre" too
  "2026-10-14-wms-hcws375-1", // a consultation, in words that do not say so
  "2026-10-16-govuk-ofsted-to-pilot-new-independent-complaint-review-service-1", // a pilot: a card is a pilot too
];

describe("the desk's dropped drafts, 12 to 16 October 2026", () => {
  it("are the 23 process steps and 5 grants of the run files", () => {
    expect(DROPPED.filter((d) => d.code === "process")).toHaveLength(23);
    expect(DROPPED.filter((d) => d.code === "grant")).toHaveLength(5);
  });

  it.each(DROPPED.filter((d) => !LEFT_TO_THE_MODEL.includes(d.draft)).map((d) => [d.draft, d.code, d.quote] as const))("drops %s as %s", (_draft, code, quote) => {
    expect(ruledOut(quote)?.code).toBe(code);
  });

  it("catches 24 of the 28, every grant among them, and leaves four to the model", () => {
    const caught = DROPPED.filter((d) => ruledOut(d.quote)?.code === d.code);
    expect(caught).toHaveLength(24);
    expect(caught.filter((d) => d.code === "grant")).toHaveLength(5);
    expect(DROPPED.filter((d) => !ruledOut(d.quote)).map((d) => d.draft)).toEqual(LEFT_TO_THE_MODEL);
  });
});

describe("the desk's dropped quotes, November 2026", () => {
  const key = (d: { draft: string; quote_key: string }) => `${d.draft} ${d.quote_key}`;

  it("are the 46 process steps and 16 grants of the run files", () => {
    expect(NOVEMBER.dropped.filter((d) => d.code === "process")).toHaveLength(46);
    expect(NOVEMBER.dropped.filter((d) => d.code === "grant")).toHaveLength(16);
  });

  it.each(NOVEMBER.dropped.filter((d) => NOVEMBER_CAUGHT.includes(key(d))).map((d) => [key(d), d.code, d.quote] as const))("drops %s as %s", (_key, code, quote) => {
    expect(ruledOut(quote)?.code).toBe(code);
  });

  it("catches 25 of the 62 (18 process steps, 7 grants), never with the wrong code, and leaves 37 to the model", () => {
    const caught = NOVEMBER.dropped.filter((d) => ruledOut(d.quote)?.code === d.code);
    expect(caught.map(key)).toEqual(NOVEMBER_CAUGHT);
    expect(caught.filter((d) => d.code === "process")).toHaveLength(18);
    expect(caught.filter((d) => d.code === "grant")).toHaveLength(7);
    expect(NOVEMBER.dropped.filter((d) => ruledOut(d.quote) && ruledOut(d.quote)!.code !== d.code)).toEqual([]);
    expect(NOVEMBER.dropped.filter((d) => !ruledOut(d.quote))).toHaveLength(37);
  });

  it("keeps every quote of the same days that the desk kept as a commitment (over the cap, a duplicate, or already a card)", () => {
    expect(NOVEMBER.commitments.length).toBeGreaterThan(100);
    const hit = NOVEMBER.commitments.flatMap((d) => {
      const r = ruledOut(d.quote);
      return r ? [`${key(d)} (${d.code}): ${r.label}`] : [];
    });
    expect(hit).toEqual([]);
  });
});

describe("every published card", () => {
  const hits = (quotes: { card: string; version: number; text: string }[]) =>
    quotes.flatMap((c) => {
      const r = ruledOut(c.text);
      return r ? [`${c.card} v${c.version}: ${r.label}`] : [];
    });

  it("keeps every version of every card on main on 19 October 2026", () => {
    expect(CARDS.length).toBeGreaterThan(100);
    expect(hits(CARDS)).toEqual([]);
  });

  it("keeps every version of every card on main on 1 December 2026", () => {
    expect(CARDS_DECEMBER.quotes.length).toBeGreaterThan(300);
    expect(hits(CARDS_DECEMBER.quotes)).toEqual([]);
  });

  it("keeps every card the desk made from the intake of 22 to 28 November", () => {
    expect(CARDS_DECEMBER.november_branches).toHaveLength(31);
    expect(hits(CARDS_DECEMBER.november_branches)).toEqual([]);
  });
});

describe("rules", () => {
  it("know a date when they see one", () => {
    expect(hasDate("by March 2029")).toBe(true);
    expect(hasDate("from April")).toBe(true);
    expect(hasDate("before Parliament later this year")).toBe(true);
    expect(hasDate("by the end of this Parliament")).toBe(true);
    expect(hasDate("within 4 weeks")).toBe(true);
    expect(hasDate("by summer")).toBe(true);
    expect(hasDate("in 2026/27")).toBe(true);
    expect(hasDate("over the next three years")).toBe(false);
    expect(hasDate("The Bill may change")).toBe(false);
  });

  it("drop a strategy or guidance with no date, and keep it with one", () => {
    expect(ruledOut("Departments will publish a new strategy for apprenticeships.")?.code).toBe("process");
    expect(ruledOut("We will publish a new strategy for apprenticeships by March 2027.")).toBeNull();
  });

  it("keep money with an outcome, and drop money shared out among counted recipients", () => {
    expect(ruledOut("We will invest £400 million a year in new bus routes from April 2027.")).toBeNull();
    expect(ruledOut("A further £12 million will go to the 30 councils with the most empty homes.")?.code).toBe("grant");
    expect(ruledOut("The government is investing £4.2 billion between last April and March 2029 to repair defences.")).toBeNull();
    expect(ruledOut("The UK is providing £5m to the agency this year.")?.code).toBe("grant");
  });

  it("drop regulations laid, applications opening and small sums, but not the commitments next to them (1 December 2026)", () => {
    expect(ruledOut("Amendments to these regulations will be laid in due course.")?.code).toBe("process");
    expect(ruledOut("These details will be laid out in secondary legislation and come into force in April 2027.")).toBeNull();
    expect(ruledOut("This work will lay the groundwork for new regulations on water quality.")).toBeNull();
    expect(ruledOut("The fund will open for applications in early 2027.")?.code).toBe("process");
    expect(ruledOut("More than £600,000 will expand the programme into 10 additional areas.")?.code).toBe("grant");
    expect(ruledOut("Firms will face fines of up to £500,000 from April 2027.")).toBeNull();
    expect(ruledOut("We will raise the personal allowance to £15,000.")).toBeNull();
  });

  it("read the quote only, the same for every speaker", () => {
    const q = "At the earliest possible opportunity, I will lay an Order which specifies this new public interest consideration.";
    expect(ruledOut(q)).toEqual(ruledOut(q.replace("I will", "the Leader of the Opposition will")));
  });
});

describe("at extraction", () => {
  const actors: ActorFile[] = [{ id: "hm-government", name: "HM Government", kind: "government", roles: [] }];
  const order = DROPPED.find((d) => d.draft === "2026-10-12-wms-hcws358-1")!.quote;
  const grant = DROPPED.find((d) => d.draft === "2026-10-12-wms-hcws354-3")!.quote;
  const kept = "We will cap bus fares at £2 across England from 1 January 2027 for every passenger.";
  const text = ["Written statement", order, grant, kept].join("\n");
  const doc: SourceDoc = { id: "wms-test", kind: "hansard_wms", url: "https://questions-statements.parliament.uk/written-statements/detail/2026-10-12/HCWS999", title: "Test", date: "2026-10-12", venue: "parliament", venueLabel: "Written ministerial statement", text, segments: [{ start: 0, end: text.length, name: "A Minister", role: "Minister", party: "Labour", memberId: 7 }], people: [] };
  const proposal = (quote: string, kind: string) => ({ quote, speaker_name: "A Minister", why: "Why.", policy_area: null, who: null, how_much: null, when: null, funded_by: null, deadline: null, kind, check: "Something to check.", confidence: 0.8 });
  const client = (candidates: object[]): { client: ExtractClient; requests: { system: { text: string }[]; output_config: { format: { schema: { properties: { candidates: { items: { properties: { kind: { enum: string[] } } } } } } } } }[] } => {
    const requests: never[] = [];
    return {
      requests,
      client: {
        beta: {
          messages: {
            async create(body) {
              requests.push(body as never);
              return { content: [{ type: "text", text: JSON.stringify({ candidates }) }], stop_reason: "end_turn", stop_details: null, model: DEFAULT_INTAKE_MODEL } as never;
            },
          },
        },
      },
    };
  };

  it("drops what the model labels a process step or a grant", async () => {
    const report = await extractFromSources([doc], { client: client([proposal(order, "process"), proposal(grant, "grant"), proposal(kept, "commitment")]).client, actors, known: [] });
    expect(report.candidates.map((c) => c.quote)).toEqual([kept]);
    expect(report.dropped.map((d) => d.reason)).toEqual(["not a future commitment (process)", "not a future commitment (grant)"]);
  });

  it("drops them by rule when the model calls them commitments", async () => {
    const report = await extractFromSources([doc], { client: client([proposal(order, "commitment"), proposal(grant, "commitment"), proposal(kept, "commitment")]).client, actors, known: [] });
    expect(report.candidates.map((c) => c.quote)).toEqual([kept]);
    expect(report.dropped.map((d) => d.reason)).toEqual(["process: lays an order, regulations or a code before Parliament", "grant: money shared out among a counted set of recipients"]);
  });

  it("writes the desk's definitions into the prompt and the output schema", async () => {
    const c = client([]);
    await extractFromSources([doc], { client: c.client, actors, known: [] });
    const body = c.requests[0]!;
    expect(body.output_config.format.schema.properties.candidates.items.properties.kind.enum).toEqual(["commitment", "event", "ongoing", "aspiration", "process", "grant"]);
    const prompt = body.system[0]!.text;
    expect(prompt).toContain('"process" for a step inside government: laying an order or regulations before Parliament, publishing a strategy, plan or guidance with no date, an internal reorganisation');
    expect(prompt).toContain("a fund opening for applications, or a minor amendment to a Bill");
    expect(prompt).toContain("humanitarian aid through an agency");
    expect(prompt).toContain('"grant" for money already handed, or being handed, to named recipients');
    expect(prompt).toContain("with nothing left to check");
    expect(prompt).toContain("The measures of one Bill, scheme, plan or strategy are one commitment");
  });
});
