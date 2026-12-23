import "server-only";
import { ar } from "./ar";
import type { Locale } from "./config";
import { en, type Dict } from "./en";
import { es } from "./es";
import { hi } from "./hi";
import { zh } from "./zh";

const DICTS: Record<Locale, Dict> = { en, zh, hi, es, ar };
export const getDict = (locale: Locale): Dict => DICTS[locale];
