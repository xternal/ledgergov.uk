import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { PolicyArea, type ActorFile } from "@ledger/schema";
import { normaliseForMatch, wordCount } from "../intake/text";
import { foldCandidates } from "./fold";
import { ruledOut } from "./rules";
import type { Candidate, CandidateSpeaker, HarvestReport, SourceDoc, SourceKind, SpeakerSegment } from "./types";

/**
 * Claude reads one source at a time and proposes candidate promises. The model
 * only proposes: every quote is then located in the source by us, and kept
 * only if it is there word for word (we store the source's own characters and
 * their offsets). Who said it comes from Hansard's own speaker data where the
 * source has it, not from the model. Nothing here publishes anything: the
 * result becomes drafts in a pull request that an editor reviews and approves (invariant 8).
 *
 * Since 19 October 2026 (the AI Journalist backtest, docs/DECISIONS.md) the
 * model also labels process steps and grants, fixed rules drop the ones it
 * misses (rules.ts), and one speaker's commitments in one source are folded
 * into one draft (fold.ts).
 */

export const DEFAULT_INTAKE_MODEL = "claude-opus-5-5";
/** Models that accept the server-side refusal fallback (`fallbacks: "default"`) on the Claude API. */
const FALLBACK_MODELS = new Set(["claude-sonnet-5-5", "claude-opus-5-5", "claude-opus-5", "claude-fable-5-1"]);
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/**
 * Below this the model itself doubts an editor would accept it. Set from the first
 * live run (9 Sep 2026: 46 candidates; the 6 under 0.5 were procedural, such as
 * chairing a summit or "will perhaps talk to the Treasury").
 */
export const MIN_CONFIDENCE = 0.5;
/**
 * What kind of statement a candidate is. Only a commitment becomes a draft (12 Oct 2026:
 * intake proposed a taskforce's first meeting and "will remove barriers", which editors
 * turned down; editors' time goes on promises that can be met or not met). "process" and
 * "grant" are the desk's two main reasons for dropping a draft (19 Oct 2026 backtest:
 * 23 and 5), with the desk's own definitions (docs/desk/ROUTINE.md, step 2).
 */
export const CANDIDATE_KINDS = ["commitment", "event", "ongoing", "aspiration", "process", "grant"] as const;
export const MIN_QUOTE_WORDS = 6;
const MAX_CANDIDATES_PER_CALL = 8;
/** Longer sources are read in parts split at paragraph breaks (a long debate day). */
const CHUNK_CHARS = 300_000;
/** A long plan holds many commitments and each call proposes at most eight, so plans are read in smaller parts (about 20 pages). */
const PLAN_CHUNK_CHARS = 60_000;
/** For press releases and uploads: how far before (and after) a quote the speaker's name may appear. */
const NEARBY_BEFORE = 600;
const NEARBY_AFTER = 300;

/** The one SDK method extraction uses, so tests can pass a stand-in client. */
export interface ExtractClient {
  beta: {
    messages: {
      create(
        body: Anthropic.Beta.MessageCreateParamsNonStreaming,
        options?: { timeout?: number; maxRetries?: number },
      ): PromiseLike<Anthropic.Beta.BetaMessage>;
      /** The Message Batches API: half the price, answers within the hour as a rule. Absent in most tests. */
      batches?: BatchClient;
    };
  };
}

export interface BatchClient {
  create(body: { requests: { custom_id: string; params: Anthropic.Beta.MessageCreateParamsNonStreaming }[] }): PromiseLike<{ id: string; processing_status: string }>;
  retrieve(id: string): PromiseLike<{ processing_status: string }>;
  cancel(id: string): PromiseLike<unknown>;
  results(id: string): PromiseLike<AsyncIterable<{ custom_id: string; result: { type: string; message?: Anthropic.Beta.BetaMessage } }>>;
}

/** How long the day's batch may take. What it has not answered by then is asked live, inside the job's 90 minutes. */
export const BATCH_WAIT_MS = 55 * 60_000;
const BATCH_POLL_MS = 30_000;
/** After a cancel, requests already running may still finish. */
const BATCH_CANCEL_MS = 5 * 60_000;

