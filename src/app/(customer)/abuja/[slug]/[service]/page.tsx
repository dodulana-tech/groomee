import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocalCombo, localCombos } from "@/lib/seo/local";
import { ServiceInAreaPage, serviceAreaMetadata } from "@/components/seo/pages";

// /abuja/<area>/<service>: "knotless braids Gwarinpa", "makeup artist Maitama".
export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return localCombos().map((c) => ({ slug: c.area, service: c.service }));
}

type Props = { params: Promise<{ slug: string; service: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, service } = await params;
  return serviceAreaMetadata(slug, service);
}

export default async function ServiceInAreaRoute({ params }: Props) {
  const { slug, service } = await params;
  if (!isLocalCombo(slug, service)) notFound();
  return <ServiceInAreaPage areaSlug={slug} serviceSlug={service} />;
}
