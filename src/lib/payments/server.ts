import "server-only";
import { randomUUID } from "crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import * as paystack from "@/lib/paystack";
import * as ercas from "@/lib/ercas";
import { priceTrustCoinOrder, type TrustCoinType } from "@/lib/trust-coins";

export type Provider = "paystack" | "ercas";
export type PaymentKind = "deposit" | "order" | "purchase" | "trust_coin";

export const MIN_DEPOSIT_KOBO = 100 * 100; // ₦100
export const MAX_DEPOSIT_KOBO = 5_000_000 * 100; // ₦5,000,000

export class PaymentError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/* ------------------------------------------------------------------ */
/* Auth + helpers                                                      */
/* ------------------------------------------------------------------ */

/** Resolves the signed-in user from the Supabase cookie session, or a Bearer token. */
export async function getRequestUser(request: Request): Promise<User | null> {
  const auth = request.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const anon = createSupabaseJsClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data } = await anon.auth.getUser(auth.slice(7));
    if (data.user) return data.user;
  }
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

/**
 * NEXT_PUBLIC_SITE_URL, unless it points at localhost while running in production
 * (a dev value copied into the hosting settings), in which case it is ignored.
 */
export function configuredSiteUrl() {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (!value) return null;
  if (process.env.NODE_ENV === "production" && /\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(value)) {
    console.warn(`[site-url] Ignoring NEXT_PUBLIC_SITE_URL=${value} in production. Set it to https://www.trustedaccounts.tech in your hosting settings.`);
    return null;
  }
  return value;
}

export function siteUrl(request?: Request) {
  // In development, send the gateway back to wherever the app is running (e.g. localhost),
  // not the production domain, which may be running different code.
  if (request && process.env.NODE_ENV !== "production") return new URL(request.url).origin;
  const fromEnv = configuredSiteUrl();
  if (fromEnv) return fromEnv;
  if (request) return new URL(request.url).origin;
  return "http://localhost:3000";
}

function customerName(user: User) {
  const meta = user.user_metadata as { full_name?: string } | undefined;
  return meta?.full_name?.trim() || user.email?.split("@")[0] || "Customer";
}

function newReference(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${randomUUID().replace(/-/g, "").slice(0, 10)}`.toUpperCase();
}

function orderNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `ORD-${date}-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

/* ------------------------------------------------------------------ */
/* Database functions (see supabase/migrations/20261206_*.sql)         */
/* Every money movement runs inside one Postgres transaction, so a     */
/* crash can never take money without delivering, and an account can   */
/* never be sold twice.                                                */
/* ------------------------------------------------------------------ */

const RPC_ERRORS: Record<string, [string, number]> = {
  INSUFFICIENT_FUNDS: ["Insufficient wallet balance", 400],
  ACCOUNT_NOT_FOUND: ["Account not found", 404],
  ACCOUNT_UNAVAILABLE: ["This account is no longer available", 409],
  INVALID_PRICE: ["This account has no valid price", 400],
};

async function callRpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (!error) return data as T;

  const known = Object.keys(RPC_ERRORS).find((code) => error.message?.includes(code));
  if (known) throw new PaymentError(RPC_ERRORS[known][0], RPC_ERRORS[known][1]);
  if (error.code === "PGRST202" || error.code === "42883") {
    console.error(`[payments] database function ${fn} is missing: run supabase/migrations/20261206_atomic_payments_and_listings.sql`);
    throw new PaymentError("Payments are temporarily unavailable. Please try again shortly.", 503);
  }
  throw error;
}

/* ------------------------------------------------------------------ */
/* Fulfilment (idempotent — safe to call from callback AND webhook)    */
/* ------------------------------------------------------------------ */

export type SettleOutcome =
  | { status: "success"; kind: PaymentKind; amountKobo: number }
  | { status: "refunded"; kind: PaymentKind; amountKobo: number }
  | { status: "pending" | "failed"; kind?: PaymentKind; amountKobo?: number; message?: string };

interface RpcOutcome {
  status: "success" | "refunded" | "pending" | "failed";
  amount?: number;
  message?: string;
}

function toOutcome(kind: PaymentKind, result: RpcOutcome): SettleOutcome {
  if (result.status === "success" || result.status === "refunded") {
    return { status: result.status, kind, amountKobo: result.amount ?? 0 };
  }
  return { status: result.status, kind, message: result.message };
}

