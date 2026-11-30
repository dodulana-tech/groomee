import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getSession, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { LOST_REASONS, STAGE_LABEL } from "@/lib/demand";
import { normaliseNigerianPhone } from "@/lib/concierge";

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

const schema = z.discriminatedUnion("action", [
  // Chat arrived (ref matched): record who it is.
  z.object({ action: z.literal("messaged"), phone: z.string().trim().min(7, "Enter the customer's WhatsApp number."), name: z.string().trim().max(80).optional() }),
  z.object({ action: z.literal("replied") }),
  z.object({ action: z.literal("quoted"), amount: z.number().int().positive().max(10_000_000) }),
  z.object({ action: z.literal("lost"), reason: z.string().trim().min(2).max(120) }),
  z.object({ action: z.literal("reopen") }),
  z.object({ action: z.literal("assign") }),
  z.object({ action: z.literal("note"), text: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal("link"), reference: z.string().trim().min(3).max(40) }),
]);

// PATCH /api/admin/demand/:id: move an enquiry along the pipeline.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!hasPermission(session, "bookings.manage")) return fail("Forbidden", 403);
  const { id } = await params;

  let input;
  try {
    input = schema.parse(await req.json());
  } catch (err) {
    return fail(err instanceof z.ZodError ? err.errors[0].message : "Invalid request.", 400);
  }

  const e = await db.enquiry.findUnique({ where: { id } });
  if (!e) return fail("Enquiry not found.", 404);
  const adminId = session!.userId;
  const now = new Date();
  let data: Prisma.EnquiryUpdateInput = {};
  let note: { kind: string; text: string };

  switch (input.action) {
    case "messaged": {
      const phone = normaliseNigerianPhone(input.phone);
      if (!phone) return fail("That doesn't look like a Nigerian mobile number (e.g. 0803 123 4567).", 400);
      data = {
        phone,
        name: input.name || e.name,
        messagedAt: e.messagedAt ?? now,
        stage: e.stage === "TAPPED" ? "NEW" : e.stage,
        assignedToId: e.assignedToId ?? adminId,
      };
      note = { kind: "stage", text: `Chat received from ${phone}` };
      break;
    }
    case "replied":
      if (!e.phone) return fail("Add the customer's number first (Chat received).", 400);
      data = { firstReplyAt: e.firstReplyAt ?? now, stage: ["TAPPED", "NEW"].includes(e.stage) ? "REPLIED" : e.stage, assignedToId: e.assignedToId ?? adminId };
      note = { kind: "stage", text: "Replied on WhatsApp" };
      break;
    case "quoted":
      if (!e.phone) return fail("Add the customer's number first (Chat received).", 400);
      data = { quotedAmount: input.amount, quotedAt: now, firstReplyAt: e.firstReplyAt ?? now, stage: e.stage === "BOOKED" ? "BOOKED" : "QUOTED", quoteAlertAt: null };
      note = { kind: "stage", text: `Quoted ₦${input.amount.toLocaleString("en-NG")}` };
      break;
    case "lost":
      if (e.stage === "BOOKED") return fail("This enquiry has a booking. Cancel the booking instead.", 400);
      if (!(LOST_REASONS as readonly string[]).includes(input.reason) && input.reason.length < 4) return fail("Say briefly why it was lost.", 400);
      data = { stage: "LOST", lostReason: input.reason, closedAt: now };
      note = { kind: "stage", text: `Lost: ${input.reason}` };
      break;
    case "reopen":
      if (e.stage !== "LOST") return fail("Only lost enquiries can be reopened.", 400);
      data = { stage: e.quotedAt ? "QUOTED" : e.firstReplyAt ? "REPLIED" : e.messagedAt ? "NEW" : "TAPPED", lostReason: null, closedAt: null };
      note = { kind: "stage", text: "Reopened" };
      break;
    case "assign":
      data = { assignedToId: adminId };
      note = { kind: "assign", text: "Took this enquiry" };
      break;
    case "note":
      note = { kind: "note", text: input.text };
      break;
    case "link": {
      if (e.bookingId) return fail("Already linked to a booking.", 400);
      const b = await db.booking.findUnique({ where: { reference: input.reference.toUpperCase() }, select: { id: true, reference: true, createdAt: true, customer: { select: { phone: true } } } });
      if (!b) return fail("No booking with that reference.", 404);
      const taken = await db.enquiry.findUnique({ where: { bookingId: b.id }, select: { ref: true } });
      if (taken) return fail(`That booking is already linked to ${taken.ref}.`, 409);
      data = { bookingId: b.id, stage: "BOOKED", bookedAt: b.createdAt, closedAt: now, phone: e.phone ?? b.customer.phone, messagedAt: e.messagedAt ?? b.createdAt, firstReplyAt: e.firstReplyAt ?? b.createdAt, lostReason: null };
      note = { kind: "link", text: `Linked to booking ${b.reference}` };
      break;
    }
  }

  const updated = await db.enquiry.update({
    where: { id },
    data: { ...data, notes: { create: { adminId, ...note } } },
    select: { id: true, stage: true },
  });
  return NextResponse.json({ success: true, data: { ...updated, stageLabel: STAGE_LABEL[updated.stage] } });
}