export interface ExtractOptions {
  /** null = no API key: nothing is extracted and the report says so. */
  client: ExtractClient | null;
  model?: string;
  actors: ActorFile[];
  /** Quotes already on cards or in drafts, to skip duplicates. */
  known: string[];
  /**
   * Send the day's sources as one batch, at half the price (1 January 2027). Anything the batch does not answer (refused,
   * failed, expired or too slow) is asked again live, so a day is as complete as before, only later.
   */
  batch?: boolean;
  /** For tests: how to wait, and the clock. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
}

export async function createExtractClient(apiKey: string): Promise<ExtractClient> {
  const { default: AnthropicClient } = await import("@anthropic-ai/sdk");
  return new AnthropicClient({ apiKey });
}

// ---------------------------------------------------------------- prompt

const SYSTEM = `You find political promises in UK public sources for LedgerGov.UK, a neutral record of what politicians and parties promise and whether it happens. Editors check everything you propose; precision matters more than recall.

A promise (LedgerGov.UK standard §1) is a statement by a person or organisation with power or seeking it that commits to a future, checkable change. In: "We will cap bus fares at £2 from January." Out: descriptions of the past or of what is already happening, opinions, values and aspirations with nothing checkable ("we want a fairer country"), predictions about other people's behaviour, questions, and promises the speaker attributes to someone else.

Who can make one here: ministers and the government (including a department speaking in its own press release, policy paper or consultation response), shadow ministers, party leaders and party spokespeople. A backbench MP counts only when committing their party or government. The Speaker and Deputy Speakers never make promises.

Rules for each candidate:
- quote: copy the speaker's words exactly as they appear in the source, character for character: one to three complete sentences that contain the commitment. No ellipses, no paraphrase, no added or changed words, no speaker names or headings. If you cannot copy it exactly, leave it out.
- speaker_name: the person (or "HM Government" for a department's own words in a press release) as named in the source.
- why: one plain sentence saying what future, checkable change is promised.
- policy_area: one of ${PolicyArea.options.join(", ")}; null if none fits.
- who, how_much, when, funded_by: only what the source itself says about who is affected, the money (as words, e.g. "£400 million a year"), timing and how it is paid for. Null when the source does not say. Never estimate.
- deadline: an ISO date only when the source names a specific date or month (use the last day of the month); otherwise null.
- kind: "commitment" only for a future change the speaker commits to. "event" for announcing something that changes nothing for the public by itself: a meeting, a launch, a visit, a summit, a consultation opening, a report being published. "ongoing" for what is already happening or money already committed or being spent. "aspiration" for aims with no measurable outcome ("remove barriers", "improve", "strengthen", "support"). "process" for a step inside government: laying an order or regulations before Parliament, publishing a strategy, plan or guidance with no date, an internal reorganisation, appointing an official, a review or consultation, a fund opening for applications, or a minor amendment to a Bill. "grant" for money already handed, or being handed, to named recipients (these councils, that body, those buildings, humanitarian aid through an agency) with nothing left to check.
- check: how an editor will tell later whether it was met: the number, the named thing that will exist or happen, and the date it is due by, e.g. "14,000 additional prison places open by 2031". Null when nothing could show it met or not met.
- confidence: 0 to 1, how likely an editor applying the standard above accepts this as a promise.

Prefer commitments with a measurable outcome and a date. The measures of one Bill, scheme, plan or strategy are one commitment: propose its single most checkable sentence (a target, a date or a figure), not one candidate per measure. A press release often restates a commitment made earlier ("part of our commitment to…", "the review committed us to…"): propose it when it has a measurable outcome, and say in why that it restates an earlier commitment, so editors quote the original. Label every candidate honestly: only commitments become drafts.

Propose each distinct commitment once, at most ${MAX_CANDIDATES_PER_CALL}, most specific and checkable first. Return an empty list when there are none; that is a common and correct answer.`;

/** Structured outputs accept `anyOf` (not type arrays) for nullable fields. */
const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });
const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["candidates"],
  properties: {
    candidates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["quote", "speaker_name", "why", "policy_area", "who", "how_much", "when", "funded_by", "deadline", "kind", "check", "confidence"],
        properties: {
          quote: { type: "string" },
          speaker_name: { type: "string" },
          why: { type: "string" },
          policy_area: nullable({ type: "string", enum: [...PolicyArea.options] }),
          who: nullable({ type: "string" }),
          how_much: nullable({ type: "string" }),
          when: nullable({ type: "string" }),
          funded_by: nullable({ type: "string" }),
          deadline: nullable({ type: "string" }),
          kind: { type: "string", enum: [...CANDIDATE_KINDS] },
          check: nullable({ type: "string" }),
          confidence: { type: "number" },
        },
      },
    },
  },
} as const;

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const shortText = (max: number) =>
  z
    .string()
    .nullable()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, max) : null));

