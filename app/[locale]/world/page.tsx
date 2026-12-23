import Link from "next/link";
import { PageIntro, Shell } from "@/components/site/shell";
import { WorldMap } from "@/components/site/world-map";
import { button } from "@/components/ui/button";
import { TURF_WAR_SHARE } from "@/lib/economy";
import { fill } from "@/lib/i18n/fill";
import { href } from "@/lib/i18n/config";
import { load, pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("world");

export default async function World({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  return (
    <Shell locale={locale} page="world" t={t}>
      <PageIntro lead={t.world.lead} title={t.world.title} />
      <WorldMap locale={locale} sample={t.common.sample} t={t.world} />
      <section className="wrap py-20 sm:py-28">
        <h2 className="heading text-[clamp(1.9rem,4vw,3.25rem)]">{t.world.turf.title}</h2>
        <ol className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
          {t.world.turf.steps.map((s, n) => (
            <li className="border-t pt-5" key={s.t}>
              <h3 className="heading text-xl"><span className="me-2 text-sodium">{n + 1}</span>{s.t}</h3>
              <p className="mt-2 text-muted-foreground">{fill(s.d, { share: TURF_WAR_SHARE })}</p>
            </li>
          ))}
        </ol>
        <Link className={button({ className: "mt-10" })} href={href(locale, "contribute")}>{t.home.earn.cta}</Link>
      </section>
    </Shell>
  );
}
