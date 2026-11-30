import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSession, hasPermission } from "@/lib/auth";
import { AREAS, serviceBySlug } from "@/lib/seo/content";
import { AI_CHANNELS, CHANNEL_LABEL, type Channel } from "@/lib/attribution";
import { LOST_REASONS, REPLY_SLA_MINS, STAGE_LABEL, isPaidStatus } from "@/lib/demand";
import DemandDesk, { type DeskEnquiry } from "./DemandDesk";

export const metadata: Metadata = { title: "Demand desk | Admin" };
export const revalidate = 0;

const TARGET_PER_DAY = 10;

const TABS: { key: string; label: string; where: Prisma.EnquiryWhereInput }[] = [
  { key: "reply", label: "Needs reply", where: { stage: "NEW" } },
  { key: "working", label: "In progress", where: { stage: { in: ["REPLIED", "QUOTED"] } } },
  { key: "booked", label: "Booked", where: { stage: "BOOKED" } },
  { key: "lost", label: "Lost", where: { stage: "LOST" } },
  { key: "tapped", label: "Tapped only (7 days)", where: { stage: "TAPPED", createdAt: { gte: new Date(Date.now() - 7 * 864e5) } } },
];

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");

function Stat({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: "warn" | "good" }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone === "warn" ? "text-red-600" : tone === "good" ? "text-green-700" : "text-gray-900"}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-400">{sub}</p>}
    </div>
  );
}

