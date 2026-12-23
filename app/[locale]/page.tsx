import Link from "next/link";
import { preload } from "react-dom";
import { DownloadMenu } from "@/components/site/download-menu";
import { WaitlistForm } from "@/components/site/forms";
import { GitHubMark } from "@/components/site/logo";
import { Cells, Fog } from "@/components/site/map-layers";
import { CryptoRule, Pricing, Shell } from "@/components/site/shell";
import { button } from "@/components/ui/button";
import { RATES, type Work } from "@/lib/economy";
import { href, HREFLANG, num } from "@/lib/i18n/config";
import { MAP, TERRITORIES } from "@/lib/map";
import { load, pageMetadata } from "@/lib/metadata";
import { blob, REPO, SITE_URL } from "@/lib/site";

export const generateMetadata = pageMetadata("home");

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  const h = t.home;
  preload("/images/hero.webp", { as: "image", media: "(min-width: 640px)", fetchPriority: "high" });
  preload("/images/hero-portrait.webp", { as: "image", media: "(max-width: 639px)", fetchPriority: "high" });

  const game = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: "Grand World",
    url: SITE_URL + href(locale, "home"),
    description: t.meta.home.description,
    image: `${SITE_URL}/images/og.jpg`,
    inLanguage: HREFLANG[locale],
    genre: ["Open world", "Driving", "Simulation"],
    playMode: "SinglePlayer",
    gamePlatform: "Web browser",
    applicationCategory: "Game",
    operatingSystem: "Any browser with WebGL 2",
    license: blob("LICENSE"),
    isAccessibleForFree: true,
    sameAs: [REPO],
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock", url: SITE_URL + href(locale, "play") },
  };

  return (
    <Shell locale={locale} page="home" t={t}>
      <script dangerouslySetInnerHTML={{ __html: JSON.stringify(game).replace(/</g, "\\u003c") }} type="application/ld+json" />

      <section className="relative isolate flex min-h-[calc(100svh-4rem)] flex-col justify-end overflow-hidden">
        <picture>
          <source media="(max-width: 639px)" srcSet="/images/hero-portrait.webp" />
          {/* A plain img keeps art direction and preload in step. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={h.heroAlt} className="-z-20 absolute inset-0 size-full object-cover object-[50%_20%] sm:object-[50%_60%] rtl:-scale-x-100" fetchPriority="high" height={1350} src="/images/hero.webp" width={2400} />
        </picture>
        <div className="-z-10 absolute inset-x-0 bottom-0 h-[70%] bg-linear-to-t from-8% from-background via-50% via-background/55 to-transparent sm:h-[55%]" />
        <div className="wrap pt-56 pb-12 sm:pb-16">
          <h1 className="display max-w-[13ch] text-[clamp(2.75rem,6.3vw,6rem)] [text-shadow:0_2px_24px_#0a101299]">{h.title}</h1>
          <p className="mt-5 max-w-[46ch] text-lg sm:text-xl">{h.lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className={button()} href={href(locale, "play")}>{t.common.play}</Link>
            <DownloadMenu soon={t.common.steamSoon} steamHref={href(locale, "waitlist")} steamLabel={t.form.steam} t={{ download: h.download, downloadNote: h.downloadNote, watch: h.watch }} />
            <Link className={button({ variant: "outline" })} href={href(locale, "world")}>{h.map}</Link>
            <a className={button({ variant: "outline" })} href={REPO}><GitHubMark />{t.common.github}</a>
          </div>
        </div>
      </section>

      <section className="wrap py-20 sm:py-28">
        <h2 className="heading text-[clamp(1.9rem,4vw,3.25rem)]">{h.today.title}</h2>
        <ul className="mt-10 border-t">
          {h.today.items.map((item, n) => (
            <li className="grid gap-x-10 gap-y-1 border-b py-6 sm:grid-cols-[1fr_8rem] md:grid-cols-[1fr_1.3fr_8rem] md:items-baseline" key={item.t}>
              <h3 className="heading text-xl">{item.t}</h3>
              <p className="text-muted-foreground sm:max-md:col-start-1">{item.d}</p>
              <p className={`font-semibold sm:max-md:col-start-2 sm:max-md:row-start-1 sm:text-end ${n < 2 ? "text-signal" : "text-muted-foreground"}`}>{item.s}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="overflow-hidden border-y bg-ink">
        <div className="wrap grid items-center gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_1.9fr]">
          <div>
            <h2 className="heading text-[clamp(1.9rem,3.6vw,2.9rem)]">{h.fog.title}</h2>
            <p className="mt-5 text-lg text-muted-foreground">{h.fog.body}</p>
            <Link className={button({ className: "mt-7" })} href={href(locale, "world")}>{h.fog.cta}</Link>
          </div>
          <div>
            <svg aria-hidden="true" className="w-full max-sm:w-[150%] max-sm:max-w-none max-sm:-ms-[25%]" viewBox={`4 4 ${MAP.cols - 12} ${MAP.rows - 4}`}>
              <Fog id="home-grid" />
              {TERRITORIES.map((x) => <Cells key={x.id} t={x} />)}
            </svg>
            <p className="mt-3 text-muted-foreground text-sm">{t.common.sample}</p>
          </div>
        </div>
      </section>

      <section className="wrap py-20 sm:py-28">
        <h2 className="heading text-[clamp(1.9rem,4vw,3.25rem)]">{h.earn.title}</h2>
        <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-[1.35fr_1.1fr_.85fr] md:items-end">
          {(["new", "improve", "compute"] as Work[]).map((w, n) => (
            <div className="border-t pt-5" key={w}>
              <p className={`display tabular-nums ${["text-7xl text-sodium lg:text-8xl", "text-6xl lg:text-7xl", "text-5xl lg:text-6xl"][n]}`}>{num(locale, RATES[w])}</p>
              <p className="mt-1 text-muted-foreground">{t.common.credits} {w === "compute" ? h.earn.perHour : h.earn.perSector}</p>
              <h3 className="heading mt-5 text-xl">{h.earn[w].t}</h3>
              <p className="mt-2 text-muted-foreground md:min-h-[6.4em]">{h.earn[w].d}</p>
            </div>
          ))}
        </div>
        <Link className={button({ variant: "outline", className: "mt-10" })} href={href(locale, "contribute")}>{h.earn.cta}</Link>
      </section>

      <CryptoRule t={t.crypto} />
      <Pricing t={t.pricing} />

      <section className="relative isolate overflow-hidden border-t">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" className="-z-20 absolute inset-0 size-full object-cover object-[50%_40%] rtl:-scale-x-100" height={1350} loading="lazy" src="/images/crossing.webp" width={2400} />
        <div className="-z-10 absolute inset-0 bg-linear-to-r from-background/95 to-background/25 rtl:bg-linear-to-l" />
        <div className="wrap py-24 sm:py-36">
          <h2 className="display max-w-[17ch] text-[clamp(2.1rem,5vw,4.25rem)]">{h.real.title}</h2>
          <p className="mt-6 max-w-[56ch] text-lg">{h.real.body}</p>
          <Link className={button({ variant: "outline", className: "mt-8" })} href={href(locale, "preview")}>{h.real.cta}</Link>
        </div>
      </section>

      <section className="wrap grid gap-16 py-20 sm:py-28 lg:grid-cols-2 lg:gap-24">
        <div>
          <h2 className="heading text-[clamp(1.75rem,3vw,2.5rem)]">{t.invite.title}</h2>
          <p className="mt-4 text-lg text-muted-foreground">{t.invite.body}</p>
          <a className={button({ variant: "outline", className: "mt-7" })} href={REPO}><GitHubMark />{t.common.repo}</a>
          <div className="mt-14 border-t pt-8">
            <h2 className="heading text-2xl">{t.foundation.title}</h2>
            <p className="mt-3 text-muted-foreground">{t.foundation.lead}</p>
            <Link className="mt-3 inline-flex min-h-11 items-center font-semibold text-sodium underline underline-offset-4 hover:text-sodium-bright" href={href(locale, "foundation")}>{t.foundation.apply}</Link>
          </div>
        </div>
        <div>
          <h2 className="heading text-[clamp(1.75rem,3vw,2.5rem)]">{t.waitlist.title}</h2>
          <p className="mt-4 mb-8 text-lg text-muted-foreground">{t.waitlist.lead}</p>
          <WaitlistForm locale={locale} t={t.form} />
        </div>
      </section>
    </Shell>
  );
}
