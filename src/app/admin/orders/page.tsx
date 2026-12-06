"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Inbox, Loader2, X } from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { Empty, PageHeader, SearchField, SkeletonRows, Status, Tabs, button, naira, table, timeAgo, useToasts, type Tone } from "@/components/admin/ui";
import { PlatformLogo } from "@/components/platform-logo";
import { getOrders, updateOrderStatus } from "@/lib/supabase/queries";
import { platformName } from "@/lib/listings";

interface Order {
  id: string;
  order_number: string;
  amount_cents: number;
  status: string;
  payment_method?: string | null;
  payment_reference?: string | null;
  notes?: string | null;
  created_at: string;
  customer?: { full_name: string | null; email: string | null } | null;
  account?: { platform: string; username: string } | null;
}

const STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "amber" },
  processing: { label: "Processing", tone: "blue" },
  completed: { label: "Completed", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  refunded: { label: "Refunded to wallet", tone: "gray" },
};

const METHOD: Record<string, string> = { wallet: "Wallet", paystack: "Paystack", card: "Card", ercas: "Ercaspay", transfer: "Bank transfer" };

type TabId = "pending" | "completed" | "failed" | "refunded" | "all";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabId>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const { toast, toasts } = useToasts();

  async function load(initial = false) {
    try {
      const data = ((await getOrders({ limit: 300 })) ?? []) as Order[];
      setOrders(data);
      setError("");
      if (initial && data.some((o) => o.status === "pending")) setTab("pending");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load orders");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    (async () => {
      await load(true);
    })();
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: orders.length };
    for (const o of orders) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter(
      (o) =>
        (tab === "all" || o.status === tab) &&
        (!q || [o.order_number, o.customer?.full_name, o.customer?.email, o.account?.username, o.payment_reference].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [orders, tab, query]);

  async function decide(order: Order, status: "completed" | "failed") {
    setBusy(order.id);
    try {
      const result = await updateOrderStatus(order.id, status);
      toast("success", status === "completed" ? result.message || "Order approved. The customer can now see the login details." : "Order rejected.");
      await load();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not update order");
    } finally {
      setBusy(null);
    }
  }

  return (
    <AdminLayout>
      <PageHeader title="Orders" description="Every purchase on the marketplace. Approve card or transfer payments that need a manual check." />

      <Tabs<TabId>
        label="Order status"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "pending", label: "Pending", count: counts.pending ?? 0, attention: true },
          { id: "completed", label: "Completed", count: counts.completed ?? 0 },
          { id: "failed", label: "Failed", count: counts.failed ?? 0 },
          { id: "refunded", label: "Refunded", count: counts.refunded ?? 0 },
          { id: "all", label: "All", count: counts.all },
        ]}
      />

      <div className="py-4">
        <SearchField value={query} onChange={setQuery} placeholder="Search order number, customer, account or reference" className="sm:max-w-md" />
      </div>

      {loading ? (
        <SkeletonRows />
      ) : error ? (
        <Empty icon={<AlertCircle size={28} />} title="Couldn't load orders" text={error} action={<button className={button.secondary} onClick={() => load()}>Try again</button>} />
      ) : visible.length === 0 ? (
        <Empty icon={<Inbox size={28} />} title={tab === "pending" && !query ? "No orders waiting for approval" : "No orders found"} text={query ? "Try a different search." : undefined} />
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Account</th>
                <th className={table.th}>Customer</th>
                <th className={`${table.th} text-right`}>Amount</th>
                <th className={table.th}>Payment</th>
                <th className={table.th}>Status</th>
                <th className={`${table.th} text-right`}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((o) => {
                const s = STATUS[o.status] ?? { label: o.status, tone: "gray" as Tone };
                return (
                  <tr key={o.id} className={table.tr}>
                    <td className={table.td}>
                      <div className="flex items-center gap-3">
                        <PlatformLogo platform={o.account?.platform} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{o.account ? `@${o.account.username}` : "Account removed"}</p>
                          <p className="truncate text-xs text-slate-500">
                            {o.account ? platformName(o.account.platform) : "—"} · {o.order_number}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={table.td}>
                      <p className="truncate font-medium text-slate-800">{o.customer?.full_name || "Unknown"}</p>
                      <p className="truncate text-xs text-slate-500">{o.customer?.email || "No email"}</p>
                    </td>
                    <td className={`${table.td} text-right font-bold tabular-nums text-slate-900`}>{naira(o.amount_cents)}</td>
                    <td className={table.td}>
                      <p className="text-slate-700">{METHOD[o.payment_method ?? ""] ?? (o.payment_method || "—")}</p>
                      <p className="text-xs text-slate-400">{timeAgo(o.created_at)}</p>
                    </td>
                    <td className={table.td}>
                      <Status tone={s.tone}>{s.label}</Status>
                      {o.notes && <p className="mt-0.5 max-w-[220px] truncate text-xs text-slate-400" title={o.notes}>{o.notes}</p>}
                    </td>
                    <td className={`${table.td} text-right`}>
                      {o.status === "pending" && (
                        <div className="inline-flex items-center gap-1">
                          <button className={button.approve} disabled={busy === o.id} onClick={() => decide(o, "completed")}>
                            {busy === o.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Approve
                          </button>
                          <button className={button.reject} disabled={busy === o.id} onClick={() => decide(o, "failed")}>
                            <X size={13} /> Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {toasts}
    </AdminLayout>
  );
}