const ModelCandidate = z.object({
  quote: z.string(),
  speaker_name: z.string().transform((v) => v.trim().slice(0, 120)),
  why: z.string().transform((v) => v.trim().slice(0, 400)),
  policy_area: z
    .string()
    .nullable()
    .transform((v) => (v && (PolicyArea.options as readonly string[]).includes(v) ? (v as PolicyArea) : null)),
  who: shortText(400),
  how_much: shortText(300),
  when: shortText(200),
  funded_by: shortText(400),
  deadline: z
    .string()
    .nullable()
    .transform((v) => (v && isoDate.test(v) ? v : null)),
  kind: z.enum(CANDIDATE_KINDS),
  check: shortText(300),
  confidence: z.number().transform((v) => Math.min(1, Math.max(0, v))),
});
const ModelOutput = z.object({ candidates: z.array(ModelCandidate) });
type ModelCandidate = z.infer<typeof ModelCandidate>;

function userMessage(doc: SourceDoc, part: string, partNo: number, parts: number): string {
  return [
    `Source: ${doc.title}`,
    `Kind: ${doc.venueLabel}`,
    `Date: ${doc.date}`,
    `URL: ${doc.url}`,
    parts > 1 ? `Part ${partNo} of ${parts}.${doc.kind === "govuk_policy_paper" ? " A long plan: commitments with their own target, date or figure are separate candidates." : ""}` : "",
    doc.segments.length ? "Each contribution starts with a line naming the speaker." : "",
    "",
    "<source>",
    part,
    "</source>",
  ]
    .filter((l, i) => l !== "" || i > 5)
    .join("\n");
}

/** Split long text at paragraph breaks into parts of at most CHUNK_CHARS. */
export function chunks(text: string, size = CHUNK_CHARS): string[] {
  if (text.length <= size) return [text];
  const out: string[] = [];
  let at = 0;
  while (at < text.length) {
    let end = Math.min(text.length, at + size);
    if (end < text.length) {
      const brk = text.lastIndexOf("\n\n", end);
      if (brk > at) end = brk;
    }
    out.push(text.slice(at, end));
    at = end;
  }
  return out;
}

// ---------------------------------------------------------------- locating quotes

/**
 * Every place the quote occurs in the text, as spans of the source's own
 * characters. Comparison ignores case, accents, punctuation and spacing, and
 * must start and end on word boundaries; anything else (a changed, added or
 * dropped word) is no match.
 */
