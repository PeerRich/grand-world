"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";

/** Tells sliders and menus which way the page reads; CSS `dir` alone does not reach their pointer math. */
export function Direction({ dir, children }: { dir: "ltr" | "rtl"; children: React.ReactNode }) {
  return <DirectionProvider direction={dir}>{children}</DirectionProvider>;
}
