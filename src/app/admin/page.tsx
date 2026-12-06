"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Check } from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { Empty, Metrics, PageHeader, SectionTitle, SkeletonRows, Status, naira, timeAgo, type Tone } from "@/components/admin/ui";
import { PlatformLogo } from "@/components/platform-logo";
import { adminApi } from "@/lib/admin-api";
import { platformName } from "@/lib/listings";

interface Overview {
  totals: {
    totalRevenue: number;
    revenue30d: number;
    orders: number;
    pendingOrders: number;
    pendingListings: number;
    liveListings: number;
    soldListings: number;
    pendingDeposits: number;
    users: number;
  };
  months: { label: string; total: number }[];
  recentOrders: {
    id: string;
    order_number: string;
    amount_cents: number;
    status: string;
    created_at: string;
    customer: { full_name: string | null; email: string | null } | null;
    account: { platform: string; username: string } | null;
  }[];
  queue: { id: string; platform: string; username: string; price_cents: number; created_at: string }[];
}

const ORDER_TONE: Record<string, Tone> = { completed: "green", pending: "amber", processing: "blue", failed: "red", refunded: "gray" };

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        setData(await adminApi<Overview>("overview"));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load overview");
      }
    })();
  }, []);

  const t = data?.totals;
  const attention = t
    ? [
        { n: t.pendingListings, label: t.pendingListings === 1 ? "listing waiting for review" : "listings waiting for review", href: "/admin/websites?tab=pending" },
        { n: t.pendingOrders, label: t.pendingOrders === 1 ? "order awaiting approval" : "orders awaiting approval", href: "/admin/orders" },
        { n: t.pendingDeposits, label: t.pendingDeposits === 1 ? "deposit to confirm" : "deposits to confirm", href: "/admin/deposits" },
      ].filter((a) => a.n > 0)
    : [];
  const max = Math.max(1, ...(data?.months.map((m) => m.total) ?? [0]));

  return (
    <AdminLayout>
      <PageHeader title="Overview" description={new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" })} />

      {error ? (
        <Empty icon={<AlertCircle size={28} />} title="Couldn't load the overview" text={error} />
      ) : !data || !t ? (
        <SkeletonRows rows={6} />
      ) : (
        <div className="space-y-12">
          {/* Needs attention */}
          <section>
            {attention.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Check size={16} className="text-emerald-600" /> Nothing needs your attention right now.
              </p>
            ) : (
              <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-8">
                {attention.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="group inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      <strong className="font-bold text-slate-900 tabular-nums">{a.n}</strong> {a.label}
                      <ArrowRight size={14} className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Metrics
            items={[
              { label: "Revenue", value: naira(t.totalRevenue), hint: "All time" },
              { label: "Last 30 days", value: naira(t.revenue30d), hint: "Revenue" },
              { label: "Orders", value: t.orders.toLocaleString(), hint: `${t.soldListings} accounts sold` },
              { label: "Live listings", value: t.liveListings.toLocaleString(), hint: "On the marketplace" },
              { label: "Users", value: t.users.toLocaleString(), hint: "Registered" },
            ]}
          />

          {/* Revenue by month */}
          <section>
            <SectionTitle title="Revenue, last 6 months" />
            <div className="flex h-44 items-end gap-3 sm:gap-6">
              {data.months.map((m, i) => {
                const current = i === data.months.length - 1;
                return (
                  <div key={m.label + i} className="flex h-full flex-1 flex-col justify-end gap-2">
                    <span className="text-center text-[11px] font-semibold tabular-nums text-slate-500">{m.total ? naira(m.total) : ""}</span>
                    <div
                      className={`mx-auto w-full max-w-[72px] rounded-t-md ${current ? "bg-blue-600" : "bg-slate-200"}`}
                      style={{ height: `${Math.max((m.total / max) * 100, m.total ? 4 : 1.5)}%` }}
                      title={`${m.label}: ${naira(m.total)}`}
                    />
                    <span className={`text-center text-xs ${current ? "font-semibold text-slate-900" : "text-slate-400"}`}>{m.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            {/* Recent orders */}
            <section>
              <SectionTitle
                title="Recent orders"
                action={
                  <Link href="/admin/orders" className="text-xs font-semibold text-blue-600 hover:underline">
                    View all
                  </Link>
                }
              />
              {data.recentOrders.length === 0 ? (
                <p className="border-t border-slate-200 py-6 text-sm text-slate-500">No orders yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 border-t border-slate-200">
                  {data.recentOrders.map((o) => (
                    <li key={o.id} className="flex items-center gap-3 py-3">
                      <PlatformLogo platform={o.account?.platform} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{o.customer?.full_name || o.customer?.email || "Customer"}</p>
                        <p className="truncate text-xs text-slate-500">
                          {o.account ? `${platformName(o.account.platform)} @${o.account.username}` : o.order_number} · {timeAgo(o.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold tabular-nums text-slate-900">{naira(o.amount_cents)}</p>
                        <Status tone={ORDER_TONE[o.status] ?? "gray"}>{o.status.charAt(0).toUpperCase() + o.status.slice(1)}</Status>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Review queue */}
            <section>
              <SectionTitle
                title="Review queue"
                count={t.pendingListings}
                action={
                  <Link href="/admin/websites?tab=pending" className="text-xs font-semibold text-blue-600 hover:underline">
                    Open
                  </Link>
                }
              />
              {data.queue.length === 0 ? (
                <p className="border-t border-slate-200 py-6 text-sm text-slate-500">No listings waiting for review.</p>
              ) : (
                <ul className="divide-y divide-slate-100 border-t border-slate-200">
                  {data.queue.map((l) => (
                    <li key={l.id}>
                      <Link href={`/admin/websites?listing=${l.id}`} className="flex items-center gap-3 py-3 hover:bg-slate-50/70">
                        <PlatformLogo platform={l.platform} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">@{l.username}</p>
                          <p className="text-xs text-slate-500">
                            {platformName(l.platform)} · {timeAgo(l.created_at)}
                          </p>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-slate-900">{naira(l.price_cents)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
