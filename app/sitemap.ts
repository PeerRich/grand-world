import type { MetadataRoute } from "next";
import { href, LOCALES } from "@/lib/i18n/config";
import { alternates } from "@/lib/metadata";
import { PAGES, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap((page) =>
    LOCALES.map((l) => ({
      url: SITE_URL + href(l, page),
      changeFrequency: "weekly" as const,
      priority: page === "home" ? 1 : 0.7,
      alternates: { languages: alternates(page) },
    })),
  );
}
