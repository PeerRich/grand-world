import { Alexandria, Anek_Devanagari, Archivo } from "next/font/google";

const archivo = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
// Loaded by the browser only on pages whose language uses them.
const anek = Anek_Devanagari({ subsets: ["devanagari"], axes: ["wdth"], variable: "--font-anek", display: "swap", preload: false });
const alexandria = Alexandria({ subsets: ["arabic", "latin"], variable: "--font-alexandria", display: "swap", preload: false });

export const fonts = `${archivo.variable} ${anek.variable} ${alexandria.variable}`;
