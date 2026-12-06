import "server-only";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { getRequestUser, isAdmin, PaymentError } from "./server";
import { adminTokenFromRequest, verifyAdminToken } from "@/lib/admin-session";

export function errorResponse(error: unknown) {
  if (error instanceof PaymentError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  }
  console.error("[api] unexpected error:", error);
  return NextResponse.json({ success: false, error: "Something went wrong. Please try again." }, { status: 500 });
}

export function parseProvider(value: unknown) {
  if (value === "ercas") return "ercas" as const;
  if (value === "paystack" || value === "card" || value === undefined) return "paystack" as const;
  throw new PaymentError("Unsupported payment method");
}

/**
 * Resolves the signed-in user and rejects anyone who isn't an admin with a live admin session
 * (email + password re-entered at /admin/login within the last few hours).
 */
export async function requireAdmin(request: Request): Promise<User> {
  const user = await getRequestUser(request);
  if (!user) throw new PaymentError("Please sign in", 401);
  if (!(await isAdmin(user.id))) throw new PaymentError("Admins only", 403);
  if (!(await verifyAdminToken(adminTokenFromRequest(request), user.id))) {
    throw new PaymentError("Your admin session has expired. Sign in again at /admin/login.", 401);
  }
  return user;
}
