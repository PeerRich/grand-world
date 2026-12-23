"use client";

import { ChevronDownIcon } from "lucide-react";
import { button } from "@/components/ui/button";
import { Menu, MenuLinkItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import type { Dict } from "@/lib/i18n/en";
import { RELEASES } from "@/lib/site";

export function DownloadMenu({ t, soon, steamHref, steamLabel }: { t: Pick<Dict["home"], "download" | "downloadNote" | "watch">; soon: string; steamHref: string; steamLabel: string }) {
  return (
    <Menu>
      <MenuTrigger className={button({ variant: "outline" })}>
        {t.download}
        <ChevronDownIcon aria-hidden="true" />
      </MenuTrigger>
      <MenuPopup align="start" className="w-[min(20rem,calc(100vw-2.5rem))]" sideOffset={8}>
        <ul className="px-3 pt-2">
          {["Mac", "Windows", "Linux"].map((os) => (
            <li className="flex items-center justify-between border-b py-2.5" key={os}>
              <span className="font-semibold">{os}</span>
              <span className="text-muted-foreground text-sm">{soon}</span>
            </li>
          ))}
        </ul>
        <p className="px-3 py-3 text-muted-foreground text-sm">{t.downloadNote}</p>
        <MenuLinkItem className="min-h-11 px-3 font-semibold text-sodium sm:min-h-11 sm:text-base" href={steamHref}>{steamLabel}</MenuLinkItem>
        <MenuLinkItem className="min-h-11 px-3 sm:min-h-11 sm:text-base" href={RELEASES}>{t.watch}</MenuLinkItem>
      </MenuPopup>
    </Menu>
  );
}
