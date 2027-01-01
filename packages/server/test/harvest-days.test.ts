import { describe, expect, it } from "vitest";
import { intakeDays, ukDate } from "../src/harvest/days";

const at = (s: string) => new Date(s);

describe("days the intake reads", () => {
  it("reads yesterday when the last run was yesterday", () => {
    expect(intakeDays(at("2026-12-31T14:36:10Z"), at("2026-12-30T14:23:27Z"))).toEqual({ read: ["2026-12-30"], tooOld: [] });
  });

  it("makes up the two days lost in December 2026, when a late run slipped past midnight", () => {
    expect(intakeDays(at("2026-12-02T02:39:32Z"), at("2026-11-30T19:18:16Z")).read).toEqual(["2026-11-30", "2026-12-01"]);
    expect(intakeDays(at("2026-12-15T01:51:54Z"), at("2026-12-13T21:42:55Z")).read).toEqual(["2026-12-13", "2026-12-14"]);
  });

  it("reads nothing on a second run the same day (16 December 2026)", () => {
    expect(intakeDays(at("2026-12-16T17:16:39Z"), at("2026-12-16T02:22:31Z")).read).toEqual([]);
  });

  it("reads only yesterday when no run has succeeded yet", () => {
    expect(intakeDays(at("2026-12-16T07:00:00Z"), null).read).toEqual(["2026-12-15"]);
  });

  it("reads at most seven days and names the older ones", () => {
    const days = intakeDays(at("2026-12-20T07:00:00Z"), at("2026-12-10T07:00:00Z"));
    expect(days.read).toHaveLength(7);
    expect(days.read[0]).toBe("2026-12-13");
    expect(days.read.at(-1)).toBe("2026-12-19");
    expect(days.tooOld).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
  });

  it("uses UK dates, in summer and across both clock changes", () => {
    expect(ukDate(at("2027-06-30T23:30:00Z"))).toBe("2027-07-01");
    expect(intakeDays(at("2027-03-29T06:15:00Z"), at("2027-03-27T06:15:00Z")).read).toEqual(["2027-03-27", "2027-03-28"]);
    expect(intakeDays(at("2026-10-26T06:15:00Z"), at("2026-10-24T06:15:00Z")).read).toEqual(["2026-10-24", "2026-10-25"]);
  });
});
