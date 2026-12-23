import { FoundationForm } from "@/components/site/forms";
import { PageIntro, Shell } from "@/components/site/shell";
import { load, pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("foundation");

export default async function Foundation({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await load(params);
  const f = t.foundation;
  return (
    <Shell locale={locale} page="foundation" t={t}>
      <PageIntro lead={f.lead} title={f.title} />
      <section className="wrap pb-20 sm:pb-28">
        <h2 className="heading text-3xl">{f.does}</h2>
        <dl className="mt-8 border-t">
          {f.items.map((item, n) => (
            <div className="grid gap-x-12 gap-y-1 border-b py-6 md:grid-cols-[1fr_1.4fr] md:items-baseline" key={item.t}>
              <dt className={`heading text-2xl ${n === 3 ? "text-sodium" : ""}`}>{item.t}</dt>
              <dd className="text-lg text-muted-foreground">{item.d}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="border-t bg-surface">
        <div className="wrap grid gap-12 py-20 sm:py-28 lg:grid-cols-[1fr_1.5fr] lg:gap-20">
          <div>
            <h2 className="heading text-[clamp(1.9rem,4vw,3rem)]">{f.apply}</h2>
            <p className="mt-4 text-lg text-muted-foreground">{f.applyBody}</p>
          </div>
          <FoundationForm locale={locale} t={t.form} />
        </div>
      </section>
    </Shell>
  );
}
