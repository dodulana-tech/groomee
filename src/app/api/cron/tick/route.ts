import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import autoConfirm from "@/lib/auto-confirm";
import { runMaturityCron } from "@/lib/savings";
import { notifyProSavingsWithdrawalEligible } from "@/lib/whatsapp";

// Called every 5 minutes by Vercel Cron
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const secret = (authHeader ?? "").replace("Bearer ", "");
  const expected = process.env.CRON_SECRET ?? "";
  const isValid = expected.length > 0 &&
    secret.length === expected.length &&
    timingSafeEqual(Buffer.from(secret), Buffer.from(expected));
  if (!isValid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const fifteenMinsAgo = new Date(now.getTime() - 15 * 60 * 1000);

  const staleCompleted = await db.booking.findMany({
    where: { status: "COMPLETED", completedAt: { lte: twoHoursAgo } },
    select: { id: true },
  });

  for (const b of staleCompleted) {
    await autoConfirm(b.id);
  }

  await db.booking.updateMany({
    where: { status: "DISPATCHING", createdAt: { lte: fifteenMinsAgo } },
    data: { status: "NO_GROOMER" },
  });

  // Earnings Reserve maturity tick: flip PENDING → ELIGIBLE on withdrawals
  // whose notice has elapsed, and mature any in-window SKIM rows past the
  // clawback cutoff. Best-effort; never blocks other cron work.
  let savingsTick: Awaited<ReturnType<typeof runMaturityCron>> | null = null;
  try {
    // Find which withdrawals are about to be matured so we can notify the
    // pros afterwards.
    const toNotify = await db.savingsWithdrawal.findMany({
      where: {
        status: "PENDING",
        isInstant: false,
        noticeUntil: { lte: now },
      },
      include: { pro: { select: { phone: true } } },
    });
    savingsTick = await runMaturityCron();
    for (const w of toNotify) {
      if (!w.pro?.phone) continue;
      try {
        await notifyProSavingsWithdrawalEligible(w.pro.phone, w.netAmount);
      } catch (err) {
        console.error("[cron] savings eligible notify failed", err);
      }
    }
  } catch (err) {
    console.error("[cron] savings maturity tick failed", err);
  }

  // "Time to rebook?" WhatsApp nudges (10:00-19:00 Lagos, small batches)
  let rebook: unknown = null;
  try {
    const { runRebookReminders } = await import("@/lib/rebook");
    rebook = await runRebookReminders(now);
  } catch (err) {
    console.error("[cron] rebook reminders failed", err);
  }

  // "How was it?" review requests (09:00-20:00 Lagos)
  let reviews: unknown = null;
  try {
    const { runReviewRequests } = await import("@/lib/reviews");
    reviews = await runReviewRequests(now);
  } catch (err) {
    console.error("[cron] review requests failed", err);
  }

  // Demand desk: chats waiting for a reply, quotes not followed up.
  let demand: unknown = null;
  try {
    const { runDemandNudges } = await import("@/lib/demand");
    demand = await runDemandNudges(now);
  } catch (err) {
    console.error("[cron] demand nudges failed", err);
  }

  // Morning demand-desk snapshot (once a day after 07:00 WAT).
  let digest: unknown = null;
  try {
    const { maybeSendDailyDigest } = await import("@/lib/daily-digest");
    digest = await maybeSendDailyDigest(now);
  } catch (err) {
    console.error("[cron] daily digest failed", err);
  }

  return NextResponse.json({
    ok: true,
    demand,
    digest,
    reviews,
    autoConfirmed: staleCompleted.length,
    savings: savingsTick,
    rebook,
    timestamp: now.toISOString(),
  });
}
