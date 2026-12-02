/**
 * Totals-only growth stats for the weekly growth review, read with a bearer
 * token (GROWTH_STATS_TOKEN). No names, phones or message text: counts only,
 * so the token can live in an automation without exposing customers.
 */
import crypto from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AI_CHANNELS, type Channel } from "@/lib/attribution";
import { isPaidStatus } from "@/lib/demand";

export const dynamic = "force-dynamic";

const WAT_OFFSET_MS = 3600_000;
const dayKey = (d: Date) => new Date(d.getTime() + WAT_OFFSET_MS).toISOString().slice(0, 10);

function authorised(req: Request) {
  const expected = process.env.GROWTH_STATS_TOKEN ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (expected.length < 24 || got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

function tally<T>(rows: T[], key: (r: T) => string | null | undefined, top = 15) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, top));
}

export async function GET(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const days = Math.min(Math.max(Number(new URL(req.url).searchParams.get("days")) || 7, 1), 90);
  const since = new Date(Date.now() - days * 864e5);

  const [taps, enquiries] = await Promise.all([
    db.whatsAppClick.findMany({
      where: { createdAt: { gte: since } },
      select: { source: true, service: true, area: true, city: true, channel: true, channelDetail: true, landingPath: true, createdAt: true },
    }),
    db.enquiry.findMany({
      where: { createdAt: { gte: since } },
      select: { source: true, stage: true, channel: true, messagedAt: true, firstReplyAt: true, quotedAt: true, bookingId: true, lostReason: true, landingPath: true },
    }),
  ]);
  const bookingIds = enquiries.map((e) => e.bookingId).filter(Boolean) as string[];
  const bookings = bookingIds.length
    ? await db.booking.findMany({ where: { id: { in: bookingIds } }, select: { status: true, totalAmount: true } })
    : [];
  const paid = bookings.filter((b) => isPaidStatus(b.status));
  const isAi = (c: string | null) => !!c && AI_CHANNELS.includes(c as Channel);
  const chats = enquiries.filter((e) => e.messagedAt);
  const replyMins = chats
    .filter((e) => e.firstReplyAt)
    .map((e) => (e.firstReplyAt!.getTime() - e.messagedAt!.getTime()) / 60000)
    .sort((a, b) => a - b);

  const byDay: Record<string, { taps: number; chats: number }> = {};
  for (let i = days - 1; i >= 0; i--) byDay[dayKey(new Date(Date.now() - i * 864e5))] = { taps: 0, chats: 0 };
  for (const t of taps) { const k = dayKey(t.createdAt); if (byDay[k]) byDay[k].taps++; }
  for (const e of chats) { const k = dayKey(e.messagedAt!); if (byDay[k]) byDay[k].chats++; }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    days,
    funnel: {
      taps: taps.length,
      aiTaps: taps.filter((t) => isAi(t.channel)).length,
      chats: chats.length,
      aiChats: chats.filter((e) => isAi(e.channel)).length,
      replied: replyMins.length,
      medianReplyMins: replyMins.length ? Math.round(replyMins[Math.floor(replyMins.length / 2)]) : null,
      quoted: enquiries.filter((e) => e.quotedAt).length,
      booked: bookingIds.length,
      paid: paid.length,
      revenue: Math.round(paid.reduce((s, b) => s + b.totalAmount, 0)),
      stillWaiting: enquiries.filter((e) => e.stage === "NEW").length,
    },
    byDay,
    tapsBy: {
      channel: tally(taps, (t) => t.channel ?? "unknown"),
      // Referring host or utm_source/campaign; never personal data.
      referrer: tally(taps, (t) => t.channelDetail),
      source: tally(taps, (t) => t.source),
      landingPath: tally(taps, (t) => t.landingPath),
      service: tally(taps, (t) => t.service),
      area: tally(taps, (t) => t.area),
      city: tally(taps, (t) => t.city),
    },
    chatsBy: {
      channel: tally(chats, (e) => e.channel ?? "unknown"),
      landingPath: tally(chats, (e) => e.landingPath),
    },
    lostReasons: tally(enquiries.filter((e) => e.stage === "LOST"), (e) => e.lostReason),
  });
}