export default async function DemandDeskPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; days?: string; q?: string }>;
}) {
  const session = await getSession();
  if (!hasPermission(session, "bookings.view")) {
    return <div className="p-8 text-sm text-gray-500">The demand desk needs the &ldquo;View bookings&rdquo; permission.</div>;
  }
  const canAct = hasPermission(session, "bookings.manage");
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 7;
  const q = sp.q?.trim().slice(0, 40) || "";
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const since = new Date(Date.now() - days * 864e5);

  // ── Funnel for the window ──────────────────────────────────────────────
  const windowRows = await db.enquiry.findMany({
    where: { createdAt: { gte: since } },
    select: { source: true, stage: true, channel: true, messagedAt: true, firstReplyAt: true, quotedAt: true, bookingId: true, lostReason: true },
  });
  const bookingIds = windowRows.map((r) => r.bookingId).filter(Boolean) as string[];
  const paidBookings = bookingIds.length
    ? await db.booking.findMany({ where: { id: { in: bookingIds } }, select: { id: true, status: true, totalAmount: true } })
    : [];
  const paid = paidBookings.filter((b) => isPaidStatus(b.status));
  const revenue = paid.reduce((s, b) => s + b.totalAmount, 0);

  const taps = windowRows.filter((r) => r.source !== "manual").length;
  const chats = windowRows.filter((r) => r.messagedAt).length;
  const replied = windowRows.filter((r) => r.firstReplyAt).length;
  const quoted = windowRows.filter((r) => r.quotedAt).length;
  const booked = bookingIds.length;
  const replyMins = windowRows
    .filter((r) => r.messagedAt && r.firstReplyAt)
    .map((r) => (r.firstReplyAt!.getTime() - r.messagedAt!.getTime()) / 60000)
    .sort((a, b) => a - b);
  const medianReply = replyMins.length ? Math.round(replyMins[Math.floor(replyMins.length / 2)]) : null;
  const aiChats = windowRows.filter((r) => r.messagedAt && r.channel && AI_CHANNELS.includes(r.channel as Channel)).length;
  const lostReasons = new Map<string, number>();
  for (const r of windowRows) if (r.stage === "LOST" && r.lostReason) lostReasons.set(r.lostReason, (lostReasons.get(r.lostReason) ?? 0) + 1);

  const overdue = await db.enquiry.count({
    where: { stage: "NEW", firstReplyAt: null, messagedAt: { lte: new Date(Date.now() - REPLY_SLA_MINS * 60000) } },
  });

  // ── The list ───────────────────────────────────────────────────────────
  const search: Prisma.EnquiryWhereInput | null = q
    ? { OR: [{ ref: { contains: q.toUpperCase() } }, { phone: { contains: q.replace(/\D/g, "") || q } }, { name: { contains: q, mode: "insensitive" } }] }
    : null;
  const counts = await Promise.all(TABS.map((t) => db.enquiry.count({ where: t.where })));
  const rows = await db.enquiry.findMany({
    where: search ?? tab.where,
    orderBy: tab.key === "reply" && !search ? { messagedAt: "asc" } : { updatedAt: "desc" },
    take: 60,
    include: { notes: { orderBy: { createdAt: "desc" }, take: 4 } },
  });
  const userIds = [...new Set([...rows.map((r) => r.assignedToId), ...rows.flatMap((r) => r.notes.map((n) => n.adminId))].filter(Boolean) as string[])];
  const users = userIds.length ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : [];
  const userName = new Map(users.map((u) => [u.id, u.name?.split(" ")[0] ?? "Team"]));
  const linked = rows.map((r) => r.bookingId).filter(Boolean) as string[];
  const bookings = linked.length
    ? await db.booking.findMany({ where: { id: { in: linked } }, select: { id: true, reference: true, status: true, totalAmount: true } })
    : [];
  const bookingById = new Map(bookings.map((b) => [b.id, b]));

  const enquiries: DeskEnquiry[] = rows.map((r) => {
    const b = r.bookingId ? bookingById.get(r.bookingId) : undefined;
    return {
      id: r.id,
      ref: r.ref,
      stage: r.stage,
      stageLabel: STAGE_LABEL[r.stage],
      source: r.source,
      service: r.service ? serviceBySlug(r.service)?.name ?? r.service : null,
      area: r.area ? AREAS.find((a) => a.slug === r.area)?.name ?? r.area : null,
      city: r.city,
      details: r.details,
      channel: r.channel ? CHANNEL_LABEL[r.channel as Channel] ?? r.channel : null,
      isAi: !!r.channel && AI_CHANNELS.includes(r.channel as Channel),
      name: r.name,
      phone: r.phone,
      quotedAmount: r.quotedAmount,
      lostReason: r.lostReason,
      assignedTo: r.assignedToId ? userName.get(r.assignedToId) ?? "Team" : null,
      createdAt: r.createdAt.toISOString(),
      messagedAt: r.messagedAt?.toISOString() ?? null,
      firstReplyAt: r.firstReplyAt?.toISOString() ?? null,
      booking: b ? { id: b.id, reference: b.reference, paid: isPaidStatus(b.status), status: b.status, total: b.totalAmount } : null,
      notes: r.notes.map((n) => ({ id: n.id, text: n.text, kind: n.kind, by: n.adminId ? userName.get(n.adminId) ?? "Team" : "System", at: n.createdAt.toISOString() })),
    };
  });

  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab: tab.key, days, ...o })) if (v !== undefined && v !== "") p.set(k, String(v));
    return `/admin/demand?${p.toString()}`;
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Demand desk</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Every WhatsApp enquiry, from the first tap to a paid booking. Chats from the website carry a ref like{" "}
            <b className="font-mono">G-7K2Q</b> at the bottom of the message: type it below to pick the enquiry up.
            Reply within {REPLY_SLA_MINS} minutes; the team is alerted if a chat waits longer.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1 text-sm">
          {[7, 30, 90].map((d) => (
            <Link key={d} href={qs({ days: d })} className={`rounded-lg px-3 py-1.5 font-semibold ${d === days ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>
              {d} days
            </Link>
          ))}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="Taps on WhatsApp" value={taps} sub={`${(taps / days).toFixed(1)}/day`} />
        <Stat label="Chats received" value={chats} sub={`${(chats / days).toFixed(1)}/day · target ${TARGET_PER_DAY}`} tone={chats / days >= TARGET_PER_DAY ? "good" : undefined} />
        <Stat label="Replied" value={replied} sub={medianReply === null ? "no replies yet" : `median ${medianReply} min`} tone={medianReply !== null && medianReply > REPLY_SLA_MINS ? "warn" : undefined} />
        <Stat label="Quoted" value={quoted} sub={pct(quoted, chats) + " of chats"} />
        <Stat label="Booked" value={booked} sub={pct(booked, chats) + " of chats"} />
        <Stat label="Paid" value={paid.length} sub={`₦${Math.round(revenue).toLocaleString("en-NG")}`} tone={paid.length ? "good" : undefined} />
        <Stat label="Chat → paid" value={pct(paid.length, chats)} sub="the number that matters" />
        <Stat label="Waiting too long" value={overdue} sub={`no reply after ${REPLY_SLA_MINS} min`} tone={overdue ? "warn" : undefined} />
      </div>

      <DemandDesk
        enquiries={enquiries}
        canAct={canAct}
        tabs={TABS.map((t, i) => ({ key: t.key, label: t.label, count: counts[i], href: qs({ tab: t.key, q: undefined }) }))}
        activeTab={search ? null : tab.key}
        query={q}
        lostReasons={[...LOST_REASONS]}
        days={days}
      />

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-900">Why enquiries were lost ({days} days)</h2>
          {lostReasons.size === 0 ? (
            <p className="mt-3 text-sm text-gray-400">None lost yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm">
              {[...lostReasons.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => (
                <li key={r} className="flex justify-between"><span className="text-gray-700">{r}</span><span className="font-mono text-gray-500">{n}</span></li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-900">Where chats came from</h2>
          <p className="mt-2 text-sm text-gray-600">
            {aiChats} of {chats} chats came from an AI assistant (ChatGPT, Perplexity, Gemini, Claude, Copilot).
          </p>
          <Link href="/admin/growth" className="mt-3 inline-block text-sm font-semibold text-brand-deep">
            Channels, pages and services on Growth →
          </Link>
        </div>
      </div>
    </div>
  );
}

