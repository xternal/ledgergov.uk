import { describe, expect, it } from "vitest";
import { intakeDate, intakeState, staleIntakeBranches, staleLine, STALE_INTAKE_DAYS } from "../src/harvest/stale";

/**
 * Intake branches nobody finished (19 October 2026). The branches as they
 * stood that day: the drafts left in each branch's tree, and whether main
 * had the desk's run file for the day.
 */
const ON_19_OCTOBER = [
  // Pull requests #75 and #86 closed by hand on 12 October; no run file; drafts still on the branch.
  { name: "origin/intake/2026-10-10", drafts: 1, logged: false },
  { name: "origin/intake/2026-10-11", drafts: 1, logged: false },
  // Triaged on the branch: drafts deleted.
  { name: "origin/intake/2026-10-13", drafts: 0, logged: true },
  // Triaged on another branch (#119): drafts left here, run files on main.
  { name: "origin/intake/2026-10-15", drafts: 25, logged: true },
  { name: "origin/intake/2026-10-16", drafts: 4, logged: true },
  // Landed four hours after Monday's desk run, before its triage (#125).
  { name: "origin/intake/2026-10-18", drafts: 2, logged: false },
];

describe("stale intake branches", () => {
  it("names the two orphans of 10 and 11 October on 19 October, oldest first", () => {
    const old = staleIntakeBranches(ON_19_OCTOBER, "2026-10-19");
    expect(old).toEqual([
      { name: "intake/2026-10-10", date: "2026-10-10", ageDays: 9, drafts: 1, state: "not triaged" },
      { name: "intake/2026-10-11", date: "2026-10-11", ageDays: 8, drafts: 1, state: "not triaged" },
    ]);
    expect(staleLine(old[0]!)).toBe("intake/2026-10-10 is 9 days old, not triaged: it still holds 1 draft; the weekly desk must decide each one (docs/desk/ROUTINE.md, step 1).");
  });

  it("waits more than seven days, and names a day left open after that", () => {
    expect(STALE_INTAKE_DAYS).toBe(7);
    expect(staleIntakeBranches(ON_19_OCTOBER, "2026-10-17")).toEqual([]); // seven days: not yet
    expect(staleIntakeBranches(ON_19_OCTOBER, "2026-10-18").map((s) => s.name)).toEqual(["intake/2026-10-10"]);
    expect(staleIntakeBranches(ON_19_OCTOBER, "2026-10-26").map((s) => s.name)).toEqual(["intake/2026-10-10", "intake/2026-10-11", "intake/2026-10-18"]);
    expect(staleIntakeBranches(ON_19_OCTOBER, "2026-10-19", 30)).toEqual([]);
  });

  it("never names a day with no drafts left, or with its run file on main", () => {
    const names = staleIntakeBranches(ON_19_OCTOBER, "2027-01-01").map((s) => s.name);
    expect(names).not.toContain("intake/2026-10-13");
    expect(names).not.toContain("intake/2026-10-15");
    expect(names).not.toContain("intake/2026-10-16");
  });

  it("reads only intake/<date> branch names", () => {
    expect(intakeDate("origin/intake/2026-10-10")).toBe("2026-10-10");
    expect(intakeDate("intake/2026-10-10")).toBe("2026-10-10");
    expect(intakeDate("desk/2026-10-19")).toBeNull();
    expect(intakeDate("intake/2026-02-30")).toBeNull();
    expect(intakeDate("intake/2026-10-10-redo")).toBeNull();
    expect(() => staleIntakeBranches([], "19/10/2026")).toThrow(/YYYY-MM-DD/);
  });

});

/**
 * Waiting for approval (1 December 2026). The intake branches as they stood
 * on the morning of 1 December, with main at c10c66d (nothing merged since
 * 23 November): drafts left in each branch's tree, whether main has the run
 * file for the day, whether the branch has its own run file, and whether it
 * is merged into main. The check printed "none" all November.
 */