export function locate(quote: string, text: string): [number, number][] {
  const q = normaliseForMatch(quote).text;
  if (!q) return [];
  const hay = normaliseForMatch(text);
  const spans: [number, number][] = [];
  for (let at = hay.text.indexOf(q); at !== -1; at = hay.text.indexOf(q, at + 1)) {
    const before = at === 0 || hay.text[at - 1] === " ";
    const after = at + q.length === hay.text.length || hay.text[at + q.length] === " ";
    if (!before || !after) continue;
    const start = hay.map[at]!;
    const last = hay.map[at + q.length - 1]!;
    let end = last + String.fromCodePoint(text.codePointAt(last)!).length;
    // Keep the sentence's closing punctuation (and a closing quote mark) when the model's copy ends a sentence.
    if (/[.!?]["”’')\]]*$/.test(quote.trimEnd())) {
      for (let k = 0; k < 3 && end < text.length && /[.!?”’"')\]]/.test(text[end]!); k++) end++;
    }
    spans.push([start, end]);
  }
  return spans;
}

const segmentAt = (segments: SpeakerSegment[], [start, end]: [number, number]) => segments.find((s) => s.start <= start && end <= s.end) ?? null;

/** The Speaker, Deputy Speakers and chairs keep order; they never make promises. */
const isChair = (s: Pick<SpeakerSegment, "name" | "role">) => /\b(deputy )?speaker\b|^(the )?chair\b|chair(man|woman)? of ways and means/i.test(s.role ?? "") || /^(mr|madam) (deputy )?speaker$/i.test(s.name);

const plain = (s: string) => normaliseForMatch(s).text;

/** The speaker's surname, or the whole name for organisations. */
function surname(name: string): string {
  const words = plain(name).split(" ");
  return words.length > 1 && !/government|department|ministry|office|treasury/.test(plain(name)) ? words.at(-1)! : plain(name);
}

function nameNearby(text: string, span: [number, number], name: string): boolean {
  const s = surname(name);
  if (!s || s.length < 3) return false;
  const window = plain(text.slice(Math.max(0, span[0] - NEARBY_BEFORE), Math.min(text.length, span[1] + NEARBY_AFTER)));
  return new RegExp(`(^| )${s}( |$)`).test(window);
}

/** A known actor for the speaker: the person first, then their party. Same rule for everyone. */
export function actorFor(actors: ActorFile[], name: string, party: string | null): string | null {
  const n = plain(name);
  const person = actors.find((a) => a.kind !== "party" && plain(a.name) === n);
  if (person) return person.id;
  if (/^(hm government|the government|government)$/.test(n)) return actors.find((a) => a.id === "hm-government")?.id ?? null;
  if (party) {
    const p = plain(party);
    const match = actors.find((a) => a.kind === "party" && (plain(a.name) === p || plain(a.name).startsWith(`${p} `) || plain(a.name) === `${p} party`));
    if (match) return match.id;
  }
  return null;
}

// ---------------------------------------------------------------- one source

type Report = Pick<HarvestReport, "candidates" | "dropped" | "errors">;

/** GOV.UK documents a department publishes in its own name. */
const GOVERNMENT_DOCS = new Set<SourceKind>(["govuk_press_release", "govuk_policy_paper", "govuk_consultation_outcome"]);

function speakerFor(doc: SourceDoc, span: [number, number], m: ModelCandidate, actors: ActorFile[]): CandidateSpeaker | { drop: string } {
  if (doc.segments.length) {
    const seg = segmentAt(doc.segments, span);
    if (!seg) return { drop: "quote crosses speakers or sits outside a contribution" };
    if (isChair(seg)) return { drop: "the chair does not make promises" };
    return { name: seg.name, role: seg.role, party: seg.party, memberId: seg.memberId, actorId: actorFor(actors, seg.name, seg.party), check: "segment" };
  }
  const name = m.speaker_name || "unknown";
  // A department's own words in its own GOV.UK press release, policy paper or consultation response: the publisher is the speaker.
  if (GOVERNMENT_DOCS.has(doc.kind) && /^(hm government|the government|government)$/i.test(name.trim())) {
    return { name: "HM Government", role: doc.venueLabel.replace(/^[^()]*\((.*)\)$/, "$1"), party: null, memberId: null, actorId: actorFor(actors, "HM Government", null), check: "segment" };
  }
  const check = nameNearby(doc.text, span, name) ? "nearby" : "unverified";
  return { name, role: null, party: null, memberId: null, actorId: actorFor(actors, name, null), check };
}

/** One part of one source to read. */
interface Ask {
  doc: SourceDoc;
  part: string;
  partNo: number;
  parts: number;
}
type Answer = ModelCandidate[] | { error: string };

/** The same request live and in a batch. The instructions are the same for every source, so they are cached across the day's calls. */
function requestFor(model: string, { doc, part, partNo, parts }: Ask, ttl?: "1h"): Anthropic.Beta.MessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: 32_000,
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral", ...(ttl ? { ttl } : {}) } }],
    messages: [{ role: "user", content: userMessage(doc, part, partNo, parts) }],
    output_config: { effort: "high", format: { type: "json_schema", schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
  };
}

async function askModel(client: ExtractClient, model: string, ask: Ask): Promise<Answer> {
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create(
      {
        ...requestFor(model, ask),
        ...(FALLBACK_MODELS.has(model) ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
      },
      { timeout: 600_000, maxRetries: 2 },
    );
  } catch (e) {
    const status = (e as { status?: number }).status;
    return { error: status ? `Claude API HTTP ${status}` : `Claude API ${(e as Error).name}` };
  }
  return readAnswer(response);
}

function readAnswer(response: Anthropic.Beta.BetaMessage): Answer {
  if (response.stop_reason === "refusal") return { error: `model declined (${response.stop_details?.category ?? "no category"})` };
  if (response.stop_reason === "max_tokens") return { error: "model output cut off (max_tokens)" };
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: "model output was not JSON" };
  }
  const parsed = ModelOutput.safeParse(json);
  if (!parsed.success) return { error: `model output did not match the schema (${parsed.error.issues.map((i) => i.path.join(".")).join(", ")})` };
  return parsed.data.candidates;
}

/**
 * The day's questions as one batch. Returns the answers it got, by index; anything missing is asked live by the caller.
 * Batches do not take `fallbacks`, so a refused source is missing here and the live call, which has it, asks again.
 * Never throws: with no batch there are no answers, and the day is read live as before.
 */
async function askBatch(batches: BatchClient, model: string, asks: Ask[], opts: Pick<ExtractOptions, "sleep" | "now" | "log">): Promise<Map<number, Answer>> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = opts.now ?? Date.now;
  const log = opts.log ?? (() => undefined);
  const out = new Map<number, Answer>();
  const why = (e: unknown) => ((e as { status?: number }).status ? `HTTP ${(e as { status?: number }).status}` : (e as Error).name);
  let id = "";
  try {
    const created = await batches.create({ requests: asks.map((a, i) => ({ custom_id: `ask-${i}`, params: requestFor(model, a, "1h") })) });
    id = created.id;
    log(`Batch ${id}: ${asks.length} request(s)`);
    /** Wait for the end; a failed look is tried again until the time is up. */
    const ended = async (limit: number): Promise<boolean> => {
      for (const until = now() + limit; ; ) {
        try {
          if ((await batches.retrieve(id)).processing_status === "ended") return true;
        } catch (e) {
          log(`Batch ${id}: could not look (${why(e)})`);
        }
        if (now() >= until) return false;
        await sleep(BATCH_POLL_MS);
      }
    };
    if (!(await ended(BATCH_WAIT_MS))) {
      log(`Batch ${id}: not done after ${BATCH_WAIT_MS / 60_000} minutes; cancelled, the rest is asked live`);
      await batches.cancel(id);
      if (!(await ended(BATCH_CANCEL_MS))) return out;
    }
    for await (const r of await batches.results(id)) {
      const i = Number(/^ask-(\d+)$/.exec(r.custom_id)?.[1] ?? NaN);
      if (!asks[i] || r.result.type !== "succeeded" || !r.result.message) continue;
      const answer = readAnswer(r.result.message);
      if (!("error" in answer)) out.set(i, answer);
    }
  } catch (e) {
    log(`Batch ${id || "not made"}: ${why(e)}`);
  }
  log(`Batch ${id || "not made"}: ${out.size} of ${asks.length} answered; ${asks.length - out.size} asked live`);
  return out;
}

