import { ClaimStudioLoader } from "@/components/site/claim-studio-loader";
import { CryptoRule, PageIntro, Shell } from "@/components/site/shell";
import { load, pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("fund");

export default async function Fund({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ checkout?: string; session_id?: string }>;
}) {
  const { locale, t } = await load(params);
  const q = await searchParams;
  const checkout = q.checkout === "success" || q.checkout === "cancel" ? q.checkout : null;
  const sessionId = typeof q.session_id === "string" ? q.session_id : "";
  const f = t.fund;
  return (
    <Shell locale={locale} page="fund" t={t}>
      <PageIntro lead={f.lead} title={f.title}>
        <p className="mt-4 max-w-[58ch] text-muted-foreground">{f.honest}</p>
        <p className="mt-2 max-w-[58ch] text-muted-foreground">{f.creditsNote}</p>
      </PageIntro>
      <section className="wrap pb-20 sm:pb-28">
        <ClaimStudioLoader checkout={checkout} locale={locale} sessionId={sessionId} t={f} />
      </section>
      <section className="border-t bg-surface">
        <div className="wrap py-20 sm:py-28">
          <h2 className="heading text-[clamp(1.9rem,4vw,3.25rem)]">{f.howTitle}</h2>
          <ol className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
            {f.steps.map((s, n) => (
              <li className="border-t pt-5" key={s.t}>
                <h3 className="heading text-xl"><span className="me-2 text-sodium">{n + 1}</span>{s.t}</h3>
                <p className="mt-2 text-muted-foreground">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <CryptoRule t={t.crypto} />
    </Shell>
  );
}
