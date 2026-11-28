/**
 * One-time: move the live catalogue onto the researched home-service prices
 * (src/lib/seo/price-research.ts). Runs on deploy after sync-reference-data.
 *
 * Safe to run every build:
 *   - does nothing once the PRICE_RESEARCH_APPLIED_V1 setting exists
 *   - never touches a service the team has already edited in Admin
 *     (any "catalog.update" in the activity log)
 *   - stores every before/after in that setting, so it can be reviewed or
 *     reversed
 *   - a failure is logged and never breaks the build
 *
 * Usage: npm run prices:apply (also runs as part of npm prebuild)
 */
import { PrismaClient } from "@prisma/client";
import { PRICE_RESEARCH } from "../src/lib/seo/price-research";

const KEY = "PRICE_RESEARCH_APPLIED_V1";
const prisma = new PrismaClient();

async function main() {
  if (await prisma.setting.findUnique({ where: { key: KEY } })) {
    console.log("✅ Price research already applied; skipping.");
    return;
  }
  const services = await prisma.service.findMany({
    where: { slug: { in: Object.keys(PRICE_RESEARCH) } },
    select: { id: true, slug: true, minPrice: true, maxPrice: true, basePrice: true },
  });
  const edited = new Set(
    (
      await prisma.activityLog.findMany({
        where: { action: "catalog.update", entityId: { in: services.map((s) => s.id) } },
        select: { entityId: true },
      })
    ).map((l) => l.entityId),
  );

  const changes: Record<string, { before: [number, number]; after: [number, number] }> = {};
  const skipped: string[] = [];
  for (const s of services) {
    if (edited.has(s.id)) { skipped.push(s.slug); continue; }
    const r = PRICE_RESEARCH[s.slug];
    if (s.minPrice === r.min && s.maxPrice === r.max) continue;
    const basePrice = Math.min(Math.max(s.basePrice, r.min), r.max);
    await prisma.service.update({ where: { id: s.id }, data: { minPrice: r.min, maxPrice: r.max, basePrice } });
    changes[s.slug] = { before: [s.minPrice, s.maxPrice], after: [r.min, r.max] };
  }

  await prisma.setting.create({
    data: { key: KEY, value: JSON.stringify({ appliedAt: new Date().toISOString(), changes, skipped }) },
  });
  console.log(`✅ Price research applied to ${Object.keys(changes).length} service(s); skipped ${skipped.length} edited by the team.`);
}

main()
  .catch((err) => console.error("⚠️ apply-price-research failed (build continues):", err))
  .finally(() => prisma.$disconnect());
