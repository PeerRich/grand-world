import { NotFoundMessage } from "@/components/site/not-found-message";
import { getDict } from "@/lib/i18n";
import { LOCALES, type Locale } from "@/lib/i18n/config";

export default function NotFound() {
  const copy = Object.fromEntries(LOCALES.map((l) => [l, getDict(l).notFound])) as Record<Locale, { title: string; body: string; cta: string }>;
  return <NotFoundMessage copy={copy} />;
}
