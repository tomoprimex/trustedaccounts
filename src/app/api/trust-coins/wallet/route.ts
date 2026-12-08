import { NextResponse } from "next/server";
import { getRequestUser, PaymentError, purchaseTrustCoinWithWallet } from "@/lib/payments/server";
import { isTrustCoinType, normalizeCoinType } from "@/lib/trust-coins";
import { errorResponse } from "@/lib/payments/route-helpers";

/** Buys Trust Coins with the user's wallet balance — no gateway redirect. */
export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user?.email) throw new PaymentError("Please sign in to continue", 401);

    const body = await request.json().catch(() => ({}));
    if (!isTrustCoinType(body.coinType)) throw new PaymentError("Choose a valid coin");

    const result = await purchaseTrustCoinWithWallet(user, {
      coinType: normalizeCoinType(String(body.coinType)),
      amount: Number(body.amount),
      walletAddress: String(body.walletAddress ?? ""),
    });

    return NextResponse.json({ success: true, orderId: result.orderId });
  } catch (error) {
    return errorResponse(error);
  }
}
