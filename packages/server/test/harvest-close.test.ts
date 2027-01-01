import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { closeCardFinder, markCloseCards } from "../src/harvest/close";
import { draftFromCandidate, draftYaml, knownCards, prBody } from "../src/harvest/drafts";
import type { Candidate, SourceDoc } from "../src/harvest/types";
import { join } from "node:path";

const cards = knownCards(join(import.meta.dirname, "..", "..", ".."));
const base = { sourceId: "s", span: [0, 1] as [number, number], speaker: { name: "HM Government", role: null, party: null, memberId: null, actorId: "hm-government", check: "segment" as const }, suggested: { policy_area: null, who: null, how_much: null, when: null, funded_by: null, deadline: null }, why: "w", confidence: 0.9, model: "m" };

describe("quotes close to a card on the site", () => {
  const find = closeCardFinder(cards);

  it("points every card's own words to that card", () => {
    const wrong = cards.filter((c) => c.texts.length && find(c.texts[0]!) === null).map((c) => c.id);
    expect(cards.length).toBeGreaterThan(400);
    expect(wrong).toEqual([]);
  });

  it("finds the card behind other words, and nothing for an unrelated promise", () => {
    const close = closeCardFinder([
      { id: "uk-nine-reservoirs-2050", headline: "Nine new reservoirs by 2050", texts: ["We will build nine new reservoirs by 2050."] },
      { id: "uk-free-bus-16-17-2028", headline: "Free bus travel for 16 and 17 year olds", texts: ["Every 16 and 17 year old will travel free on buses from 2028."] },
      { id: "uk-paper-share-certificates-end-2027", headline: "End paper share certificates", texts: ["Paper share certificates will end in 2027."] },
    ]);
    expect(close("Construction of nine reservoirs, the first in thirty years, will be complete by 2050.")).toBe("uk-nine-reservoirs-2050");
    expect(close("Prison officers will get body armour in every high security jail.")).toBeNull();
  });

  it("marks the quote and the ones folded into it, in the draft and the pull request, and drops nothing", () => {
    const c: Candidate = { ...base, quote: "We will plant a wood.", also: [{ quote: "Nine new reservoirs will open by 2050.", span: [2, 3], suggested: base.suggested, why: "w", confidence: 0.8 }] };
    markCloseCards([c], [{ id: "uk-nine-reservoirs-2050", headline: "Nine new reservoirs by 2050", texts: [] }, { id: "uk-other", headline: "Something else entirely", texts: [] }]);
    expect([c.close, c.also![0]!.close]).toEqual([undefined, "uk-nine-reservoirs-2050"]);
    const body = prBody({ date: "2026-12-17", sources: [], candidates: [c], dropped: [], errors: [] });
    expect(body).toContain("### Close to a card on the site: 1");
    expect(body).toContain("uk-nine-reservoirs-2050");
    const doc: SourceDoc = { id: "s", kind: "govuk_press_release", url: "https://www.gov.uk/x", title: "T", date: "2026-12-17", venue: "press_release", venueLabel: "Press release", text: "", segments: [], people: [] };
    const draft = draftFromCandidate(c, doc, "2026-12-17");
    const yaml = draftYaml(draft, ["also[0]: may repeat uk-nine-reservoirs-2050"]);
    expect(yaml).toContain("# also[0]: may repeat uk-nine-reservoirs-2050");
    expect(parse(yaml)).toEqual(JSON.parse(JSON.stringify(draft)));
  });
});