/** Decide, for one proposed candidate, whether it survives; never trusts the model's copy of the words. */
export function vet(
  doc: SourceDoc,
  m: ModelCandidate,
  ctx: { actors: ActorFile[]; known: string[]; model: string },
): { candidate: Candidate } | { reason: string } {
  if (m.confidence < MIN_CONFIDENCE) return { reason: "low confidence" };
  if (m.kind !== "commitment") return { reason: `not a future commitment (${m.kind})` };
  if (!m.check) return { reason: "nothing an editor could check later" };
  const spans = locate(m.quote, doc.text);
  if (!spans.length) return { reason: "quote not found verbatim in the source" };
  // Prefer an occurrence inside a contribution by the named speaker, then the first one.
  const own = doc.segments.length ? spans.find((sp) => segmentAt(doc.segments, sp) && plain(segmentAt(doc.segments, sp)!.name) === plain(m.speaker_name)) : undefined;
  const span = own ?? spans[0]!;
  const quote = doc.text.slice(span[0], span[1]);
  if (wordCount(quote) < MIN_QUOTE_WORDS) return { reason: "quote too short" };
  // The desk's process steps and grants, caught by fixed rules when the model calls them commitments.
  const rule = ruledOut(quote);
  if (rule) return { reason: `${rule.code}: ${rule.label}` };
  const q = plain(quote);
  if (ctx.known.some((k) => k.length >= 30 && (k.includes(q) || q.includes(k)))) return { reason: "already on a card or in a draft" };
  const speaker = speakerFor(doc, span, m, ctx.actors);
  if ("drop" in speaker) return { reason: speaker.drop };
  return {
    candidate: {
      sourceId: doc.id,
      quote,
      span,
      speaker,
      suggested: { policy_area: m.policy_area, who: m.who, how_much: m.how_much, when: m.when, funded_by: m.funded_by, deadline: m.deadline },
      why: m.why,
      confidence: Math.round(m.confidence * 100) / 100,
      model: ctx.model,
    },
  };
}

