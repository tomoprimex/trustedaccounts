import { after, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { PaymentError } from "@/lib/payments/server";
import { errorResponse, requireAdmin } from "@/lib/payments/route-helpers";
import { ACCOUNT_TYPES, COUNTRIES, LISTING_STATUSES, PLATFORMS } from "@/lib/listings";
import { listingApprovedEmail, listingRejectedEmail, sendEmail, userContact, type ListingSummary } from "@/lib/email";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUMMARY_COLUMNS = "id, platform, username, account_type, country, followers_count, price_cents, verified, description, seller_id, status";

class FieldError extends PaymentError {
  constructor(public field: string, message: string) {
    super(message, 422);
  }
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const has = (body: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(body, key);

/** Validates admin input. On update only the fields present are changed; a blank password keeps the current one. */
function parseListing(body: Record<string, unknown>, mode: "create" | "update") {
  const out: Record<string, unknown> = {};
  const need = (key: string) => mode === "create" || has(body, key);

  if (need("platform")) {
    const v = text(body.platform, 30).toLowerCase();
    if (!PLATFORMS.some((p) => p.id === v)) throw new FieldError("platform", "Choose a platform");
    out.platform = v;
  }
  if (need("username")) {
    const v = text(body.username, 120).replace(/^@/, "");
    if (!v) throw new FieldError("username", "Username is required");
    out.username = v;
  }
  if (need("email")) {
    const v = text(body.email, 200);
    if (!EMAIL_RE.test(v)) throw new FieldError("email", "Enter a valid login email");
    out.email = v;
  }
  if (mode === "create" || text(body.password, 200)) {
    const v = text(body.password, 200);
    if (!v) throw new FieldError("password", "Password is required");
    out.password = v;
  }
  if (has(body, "recovery_email")) {
    const v = text(body.recovery_email, 200);
    if (v && !EMAIL_RE.test(v)) throw new FieldError("recovery_email", "Enter a valid recovery email");
    out.recovery_email = v || null;
  }
  if (has(body, "recovery_phone")) out.recovery_phone = text(body.recovery_phone, 40) || null;
  if (has(body, "two_factor_secret")) out.two_factor_secret = text(body.two_factor_secret, 500) || null;
  if (has(body, "description")) out.description = text(body.description, 2000) || null;
  if (has(body, "account_type")) {
    const v = text(body.account_type, 40).toLowerCase();
    if (v && !ACCOUNT_TYPES.some((t) => t.id === v)) throw new FieldError("account_type", "Choose an account type");
    out.account_type = v || null;
  }
  if (has(body, "country")) {
    const v = text(body.country, 10).toLowerCase();
    if (v && !COUNTRIES.some((c) => c.id === v)) throw new FieldError("country", "Choose a country");
    out.country = v || null;
  }
  if (has(body, "followers_count")) {
    const n = Number(String(body.followers_count ?? "").replace(/,/g, "") || 0);
    if (!Number.isFinite(n) || n < 0) throw new FieldError("followers_count", "Followers must be a positive number");
    out.followers_count = Math.floor(n);
  }
  if (has(body, "verified")) out.verified = Boolean(body.verified);
  if (has(body, "is_hot")) out.is_hot = Boolean(body.is_hot);
  if (need("price")) {
    const naira = Number(String(body.price ?? "").replace(/,/g, ""));
    if (!Number.isFinite(naira) || naira <= 0) throw new FieldError("price", "Enter a price greater than ₦0");
    if (naira > 50_000_000) throw new FieldError("price", "Price is too high");
    out.price_cents = Math.round(naira * 100);
  }
  if (need("status")) {
    const v = text(body.status, 20) || "available";
    if (!(LISTING_STATUSES as readonly string[]).includes(v)) throw new FieldError("status", "Choose a valid status");
    out.status = v;
  }
  if (has(body, "review_note")) out.review_note = text(body.review_note, 1000) || null;
  return out;
}

function dbError(error: { message?: string; code?: string }): never {
  console.error("[admin listings] database error:", error);
  // Admin-only endpoint: show the real reason so problems can actually be fixed.
  throw new PaymentError(`Database error: ${error.message ?? "unknown"}${error.code ? ` (${error.code})` : ""}`, 500);
}

function notifySeller(db: SupabaseClient, listing: ListingSummary & { seller_id?: string | null }, decision: "approved" | "rejected", note?: string | null) {
  if (!listing.seller_id) return;
  after(async () => {
    const seller = await userContact(db, listing.seller_id);
    if (!seller) return;
    const email = decision === "approved" ? listingApprovedEmail(listing, seller.name) : listingRejectedEmail(listing, seller.name, note);
    await sendEmail({ to: seller.email, ...email });
  });
}

/** All listings with their seller, newest first. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = createAdminClient();
    const { data: listings, error } = await db.from("accounts").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) dbError(error);

    const sellerIds = [...new Set((listings ?? []).map((l) => l.seller_id).filter(Boolean))];
    const { data: sellers } = sellerIds.length
      ? await db.from("profiles").select("id, full_name, email").in("id", sellerIds)
      : { data: [] as { id: string; full_name: string | null; email: string | null }[] };
    const byId = new Map((sellers ?? []).map((s) => [s.id, s]));

    return NextResponse.json({
      success: true,
      listings: (listings ?? []).map((l) => ({ ...l, seller: l.seller_id ? byId.get(l.seller_id) ?? null : null })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Admin creates a listing directly (live by default). */
export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json().catch(() => ({}));
    const values = parseListing(body, "create");
    const db = createAdminClient();
    const { data, error } = await db
      .from("accounts")
      .insert({ ...values, currency: "NGN", seller_id: admin.id, reviewed_at: new Date().toISOString() })
      .select("*")
      .single();
    if (error) dbError(error);
    return NextResponse.json({ success: true, listing: data });
  } catch (error) {
    return fieldAwareError(error);
  }
}

/** Edit a listing, or approve / reject it (status change from `pending`). */
export async function PATCH(request: Request) {
  try {
    await requireAdmin(request);
    const body = await request.json().catch(() => ({}));
    const id = text(body.id, 64);
    if (!id) throw new PaymentError("Listing id is required");

    const db = createAdminClient();
    const { data: before, error: readError } = await db.from("accounts").select(SUMMARY_COLUMNS).eq("id", id).maybeSingle();
    if (readError) dbError(readError);
    if (!before) throw new PaymentError("Listing not found", 404);

    const values = parseListing(body, "update");
    const decided = before.status === "pending" && (values.status === "available" || values.status === "removed");
    if (decided) values.reviewed_at = new Date().toISOString();
    if (Object.keys(values).length === 0) throw new PaymentError("Nothing to update");

    const { data: updated, error } = await db.from("accounts").update(values).eq("id", id).select("*").single();
    if (error) dbError(error);

    if (decided) {
      notifySeller(db, updated as ListingSummary & { seller_id: string | null }, values.status === "available" ? "approved" : "rejected", updated.review_note);
    }
    return NextResponse.json({ success: true, listing: updated, notified: decided && Boolean(before.seller_id) });
  } catch (error) {
    return fieldAwareError(error);
  }
}

/** Deletes a listing, or marks it removed if it already has orders (order history must stay intact). */
export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new PaymentError("Listing id is required");

    const db = createAdminClient();
    const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("account_id", id);
    if (count && count > 0) {
      const { error } = await db.from("accounts").update({ status: "removed" }).eq("id", id);
      if (error) dbError(error);
      return NextResponse.json({ success: true, removed: true });
    }
    const { error } = await db.from("accounts").delete().eq("id", id);
    if (error) dbError(error);
    return NextResponse.json({ success: true, deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}

function fieldAwareError(error: unknown) {
  if (error instanceof FieldError) {
    return NextResponse.json({ success: false, error: error.message, field: error.field }, { status: 422 });
  }
  return errorResponse(error);
}
