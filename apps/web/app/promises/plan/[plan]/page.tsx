import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PolicyArea } from "@ledger/schema";
import { areaPath, collectionJsonLd, statusCounts } from "@ledger/server/seo";
import { STATUS_LABEL } from "@/lib/copy";
import { longDate } from "@/lib/format";
import { AREA_LABEL } from "@/lib/promises";
import { byDeadlineYear, planBySlug, planCards, planDescription, planPagePath, plansWithCards, planTitle } from "@/lib/plans";
import { SiteHeader } from "@/components/SiteHeader";
import { PromiseList, StatusPill } from "@/components/PromiseList";
import { CREDIT_COLUMNS, MixBar } from "@/components/CreditTable";
import { JsonLd } from "@/components/JsonLd";
import { OPEN_GRAPH, seoContext } from "@/lib/site";

type Props = { params: Promise<{ plan: string }> };

export function generateStaticParams() {
  return plansWithCards().map((p) => ({ plan: p.slug }));
}
export const dynamicParams = false;

function load(slug: string) {
  const plan = planBySlug(slug);
  if (!plan) return null;
  const r = planCards(plan);
  return r.made.length + r.adopted.length ? { plan, ...r } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = load((await params).plan);
  if (!r) return {};
  const title = planTitle(r.plan);
  const description = planDescription(r.plan, r);
  const path = planPagePath(r.plan);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...OPEN_GRAPH, title, description, type: "website", url: path },
    twitter: { card: "summary_large_image", title, description },
  };
}

/**
 * One government plan, promise by promise (/promises/plan/<slug>): the promises it made, grouped by policy area, and the
 * earlier promises it took up as plans. Every card keeps its own page; this page only gathers them.
 */
