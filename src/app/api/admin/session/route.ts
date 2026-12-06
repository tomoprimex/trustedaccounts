import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ADMIN_COOKIE, adminCookieOptions, createAdminToken } from "@/lib/admin-session";

export const dynamic = "force-dynamic";

// Brute-force protection: 5 failed attempts per IP or per email locks sign-in for 15 minutes.
// In-memory, so it is per server instance; Supabase Auth adds its own rate limits on top.
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

function locked(key: string) {
  const entry = failures.get(key);
  if (!entry) return false;
  if (entry.until && entry.until < Date.now()) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(key: string) {
  const entry = failures.get(key) ?? { count: 0, until: 0 };
  entry.count += 1;
  entry.until = Date.now() + LOCK_MS;
  failures.set(key, entry);
}

const GENERIC = "Incorrect email or password.";

/** Admin sign-in: email + password, admin role required. Issues the admin session cookie. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const keys = [`ip:${ip}`, `email:${email}`];

  if (keys.some(locked)) {
    return NextResponse.json({ success: false, error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!email || !password) {
    return NextResponse.json({ success: false, error: "Enter your email and password." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  let isAdmin = false;
  if (!error && data.user) {
    const { data: profile } = await createAdminClient().from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    isAdmin = profile?.role === "admin";
    if (!isAdmin) await supabase.auth.signOut();
  }

  if (!isAdmin || !data.user) {
    keys.forEach(recordFailure);
    // Slow down guessing and never reveal whether the email exists or just isn't an admin.
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ success: false, error: GENERIC }, { status: 401 });
  }

  keys.forEach((k) => failures.delete(k));
  const response = NextResponse.json({ success: true });
  response.cookies.set(ADMIN_COOKIE, await createAdminToken(data.user.id), adminCookieOptions());
  return response;
}

/** Admin sign-out: clears the admin session and the Supabase session. */
export async function DELETE() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const response = NextResponse.json({ success: true });
  response.cookies.set(ADMIN_COOKIE, "", adminCookieOptions(0));
  return response;
}
