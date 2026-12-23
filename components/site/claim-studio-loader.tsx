"use client";

import dynamic from "next/dynamic";

export const ClaimStudioLoader = dynamic(() => import("./claim-studio").then((m) => m.ClaimStudio), {
  ssr: false,
  loading: () => <div className="min-h-[28rem] border bg-ink" />,
});
