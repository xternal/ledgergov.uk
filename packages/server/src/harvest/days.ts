/**
 * Which days the daily intake must read (1 January 2027). The job read "yesterday", but GitHub starts its
 * scheduled runs hours late: no run started on 1 or on 14 December 2026 (the ones due then began at 02:39 UTC on
 * the 2nd and 01:51 UTC on the 15th), so 30 November (40 sources) and 13 December were never read, and every run
 * was green. A run now reads every day since the last successful scheduled run.
 *
 * A run on day R reads up to R - 1, so the next one starts at R. It follows that a failed run, or a day with no
 * run at all, is made up by the next run that works.
 */

/** The most days one run reads; older ones are named, for an editor to read by hand. */
export const MAX_INTAKE_DAYS = 7;

const DAY_MS = 86_400_000;
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
const addDays = (date: string, n: number) => new Date(noon(date) + n * DAY_MS).toISOString().slice(0, 10);

/** The date in the UK (Europe/London) at a moment, YYYY-MM-DD. */
export const ukDate = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: "Europe/London" });

export interface IntakeDays {
  /** Days to read, oldest first. */
  read: string[];
  /** Days missed too long ago for this run, oldest first. */
  tooOld: string[];
}

/** `lastRun` is when the last successful scheduled run started; null when there is none (then only yesterday is read). */
export function intakeDays(now: Date, lastRun: Date | null, max = MAX_INTAKE_DAYS): IntakeDays {
  const yesterday = addDays(ukDate(now), -1);
  const first = lastRun ? ukDate(lastRun) : yesterday;
  const days: string[] = [];
  for (let d = first; d <= yesterday; d = addDays(d, 1)) days.push(d);
  return { read: days.slice(-max), tooOld: days.slice(0, -max) };
}
