/**
 * Intake branches nobody finished (19 October 2026). The backtest found
 * intake/2026-10-10 and intake/2026-10-11 still holding drafts, with their
 * pull requests closed by hand and no desk run file, and intake/2026-10-18
 * landing four hours after that Monday's desk run. The weekly desk now sweeps
 * every intake branch that still holds drafts (docs/desk/ROUTINE.md, step 1),
 * and `pnpm harvest -- stale`, run daily by .github/workflows/harvest.yml and
 * by the desk, names any that is older than seven days.
 *
 * An intake branch is open while its tree still has drafts in
 * content/drafts/<date>/ and main has no desk run file for its day
 * (docs/desk/runs/<date>.yaml). The desk deletes the drafts when it has
 * decided each one, and records the day in a run file; a day triaged on
 * another branch (15 and 16 October 2026 went in with #119) keeps its drafts
 * on its own branch but has its run file on main. Branches are not deleted
 * after merge (the daily job never reads a day again while its branch exists).
 *
 * Waiting for approval (1 December 2026). The November backtest found the
 * check printing nothing all month while intake/2026-11-22 to -28 sat
 * triaged (cards and run file on the branch, drafts deleted) but unmerged,
 * with nothing merged to main since 23 November: a branch with no drafts left
 * never counted. A branch now has one of two states once its intake date is
 * more than seven days old and main has no run file for its day:
 *
 * - "not triaged": it still holds drafts and has no run file of its own; the
 *   weekly desk must decide each draft;
 * - "waiting for approval": it has its run file on the branch (the desk has
 *   triaged it) but is not merged into main; an editor must approve its pull
 *   request.
 *
 * Main having the day's run file means the day is decided, and the branch
 * stays quiet whatever else is on it: intake/2026-10-10, -10-11, -11-06 and
 * -11-21 are left unmerged on purpose, their run files on main.
 */

export const STALE_INTAKE_DAYS = 7;

export interface IntakeBranch {
  /** "intake/2026-10-10" (a remote-tracking "origin/intake/…" is read the same). */
  name: string;
  /** Draft files (content/drafts/<date>/*.yaml) in the branch's tree. */
  drafts: number;
  /** True when main has the desk's run file for the day, docs/desk/runs/<date>.yaml. */
  logged: boolean;
  /** True when the branch's own tree has the desk's run file for the day: the desk has triaged it. */
  triaged?: boolean;
  /** True when the branch is merged into main. */
  merged?: boolean;
}

/** "not triaged": drafts still to decide. "waiting for approval": triaged on the branch, not merged into main. */
export type StaleState = "not triaged" | "waiting for approval";

export interface StaleBranch {
  name: string;
  date: string;
  ageDays: number;
  drafts: number;
  state: StaleState;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The intake date in a branch name, or null for anything that is not intake/<YYYY-MM-DD>. */
export function intakeDate(name: string): string | null {
  const m = /(?:^|\/)intake\/(\d{4}-\d{2}-\d{2})$/.exec(name);
  if (!m) return null;
  const d = new Date(`${m[1]}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1] ? null : m[1]!;
}

/** The state of a branch whose day main has not decided, or null when there is nothing to do on it. */
export function intakeState(b: IntakeBranch): StaleState | null {
  if (b.logged || b.merged) return null;
  if (b.triaged) return "waiting for approval";
  return b.drafts > 0 ? "not triaged" : null;
}

/**
 * Branches whose day has no run file on main and whose intake date is more
 * than `days` days before `today`, oldest first: those that still hold drafts
 * ("not triaged") and those triaged on the branch but not merged ("waiting for
 * approval").
 */
export function staleIntakeBranches(branches: IntakeBranch[], today: string, days = STALE_INTAKE_DAYS): StaleBranch[] {
  const now = Date.parse(`${today}T12:00:00Z`);
  if (Number.isNaN(now)) throw new Error(`staleIntakeBranches: today must be YYYY-MM-DD, got "${today}"`);
  const out: StaleBranch[] = [];
  for (const b of branches) {
    const date = intakeDate(b.name);
    const state = date ? intakeState(b) : null;
    if (!date || !state) continue;
    const ageDays = Math.round((now - Date.parse(`${date}T12:00:00Z`)) / DAY_MS);
    if (ageDays > days) out.push({ name: b.name.replace(/^(?:refs\/remotes\/)?origin\//, ""), date, ageDays, drafts: b.drafts, state });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One log line per stale branch, for the daily job and the desk's report. */
export function staleLine(s: StaleBranch): string {
  const age = `${s.name} is ${plural(s.ageDays, "day")} old`;
  return s.state === "waiting for approval"
    ? `${age}, waiting for approval: triaged on its branch but not merged into main; an editor must approve its pull request (docs/desk/ROUTINE.md, step 5).`
    : `${age}, not triaged: it still holds ${plural(s.drafts, "draft")}; the weekly desk must decide each one (docs/desk/ROUTINE.md, step 1).`;
}
