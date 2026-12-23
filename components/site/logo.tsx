/** A 3×3 survey grid, part of it modeled. */
export function Logo() {
  const lit = new Set([0, 1, 3, 4, 6]);
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg aria-hidden="true" className="size-6" viewBox="0 0 23 23">
        {Array.from({ length: 9 }, (_, n) => (
          <rect fill={lit.has(n) ? "var(--sodium)" : "#48616a"} height="7" key={n} width="7" x={(n % 3) * 8} y={Math.floor(n / 3) * 8} />
        ))}
      </svg>
      <span className="whitespace-nowrap font-bold text-[1.0625rem] tracking-[-0.01em] [font-stretch:115%]" dir="ltr" translate="no">Grand World</span>
    </span>
  );
}

export function GitHubMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="currentColor" viewBox="0 0 16 16">
      <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.49c-2.23.49-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.88.87 2.34.66.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.01.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.11.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" />
    </svg>
  );
}