/** Marks a deposit completed and credits the wallet in one transaction. */
export async function completeDeposit(db: SupabaseClient, depositId: string, paidKobo: number): Promise<SettleOutcome> {
  const result = await callRpc<RpcOutcome>(db, "complete_deposit", { p_deposit: depositId, p_paid: paidKobo });
  return toOutcome("deposit", result);
}

/** Emails the admin queue that a Trust Coin order was paid and needs manual fulfilment. */
async function notifyTrustCoinOrderPaid(db: SupabaseClient, orderId: string) {
  try {
    const { data: order } = await db
      .from("trust_coin_orders")
      .select("id, coin_type, amount, wallet_address, amount_kobo, user_id")
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return;
    const { sendEmail, trustCoinOrderEmail, adminRecipients, userContact } = await import("@/lib/email");
    const buyer = await userContact(db, order.user_id);
    const recipients = await adminRecipients(db);
    const message = trustCoinOrderEmail(order, buyer);
    await Promise.all(recipients.map((to) => sendEmail({ to, ...message })));
  } catch (emailError) {
    // Email failure must not fail the payment settlement.
    console.error("[payments] trust coin notification email failed:", emailError);
  }
}

/** Marks a Trust Coin order paid and notifies the admin to send the tokens. */
export async function settleTrustCoinOrder(db: SupabaseClient, orderId: string, paidKobo: number): Promise<SettleOutcome> {
  const { data: order } = await db
    .from("trust_coin_orders")
    .select("id, user_id, coin_type, amount, wallet_address, amount_kobo, status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return { status: "failed", kind: "trust_coin", message: "Order not found" };
  if (order.status === "paid" || order.status === "processing" || order.status === "completed") {
    return { status: "success", kind: "trust_coin", amountKobo: order.amount_kobo };
  }
  if (paidKobo < order.amount_kobo) {
    return { status: "failed", kind: "trust_coin", amountKobo: order.amount_kobo, message: "Underpaid" };
  }

  const { error } = await db
    .from("trust_coin_orders")
    .update({ status: "paid" })
    .eq("id", order.id)
    .eq("status", "pending");
  if (error) throw error;

  // Notify the admin queue: they send the tokens manually from their phone.
  await notifyTrustCoinOrderPaid(db, order.id);

  return { status: "success", kind: "trust_coin", amountKobo: order.amount_kobo };
}

/** Delivers a paid order, or credits the wallet if the account was sold in the meantime. */
export async function fulfillOrder(db: SupabaseClient, orderId: string, paidKobo: number): Promise<SettleOutcome> {
  const result = await callRpc<RpcOutcome>(db, "fulfill_order", { p_order: orderId, p_paid: paidKobo });
  return toOutcome("order", result);
}


export async function completeWebsitePurchase(db: SupabaseClient, purchaseId: string, paidKobo: number): Promise<SettleOutcome> {
  const { data: purchase } = await db.from("purchases").select("*").eq("id", purchaseId).maybeSingle();
  if (!purchase) return { status: "failed", message: "Purchase not found" };
  if (purchase.status === "paid") return { status: "success", kind: "purchase", amountKobo: purchase.amount_kobo };
  if (paidKobo < purchase.amount_kobo) return { status: "failed", kind: "purchase", message: "Underpaid" };
  await db.from("purchases").update({ status: "paid" }).eq("id", purchase.id).neq("status", "paid");
  return { status: "success", kind: "purchase", amountKobo: purchase.amount_kobo };
}

/* ------------------------------------------------------------------ */
/* Lookup + verify + settle                                            */
/* ------------------------------------------------------------------ */

interface PaymentRecord {
  kind: PaymentKind;
  id: string;
  userId: string;
  provider: Provider;
  providerReference: string;
}

/** Finds the deposit / order / website purchase that a gateway reference belongs to. */
export async function findRecordByReference(db: SupabaseClient, reference: string): Promise<PaymentRecord | null> {
  const { data: deposit } = await db
    .from("deposits")
    .select("id, user_id, payment_method, payment_reference")
    .eq("payment_reference", reference)
    .maybeSingle();
  if (deposit) {
    return {
      kind: "deposit",
      id: deposit.id,
      userId: deposit.user_id,
      provider: deposit.payment_method === "ercas" ? "ercas" : "paystack",
      providerReference: deposit.payment_reference,
    };
  }

  const { data: order } = await db
    .from("orders")
    .select("id, customer_id, payment_method, payment_reference")
    .eq("payment_reference", reference)
    .maybeSingle();
  if (order) {
    return {
      kind: "order",
      id: order.id,
      userId: order.customer_id,
      provider: order.payment_method === "ercas" ? "ercas" : "paystack",
      providerReference: order.payment_reference,
    };
  }

  for (const [column, provider] of [["paystack_reference", "paystack"], ["ercas_reference", "ercas"]] as const) {
    const { data: purchase } = await db.from("purchases").select("id, user_id").eq(column, reference).maybeSingle();
    if (purchase) {
      return { kind: "purchase", id: purchase.id, userId: purchase.user_id, provider, providerReference: reference };
    }
  }

  const { data: trustOrder } = await db
    .from("trust_coin_orders")
    .select("id, user_id, payment_method, payment_reference")
    .eq("payment_reference", reference)
    .maybeSingle();
  if (trustOrder) {
    return {
      kind: "trust_coin",
      id: trustOrder.id,
      userId: trustOrder.user_id,
      provider: trustOrder.payment_method === "ercas" ? "ercas" : "paystack",
      providerReference: trustOrder.payment_reference ?? reference,
    };
  }
  return null;
}

export async function findRecordById(db: SupabaseClient, kind: PaymentKind, id: string): Promise<PaymentRecord | null> {
  if (kind === "deposit") {
    const { data } = await db.from("deposits").select("id, user_id, payment_method, payment_reference").eq("id", id).maybeSingle();
    return data
      ? { kind, id: data.id, userId: data.user_id, provider: data.payment_method === "ercas" ? "ercas" : "paystack", providerReference: data.payment_reference }
      : null;
  }
  if (kind === "order") {
    const { data } = await db.from("orders").select("id, customer_id, payment_method, payment_reference").eq("id", id).maybeSingle();
    return data
      ? { kind, id: data.id, userId: data.customer_id, provider: data.payment_method === "ercas" ? "ercas" : "paystack", providerReference: data.payment_reference }
      : null;
  }
  if (kind === "trust_coin") {
    const { data } = await db
      .from("trust_coin_orders")
      .select("id, user_id, payment_method, payment_reference")
      .eq("id", id)
      .maybeSingle();
    return data
      ? { kind, id: data.id, userId: data.user_id, provider: data.payment_method === "ercas" ? "ercas" : "paystack", providerReference: data.payment_reference }
      : null;
  }
  const { data } = await db.from("purchases").select("id, user_id, paystack_reference, ercas_reference").eq("id", id).maybeSingle();
  if (!data) return null;
  return data.ercas_reference
    ? { kind, id: data.id, userId: data.user_id, provider: "ercas", providerReference: data.ercas_reference }
    : { kind, id: data.id, userId: data.user_id, provider: "paystack", providerReference: data.paystack_reference };
}

/** Verifies a record's payment with its gateway (the only source of truth) and fulfils it. */
export async function verifyAndSettle(db: SupabaseClient, record: PaymentRecord): Promise<SettleOutcome> {
  if (!record.providerReference) return { status: "pending", kind: record.kind, message: "Payment was not started" };

  let verified: { paid: boolean; amountKobo: number; status: string };
  try {
    verified =
      record.provider === "ercas"
        ? await ercas.verifyTransaction(record.providerReference)
        : await paystack.verifyTransaction(record.providerReference);
  } catch (error) {
    console.error(`[payments] verify failed for ${record.kind} ${record.id}:`, error);
    return { status: "pending", kind: record.kind, message: "We could not confirm this payment yet" };
  }

  if (!verified.paid) {
    const failed = ["failed", "abandoned", "reversed", "cancelled", "canceled", "declined"].includes(verified.status);
    if (failed) await markFailed(db, record);
    return { status: failed ? "failed" : "pending", kind: record.kind };
  }

  try {
    if (record.kind === "deposit") return await completeDeposit(db, record.id, verified.amountKobo);
    if (record.kind === "order") return await fulfillOrder(db, record.id, verified.amountKobo);
    if (record.kind === "trust_coin") return await settleTrustCoinOrder(db, record.id, verified.amountKobo);
    return await completeWebsitePurchase(db, record.id, verified.amountKobo);
  } catch (error) {
    // The settle step runs in a transaction, so nothing was half-applied: report pending and let
    // the callback page / webhook / reconcile retry.
    console.error(`[payments] settle failed for ${record.kind} ${record.id}:`, error);
    return { status: "pending", kind: record.kind, message: "We could not confirm this payment yet" };
  }
}

/**
 * Re-checks a user's recent pending deposits and orders with the gateway and settles any that
 * have been paid. Catches payments the callback page missed (slow bank transfers, closed tabs,
 * webhooks that never arrived).
 */
export async function reconcileUserPayments(userId: string) {
  const db = createAdminClient();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: deposits }, { data: orders }] = await Promise.all([
    db
      .from("deposits")
      .select("id, user_id, payment_method, payment_reference")
      .eq("user_id", userId)
      .eq("status", "pending")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10),
    db
      .from("orders")
      .select("id, customer_id, payment_method, payment_reference")
      .eq("customer_id", userId)
      .eq("status", "pending")
      .in("payment_method", ["paystack", "ercas"])
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const records: PaymentRecord[] = [
    ...(deposits ?? []).map((d) => ({
      kind: "deposit" as const,
      id: d.id,
      userId: d.user_id,
      provider: (d.payment_method === "ercas" ? "ercas" : "paystack") as Provider,
      providerReference: d.payment_reference,
    })),
    ...(orders ?? []).map((o) => ({
      kind: "order" as const,
      id: o.id,
      userId: o.customer_id,
      provider: (o.payment_method === "ercas" ? "ercas" : "paystack") as Provider,
      providerReference: o.payment_reference,
    })),
  ];

  const results = await Promise.all(
    records.map((record) => verifyAndSettle(db, record).catch(() => ({ status: "pending" as const })))
  );
  return { checked: records.length, settled: results.filter((r) => r.status === "success" || r.status === "refunded").length };
}