// ---------------------------------------------------------------- all sources

/**
 * Claude proposes candidate promises per source; only verbatim quotes with
 * exact spans survive, and one speaker's commitments in one source are folded
 * into one candidate (one draft) before anything is written.
 */
export async function extractFromSources(docs: SourceDoc[], opts: ExtractOptions): Promise<Report> {
  const report: Report = { candidates: [], dropped: [], errors: [] };
  if (!opts.client) {
    for (const d of docs) report.errors.push({ sourceId: d.id, message: "extraction skipped: ANTHROPIC_API_KEY not set" });
    return report;
  }
  const model = opts.model || DEFAULT_INTAKE_MODEL;
  // Duplicates are judged on normalised text: against cards, earlier drafts, and this run.
  const known = opts.known.map(plain).filter(Boolean);
  const asks = docs.flatMap((doc): Ask[] => {
    const parts = chunks(doc.text, doc.kind === "govuk_policy_paper" ? PLAN_CHUNK_CHARS : CHUNK_CHARS);
    return parts.map((part, i) => ({ doc, part, partNo: i + 1, parts: parts.length }));
  });
  const batches = opts.batch ? opts.client.beta.messages.batches : undefined;
  const batched = batches && asks.length ? await askBatch(batches, model, asks, opts) : new Map<number, Answer>();
  // Answers are judged in the order of the sources, whichever way they came, so the result does not depend on the batch.
  for (const [i, ask] of asks.entries()) {
    const { doc } = ask;
    const out = batched.get(i) ?? (await askModel(opts.client, model, ask));
    if ("error" in out) {
      report.errors.push({ sourceId: doc.id, message: out.error });
      continue;
    }
    for (const m of out) {
      const r = vet(doc, m, { actors: opts.actors, known, model });
      if ("reason" in r) report.dropped.push({ sourceId: doc.id, reason: r.reason, quote: m.quote.slice(0, 300) });
      else {
        report.candidates.push(r.candidate);
        known.push(plain(r.candidate.quote));
      }
    }
  }
  report.candidates = foldCandidates(report.candidates);
  return report;
}
