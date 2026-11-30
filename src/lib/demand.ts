/**
 * Demand desk: every WhatsApp enquiry from tap to paid booking.
 *
 * TAPPED → NEW (chat arrived) → REPLIED → QUOTED → BOOKED, or LOST.
 * "Paid" is read from the linked booking, never stored twice.
 */
import crypto from "crypto";
import type { EnquiryStage } from "@prisma/client";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";

// No 0/O, 1/I/L, so a ref read out loud or retyped from a chat survives.
const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function makeRef(): string {
  const bytes = crypto.randomBytes(4);
  return "G-" + [...bytes].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");
}

/** "g7k2q", "G 7K2Q", "Ref: G-7K2Q" → "G-7K2Q". */
export function normaliseRef(raw: string): string | null {
  const m = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/^(?:REF)?G?([2-9A-HJKMNP-Z]{4})$/);
  return m ? `G-${m[1]}` : null;
}

export const STAGE_LABEL: Record<EnquiryStage, string> = {
  TAPPED: "Tapped only",
  NEW: "Needs reply",
  REPLIED: "Replied",
  QUOTED: "Quoted",
  BOOKED: "Booked",
  LOST: "Lost",
};

export const LOST_REASONS = [
  "Price too high",
  "No pro available",
  "Outside our area",
  "Went quiet",
  "Booked elsewhere",
  "Just asking",
  "Spam or wrong number",
] as const;

/** Booking statuses that mean the customer has paid. */
const UNPAID = new Set(["PENDING_PAYMENT", "CANCELLED"]);
export const isPaidStatus = (status: string | null | undefined) => !!status && !UNPAID.has(status);

/** Minutes a NEW chat may wait for a first reply before ops is alerted. */
export const REPLY_SLA_MINS = 15;
/** Hours a quote may sit without a booking before ops is reminded. */
export const QUOTE_FOLLOWUP_HOURS = 24;

/**
 * After a concierge booking is created: link the enquiry it came from.
 * Uses the explicit enquiry id from the desk, else the customer's most
 * recent open enquiry by phone (last 30 days). Never throws.
 */
export async function linkEnquiryToBooking(o: {
  enquiryId?: string | null;
  phone: string;
  bookingId: string;
  adminId: string;
  reference: string;
}) {
  try {
    const open = { notIn: ["BOOKED", "LOST"] as EnquiryStage[] };
    const enquiry = o.enquiryId
      ? await db.enquiry.findFirst({ where: { id: o.enquiryId, bookingId: null } })
      : await db.enquiry.findFirst({
          where: {
            phone: o.phone,
            bookingId: null,
            stage: open,
            createdAt: { gte: new Date(Date.now() - 30 * 24 * 3600_000) },
          },
          orderBy: { createdAt: "desc" },
        });
    if (!enquiry) return null;
    const now = new Date();
    await db.enquiry.update({
      where: { id: enquiry.id },
      data: {
        stage: "BOOKED",
        bookingId: o.bookingId,
        bookedAt: now,
        phone: enquiry.phone ?? o.phone,
        messagedAt: enquiry.messagedAt ?? now,
        firstReplyAt: enquiry.firstReplyAt ?? now,
        closedAt: now,
      },
    });
    await db.enquiryNote.create({
      data: { enquiryId: enquiry.id, adminId: o.adminId, kind: "link", text: `Booking ${o.reference} created` },
    });
    return enquiry.id;
  } catch (err) {
    console.error("[demand] link to booking failed", err);
    return null;
  }
}

/**
 * Run from the 10-minute cron. Alerts ops once per enquiry when a chat has
 * waited too long for a reply, or a quote has gone a day without a booking.
 */
export async function runDemandNudges(now = new Date()) {
  const { alertOps } = await import("@/lib/ops-alert");
  const desk = `${SITE_URL}/admin/demand`;

  const waiting = await db.enquiry.findMany({
    where: {
      stage: "NEW",
      firstReplyAt: null,
      replyAlertAt: null,
      messagedAt: { lte: new Date(now.getTime() - REPLY_SLA_MINS * 60_000) },
    },
    select: { id: true, ref: true, service: true, area: true, name: true },
    take: 20,
  });
  if (waiting.length) {
    await db.enquiry.updateMany({ where: { id: { in: waiting.map((e) => e.id) } }, data: { replyAlertAt: now } });
    await alertOps(
      `${waiting.length} WhatsApp enquir${waiting.length === 1 ? "y" : "ies"} waiting for a reply`,
      waiting
        .map((e) => `${e.ref}: ${[e.name, e.service, e.area].filter(Boolean).join(", ") || "no details"}`)
        .join("\n") + `\n\nReply within ${REPLY_SLA_MINS} minutes; fast replies win the booking.`,
      desk,
    );
  }

  const stale = await db.enquiry.findMany({
    where: {
      stage: "QUOTED",
      quoteAlertAt: null,
      quotedAt: { lte: new Date(now.getTime() - QUOTE_FOLLOWUP_HOURS * 3600_000) },
    },
    select: { id: true, ref: true, name: true, quotedAmount: true },
    take: 20,
  });
  if (stale.length) {
    await db.enquiry.updateMany({ where: { id: { in: stale.map((e) => e.id) } }, data: { quoteAlertAt: now } });
    await alertOps(
      `${stale.length} quote${stale.length === 1 ? "" : "s"} to follow up`,
      stale
        .map((e) => `${e.ref}: ${e.name ?? "customer"}${e.quotedAmount ? `, ₦${e.quotedAmount.toLocaleString("en-NG")}` : ""}`)
        .join("\n") + "\n\nA quick check-in on WhatsApp often closes it. Mark it lost if they've said no.",
      desk,
    );
  }
  return { replyAlerts: waiting.length, quoteAlerts: stale.length };
}
