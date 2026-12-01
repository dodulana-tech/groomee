/**
 * Service-in-area pages (/abuja/<area>/<service>): the searches people
 * actually type, like "knotless braids Gwarinpa" or "makeup artist Maitama".
 * Each page joins the service copy with the area's local detail, so no two
 * pages say the same thing. Only live-city areas with local detail qualify.
 */
import { AREAS, LIVE_CITY, serviceBySlug, type SeoArea, type SeoService } from "./content";

/** The services people search for by neighbourhood. */
export const LOCAL_SERVICES = [
  "knotless-braids",
  "box-braids",
  "full-glam-makeup",
  "bridal-makeup",
  "gel-nails",
  "fade-shape-up",
] as const;

/** What each service is called when people search for it locally. */
const SEARCH_NAME: Record<(typeof LOCAL_SERVICES)[number], { who: string; title: string }> = {
  "knotless-braids": { who: "braider", title: "Knotless braids at home" },
  "box-braids": { who: "braider", title: "Box braids at home" },
  "full-glam-makeup": { who: "makeup artist", title: "Home service makeup artist" },
  "bridal-makeup": { who: "bridal makeup artist", title: "Bridal makeup at home" },
  "gel-nails": { who: "nail technician", title: "Gel nails at home" },
  "fade-shape-up": { who: "barber", title: "Home service barber" },
};

export const localAreas = (): (SeoArea & { local: NonNullable<SeoArea["local"]> })[] =>
  AREAS.filter((a) => a.city === LIVE_CITY && a.local) as (SeoArea & { local: NonNullable<SeoArea["local"]> })[];

export function isLocalCombo(areaSlug: string, serviceSlug: string) {
  return (LOCAL_SERVICES as readonly string[]).includes(serviceSlug) && localAreas().some((a) => a.slug === areaSlug);
}

export function localCombo(areaSlug: string, serviceSlug: string) {
  if (!isLocalCombo(areaSlug, serviceSlug)) return null;
  const area = localAreas().find((a) => a.slug === areaSlug)!;
  const service = serviceBySlug(serviceSlug)!;
  const names = SEARCH_NAME[serviceSlug as (typeof LOCAL_SERVICES)[number]];
  return { area, service, who: names.who, title: `${names.title} in ${area.name}, Abuja` };
}

export function localCombos() {
  return localAreas().flatMap((a) => LOCAL_SERVICES.map((s) => ({ area: a.slug, service: s })));
}

/** One short, area-specific paragraph per service: what a visit here looks like. */
export function localAngle(area: SeoArea & { local: NonNullable<SeoArea["local"]> }, service: SeoService, who: string) {
  const l = area.local;
  const near = l.landmarks.slice(0, 2).join(" or ");
  switch (service.slug) {
    case "knotless-braids":
    case "box-braids":
      return `Braids take hours, which is exactly why people in ${area.name} book them at home: you sit in your own living room, not a salon chair. ${l.setting} Whether you're near ${near} or deeper in the district, your ${who} comes to you with combs, gel and a stand; you decide whether to supply the attachment.`;
    case "full-glam-makeup":
      return `Getting ready at home means your makeup is done where you dress, with your own lighting and no rush across town. ${l.setting} Your ${who} brings a full kit and sets up near a window or good light, whether you're by ${near} or anywhere else in ${area.name}.`;
    case "bridal-makeup":
      return `On a wedding morning, nobody should be driving to a studio. Your ${who} comes to wherever you're getting ready in ${area.name}, whether that's the family home, a friend's place near ${near} or a hotel room, and can bring a second artist for your bridal party. ${l.setting}`;
    case "gel-nails":
      return `A gel manicure at home takes about an hour, so it fits around work or the school run. ${l.setting} Your ${who} brings the lamp, polishes and tools to your home or office near ${near}; you just need a table and a plug.`;
    case "fade-shape-up":
      return `A home barber saves the queue and the drive. ${l.setting} Your ${who} brings clippers, guards and a cape, and can cut several people in one visit, which is popular with families around ${near}.`;
    default:
      return l.setting;
  }
}

export function localFaqs(area: SeoArea & { local: NonNullable<SeoArea["local"]> }, service: SeoService, who: string, from: string) {
  const l = area.local;
  return [
    {
      q: `How much does ${service.name.toLowerCase()} at home cost in ${area.name}?`,
      a: `${from} for home service in ${area.name}, with the trip included. The exact price depends on the style, size and length; your ${who} confirms it before setting off, and you pay through a secure Groomee link.`,
    },
    {
      q: `Can a ${who} come to me in ${area.name}${area.nearby[0] ? ` or ${area.nearby[0]}` : ""}?`,
      a: `Yes. We cover ${[area.name, ...area.nearby].join(", ")}. ${l.access}`,
    },
    {
      q: `Can I book ${service.name.toLowerCase()} in ${area.name} today?`,
      a: `Often, yes. Message us on WhatsApp with the time you want and a photo of the style; we tell you who is free in ${area.name} and confirm the price before booking.`,
    },
    {
      q: `What do people in ${area.name} usually book?`,
      a: l.demand,
    },
  ];
}
