import { createServerClient } from "@supabase/ssr";
import { NextResponse, NextRequest } from "next/server";

import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/admin-session";

const PROTECTED = ["/dashboard"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
          try {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          } catch {
            // Called from a Server Component; proxy handles refresh.
          }
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const redirectTo = (target: string) => {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  const isAdminArea = path === "/admin" || path.startsWith("/admin/");

  if (isAdminArea) {
    const isAdminLogin = path === "/admin/login";
    // Admin console: Supabase sign-in + admin role + a fresh admin session (password re-entered at /admin/login).
    let allowed = false;
    if (user) {
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      allowed = profile?.role === "admin" && (await verifyAdminToken(request.cookies.get(ADMIN_COOKIE)?.value, user.id));
    }
    if (isAdminLogin) {
      if (allowed) return redirectTo("/admin");
    } else if (!allowed) {
      return redirectTo("/admin/login");
    }
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  if (!user && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    return redirectTo("/login");
  }

  return response;
}
