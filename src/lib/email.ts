import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountTypeName, compactNumber, country, formatNaira, platformName } from "@/lib/listings";
import { configuredSiteUrl } from "@/lib/payments/server";

/* ------------------------------------------------------------------ */
/* Transport (Resend REST API)                                         */
/* ------------------------------------------------------------------ */

interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

/** Sends an email through Resend and returns its id, or null. Never throws: a failed email must not break the request. */
export async function sendEmail(message: EmailMessage): Promise<string | null> {
  const key = process.env.RESEND_API_KEY;
  const to = (Array.isArray(message.to) ? message.to : [message.to]).filter(Boolean);
  if (!key) {
    console.warn(`[email] RESEND_API_KEY is not set, skipping "${message.subject}"`);
    return null;
  }
  if (to.length === 0) {
    console.warn(`[email] no recipients for "${message.subject}"`);
    return null;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "TrustedAccounts <onboarding@resend.dev>",
        to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        reply_to: message.replyTo || process.env.EMAIL_REPLY_TO || undefined,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[email] Resend rejected "${message.subject}" (${res.status}):`, await res.text().catch(() => ""));
      return null;
    }
    const json = (await res.json().catch(() => ({}))) as { id?: string };
    return json.id ?? null;
  } catch (error) {
    console.error(`[email] could not send "${message.subject}":`, error);
    return null;
  }
}

/** Who gets admin notifications: ADMIN_NOTIFICATION_EMAILS, or every admin profile. */
export async function adminRecipients(db: SupabaseClient): Promise<string[]> {
  const fromEnv = (process.env.ADMIN_NOTIFICATION_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (fromEnv.length) return fromEnv;

  const { data } = await db.from("profiles").select("email").eq("role", "admin");
  return (data ?? []).map((p) => p.email).filter((e): e is string => !!e);
}

/** A user's sign-in email and display name. */
export async function userContact(db: SupabaseClient, userId: string | null | undefined) {
  if (!userId) return null;
  const { data } = await db.auth.admin.getUserById(userId);
  const user = data?.user;
  if (!user?.email) return null;
  const meta = user.user_metadata as { full_name?: string } | undefined;
  return { email: user.email, name: meta?.full_name?.trim() || user.email.split("@")[0] };
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

export interface ListingSummary {
  id: string;
  platform: string;
  username: string;
  account_type?: string | null;
  country?: string | null;
  followers_count?: number | null;
  price_cents: number;
  verified?: boolean | null;
  description?: string | null;
}

const site = () =>
  configuredSiteUrl() ?? (process.env.NODE_ENV === "production" ? "https://www.trustedaccounts.tech" : "http://localhost:3000");

const esc = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function layout(opts: { preheader: string; eyebrow: string; title: string; body: string; cta?: { href: string; label: string } }) {
  const button = opts.cta
    ? `<tr><td style="padding:8px 32px 32px"><a href="${esc(opts.cta.href)}" style="display:inline-block;background:#1e65f3;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 22px;border-radius:10px">${esc(opts.cta.label)} &rarr;</a></td></tr>`
    : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#f1f4f9;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f4f9;padding:32px 12px">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 4px 16px;font-size:15px;font-weight:800;letter-spacing:-.02em;color:#0a2342">TrustedAccounts</td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0a2342;padding:28px 32px">
          <div style="font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#93b8fd">${esc(opts.eyebrow)}</div>
          <div style="margin-top:8px;font-size:22px;line-height:1.3;font-weight:800;letter-spacing:-.02em;color:#ffffff">${esc(opts.title)}</div>
        </td></tr>
        <tr><td style="padding:28px 32px 12px;font-size:14px;line-height:1.65;color:#334155">${opts.body}</td></tr>
        ${button}
      </table>
    </td></tr>
    <tr><td style="padding:18px 4px;font-size:12px;line-height:1.6;color:#64748b">
      You're receiving this because of activity on your TrustedAccounts account.<br>
      <a href="${esc(site())}" style="color:#64748b">${esc(site().replace(/^https?:\/\//, ""))}</a>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}

function detailsTable(listing: ListingSummary, extra: [string, string][] = []) {
  const c = country(listing.country);
  const rows: [string, string][] = [
    ["Platform", platformName(listing.platform)],
    ["Username", `@${listing.username.replace(/^@/, "")}`],
    ["Account type", accountTypeName(listing.account_type) ?? "—"],
    ["Country", c ? c.name : "—"],
    ["Followers", compactNumber(listing.followers_count)],
    ["Verified", listing.verified ? "Yes" : "No"],
    ["Price", formatNaira(listing.price_cents)],
    ...extra,
  ];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 8px;border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;overflow:hidden">
${rows
  .map(
    ([k, v], i) =>
      `<tr><td style="padding:10px 14px;font-size:12px;color:#64748b;width:38%;${i ? "border-top:1px solid #f1f5f9;" : ""}">${esc(k)}</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;${i ? "border-top:1px solid #f1f5f9;" : ""}">${esc(v)}</td></tr>`
  )
  .join("\n")}
