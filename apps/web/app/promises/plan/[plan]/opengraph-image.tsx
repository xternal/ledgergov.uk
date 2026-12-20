import { OG } from "@/lib/og";
import { figuresImage } from "@/lib/method-og";
import { planBySlug, planCards, plansWithCards } from "@/lib/plans";

export const alt = "LedgerGov.UK: a UK government plan read promise by promise, with how many promises it makes and when they are due";
export const size = OG.size;
export const contentType = "image/png";

export function generateStaticParams() {
  return plansWithCards().map((p) => ({ plan: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ plan: string }> }) {
  const plan = planBySlug((await params).plan)!;
  const { made, adopted } = planCards(plan);
  const dated = [...made, ...adopted].filter((c) => c.file.deadline).length;
  return figuresImage({
    kicker: `Government plan, ${plan.ref}`,
    title: `${plan.name}, promise by promise`,
    figures: [
      { value: String(made.length), label: "new promises" },
      { value: String(adopted.length), label: "earlier ones taken up" },
      { value: String(dated), label: "with a deadline" },
    ],
    foot: "Every promise word for word, with the page it is on",
  });
}
