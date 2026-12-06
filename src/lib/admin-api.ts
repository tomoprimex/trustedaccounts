"use client";

import { createClient } from "@/lib/supabase/client";

export class AdminApiError extends Error {
  constructor(message: string, public status: number, public field?: string) {
    super(message);
  }
}

/** Calls an /api/admin/* route with the signed-in admin's token. Sends to /admin/login if the admin session expired. */
export async function adminApi<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await createClient().auth.getSession();
  const res = await fetch(`/api/admin/${path}`, {
    method: init.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.href = "/admin/login";
  }
  if (!res.ok || !json.success) throw new AdminApiError(json.error || `Request failed (${res.status})`, res.status, json.field);
  return json as T;
}
