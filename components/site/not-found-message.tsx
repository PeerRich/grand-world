"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { button } from "@/components/ui/button";
import { href, isLocale, type Locale } from "@/lib/i18n/config";

export function NotFoundMessage({ copy }: { copy: Record<Locale, { title: string; body: string; cta: string }> }) {
  const { locale } = useParams<{ locale?: string }>();
  const l = locale && isLocale(locale) ? locale : "en";
  return (
    <main className="wrap flex min-h-svh flex-col items-start justify-center gap-5">
      <h1 className="display text-4xl sm:text-6xl">{copy[l].title}</h1>
      <p className="text-muted-foreground">{copy[l].body}</p>
      <Link className={button()} href={href(l, "home")}>{copy[l].cta}</Link>
    </main>
  );
}