async function markFailed(db: SupabaseClient, record: PaymentRecord) {
  if (record.kind === "deposit") {
    await db.from("deposits").update({ status: "failed" }).eq("id", record.id).eq("status", "pending");
  } else if (record.kind === "order") {
    await db.from("orders").update({ status: "failed" }).eq("id", record.id).eq("status", "pending");
  } else if (record.kind === "trust_coin") {
    await db.from("trust_coin_orders").update({ status: "failed" }).eq("id", record.id).eq("status", "pending");
  }
}

/* ------------------------------------------------------------------ */
/* Checkout initialisation                                             */
/* ------------------------------------------------------------------ */

async function startGateway(opts: {
  provider: Provider;
  user: User;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  description: string;
  metadata: Record<string, unknown>;
}): Promise<{ checkoutUrl: string; providerReference: string }> {
  if (opts.provider === "ercas") {
    const result = await ercas.initializeTransaction({
      amountKobo: opts.amountKobo,
      paymentReference: opts.reference,
      customerName: customerName(opts.user),
      customerEmail: opts.user.email!,
      redirectUrl: opts.callbackUrl,
      description: opts.description,
      metadata: opts.metadata,
    });
    return { checkoutUrl: result.checkoutUrl, providerReference: result.transactionReference };
  }
  const result = await paystack.initializeTransaction({
    email: opts.user.email!,
    amountKobo: opts.amountKobo,
    reference: opts.reference,
    callbackUrl: opts.callbackUrl,
    metadata: opts.metadata,
  });
  return { checkoutUrl: result.authorization_url, providerReference: opts.reference };
}