export default async function PlanPage({ params }: Props) {
  const r = load((await params).plan);
  if (!r) notFound();
  const { plan, made, adopted } = r;
  const all = [...made, ...adopted];
  const path = planPagePath(plan);
  const mix = CREDIT_COLUMNS.map((col) => all.filter((c) => col.statuses.includes(c.file.status)).length);
  const byStatus = statusCounts(all);
  const costed = all.filter((c) => c.current.parameters?.how_much_bn_per_year).length;
  const dated = all.filter((c) => c.file.deadline).length;
  const due = byDeadlineYear(all);
  const areas = [...new Set(made.map((c) => c.file.policy_area))].sort((a, b) => AREA_LABEL[a].localeCompare(AREA_LABEL[b])) as PolicyArea[];
  const structuredData = collectionJsonLd(
    {
      path,
      name: planTitle(plan),
      description: planDescription(plan, r),
      cards: all,
      about: {
        "@type": "Report",
        name: plan.fullTitle,
        identifier: plan.ref,
        datePublished: plan.published,
        url: plan.page,
        encoding: { "@type": "MediaObject", contentUrl: plan.url, encodingFormat: "application/pdf" },
        publisher: { "@type": "GovernmentOrganization", name: "HM Government", url: "https://www.gov.uk" },
      },
      breadcrumb: [
        { name: "Promise ledger", path: "/promises" },
        { name: plan.name, path },
      ],
    },
    seoContext(),
  );
  const figure = "m-0 text-[26px] font-semibold tracking-[var(--tracking-figure)]";
  return (
    <>
      <JsonLd data={structuredData} />
      <SiteHeader current="/promises" />
      <main className="mx-auto grid max-w-[1000px] gap-10 px-4 pb-20 pt-10 sm:px-6">
        <div className="grid gap-2">
          <a href="/promises" className="justify-self-start text-label font-medium">
            All promises
          </a>
          <p className="m-0 text-label font-medium text-muted">Government plan, {plan.ref}</p>
          <h1 className="m-0 text-[clamp(30px,4.4vw,44px)] font-semibold leading-[1.06] tracking-[-0.035em] [text-wrap:balance]">
            {plan.name}, promise by promise
          </h1>
          <p className="m-0 max-w-[62ch] text-lead text-muted">
            {plan.about} We track {all.length} of its commitments: {made.length} new promises the plan makes, each quoted word for word with its page, and{" "}
            {adopted.length} earlier promises it takes up as plans.
          </p>
          <p className="m-0 text-label text-muted">
            Published <time dateTime={plan.published}>{longDate(plan.published)}</time>.{" "}
            <a href={plan.page}>The plan on GOV.UK</a>, or <a href={plan.url}>read the PDF</a>
          </p>
        </div>

        <section aria-labelledby="stand-h" className="grid gap-4">
          <h2 id="stand-h" className="text-title font-semibold">
            Where they stand
          </h2>
          <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5 sm:grid-cols-4">
            <div className="grid gap-0.5">
              <dt className="text-label text-muted">New in the plan</dt>
              <dd className={figure}>{made.length}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-label text-muted">Earlier, taken up</dt>
              <dd className={figure}>{adopted.length}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-label text-muted">With a deadline</dt>
              <dd className={figure}>
                {dated} of {all.length}
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-label text-muted">Costed</dt>
              <dd className={figure}>
                {costed} of {all.length}
              </dd>
            </div>
          </dl>
          <div className="grid gap-2">
            <MixBar counts={mix} total={Math.max(all.length, 1)} />
            <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-2 p-0 text-label text-muted" aria-label="Promises by status">
              {byStatus.map((x) => (
                <li key={x.status} className="inline-flex items-center gap-1.5">
                  <StatusPill status={x.status} />
                  <b className="font-semibold text-ink">{x.count}</b>
                  <span className="sr-only">{x.count === 1 ? "promise" : "promises"} {STATUS_LABEL[x.status]}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-1">
            <h3 className="m-0 text-label font-medium text-muted">When they are due</h3>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-label tabular-nums" aria-label="Promises by the year they are due">
              {due.map((d) => (
                <li key={d.year ?? "none"}>
                  <span className="text-muted">{d.year ?? "No date"}</span> <b className="font-semibold">{d.count}</b>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="made-h" className="grid gap-6">
          <div className="grid gap-1">
            <h2 id="made-h" className="m-0 text-title font-semibold">
              New promises in the plan
            </h2>
            <p className="m-0 max-w-[62ch] text-muted">Commitments the plan makes for the first time, by policy area. Each card quotes the plan and links to the page it is on.</p>
          </div>
          {areas.map((a) => (
            <section key={a} aria-labelledby={`area-${a}`} className="grid gap-2">
              <h3 id={`area-${a}`} className="m-0 text-[18px] font-semibold">
                <a href={areaPath(a)} className="text-ink no-underline hover:underline">
                  {AREA_LABEL[a]}
                </a>{" "}
                <span className="font-normal text-muted">({made.filter((c) => c.file.policy_area === a).length})</span>
              </h3>
              <PromiseList cards={made.filter((c) => c.file.policy_area === a)} today={null} />
            </section>
          ))}
        </section>

        {adopted.length > 0 && (
          <section aria-labelledby="adopted-h" className="grid gap-4">
            <div className="grid gap-1">
              <h2 id="adopted-h" className="m-0 text-title font-semibold">
                Earlier promises the plan takes up
              </h2>
              <p className="m-0 max-w-[62ch] text-muted">
                Promises made before, in a manifesto, a speech or a statement, that the plan now commits to. Each card&apos;s timeline links to the page of the plan
                that names it.
              </p>
            </div>
            <PromiseList cards={adopted} today={null} />
          </section>
        )}

        <section aria-labelledby="how-h" className="grid max-w-[66ch] gap-3 border-t border-line pt-8 text-muted">
          <h2 id="how-h" className="m-0 text-title font-semibold text-ink">
            How this page works
          </h2>
          <p className="m-0">
            We read the plan for commitments someone can check later: an outcome, a date or a figure. Aims with no way to tell whether they were met are left out.
            Each card&apos;s quote was matched word for word against the plan, and its status moves only on evidence: a plan, a bill, money in a Budget, or
            delivery. A plan alone takes a promise to &ldquo;{STATUS_LABEL.in_plan}&rdquo;, not further.
          </p>
          <p className="m-0">
            Every party and government is held to <a href="https://github.com/xternal/ledgergov.uk/blob/main/docs/PROMISE_STANDARD.md">the same published standard</a>;{" "}
            <a href="/method">the method</a> explains how cards are checked. Cards checked automatically say so until an editor verifies them.
          </p>
        </section>
      </main>
    </>
  );
}
