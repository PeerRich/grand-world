import type { Metadata } from "next";
import { fonts } from "./fonts";
import "./globals.css";
import { en } from "@/lib/i18n/en";
import { button } from "@/components/ui/button";

export const metadata: Metadata = { title: `${en.notFound.title} | Grand World`, robots: { index: false } };

export default function GlobalNotFound() {
  return (
    <html className={`dark ${fonts}`} lang="en">
      <body>
        <main className="wrap flex min-h-svh flex-col items-start justify-center gap-5">
          <h1 className="display text-4xl sm:text-6xl">{en.notFound.title}</h1>
          <p className="text-muted-foreground">{en.notFound.body}</p>
          {/* A full load is intended: this page sits outside the localized layout. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className={button()} href="/">{en.notFound.cta}</a>
        </main>
      </body>
    </html>
  );
}
