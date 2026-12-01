import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/lib/site";
import { getPublicCities } from "@/lib/cities";
import { trackedWhatsAppHref } from "@/lib/whatsapp-channel";
import { OCCASIONS, occasionBySlug } from "@/lib/seo/occasions";
import { serviceBySlug } from "@/lib/seo/content";
import Footer from "@/components/customer/Footer";
import { Breadcrumbs, Faqs, HowItWorks, ServiceCard, WhatsAppButton, WhatsAppFab, getPrices } from "@/components/seo/blocks";

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return OCCASIONS.map((o) => ({ slug: o.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = occasionBySlug((await params).slug);
  if (!o) return {};
  const url = `${SITE_URL}/abuja/for/${o.slug}`;
  return {
    title: { absolute: `${o.title} | Groomee` },
    description: o.description,
    alternates: { canonical: url },
    openGraph: { title: o.title, description: o.description, url, type: "website" },
  };
}

export default async function OccasionPage({ params }: Props) {
  const o = occasionBySlug((await params).slug);
  if (!o) notFound();
  const [prices, cities] = await Promise.all([getPrices(), getPublicCities()]);
  const services = o.services.map((s) => serviceBySlug(s)).filter((s): s is NonNullable<typeof s> => !!s && !!prices[s.slug]);
  const waHref = trackedWhatsAppHref(`occasion-${o.slug}`, "abuja", { service: services[0]?.slug });
  const others = OCCASIONS.filter((x) => x.slug !== o.slug);
  const url = `${SITE_URL}/abuja/for/${o.slug}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: o.title,
    description: o.description,
    url,
    about: services.map((s) => ({ "@type": "Service", name: `${s.name} at home in Abuja`, url: `${SITE_URL}/abuja/${s.slug}` })),
    publisher: { "@id": `${SITE_URL}/#business` },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="relative overflow-hidden bg-gray-950 px-4 pb-14 pt-8 sm:pb-20">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_20%_40%,rgba(37,211,102,0.18),transparent_60%),radial-gradient(ellipse_40%_60%_at_85%_30%,rgba(1,67,66,0.5),transparent_55%)]" />
        <div className="container relative z-10 max-w-3xl">
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              { name: "Abuja", href: "/abuja" },
              { name: o.name, href: `/abuja/for/${o.slug}` },
            ]}
          />
          <p className="mb-3 mt-8 text-xs font-bold uppercase tracking-widest text-[#25D366]">Groomee · Abuja</p>
          <h1 className="font-display text-3xl font-black text-white sm:text-5xl">{o.title}</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/65">{o.lead}</p>
          <div className="mt-8">
            <WhatsAppButton href={waHref}>Plan it on WhatsApp</WhatsAppButton>
          </div>
        </div>
      </section>

      <section className="bg-white px-4 py-12">
        <div className="container max-w-4xl">
          <h2 className="font-display text-2xl font-black text-gray-950">What to book</h2>
          <p className="mt-2 text-sm text-gray-500">Home-service starting prices in Abuja, trip included. Your pro confirms the final price before setting off.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {services.map((s) => (
              <ServiceCard key={s.slug} service={s} price={prices[s.slug]} href={`/abuja/${s.slug}`} />
            ))}
          </div>

          <h2 className="mt-12 font-display text-2xl font-black text-gray-950">When to book what</h2>
          <ol className="mt-4 space-y-3">
            {o.plan.map((p) => (
              <li key={p.when} className="rounded-2xl border border-gray-200 bg-white/80 p-4 text-sm">
                <p className="font-bold text-gray-900">{p.when}</p>
                <p className="mt-1 text-gray-700">{p.what}</p>
              </li>
            ))}
          </ol>

          <h2 className="mt-12 font-display text-2xl font-black text-gray-950">Tips</h2>
          <ul className="mt-4 space-y-2 text-sm text-gray-700">
            {o.tips.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-[#25D366]">✓</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <HowItWorks />
      <Faqs faqs={o.faqs} title={`${o.name}: questions people ask`} />

      <section className="bg-gray-50 px-4 py-12">
        <div className="container max-w-4xl">
          <h2 className="font-display text-xl font-black text-gray-950">Other occasions</h2>
          <div className="mt-5 flex flex-wrap gap-2">
            {others.map((x) => (
              <Link key={x.slug} href={`/abuja/for/${x.slug}`} className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:border-[#25D366]/60">
                {x.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <WhatsAppFab href={waHref} />
      <Footer liveCities={cities.filter((c) => c.status === "LIVE")} waitlistCities={cities.filter((c) => c.status === "WAITLIST")} />
    </>
  );
}
