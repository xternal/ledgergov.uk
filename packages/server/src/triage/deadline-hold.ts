/**
 * When the nightly job must wait before it writes `deadline_missed` (1 January 2027).
 *
 * Evidence for Awaab's Law phase 2 and the pharmacy flu catch-up waited in pull request #275 from 6 December 2026.
 * It was merged on 20 December, hours after the nightly job had written "the deadline passed with no evidence of
 * delivery recorded" on both cards, and history is append-only, so the line stays. The job now looks at the open
 * pull requests first: a card with evidence of delivery waiting for an editor is held.
 *
 * The hold ends HOLD_DAYS after the deadline, so a pull request nobody reviews cannot hide a silence for good.
 */

export const HOLD_DAYS = 30;

/** Steps that settle a deadline. An earlier step (a plan, a law) is not evidence of delivery, so it holds nothing. */
const SETTLES = new Set(["delivering", "delivered", "failed"]);

export interface HoldEvent {
  type: string;
  date?: string;
  evidence_url?: string | null;
}

const key = (e: HoldEvent) => `${e.type}|${e.date ?? ""}|${e.evidence_url ?? ""}`;

/** True while `proposed` (the card on an open pull request's branch) adds sourced evidence that `published` lacks. */
export function holdDeadline(published: HoldEvent[], proposed: HoldEvent[], deadline: string, today: string): boolean {
  const last = new Date(Date.parse(`${deadline}T12:00:00Z`) + HOLD_DAYS * 86_400_000).toISOString().slice(0, 10);
  if (today > last) return false;
  const have = new Set(published.map(key));
  return proposed.some((e) => SETTLES.has(e.type) && !!e.evidence_url && !have.has(key(e)));
}
