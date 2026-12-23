import Link from "next/link";
import { DayScrubber } from "@/components/site/day-scrubber";
import { MaterialLab } from "@/components/site/material-lab";
import { PageIntro, Shell } from "@/components/site/shell";
import { TaxiRide } from "@/components/site/taxi-ride";
import { button } from "@/components/ui/button";
import { href } from "@/lib/i18n/config";
import { load, pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("preview");

export default async function Preview({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  const p = t.preview;
  const h2 = "heading text-[clamp(1.9rem,4vw,3.25rem)]";
  const lead = "mt-4 mb-8 max-w-[60ch] text-lg text-muted-foreground";
  return (
    <Shell locale={locale} page="preview" t={t}>
      <PageIntro lead={p.lead} title={p.title} />
      <section className="wrap pb-20 sm:pb-28">
        <DayScrubber t={p.day} />
        <h2 className={`${h2} mt-4`}>{p.day.title}</h2>
        <p className="mt-4 max-w-[60ch] text-lg text-muted-foreground">{p.day.body}</p>
      </section>
      <section className="border-y bg-surface">
        <div className="wrap py-20 sm:py-28">
          <h2 className={h2}>{p.pipe.title}</h2>
          <p className={lead}>{p.pipe.body}</p>
          <MaterialLab t={p.pipe} />
          <p className="mt-5 text-muted-foreground text-sm">{p.pipe.note}</p>
          <ol className="mt-16 grid gap-x-16 gap-y-10 md:grid-cols-2">
            {p.pipe.steps.map((s, n) => (
              <li className="border-t border-input pt-5" key={s.t}>
                <h3 className="heading text-xl"><span className="me-2 text-sodium">{n + 1}</span>{s.t}</h3>
                <p className="mt-2 text-muted-foreground">{s.d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 font-semibold text-lg">{p.pipe.models}</p>
        </div>
      </section>
      <section className="wrap py-20 sm:py-28">
        <h2 className={h2}>{p.taxi.title}</h2>
        <p className={lead}>{p.taxi.body}</p>
        <TaxiRide locale={locale} t={p.taxi} />
      </section>
      <section className="border-t bg-ink">
        <div className="wrap flex flex-wrap items-end justify-between gap-8 py-16 sm:py-20">
          <div>
            <h2 className={h2}>{p.playTitle}</h2>
            <p className="mt-3 text-lg text-muted-foreground">{p.playBody}</p>
          </div>
          <Link className={button()} href={href(locale, "play")}>{t.common.play}</Link>
        </div>
      </section>
    </Shell>
  );
}