</table>`;
}

const detailsText = (l: ListingSummary) =>
  [
    `Platform: ${platformName(l.platform)}`,
    `Username: @${l.username.replace(/^@/, "")}`,
    `Account type: ${accountTypeName(l.account_type) ?? "-"}`,
    `Country: ${country(l.country)?.name ?? "-"}`,
    `Followers: ${compactNumber(l.followers_count)}`,
    `Price: ${formatNaira(l.price_cents)}`,
  ].join("\n");

/** To the site owner/admins: a seller submitted a listing for review. Never includes credentials. */
export function newListingAdminEmail(listing: ListingSummary, seller: { name: string; email: string } | null) {
  const reviewUrl = `${site()}/admin/websites?tab=pending&listing=${listing.id}`;
  const sellerLine = seller ? `${esc(seller.name)} (<a href="mailto:${esc(seller.email)}" style="color:#1e65f3">${esc(seller.email)}</a>)` : "Unknown seller";
  const description = listing.description
    ? `<p style="margin:16px 0 0;padding:12px 14px;background:#f8fafc;border-radius:10px;font-size:13px;color:#475569;white-space:pre-wrap">${esc(listing.description)}</p>`
    : "";
  return {
    subject: `New listing to review: ${platformName(listing.platform)} @${listing.username.replace(/^@/, "")}`,
    html: layout({
      preheader: `${platformName(listing.platform)} account listed for ${formatNaira(listing.price_cents)} is waiting for review.`,
      eyebrow: "New listing · Pending review",
      title: `${platformName(listing.platform)} account submitted for sale`,
      body: `<p style="margin:0">Submitted by ${sellerLine}. It stays hidden from buyers until you approve it.</p>${detailsTable(listing)}${description}`,
      cta: { href: reviewUrl, label: "Review listing" },
    }),
    text: `A new listing is waiting for review.\n\nSeller: ${seller ? `${seller.name} <${seller.email}>` : "unknown"}\n${detailsText(listing)}\n\nReview it: ${reviewUrl}`,
    replyTo: seller?.email,
  };
}

/** To the seller: we received the listing. */
export function listingReceivedEmail(listing: ListingSummary, sellerName: string) {
  return {
    subject: "We received your listing",
    html: layout({
      preheader: "Our team is reviewing your account listing. We'll email you as soon as it's live.",
      eyebrow: "Listing received",
      title: `Thanks, ${sellerName}. Your listing is under review`,
      body: `<p style="margin:0">Our team checks every account before it goes on sale. Reviews usually take less than 24 hours, and we'll email you the moment buyers can see it.</p>${detailsTable(listing)}`,
      cta: { href: `${site()}/marketplace`, label: "Go to marketplace" },
    }),
    text: `Hi ${sellerName},\n\nWe received your listing and our team is reviewing it. We'll email you as soon as it's live.\n\n${detailsText(listing)}`,
  };
}

/** To the seller: the listing was approved and is now on sale. */
export function listingApprovedEmail(listing: ListingSummary, sellerName: string) {
  const url = `${site()}/marketplace?listing=${listing.id}`;
  return {
    subject: "Your listing is live on TrustedAccounts",
    html: layout({
      preheader: `Your ${platformName(listing.platform)} account is approved and available to buyers now.`,
      eyebrow: "Approved · Now on sale",
      title: "Good news: your listing is live",
      body: `<p style="margin:0">Hi ${esc(sellerName)}, your account passed review and is now available for purchase on the marketplace.</p>${detailsTable(listing)}`,
      cta: { href: url, label: "View your listing" },
    }),
    text: `Hi ${sellerName},\n\nYour listing passed review and is now available for purchase.\n\n${detailsText(listing)}\n\nView it: ${url}`,
  };
}

