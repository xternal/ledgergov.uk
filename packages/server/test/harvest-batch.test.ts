import { describe, expect, it } from "vitest";
import type { ActorFile } from "@ledger/schema";
import { BATCH_WAIT_MS, extractFromSources, type ExtractClient } from "../src/harvest/extract";
import type { SourceDoc } from "../src/harvest/types";

const actors: ActorFile[] = [{ id: "hm-government", name: "HM Government", kind: "government", roles: [] }];
const quote = (n: number) => `The government will open ${n} new test centres in England by March 2030.`;
const doc = (n: number): SourceDoc => ({ id: `govuk-${n}`, kind: "govuk_press_release", url: `https://www.gov.uk/${n}`, title: `T${n}`, date: "2026-12-31", venue: "press_release", venueLabel: "Press release (Home Office)", text: `T${n}\n${quote(n)}`, segments: [], people: [] });
const message = (n: number) => ({
  content: [{ type: "text", text: JSON.stringify({ candidates: [{ quote: quote(n), speaker_name: "HM Government", why: "w", policy_area: null, who: null, how_much: null, when: null, funded_by: null, deadline: null, kind: "commitment", check: "c", confidence: 0.9 }] }) }],
  stop_reason: "end_turn",
});
const refusal = { content: [], stop_reason: "refusal", stop_details: { category: "cyber" } };

type Result = { custom_id: string; result: { type: string; message?: unknown } };
/** A client whose batch ends after `polls` looks with `results`, and whose live calls are counted. */
function stub(results: Result[], opts: { polls?: number; createFails?: boolean; afterCancel?: boolean } = {}) {
  const seen = { live: [] as Record<string, unknown>[], batch: null as null | { requests: { custom_id: string; params: Record<string, unknown> }[] }, cancelled: false, polls: 0 };
  let clock = 0;
  const client = {
    beta: {
      messages: {
        async create(body: Record<string, unknown>) {
          seen.live.push(body);
          return message(Number(/T(\d+)/.exec(JSON.stringify(body.messages))![1]));
        },
        batches: {
          async create(body: typeof seen.batch) {
            if (opts.createFails) throw Object.assign(new Error("bad"), { status: 400 });
            seen.batch = body;
            return { id: "b1", processing_status: "in_progress" };
          },
          async retrieve() {
            seen.polls++;
            const done = seen.cancelled ? opts.afterCancel : seen.polls > (opts.polls ?? 1);
            return { processing_status: done ? "ended" : "in_progress" };
          },
          async cancel() {
            seen.cancelled = true;
          },
          async results() {
            return (async function* () {
              yield* results;
            })();
          },
        },
      },
    },
  } as unknown as ExtractClient;
  const wait = { sleep: async (ms: number) => void (clock += ms), now: () => clock };
  return { client, seen, wait };
}
const run = (s: ReturnType<typeof stub>, n = 2, batch = true) => extractFromSources(Array.from({ length: n }, (_, i) => doc(i + 1)), { client: s.client, actors, known: [], batch, ...s.wait });
const ok = (i: number): Result => ({ custom_id: `ask-${i}`, result: { type: "succeeded", message: message(i + 1) } });

describe("the day's sources as one batch", () => {
  it("asks everything in one batch, reads answers in any order and makes no live call", async () => {
    const s = stub([ok(1), ok(0)], { polls: 3 });
    const r = await run(s);
    expect(r.errors).toEqual([]);
    expect(r.candidates.map((c) => c.sourceId)).toEqual(["govuk-1", "govuk-2"]);
    expect(s.seen.live).toHaveLength(0);
    expect(s.seen.batch!.requests.map((q) => q.custom_id)).toEqual(["ask-0", "ask-1"]);
    // A batch with `fallbacks` is refused whole.
    for (const q of s.seen.batch!.requests) expect(Object.keys(q.params).sort()).toEqual(["max_tokens", "messages", "model", "output_config", "system"]);
  });

  it("asks a refused, failed or missing source again live, with the fallback", async () => {
    const s = stub([{ custom_id: "ask-0", result: { type: "succeeded", message: refusal } }, { custom_id: "ask-1", result: { type: "errored" } }, ok(3)]);
    const r = await run(s, 4);
    expect(r.candidates.map((c) => c.sourceId)).toEqual(["govuk-1", "govuk-2", "govuk-3", "govuk-4"]);
    expect(s.seen.live).toHaveLength(3);
    for (const q of s.seen.live) expect(q.fallbacks).toBe("default");
  });

  it("cancels a batch that is too slow, keeps what it answered and asks the rest live", async () => {
    const s = stub([ok(0), { custom_id: "ask-1", result: { type: "canceled" } }], { polls: Infinity, afterCancel: true });
    const r = await run(s);
    expect(s.seen.cancelled).toBe(true);
    expect(s.wait.now()).toBeGreaterThanOrEqual(BATCH_WAIT_MS);
    expect(r.candidates).toHaveLength(2);
    expect(s.seen.live).toHaveLength(1);
  });

  it("reads the day live when the batch cannot be made, or was not asked for", async () => {
    for (const [s, batch] of [[stub([], { createFails: true }), true], [stub([ok(0), ok(1)]), false]] as const) {
      const r = await run(s, 2, batch);
      expect(r.candidates).toHaveLength(2);
      expect(s.seen.live).toHaveLength(2);
    }
  });
});
