import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fetchGovukPapersDay, govukPapersSearchUrl, pdfParts } from "../src/harvest/sources/govuk";
import { fetchPdfText, pdfText } from "../src/harvest/sources/pdf";

// An invented two-column plan with a running header, page numbers, footnote marks and bullets.
const bytes = () => new Uint8Array(readFileSync(join(import.meta.dirname, "fixtures", "harvest", "plan.pdf")));
const DAY = "2026-12-17";
const PAGE = "/government/publications/a-plan-for-testing";
const FILE = "https://assets.publishing.service.gov.uk/media/1/A_Plan_for_Testing.pdf";
const json = (x: unknown) => () => new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } });
const file = (title: string, url = FILE) => ({ attachment_type: "file", content_type: "application/pdf", id: url, title, url });

function stub(pub: Record<string, unknown>, pdf: () => Response = () => new Response(bytes())) {
  const routes: Record<string, () => Response> = {
    [govukPapersSearchUrl(DAY)]: json({ results: [{ title: "A plan for testing", link: PAGE, public_timestamp: `${DAY}T10:00:00Z`, content_store_document_type: "policy_paper", organisations: [{ title: "Cabinet Office" }] }] }),
    [`https://www.gov.uk/api/content${PAGE}`]: json(pub),
    [FILE]: pdf,
  };
  const calls: string[] = [];
  const fetch = (async (u: string) => {
    calls.push(String(u));
    return (routes[String(u)] ?? (() => new Response("", { status: 404 })))();
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

describe("reading a PDF", () => {
  it("joins lines, columns and pages into whole sentences, without headers, page numbers or footnote marks", async () => {
    const text = await pdfText(bytes());
    for (let i = 1; i <= 8; i++) {
      expect(text).toContain(`We will open ${i * 100} invented long-term test centres in every region by the end of March 203${i}. Each centre will be free to use.`);
      expect(text).toContain(`• We will also train ${i} thousand invented testers.`);
    }
    expect(text.match(/as they do in a real plan published by a department\./g)).toHaveLength(8 * 3 * 4);
    expect(text).not.toContain("A plan for testing");
    expect(text).not.toMatch(/^\d+$/m);
  });

  it("fetches only GOV.UK's own attachments", async () => {
    await expect(fetchPdfText(stub({}).fetch, "https://example.com/plan.pdf")).rejects.toThrow("not a GOV.UK attachment");
  });
});

describe("policy papers published only as PDF", () => {
  const pub = (over = {}) => ({ title: "A plan for testing", first_published_at: `${DAY}T10:00:00Z`, details: { attachments: [file("A plan for testing")] }, ...over });

  it("reads the PDF as a source of its own", async () => {
    const { docs, errors } = await fetchGovukPapersDay(DAY, stub(pub()).fetch);
    expect(errors).toEqual([]);
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ id: "govuk-paper-a_plan_for_testing", kind: "govuk_policy_paper", url: FILE, venueLabel: "Policy paper (Cabinet Office)" });
    expect(docs[0]!.text).toContain("We will open 100 invented long-term test centres");
  });

  it("leaves the PDF when the paper has an HTML version, or was first published another day", async () => {
    const html = { attachment_type: "html", id: 1, title: "A plan for testing", url: `${PAGE}/plan` };
    for (const p of [pub({ details: { attachments: [html, file("A plan for testing")] } }), pub({ first_published_at: "2026-10-01T10:00:00Z" })]) {
      const s = stub(p);
      await fetchGovukPapersDay(DAY, s.fetch);
      expect(s.calls).not.toContain(FILE);
    }
  });

  it("names a PDF it could not read, so the run shows it", async () => {
    const { docs, errors } = await fetchGovukPapersDay(DAY, stub(pub(), () => new Response("", { status: 404 })).fetch);
    expect(docs).toEqual([]);
    expect(errors).toEqual([{ sourceId: "govuk-paper-a_plan_for_testing", message: "HTTP 404 from assets.publishing.service.gov.uk/media/1/A_Plan_for_Testing.pdf" }]);
  });

  it("takes one PDF per title, without alternates and annexes", () => {
    const parts = pdfParts({ details: { attachments: [file("The plan (web version)", "https://a/1.pdf"), file("The plan (print version)", "https://a/2.pdf"), file("The plan (Easy Read)", "https://a/3.pdf"), file("Annex A: tables", "https://a/4.pdf")] } });
    expect(parts.map((p) => p.url)).toEqual(["https://a/1.pdf"]);
  });
});
