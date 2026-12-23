import { GameClient } from "@/components/game/game-client";
import { href } from "@/lib/i18n/config";
import { load, pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("play");

export default async function Play({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  return <GameClient home={href(locale, "home")} locale={locale} t={t.play} />;
}
