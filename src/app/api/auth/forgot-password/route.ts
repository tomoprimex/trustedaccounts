import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/payments/server";
import { passwordResetEmail, sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

// Password reset emails are sent through Resend (support@trustedaccounts.tech) instead of
// Supabase's built-in mailer, which is heavily rate-limited and often never arrives.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_COOLDOWN_MS = 60 * 1000; // one email per address per minute
const IP_LIMIT = 10; // per hour
const recentByEmail = new Map<string, number>();
const recentByIp = new Map<string, number[]>();

function throttled(email: string, ip: string) {
  const now = Date.now();
  const last = recentByEmail.get(email);
  if (last && now - last < EMAIL_COOLDOWN_MS) return true;
  const hits = (recentByIp.get(ip) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  if (hits.length >= IP_LIMIT) return true;
  hits.push(now);
  recentByIp.set(ip, hits);
  recentByEmail.set(email, now);
  return false;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ success: false, error: "Enter a valid email address." }, { status: 400 });
  }

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (throttled(email, ip)) {
    return NextResponse.json({ success: false, error: "Please wait a minute before requesting another link." }, { status: 429 });
  }

  // Same answer whether or not the account exists, so nobody can probe which emails are registered.
  const ok = NextResponse.json({ success: true });

  const db = createAdminClient();
  const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
  const token = data?.properties?.hashed_token;
  if (error || !token || !data.user) {
    if (error && !/not.?found|no user/i.test(error.message)) console.error("[forgot-password] generateLink failed:", error.message);
    return ok;
  }

  const resetUrl = `${siteUrl(request)}/auth/confirm?token_hash=${encodeURIComponent(token)}&type=recovery&next=/reset-password`;
  const meta = data.user.user_metadata as { full_name?: string } | undefined;
  const name = meta?.full_name?.trim() || email.split("@")[0];
  const id = await sendEmail({ to: email, ...passwordResetEmail(name, resetUrl) });
  if (!id) {
    return NextResponse.json({ success: false, error: "We couldn't send the email right now. Please try again shortly." }, { status: 502 });
  }
  return ok;
}
