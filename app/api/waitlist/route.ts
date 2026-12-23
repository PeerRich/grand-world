import { PLATFORMS } from "@/lib/forms";
import { isLocale } from "@/lib/i18n/config";
import { health, intake, isEmail, text } from "@/lib/store";

export const dynamic = "force-dynamic";
export const GET = health;

export const POST = (req: Request) =>
  intake(req, "waitlist", (b) => {
    const email = text(b.email, 255);
    if (!isEmail(email)) return "email";
    const locale = text(b.locale, 5);
    const chosen = Array.isArray(b.platforms) ? b.platforms : [];
    return {
      email,
      record: {
        platforms: PLATFORMS.filter((p) => chosen.includes(p)),
        // Only ever switched on, so a later plain sign-up keeps the Steam request.
        ...(b.steam === true && { steam: true }),
        locale: isLocale(locale) ? locale : "en",
      },
    };
  });
