export const REPO = "https://github.com/PeerRich/grand-world";
export const RELEASES = `${REPO}/releases`;
export const blob = (path: string) => `${REPO}/blob/main/${path}`;

const host = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
export const SITE_URL = host.replace(/\/$/, "");

export const PAGES = ["home", "world", "preview", "contribute", "fund", "foundation", "waitlist", "play"] as const;
export type Page = (typeof PAGES)[number];
export const NAV: Page[] = ["world", "preview", "contribute", "fund", "foundation"];

export const FACTIONS = ["lamplighters", "tideworks", "redledger", "nightshift", "ninthmeridian"] as const;
export type Faction = (typeof FACTIONS)[number];
