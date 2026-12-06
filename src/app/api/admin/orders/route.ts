import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fulfillOrder, PaymentError } from "@/lib/payments/server";
import { errorResponse, requireAdmin } from "@/lib/payments/route-helpers";

/**
 * Admin: approve or reject an order (e.g. a bank transfer that was confirmed by hand).
 * Approval goes through the same atomic `fulfill_order` database function as gateway
 * payments, so an account can't be delivered twice and revenue is never double-counted.
 */
export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const { orderId, action } = await request.json().catch(() => ({}));
    if (typeof orderId !== "string" || !["approve", "reject"].includes(action)) {
      throw new PaymentError("Invalid request");
    }

    const db = createAdminClient();
    const { data: order } = await db.from("orders").select("id, status, amount_cents").eq("id", orderId).maybeSingle();
    if (!order) throw new PaymentError("Order not found", 404);

    if (action === "reject") {
      const { data } = await db
        .from("orders")
        .update({ status: "failed", notes: "Rejected by admin" })
        .eq("id", order.id)
        .eq("status", "pending")
        .select("id");
      if (!data?.length) throw new PaymentError("Only pending orders can be rejected", 409);
      return NextResponse.json({ success: true, status: "failed" });
    }

    const outcome = await fulfillOrder(db, order.id, order.amount_cents);
    if (outcome.status === "success") {
      return NextResponse.json({ success: true, status: "completed" });
    }
    if (outcome.status === "refunded") {
      return NextResponse.json({
        success: true,
        status: "refunded",
        message: "The account was no longer available, so the amount was credited to the customer's wallet.",
      });
    }
    throw new PaymentError(outcome.message || `This order can't be approved (status: ${order.status})`, 409);
  } catch (error) {
    return errorResponse(error);
  }
}