/** To the seller: the listing was not approved. */
export function listingRejectedEmail(listing: ListingSummary, sellerName: string, reason?: string | null) {
  const reasonBlock = reason
    ? `<p style="margin:16px 0 0;padding:12px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;font-size:13px;color:#991b1b;white-space:pre-wrap"><strong>Reason:</strong> ${esc(reason)}</p>`
    : "";
  return {
    subject: "Update on your TrustedAccounts listing",
    html: layout({
      preheader: "Your listing wasn't approved this time.",
      eyebrow: "Listing not approved",
      title: "We couldn't approve your listing",
      body: `<p style="margin:0">Hi ${esc(sellerName)}, after reviewing your ${esc(platformName(listing.platform))} account we weren't able to list it for sale.</p>${reasonBlock}${detailsTable(listing)}<p style="margin:12px 0 0">You're welcome to fix the issue and submit it again, or reply to this email if you have questions.</p>`,
      cta: { href: `${site()}/marketplace`, label: "Submit another listing" },
    }),
    text: `Hi ${sellerName},\n\nWe weren't able to approve your listing.${reason ? `\nReason: ${reason}` : ""}\n\n${detailsText(listing)}\n\nYou can fix the issue and submit it again, or reply to this email.`,
  };
}

/** To admins: a Trust Coin order was paid and needs manual fulfilment (send tokens from phone). */
export function trustCoinOrderEmail(
  order: { id: string; coin_type: string; amount: number | string; wallet_address: string; amount_kobo: number },
  buyer: { name: string; email: string } | null
) {
  const amount = Number(order.amount);
  const formattedAmount = `${coinAmount(amount)} ${order.coin_type}`;
  const paidNaira = formatNaira(order.amount_kobo);
  const buyerLine = buyer
    ? `${esc(buyer.name)} (<a href="mailto:${esc(buyer.email)}" style="color:#1e65f3">${esc(buyer.email)}</a>)`
    : "Unknown buyer";

  const rows: [string, string][] = [
    ["Coin", order.coin_type],
    ["Amount", formattedAmount],
    ["Destination wallet", order.wallet_address],
    ["Paid", paidNaira],
    ["Buyer", buyerLine],
    ["Order ID", order.id],
  ];
  const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 8px;border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;overflow:hidden">
${rows
  .map(
    ([k, v], i) =>
      `<tr><td style="padding:10px 14px;font-size:12px;color:#64748b;width:38%;${i ? "border-top:1px solid #f1f5f9;" : ""}">${esc(k)}</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;${i ? "border-top:1px solid #f1f5f9;" : ""}">${v}</td></tr>`
  )
  .join("\n")}
</table>`;

  return {
    subject: `Trust Coin order paid: ${formattedAmount} → ${order.wallet_address.slice(0, 8)}…`,
    html: layout({
      preheader: `${formattedAmount} paid with ${paidNaira}. Send the tokens to the wallet below.`,
      eyebrow: "Trust Coins · Paid · Needs fulfilment",
      title: "Send the tokens",
      body: `<p style="margin:0">A Trust Coin order was paid. Send <strong>${esc(formattedAmount)}</strong> to the destination wallet, then mark the order completed in the admin panel.</p>${table}`,
      cta: { href: `${site()}/admin`, label: "Open admin" },
    }),
    text: `Trust Coin order paid — send tokens manually.\n\nCoin: ${order.coin_type}\nAmount: ${formattedAmount}\nWallet: ${order.wallet_address}\nPaid: ${paidNaira}\nBuyer: ${buyer ? `${buyer.name} <${buyer.email}>` : "unknown"}\nOrder ID: ${order.id}`,
  };
}

function coinAmount(value: number) {
  return Number.isInteger(value) ? String(value) : value.toString();
}

/** To a user who asked to reset their password. The link signs them in once and opens /reset-password. */
export function passwordResetEmail(name: string, resetUrl: string) {
  return {
    subject: "Reset your TrustedAccounts password",
    html: layout({
      preheader: "Use this link to choose a new password. It expires in 1 hour.",
      eyebrow: "Password reset",
      title: "Choose a new password",
      body: `<p style="margin:0">Hi ${esc(name)}, we received a request to reset the password for your TrustedAccounts account. Click the button below to choose a new one. The link works once and expires in 1 hour.</p><p style="margin:14px 0 0;font-size:13px;color:#64748b">If you didn't ask for this, you can ignore this email. Your password won't change.</p>`,
      cta: { href: resetUrl, label: "Reset password" },
    }),
    text: `Hi ${name},\n\nWe received a request to reset your TrustedAccounts password. Open this link to choose a new one (it works once and expires in 1 hour):\n\n${resetUrl}\n\nIf you didn't ask for this, ignore this email. Your password won't change.`,
  };
}
