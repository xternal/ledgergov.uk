import { describe, expect, it } from "vitest";
import { holdDeadline } from "../src/triage/deadline-hold";

const promised = { type: "promised", date: "2026-10-22" };
const due = { type: "deadline", date: "2026-12-01" };
const url = "https://www.gov.uk/government/news/flu-hospitalisations-almost-double";
const started = { type: "delivering", date: "2026-12-02", evidence_url: url };

describe("holding deadline_missed while evidence waits for an editor", () => {
  it("holds the flu catch-up card as it stood on 20 December 2026, with its evidence in pull request #275", () => {
    expect(holdDeadline([promised, due], [promised, due, started], "2026-12-01", "2026-12-20")).toBe(true);
  });

  it("holds nothing when the branch adds no evidence, or only what is already published", () => {
    expect(holdDeadline([promised, due], [promised, due], "2026-12-01", "2026-12-20")).toBe(false);
    expect(holdDeadline([promised, due, started], [promised, due, started], "2026-12-01", "2026-12-20")).toBe(false);
  });

  it("does not count an earlier step, or an event without a source", () => {
    expect(holdDeadline([due], [due, { type: "legislated", date: "2026-11-13", evidence_url: url }], "2026-12-01", "2026-12-20")).toBe(false);
    expect(holdDeadline([due], [due, { type: "delivering", date: "2026-12-02" }], "2026-12-01", "2026-12-20")).toBe(false);
  });

  it("stops holding 30 days after the deadline", () => {
    expect(holdDeadline([due], [due, started], "2026-12-01", "2026-12-31")).toBe(true);
    expect(holdDeadline([due], [due, started], "2026-12-01", "2027-01-01")).toBe(false);
  });
});
