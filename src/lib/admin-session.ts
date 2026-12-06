// Admin console session: a short-lived, signed, httpOnly cookie issued only after the admin
// re-enters their email and password at /admin/login. It is checked in addition to the normal
// Supabase sign-in and the profiles.role = 'admin' check, by both the proxy and admin API routes.
// Uses Web Crypto so it works in the proxy and in route handlers alike.

export const ADMIN_COOKIE = "ta_admin";
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60; // 8 hours

type Payload = { uid: string; exp: number };

function secret() {
  const value = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value) throw new Error("ADMIN_SESSION_SECRET (or SUPABASE_SERVICE_ROLE_KEY) must be set");
  return value;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function key() {
  return crypto.subtle.importKey("raw", encoder.encode(`admin-session:${secret()}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function createAdminToken(uid: string) {
  const payload: Payload = { uid, exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_SECONDS };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), encoder.encode(body)));
  return `${body}.${toBase64Url(sig)}`;
}

/** Returns true only if the token is authentic, unexpired and belongs to `uid`. */
export async function verifyAdminToken(token: string | undefined | null, uid: string) {
  if (!token) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), fromBase64Url(sig), encoder.encode(body));
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as Payload;
    return payload.uid === uid && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function adminCookieOptions(maxAge = ADMIN_SESSION_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge,
  };
}

/** Reads the admin cookie from a raw Request (route handlers). */
export function adminTokenFromRequest(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.split(/;\s*/).find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(ADMIN_COOKIE.length + 1)) : null;
}
