import Link from "next/link";
import type { Dict } from "@/lib/i18n/en";
import { href, type Locale } from "@/lib/i18n/config";
import { blob, NAV, REPO, type Page } from "@/lib/site";
import { Header } from "./header";
import { Logo } from "./logo";

export function Shell({ locale, page, t, children }: { locale: Locale; page: Page; t: Dict; children: React.ReactNode }) {
  const link = "inline-flex min-h-9 items-center text-muted-foreground transition-colors hover:text-foreground";
  return (
    <>
      <Header github={t.common.github} locale={locale} page={page} t={t.nav} />
      <main id="content">{children}</main>
      <footer className="border-t bg-ink">
        <div className="wrap grid gap-10 py-14 md:grid-cols-[1.6fr_1fr_1fr]">
          <div className="max-w-md">
            <Logo />
            <p className="mt-4 text-muted-foreground">{t.footer.tagline}</p>
            <p className="mt-3 font-semibold text-sodium">{t.crypto.title}</p>
          </div>
          <ul className="text-base">
            {[...NAV, "waitlist" as const, "play" as const].map((p) => (
              <li key={p}><Link className={link} href={href(locale, p)}>{t.nav[p as "world"]}</Link></li>
            ))}
          </ul>
          <ul className="text-base">
            <li><a className={link} href={REPO}>{t.footer.source}</a></li>
            <li><a className={link} href={blob("AGENTS.md")}>{t.footer.rules}</a></li>
            <li><a className={link} href={blob("LICENSE")}>{t.footer.license}</a></li>
            <li className="mt-4 text-muted-foreground text-sm">{t.footer.data}</li>
          </ul>
        </div>
      </footer>
    </>
  );
}

export function PageIntro({ title, lead, children }: { title: string; lead: string; children?: React.ReactNode }) {
  return (
    <div className="wrap pt-14 pb-10 sm:pt-20 sm:pb-14">
      <h1 className="display max-w-[18ch] text-[clamp(2.4rem,6.2vw,5rem)]">{title}</h1>
      <p className="mt-6 max-w-[58ch] text-lg text-muted-foreground sm:text-xl">{lead}</p>
      {children}
    </div>
  );
}

export function CryptoRule({ t }: { t: Dict["crypto"] }) {
  return (
    <section className="bg-sodium text-ink">
      <div className="wrap grid gap-6 py-14 sm:py-20 lg:grid-cols-[1.7fr_1fr] lg:items-end lg:gap-16">
        <h2 className="display text-[clamp(2rem,4.6vw,3.75rem)]">{t.title}</h2>
        <p className="max-w-[48ch] font-medium text-lg">{t.body}</p>
      </div>
    </section>
  );
}

export function Pricing({ t }: { t: Dict["pricing"] }) {
  return (
    <section className="wrap py-20 sm:py-28">
      <h2 className="heading max-w-[20ch] text-[clamp(1.9rem,4vw,3.25rem)]">{t.title}</h2>
      <div className="mt-12 grid gap-12 md:grid-cols-2 md:gap-0 md:divide-x">
        {[t.local, t.online].map((plan, n) => (
          <div className={n ? "md:ps-12" : "md:pe-12"} key={plan.t}>
            <h3 className="text-muted-foreground">{plan.t}</h3>
            <p className={`display mt-1 text-5xl sm:text-6xl ${n ? "" : "text-sodium"}`}>{plan.price}</p>
            <ul className="mt-6 divide-y border-y">
              {plan.items.map((item) => <li className="py-3" key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