const ON_1_DECEMBER = [
  // Kept unmerged on purpose: the day is decided, its run file on main.
  { name: "origin/intake/2026-10-10", drafts: 1, logged: true, triaged: false, merged: false },
  { name: "origin/intake/2026-10-11", drafts: 1, logged: true, triaged: false, merged: false },
  { name: "origin/intake/2026-11-06", drafts: 3, logged: true, triaged: false, merged: false },
  { name: "origin/intake/2026-11-21", drafts: 1, logged: true, triaged: false, merged: false },
  // Triaged and merged.
  { name: "origin/intake/2026-10-13", drafts: 0, logged: true, triaged: true, merged: true },
  { name: "origin/intake/2026-10-15", drafts: 25, logged: true, triaged: false, merged: true },
  { name: "origin/intake/2026-11-20", drafts: 0, logged: true, triaged: true, merged: true },
  // Triaged by the desk on 29 November (cards and run file on the branch), not merged: #258 and on.
  { name: "origin/intake/2026-11-22", drafts: 0, logged: false, triaged: true, merged: false },
  { name: "origin/intake/2026-11-23", drafts: 0, logged: false, triaged: true, merged: false },
  { name: "origin/intake/2026-11-24", drafts: 0, logged: false, triaged: true, merged: false },
  { name: "origin/intake/2026-11-25", drafts: 0, logged: false, triaged: true, merged: false },
  { name: "origin/intake/2026-11-26", drafts: 0, logged: false, triaged: true, merged: false },
  { name: "origin/intake/2026-11-27", drafts: 0, logged: false, triaged: true, merged: false },
  { name: "origin/intake/2026-11-28", drafts: 0, logged: false, triaged: true, merged: false },
  // Landed on 30 November, not triaged yet.
  { name: "origin/intake/2026-11-29", drafts: 1, logged: false, triaged: false, merged: false },
];

describe("intake branches waiting for approval", () => {
  it("names the triaged, unmerged days of 22 and 23 November on 1 December, and nothing else", () => {
    const old = staleIntakeBranches(ON_1_DECEMBER, "2026-12-01");
    expect(old).toEqual([
      { name: "intake/2026-11-22", date: "2026-11-22", ageDays: 9, drafts: 0, state: "waiting for approval" },
      { name: "intake/2026-11-23", date: "2026-11-23", ageDays: 8, drafts: 0, state: "waiting for approval" },
    ]);
    expect(staleLine(old[0]!)).toBe(
      "intake/2026-11-22 is 9 days old, waiting for approval: triaged on its branch but not merged into main; an editor must approve its pull request (docs/desk/ROUTINE.md, step 5).",
    );
  });

  it("would have named intake/2026-11-22 from 30 November, and every day to 28 November a week after it", () => {
    expect(staleIntakeBranches(ON_1_DECEMBER, "2026-11-29")).toEqual([]);
    expect(staleIntakeBranches(ON_1_DECEMBER, "2026-11-30").map((s) => s.name)).toEqual(["intake/2026-11-22"]);
    expect(staleIntakeBranches(ON_1_DECEMBER, "2026-12-06").map((s) => `${s.name} ${s.state}`)).toEqual([
      "intake/2026-11-22 waiting for approval",
      "intake/2026-11-23 waiting for approval",
      "intake/2026-11-24 waiting for approval",
      "intake/2026-11-25 waiting for approval",
      "intake/2026-11-26 waiting for approval",
      "intake/2026-11-27 waiting for approval",
      "intake/2026-11-28 waiting for approval",
    ]);
  });

  it("names an untriaged day as not triaged, apart from one waiting for approval", () => {
    const old = staleIntakeBranches(ON_1_DECEMBER, "2026-12-07");
    expect(old.at(-1)).toEqual({ name: "intake/2026-11-29", date: "2026-11-29", ageDays: 8, drafts: 1, state: "not triaged" });
    expect(staleLine(old.at(-1)!)).toBe("intake/2026-11-29 is 8 days old, not triaged: it still holds 1 draft; the weekly desk must decide each one (docs/desk/ROUTINE.md, step 1).");
  });

  it("keeps a decided day quiet: run file on main, whatever is left on the branch, or merged", () => {
    const names = staleIntakeBranches(ON_1_DECEMBER, "2027-06-01").map((s) => s.name);
    for (const kept of ["intake/2026-10-10", "intake/2026-10-11", "intake/2026-11-06", "intake/2026-11-21", "intake/2026-10-13", "intake/2026-10-15", "intake/2026-11-20"]) {
      expect(names).not.toContain(kept);
    }
    expect(intakeState({ name: "intake/2026-11-21", drafts: 1, logged: true, triaged: true, merged: false })).toBeNull();
    expect(intakeState({ name: "intake/2026-11-22", drafts: 0, logged: false, triaged: true, merged: true })).toBeNull();
    expect(intakeState({ name: "intake/2026-11-22", drafts: 0, logged: false, triaged: false, merged: false })).toBeNull();
  });
});
