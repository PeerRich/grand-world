import { CheckIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { CouncilReview } from "@/components/site/council-review";
import { Estimator } from "@/components/site/estimator";
import { GitHubMark } from "@/components/site/logo";
import { CryptoRule, PageIntro, Shell } from "@/components/site/shell";
import { button } from "@/components/ui/button";
import { PASS } from "@/lib/economy";
import { href } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/fill";
import { load, pageMetadata } from "@/lib/metadata";
import { blob, REPO } from "@/lib/site";

export const generateMetadata = pageMetadata("contribute");

const RULEBOOKS = [["root", "AGENTS.md"], ["world", "world/AGENTS.md"], ["textures", "textures/AGENTS.md"], ["council", "council/AGENTS.md"]] as const;

export default async function Contribute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  const c = t.contribute;
  const h2 = "heading text-[clamp(1.9rem,4vw,3.25rem)]";
  return (
    <Shell locale={locale} page="contribute" t={t}>
      <PageIntro lead={c.lead} title={c.title}>
        <div className="mt-8 flex flex-wrap gap-3">
          <a className={button()} href={REPO}><GitHubMark />{t.common.repo}</a>
          <Link className={button({ variant: "outline" })} href={href(locale, "fund")}>{c.fundCta}</Link>
        </div>
      </PageIntro>

      <section className="wrap pb-20 sm:pb-28">
        <ol className="grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {c.steps.map((s, n) => (
            <li className="border-t pt-5" key={s.t}>
              <h2 className="heading text-xl"><span className="me-2 text-sodium">{n + 1}</span>{s.t}</h2>
              <p className="mt-2 text-muted-foreground">{fill(s.d, { pass: PASS })}</p>
            </li>
          ))}
        </ol>
        <div className="mt-20 grid gap-12 md:grid-cols-2 md:gap-16">
          {([[c.accepted, c.acceptedItems, CheckIcon, "text-signal"], [c.rejected, c.rejectedItems, XIcon, "text-brake"]] as const).map(([title, items, Icon, color]) => (
            <div key={title}>
              <h2 className="heading text-3xl">{title}</h2>
              <ul className="mt-5 divide-y border-y">
                {items.map((item) => <li className="flex gap-3 py-3.5" key={item}><Icon aria-hidden="true" className={`mt-1 size-5 shrink-0 ${color}`} />{item}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t bg-surface">
        <div className="wrap py-20 sm:py-28">
          <h2 className={h2}>{c.council.title}</h2>
          <p className="mt-4 mb-10 max-w-[62ch] text-lg text-muted-foreground">{c.council.body}</p>
          <CouncilReview locale={locale} t={c.council} />
        </div>
      </section>

      <section className="wrap py-20 sm:py-28">
        <h2 className={`${h2} mb-10`}>{c.estimate.title}</h2>
        <Estimator locale={locale} t={c.estimate} unit={t.common.credits} />
      </section>

      <CryptoRule t={t.crypto} />

      <section className="wrap py-20 sm:py-28">
        <h2 className={h2}>{c.agents.title}</h2>
        <p className="mt-4 text-lg text-muted-foreground">{c.agents.body}</p>
        <ul className="mt-10 border-t">
          {RULEBOOKS.map(([key, path]) => (
            <li className="border-b" key={key}>
              <a className="grid gap-1 py-5 transition-colors hover:text-sodium md:grid-cols-[18rem_1fr] md:items-baseline md:gap-10" href={blob(path)}>
                <span className="heading text-xl"><bdi>{path}</bdi></span>
                <span className="text-muted-foreground">{c.agents[key]}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}
