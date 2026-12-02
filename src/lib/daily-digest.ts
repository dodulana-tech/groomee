/**
 * Morning demand-desk snapshot, emailed to DAILY_DIGEST_EMAILS (comma list)
 * once a day after 07:00 Lagos time, from the 10-minute cron. Yesterday's
 * funnel, what is open right now, and where taps came from. Refs only: no
 * customer phone numbers in email.
 */
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { AI_CHANNELS, CHANNEL_LABEL, type Channel } from "@/lib/attribution";
import { REPLY_SLA_MINS, STAGE_LABEL, isPaidStatus } from "@/lib/demand";
import { AREAS, serviceBySlug } from "@/lib/seo/content";

const WAT = 3600_000;
const DAY = 864e5;
const SEND_HOUR_WAT = 7;
const SETTING_KEY = "DAILY_DIGEST_LAST_SENT";
const TARGET_PER_DAY = 10;

const watDay = (d: Date) => new Date(d.getTime() + WAT).toISOString().slice(0, 10);
/** Midnight WAT at the start of the given WAT day, as a UTC Date. */
const watMidnight = (day: string) => new Date(new Date(`${day}T00:00:00Z`).getTime() - WAT);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

export function digestRecipients() {
  return (process.env.DAILY_DIGEST_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
}

async function funnel(gte: Date, lt: Date) {
  const [taps, enquiries] = await Promise.all([
    db.whatsAppClick.findMany({ where: { createdAt: { gte, lt } }, select: { source: true, channel: true, channelDetail: true, landingPath: true } }),
    db.enquiry.findMany({ where: { createdAt: { gte, lt } }, select: { messagedAt: true, firstReplyAt: true, quotedAt: true, bookingId: true, stage: true, channel: true } }),
  ]);
  const bookingIds = enquiries.map((e) => e.bookingId).filter(Boolean) as string[];
  const bookings = bookingIds.length
    ? await db.booking.findMany({ where: { id: { in: bookingIds } }, select: { status: true, totalAmount: true } })
    : [];
  const paid = bookings.filter((b) => isPaidStatus(b.status));
  const chats = enquiries.filter((e) => e.messagedAt);
  const replyMins = chats
    .filter((e) => e.firstReplyAt)
    .map((e) => (e.firstReplyAt!.getTime() - e.messagedAt!.getTime()) / 60000)
    .sort((a, b) => a - b);
  return {
    taps,
    tapCount: taps.length,
    aiTaps: taps.filter((t) => t.channel && AI_CHANNELS.includes(t.channel as Channel)).length,
    searchTaps: taps.filter((t) => t.channel === "google" || t.channel === "bing").length,
    chats: chats.length,
    replied: replyMins.length,
    medianReply: replyMins.length ? Math.round(replyMins[Math.floor(replyMins.length / 2)]) : null,
    quoted: enquiries.filter((e) => e.quotedAt).length,
    booked: bookingIds.length,
    paid: paid.length,
    revenue: paid.reduce((s, b) => s + b.totalAmount, 0),
  };
}

function top(rows: (string | null | undefined)[], n = 5) {
  const m = new Map<string, number>();
  for (const r of rows) if (r) m.set(r, (m.get(r) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

export async function buildDailyDigest(now = new Date()) {
  const today = watDay(now);
  const todayStart = watMidnight(today);
  const yStart = new Date(todayStart.getTime() - DAY);
  const weekStart = new Date(todayStart.getTime() - 7 * DAY);
  const [y, week] = await Promise.all([funnel(yStart, todayStart), funnel(weekStart, todayStart)]);

  const open = await db.enquiry.findMany({
    where: { stage: { in: ["NEW", "REPLIED", "QUOTED"] } },
    orderBy: { createdAt: "asc" },
    take: 25,
    select: { ref: true, stage: true, service: true, area: true, name: true, messagedAt: true, firstReplyAt: true, quotedAmount: true, createdAt: true },
  });
  const overdue = open.filter(
    (e) => e.stage === "NEW" && !e.firstReplyAt && e.messagedAt && now.getTime() - e.messagedAt.getTime() > REPLY_SLA_MINS * 60000,
  ).length;
  const tappedOnly = await db.enquiry.count({ where: { stage: "TAPPED", createdAt: { gte: yStart, lt: todayStart } } });

  const channels = top(y.taps.map((t) => (t.channel ? CHANNEL_LABEL[t.channel as Channel] ?? t.channel : "Direct / unknown")));
  const referrers = top(y.taps.map((t) => t.channelDetail));
  const pages = top(y.taps.map((t) => t.source));

  const dateLabel = yStart.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" });
  const subject = `Groomee demand desk, ${dateLabel}: ${y.tapCount} taps, ${y.chats} chats, ${y.paid} paid`;

  const stat = (label: string, value: string | number, sub = "") =>
    `<td style="padding:10px 12px;border:1px solid #eee;border-radius:8px;vertical-align:top"><div style="font-size:12px;color:#666">${label}</div><div style="font-size:22px;font-weight:700;color:#111">${value}</div>${sub ? `<div style="font-size:11px;color:#999">${sub}</div>` : ""}</td>`;
  const list = (title: string, rows: [string, number][], empty: string) =>
    `<h3 style="margin:20px 0 6px;font-size:14px">${title}</h3>${
      rows.length
        ? `<table style="font-size:13px;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:2px 16px 2px 0">${esc(k)}</td><td style="font-family:monospace">${v}</td></tr>`).join("")}</table>`
        : `<p style="font-size:13px;color:#999;margin:0">${empty}</p>`
    }`;

  const openRows = open
    .map((e) => {
      const what = [e.name, e.service ? serviceBySlug(e.service)?.name ?? e.service : null, e.area ? AREAS.find((a) => a.slug === e.area)?.name ?? e.area : null]
        .filter(Boolean)
        .join(", ");
      const ageH = Math.round((now.getTime() - (e.messagedAt ?? e.createdAt).getTime()) / 3600_000);
      const late = e.stage === "NEW" && !e.firstReplyAt;
      return `<tr><td style="padding:3px 12px 3px 0;font-family:monospace">${e.ref}</td><td style="padding:3px 12px 3px 0;${late ? "color:#c00;font-weight:600" : ""}">${STAGE_LABEL[e.stage]}</td><td style="padding:3px 12px 3px 0">${esc(what || "no details")}${e.quotedAmount ? ` · ${naira(e.quotedAmount)}` : ""}</td><td style="color:#999">${ageH}h</td></tr>`;
    })
    .join("");

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;color:#222">
<h2 style="margin:0 0 4px">Demand desk: ${esc(dateLabel)}</h2>
<p style="margin:0 0 14px;color:#666;font-size:13px">Yesterday in Lagos time. Bots, link previews, staff and repeat taps are not counted.</p>
<table style="border-collapse:separate;border-spacing:6px"><tr>
${stat("Taps", y.tapCount, `${y.searchTaps} search · ${y.aiTaps} AI`)}
${stat("Chats", y.chats, `target ${TARGET_PER_DAY}/day`)}
${stat("Replied", y.replied, y.medianReply === null ? "" : `median ${y.medianReply} min`)}
${stat("Quoted", y.quoted)}
</tr><tr>
${stat("Booked", y.booked)}
${stat("Paid", y.paid, naira(y.revenue))}
${stat("Open now", open.length, overdue ? `${overdue} waiting too long` : "")}
${stat("Tapped, no chat", tappedOnly)}
</tr></table>
<p style="font-size:13px;color:#444;margin:12px 0 0"><b>Last 7 days:</b> ${week.tapCount} taps (${(week.tapCount / 7).toFixed(1)}/day), ${week.chats} chats (${(week.chats / 7).toFixed(1)}/day vs ${TARGET_PER_DAY}), ${week.booked} booked, ${week.paid} paid (${naira(week.revenue)}). From search: ${week.searchTaps}. From AI assistants: ${week.aiTaps}.</p>
${list("Where yesterday's taps came from", channels, "No taps yesterday.")}
${referrers.length ? list("Referring sites", referrers, "") : ""}
${list("Pages people tapped from", pages, "No taps yesterday.")}
<h3 style="margin:20px 0 6px;font-size:14px">Open enquiries (${open.length})</h3>
${open.length ? `<table style="font-size:13px;border-collapse:collapse">${openRows}</table>` : `<p style="font-size:13px;color:#999;margin:0">Nothing open.</p>`}
<p style="margin:20px 0 0"><a href="${SITE_URL}/admin/demand" style="color:#014342;font-weight:600">Open the demand desk →</a></p>
</div>`;
  return { subject, html, day: today };
}

/** From the 10-minute cron: send once per day, after 07:00 WAT. */
export async function maybeSendDailyDigest(now = new Date()) {
  const to = digestRecipients();
  if (!to.length) return { sent: false, reason: "no recipients" };
  const watHour = new Date(now.getTime() + WAT).getUTCHours();
  if (watHour < SEND_HOUR_WAT) return { sent: false, reason: "too early" };
  const today = watDay(now);
  // Claim today's slot first so two overlapping cron runs can't both send.
  const claimed = await db.setting.updateMany({ where: { key: SETTING_KEY, NOT: { value: today } }, data: { value: today } });
  if (!claimed.count) {
    const existing = await db.setting.findUnique({ where: { key: SETTING_KEY } });
    if (existing) return { sent: false, reason: "already sent" };
    try {
      await db.setting.create({ data: { key: SETTING_KEY, value: today } });
    } catch {
      return { sent: false, reason: "already sent" };
    }
  }
  const { subject, html } = await buildDailyDigest(now);
  const results = await Promise.allSettled(to.map((addr) => sendEmail({ to: addr, subject, html })));
  return { sent: true, recipients: to.length, failed: results.filter((r) => r.status === "rejected").length };
}
