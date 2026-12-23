import { WaitlistForm } from "@/components/site/forms";
import { Pricing, Shell } from "@/components/site/shell";
import { load, pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("waitlist");

export default async function Waitlist({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  return (
    <Shell locale={locale} page="waitlist" t={t}>
      <section className="wrap grid gap-12 py-14 sm:py-24 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
        <div>
          <h1 className="display text-[clamp(2.4rem,5.6vw,4.75rem)]">{t.waitlist.title}</h1>
          <p className="mt-6 max-w-[46ch] text-lg text-muted-foreground sm:text-xl">{t.waitlist.lead}</p>
        </div>
        <WaitlistForm locale={locale} t={t.form} />
      </section>
      <div className="border-t"><Pricing t={t.pricing} /></div>
    </Shell>
  );
}
