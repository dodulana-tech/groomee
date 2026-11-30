import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { makeRef, normaliseRef } from "@/lib/demand";
import { normaliseNigerianPhone } from "@/lib/concierge";

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

// GET /api/admin/demand?ref=G-7K2Q → the enquiry id for a ref (desk lookup).
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!hasPermission(session, "bookings.view")) return fail("Forbidden", 403);
  const ref = normaliseRef(req.nextUrl.searchParams.get("ref") ?? "");
  if (!ref) return fail("That isn't a Groomee ref. It looks like G-7K2Q.", 400);
  const e = await db.enquiry.findUnique({ where: { ref }, select: { id: true, ref: true, stage: true } });
  if (!e) return fail(`No enquiry with ref ${ref}. Log it as a new enquiry instead.`, 404);
  return NextResponse.json({ success: true, data: e });
}

const manualSchema = z.object({
  phone: z.string().trim().min(7, "Enter the customer's WhatsApp number."),
  name: z.string().trim().max(80).optional(),
  service: z.string().trim().max(60).optional(),
  area: z.string().trim().max(60).optional(),
  details: z.string().trim().max(400).optional(),
  channel: z.string().trim().max(40).optional(),
});

// POST /api/admin/demand: log a chat that arrived without a ref.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!hasPermission(session, "bookings.manage")) return fail("Forbidden", 403);
  let input;
  try {
    input = manualSchema.parse(await req.json());
  } catch (err) {
    return fail(err instanceof z.ZodError ? err.errors[0].message : "Invalid request.", 400);
  }
  const phone = normaliseNigerianPhone(input.phone);
  if (!phone) return fail("That doesn't look like a Nigerian mobile number (e.g. 0803 123 4567).", 400);

  const now = new Date();
  for (let i = 0; i < 3; i++) {
    try {
      const e = await db.enquiry.create({
        data: {
          ref: makeRef(),
          stage: "NEW",
          source: "manual",
          city: "abuja",
          phone,
          name: input.name || null,
          service: input.service || null,
          area: input.area || null,
          details: input.details || null,
          channel: input.channel || null,
          messagedAt: now,
          assignedToId: session!.userId,
          notes: { create: { adminId: session!.userId, kind: "stage", text: "Logged by hand" } },
        },
        select: { id: true, ref: true },
      });
      return NextResponse.json({ success: true, data: e }, { status: 201 });
    } catch (err: any) {
      if (err?.code !== "P2002") {
        console.error("[demand] manual create failed", err);
        return fail("Couldn't save. Try again.", 500);
      }
    }
  }
  return fail("Couldn't save. Try again.", 500);
}