function callbackUrl(base: string, provider: Provider, kind: PaymentKind, id: string) {
  // Path-based so whatever query string the gateway appends can't break it.
  return `${base}/payment/callback/${provider}/${kind}/${id}`;
}

export async function startDeposit(request: Request, user: User, provider: Provider, amountKobo: number) {
  if (!Number.isInteger(amountKobo) || amountKobo < MIN_DEPOSIT_KOBO || amountKobo > MAX_DEPOSIT_KOBO) {
    throw new PaymentError("Enter an amount between ₦100 and ₦5,000,000");
  }
  const db = createAdminClient();
  const reference = newReference("DEP");
  const { data: deposit, error } = await db
    .from("deposits")
    .insert({
      user_id: user.id,
      amount_cents: amountKobo,
      currency: "NGN",
      payment_method: provider === "ercas" ? "ercas" : "card",
      payment_reference: reference,
      status: "pending",
    })
    .select("id")
    .single();
  if (error || !deposit) {
    console.error("[payments] deposit insert failed:", error);
    throw new PaymentError("Could not create deposit", 500);
  }

  try {
    const started = await startGateway({
      provider,
      user,
      amountKobo,
      reference,
      callbackUrl: callbackUrl(siteUrl(request), provider, "deposit", deposit.id),
      description: "TrustedAccounts wallet top-up",
      metadata: { kind: "deposit", deposit_id: deposit.id, user_id: user.id },
    });
    if (started.providerReference !== reference) {
      await db.from("deposits").update({ payment_reference: started.providerReference }).eq("id", deposit.id);
    }
    return { checkoutUrl: started.checkoutUrl };
  } catch (err) {
    await db.from("deposits").update({ status: "failed" }).eq("id", deposit.id);
    console.error("[payments] gateway init failed:", err);
    throw new PaymentError("Payment provider is unavailable. Please try again or use another method.", 502);
  }
}

