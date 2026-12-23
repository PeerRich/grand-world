import type { Viewport } from "next";
import { notFound } from "next/navigation";
import { fonts } from "../fonts";
import "../globals.css";
import { Direction } from "@/components/site/direction";
import { dir, HREFLANG, isLocale, LOCALES } from "@/lib/i18n/config";

export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));
export const viewport: Viewport = { themeColor: "#0d1417", colorScheme: "dark", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html className={`dark ${fonts}`} dir={dir(locale)} lang={HREFLANG[locale]}>
      <body><Direction dir={dir(locale)}>{children}</Direction></body>
    </html>
  );
}
