import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRequestUser, PaymentError } from "@/lib/payments/server";
import { errorResponse } from "@/lib/payments/route-helpers";
import { ACCOUNT_TYPES, COUNTRIES, PLATFORMS } from "@/lib/listings";
import {
  adminRecipients,
  listingReceivedEmail,
  newListingAdminEmail,
  sendEmail,
  userContact,
  type ListingSummary,
} from "@/lib/email";

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A seller submits an account for sale. It stays `pending` until an admin approves it. */
export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) throw new PaymentError("Please sign in to sell accounts", 401);

    const body = await request.json().catch(() => ({}));
    const platform = str(body.platform, 30).toLowerCase();
    const username = str(body.username, 120).replace(/^@/, "");
    const email = str(body.email, 200);
    const password = str(body.password, 200);
    const recoveryEmail = str(body.recoveryEmail, 200);
    const accountType = str(body.accountType, 40).toLowerCase();
    const countryId = str(body.country, 10).toLowerCase();
    const priceNaira = Number(String(body.price ?? "").replace(/,/g, ""));
    const followers = Math.max(0, Math.floor(Number(String(body.followersCount ?? "").replace(/,/g, "")) || 0));

    if (!PLATFORMS.some((p) => p.id === platform)) throw new PaymentError("Choose a supported platform");
    if (!username) throw new PaymentError("Enter the account's username");
    if (!EMAIL_RE.test(email)) throw new PaymentError("Enter the account's login email");
    if (!password) throw new PaymentError("Enter the account's password");
    if (recoveryEmail && !EMAIL_RE.test(recoveryEmail)) throw new PaymentError("The recovery email doesn't look right");
    if (accountType && !ACCOUNT_TYPES.some((t) => t.id === accountType)) throw new PaymentError("Choose an account type");
    if (countryId && !COUNTRIES.some((c) => c.id === countryId)) throw new PaymentError("Choose a country");
    if (!Number.isFinite(priceNaira) || priceNaira < 100) throw new PaymentError("Price must be at least ₦100");
    if (priceNaira > 50_000_000) throw new PaymentError("Price is too high");

    const db = createAdminClient();
    const { data: listing, error } = await db
      .from("accounts")
      .insert({
        platform,
        username,
        email,
        password,
        recovery_email: recoveryEmail || null,
        followers_count: followers,
        verified: Boolean(body.verified),
        account_type: accountType || null,
        country: countryId || null,
        price_cents: Math.round(priceNaira * 100),
        currency: "NGN",
        description: str(body.description, 2000) || null,
        seller_id: user.id,
        status: "pending",
      })
      .select("id, platform, username, account_type, country, followers_count, price_cents, verified, description")
      .single();

    if (error || !listing) {
      console.error("[listings] insert failed:", error);
      throw new PaymentError("Could not submit your listing. Please try again later.", 500);
    }

    // Notify the admins and the seller once the response has been sent.
    after(async () => {
      const summary = listing as ListingSummary;
      const [admins, seller] = await Promise.all([adminRecipients(db), userContact(db, user.id)]);
      await Promise.all([
        sendEmail({ to: admins, ...newListingAdminEmail(summary, seller) }),
        seller ? sendEmail({ to: seller.email, ...listingReceivedEmail(summary, seller.name) }) : null,
      ]);
    });

    return NextResponse.json({ success: true, id: listing.id });
  } catch (error) {
    return errorResponse(error);
  }
}