export async function startAccountCheckout(request: Request, user: User, provider: Provider, accountId: string) {
  const db = createAdminClient();
  const { data: account } = await db
    .from("accounts")
    .select("id, platform, username, price_cents, status")
    .eq("id", accountId)
    .maybeSingle();
  if (!account) throw new PaymentError("Account not found", 404);
  if (account.status !== "available") throw new PaymentError("This account is no longer available", 409);
  if (!account.price_cents || account.price_cents <= 0) throw new PaymentError("This account has no valid price", 400);

  const reference = newReference("ORD");
  const { data: order, error } = await db
    .from("orders")
    .insert({
      order_number: orderNumber(),
      customer_id: user.id,
      account_id: account.id,
      amount_cents: account.price_cents,
      currency: "NGN",
      status: "pending",
      delivery_status: "pending",
      payment_method: provider,
      payment_reference: reference,
    })
    .select("id")
    .single();
  if (error || !order) {
    console.error("[payments] order insert failed:", error);
    throw new PaymentError("Could not create order", 500);
  }

  try {
    const started = await startGateway({
      provider,
      user,
      amountKobo: account.price_cents,
      reference,
      callbackUrl: callbackUrl(siteUrl(request), provider, "order", order.id),
      description: `${account.platform} account @${account.username}`,
      metadata: { kind: "order", order_id: order.id, user_id: user.id },
    });
    if (started.providerReference !== reference) {
      await db.from("orders").update({ payment_reference: started.providerReference }).eq("id", order.id);
    }
    return { checkoutUrl: started.checkoutUrl };
  } catch (err) {
    await db.from("orders").update({ status: "failed" }).eq("id", order.id);
    console.error("[payments] gateway init failed:", err);
    throw new PaymentError("Payment provider is unavailable. Please try again or use another method.", 502);
  }
}

export async function startTrustCoinCheckout(
  request: Request,
  user: User,
  provider: Provider,
  input: { coinType: TrustCoinType; amount: number; walletAddress: string }
) {
  const { amountKobo } = priceTrustCoinOrder(input.coinType, input.amount);
  const walletAddress = input.walletAddress.trim();
  if (walletAddress.length < 20 || walletAddress.length > 128) {
    throw new PaymentError("Enter a valid wallet address");
  }

  const db = createAdminClient();
  const reference = newReference("TCOIN");
  const { data: order, error } = await db
    .from("trust_coin_orders")
    .insert({
      user_id: user.id,
      coin_type: input.coinType,
      amount: input.amount,
      wallet_address: walletAddress,
      amount_kobo: amountKobo,
      currency: "NGN",
      payment_method: provider,
      payment_reference: reference,
      status: "pending",
    })
    .select("id")
    .single();
  if (error || !order) {
    console.error("[payments] trust coin order insert failed:", error);
    throw new PaymentError("Could not create order", 500);
  }

  try {
    const started = await startGateway({
      provider,
      user,
      amountKobo,
      reference,
      callbackUrl: callbackUrl(siteUrl(request), provider, "trust_coin", order.id),
      description: `Trust Coins ${input.amount} ${input.coinType}`,
      metadata: { kind: "trust_coin", order_id: order.id, user_id: user.id, coin_type: input.coinType },
    });
    if (started.providerReference !== reference) {
      await db.from("trust_coin_orders").update({ payment_reference: started.providerReference }).eq("id", order.id);
    }
    return { checkoutUrl: started.checkoutUrl };
  } catch (err) {
    await db.from("trust_coin_orders").update({ status: "failed" }).eq("id", order.id);
    console.error("[payments] gateway init failed:", err);
    throw new PaymentError("Payment provider is unavailable. Please try again or use another method.", 502);
  }
}

