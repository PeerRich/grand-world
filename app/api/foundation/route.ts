import { MESSAGE_MAX, MESSAGE_MIN, ROLES } from "@/lib/forms";
import { isLocale } from "@/lib/i18n/config";
import { health, intake, isEmail, text } from "@/lib/store";

export const dynamic = "force-dynamic";
export const GET = health;

export const POST = (req: Request) =>
  intake(req, "foundation", (b) => {
    const name = text(b.name, 120);
    if (!name) return "name";
    const email = text(b.email, 255);
    if (!isEmail(email)) return "email";
    const role = ROLES.find((r) => r === b.role);
    if (!role) return "role";
    const message = text(b.message, MESSAGE_MAX);
    if (message.length < MESSAGE_MIN) return "message";
    const locale = text(b.locale, 5);
    return { email, record: { name, role, message, github: text(b.github, 60).replace(/^@/, "").slice(0, 39), locale: isLocale(locale) ? locale : "en" } };
  });
