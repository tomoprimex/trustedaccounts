import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorResponse, requireAdmin } from "@/lib/payments/route-helpers";

export const dynamic = "force-dynamic";

/** Everything the admin overview needs, computed server-side with the service role. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = createAdminClient();

    const since = new Date();
    since.setMonth(since.getMonth() - 5, 1);
    since.setHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const count = (table: string, filter?: (q: any) => any) => {
      let q = db.from(table).select("id", { count: "exact", head: true });
      if (filter) q = filter(q);
      return q.then((r: { count: number | null }) => r.count ?? 0);
    };

    const [revenueRows, orders, pendingOrders, pendingListings, liveListings, soldListings, pendingDeposits, users, recentOrders, queue] = await Promise.all([
      db.from("revenue").select("amount_cents, date, created_at").then((r) => r.data ?? []),
      count("orders"),
      count("orders", (q) => q.eq("status", "pending")),
      count("accounts", (q) => q.eq("status", "pending")),
      count("accounts", (q) => q.eq("status", "available")),
      count("accounts", (q) => q.eq("status", "sold")),
      count("deposits", (q) => q.eq("status", "pending")),
      count("profiles"),
      db
        .from("orders")
        .select("id, order_number, amount_cents, status, payment_method, created_at, customer:profiles!orders_customer_id_fkey(full_name, email), account:accounts!orders_account_id_fkey(platform, username)")
        .order("created_at", { ascending: false })
        .limit(6)
        .then((r) => r.data ?? []),
      db
        .from("accounts")
        .select("id, platform, username, price_cents, created_at")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(5)
        .then((r) => r.data ?? []),
    ]);

    let totalRevenue = 0;
    let revenue30d = 0;
    const months: { key: string; label: string; total: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString("en-NG", { month: "short" }), total: 0 });
    }
    for (const r of revenueRows as { amount_cents: number | null; date: string | null; created_at?: string | null }[]) {
      const amount = r.amount_cents || 0;
      const when = new Date(r.date || r.created_at || 0);
      totalRevenue += amount;
      if (when >= thirtyDaysAgo) revenue30d += amount;
      const bucket = months.find((m) => m.key === `${when.getFullYear()}-${when.getMonth()}`);
      if (bucket) bucket.total += amount;
    }

    return NextResponse.json({
      success: true,
      totals: { totalRevenue, revenue30d, orders, pendingOrders, pendingListings, liveListings, soldListings, pendingDeposits, users },
      months: months.map(({ label, total }) => ({ label, total })),
      recentOrders,
      queue,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
