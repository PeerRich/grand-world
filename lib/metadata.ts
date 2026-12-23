import type { Metadata } from "next";
import { getDict } from "./i18n";
import { href, HREFLANG, isLocale, LOCALES, OG_LOCALE, type Locale } from "./i18n/config";
import { SITE_URL, type Page } from "./site";

export function alternates(page: Page) {
  return {
    ...Object.fromEntries(LOCALES.map((l) => [HREFLANG[l], SITE_URL + href(l, page)])),
    "x-default": SITE_URL + href("en", page),
  };
}

export function pageMetadata(page: Page) {
  return async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale } = await params;
    const l: Locale = isLocale(locale) ? locale : "en";
    const dict = getDict(l);
    const { title, description } = dict.meta[page];
    const url = SITE_URL + href(l, page);
    const image = { url: `${SITE_URL}/images/og.jpg`, width: 1200, height: 630, alt: dict.home.heroAlt };
    return {
      metadataBase: new URL(SITE_URL),
      title: page === "home" ? title : `${title} | Grand World`,
      description,
      applicationName: "Grand World",
      alternates: { canonical: url, languages: alternates(page) },
      openGraph: { type: "website", siteName: "Grand World", title, description, url, images: [image], locale: OG_LOCALE[l], alternateLocale: LOCALES.filter((x) => x !== l).map((x) => OG_LOCALE[x]) },
      twitter: { card: "summary_large_image", title, description, images: [image] },
    };
  };
}

/** Resolve route params to a locale and its strings. */
export async function load(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "en";
  return { locale: l, t: getDict(l) };
}
