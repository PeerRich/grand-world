import type { Page } from "../site";

export const LOCALES = ["en", "zh", "hi", "es", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", zh: "中文", hi: "हिन्दी", es: "Español", ar: "العربية" };
export const HREFLANG: Record<Locale, string> = { en: "en", zh: "zh-Hans", hi: "hi", es: "es", ar: "ar" };
export const OG_LOCALE: Record<Locale, string> = { en: "en_US", zh: "zh_CN", hi: "hi_IN", es: "es_ES", ar: "ar_AR" };

export const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v);
export const dir = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

/** English lives at the root; every other language is prefixed. */
export function href(locale: Locale, page: Page): string {
  const path = page === "home" ? "" : `/${page}`;
  return (locale === "en" ? path : `/${locale}${path}`) || "/";
}

/** Latin digits everywhere, so scores and coordinates match the code and the game. */
export const num = (locale: Locale, n: number, o?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(`${HREFLANG[locale]}-u-nu-latn`, o).format(n);