/** Buys Trust Coins with the user's wallet balance. Debit and order happen in one DB transaction. */
export async function purchaseTrustCoinWithWallet(
  user: User,
  input: { coinType: TrustCoinType; amount: number; walletAddress: string }
) {
  const { amountKobo } = priceTrustCoinOrder(input.coinType, input.amount);
  const walletAddress = input.walletAddress.trim();
  if (walletAddress.length < 20 || walletAddress.length > 128) {
    throw new PaymentError("Enter a valid wallet address");
  }

  const db = createAdminClient();
  try {
    const result = await callRpc<{ order_id: string }>(db, "purchase_trust_coin_with_wallet", {
      p_user: user.id,
      p_coin_type: input.coinType,
      p_amount: input.amount,
      p_wallet_address: walletAddress,
      p_amount_kobo: amountKobo,
      p_reference: newReference("TCOIN"),
    });
    // The order is created already paid; tell the admin queue to fulfil it.
    await notifyTrustCoinOrderPaid(db, result.order_id);
    return { orderId: result.order_id };
  } catch (error) {
    if (error instanceof PaymentError) throw error;
    const message = error instanceof Error ? error.message : "";
    if (message.includes("INSUFFICIENT_FUNDS")) throw new PaymentError("Insufficient wallet balance", 400);
    throw error;
  }
}

export async function startWebsiteCheckout(request: Request, user: User, provider: Provider, websiteId: string) {
  const db = createAdminClient();
  const { data: website } = await db.from("websites").select("id, price_kobo, is_published").eq("id", websiteId).maybeSingle();
  if (!website || !website.is_published) throw new PaymentError("Website not found", 404);
  if (!website.price_kobo || website.price_kobo <= 0) throw new PaymentError("This item has no valid price", 400);

  const { data: existing } = await db
    .from("purchases")
    .select("id, status")
    .eq("user_id", user.id)
    .eq("website_id", website.id)
    .maybeSingle();
  if (existing?.status === "paid") throw new PaymentError("Already purchased", 409);

  const reference = newReference("WEB");
  let purchaseId = existing?.id as string | undefined;
  if (!purchaseId) {
    const { data, error } = await db
      .from("purchases")
      .insert({ user_id: user.id, website_id: website.id, status: "pending", amount_kobo: website.price_kobo })
      .select("id")
      .single();
    if (error || !data) throw new PaymentError("Could not create purchase", 500);
    purchaseId = data.id;
  }

  try {
    const started = await startGateway({
      provider,
      user,
      amountKobo: website.price_kobo,
      reference,
      callbackUrl: callbackUrl(siteUrl(request), provider, "purchase", purchaseId!),
      description: "TrustedAccounts website purchase",
      metadata: { kind: "purchase", purchase_id: purchaseId, user_id: user.id, website_id: String(website.id) },
    });
    const { error: refError } = await db
      .from("purchases")
      .update(
        provider === "ercas"
          ? { ercas_reference: started.providerReference, paystack_reference: null, status: "pending", amount_kobo: website.price_kobo }
          : { paystack_reference: started.providerReference, ercas_reference: null, status: "pending", amount_kobo: website.price_kobo }
      )
      .eq("id", purchaseId!);
    // Without the stored reference the payment could never be confirmed: don't send the user to pay.
    if (refError) throw refError;
    return { checkoutUrl: started.checkoutUrl };
  } catch (err) {
    console.error("[payments] gateway init failed:", err);
    throw new PaymentError("Payment provider is unavailable. Please try again.", 502);
  }
}

/* ------------------------------------------------------------------ */
/* Wallet purchase                                                     */
/* ------------------------------------------------------------------ */

/** Debit, order, sale and revenue happen in one database transaction: all or nothing. */
export async function purchaseWithWallet(user: User, accountId: string) {
  const db = createAdminClient();
  const result = await callRpc<{ order_id: string }>(db, "purchase_with_wallet", {
    p_user: user.id,
    p_account: accountId,
    p_order_number: orderNumber(),
    p_reference: newReference("WAL"),
  });
  return { orderId: result.order_id };
}

export async function isAdmin(userId: string) {
  const db = createAdminClient();
  const { data } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
  return data?.role === "admin";
}
