"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronDownIcon, LanguagesIcon, MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { button } from "@/components/ui/button";
import { Menu, MenuLinkItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import type { Dict } from "@/lib/i18n/en";
import { href, HREFLANG, LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/config";
import { NAV, REPO, type Page } from "@/lib/site";
import { cn } from "@/lib/utils";
import { GitHubMark, Logo } from "./logo";

type Props = { locale: Locale; page: Page; t: Dict["nav"]; github: string };

export function Header({ locale, page, t, github }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <a className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:bg-sodium focus:px-4 focus:py-2 focus:text-ink" href="#content">{t.skip}</a>
      <div className="wrap flex h-16 items-center gap-3 lg:gap-6">
        <Link aria-label={`Grand World, ${t.home}`} className="flex h-11 items-center" href={href(locale, "home")} prefetch={false}><Logo /></Link>
        <nav aria-label={t.main} className="ms-2 hidden items-center gap-1 lg:flex">
          {NAV.map((p) => (
            <Link
              aria-current={p === page ? "page" : undefined}
              className={cn("relative flex h-16 items-center px-3 text-[.95rem] text-muted-foreground transition-colors hover:text-foreground", p === page && "text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-sodium")}
              href={href(locale, p)}
              key={p}
            >
              {t[p as "world"]}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1 sm:gap-2">
          <a aria-label={github} className={button({ variant: "ghost", size: "icon", className: "hidden sm:inline-flex [&_svg]:size-5" })} href={REPO}><GitHubMark /></a>
          <Menu>
            <MenuTrigger aria-label={`${t.language}: ${LOCALE_NAMES[locale]}`} className={button({ variant: "ghost", size: "sm", className: "px-3" })}>
              <span className="max-xs:hidden">{LOCALE_NAMES[locale]}</span>
              <LanguagesIcon aria-hidden="true" className="xs:hidden" />
              <ChevronDownIcon aria-hidden="true" className="max-xs:hidden" />
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-40">
              {LOCALES.map((l) => (
                <MenuLinkItem
                  aria-current={l === locale ? "true" : undefined}
                  className="min-h-11 px-3 aria-[current]:text-sodium sm:min-h-10 sm:text-base"
                  href={href(l, page)}
                  hrefLang={HREFLANG[l]}
                  key={l}
                  lang={HREFLANG[l]}
                >
                  {LOCALE_NAMES[l]}
                </MenuLinkItem>
              ))}
            </MenuPopup>
          </Menu>
          <Link className={button({ variant: "outline", size: "sm", className: "hidden md:inline-flex" })} href={href(locale, "waitlist")}>{t.waitlist}</Link>
          <Link className={button({ size: "sm" })} href={href(locale, "play")}>{t.play}</Link>
          <Dialog.Root onOpenChange={setOpen} open={open}>
            <Dialog.Trigger aria-label={t.menu} className={button({ variant: "ghost", size: "icon", className: "lg:hidden [&_svg]:size-6" })}><MenuIcon /></Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-background opacity-100 outline-none transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
                <div className="wrap flex h-16 shrink-0 items-center justify-between">
                  <Dialog.Title className="contents"><Logo /></Dialog.Title>
                  <Dialog.Close aria-label={t.close} className={button({ variant: "ghost", size: "icon", className: "[&_svg]:size-6" })}><XIcon /></Dialog.Close>
                </div>
                <nav aria-label={t.main} className="wrap flex flex-col border-t">
                  {(["home", ...NAV, "waitlist"] as Page[]).map((p) => (
                    <Link aria-current={p === page ? "page" : undefined} className={cn("heading flex min-h-16 items-center border-b text-2xl", p === page && "text-sodium")} href={href(locale, p)} key={p} onClick={() => setOpen(false)} prefetch={p === "home" ? false : null}>
                      {t[p as "world"]}
                    </Link>
                  ))}
                </nav>
                <div className="wrap mt-auto grid gap-3 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
                  <a className={button({ variant: "outline" })} href={REPO}><GitHubMark />{github}</a>
                </div>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
