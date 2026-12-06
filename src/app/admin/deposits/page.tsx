"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Loader2, Wallet, X } from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { Empty, PageHeader, SearchField, SkeletonRows, Status, Tabs, button, naira, table, timeAgo, useToasts, type Tone } from "@/components/admin/ui";
import { getAllDeposits, updateDepositStatus } from "@/lib/supabase/queries";

interface Deposit {
  id: string;
  amount_cents: number;
  status: string;
  payment_method?: string | null;
  payment_reference?: string | null;
  created_at: string;
  profiles?: { email: string | null; full_name: string | null } | null;
}

const STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "amber" },
  completed: { label: "Credited", tone: "green" },
  failed: { label: "Failed", tone: "red" },
};

const METHOD: Record<string, string> = { paystack: "Paystack", card: "Card", ercas: "Ercaspay", transfer: "Bank transfer" };

type TabId = "pending" | "completed" | "failed" | "all";

export default function AdminDepositsPage() {
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabId>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const { toast, toasts } = useToasts();

  async function load(initial = false) {
    try {
      const data = ((await getAllDeposits()) ?? []) as Deposit[];
      setDeposits(data);
      setError("");
      if (initial && data.some((d) => d.status === "pending")) setTab("pending");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load deposits");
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
    const c: Record<string, number> = { all: deposits.length };
    for (const d of deposits) c[d.status] = (c[d.status] ?? 0) + 1;
    return c;
  }, [deposits]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deposits.filter(
      (d) =>
        (tab === "all" || d.status === tab) &&
        (!q || [d.profiles?.email, d.profiles?.full_name, d.payment_reference].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [deposits, tab, query]);

  async function decide(deposit: Deposit, status: "completed" | "failed") {
    setBusy(deposit.id);
    setConfirming(null);
    try {
      const res = await updateDepositStatus(deposit.id, status);
      toast("success", status === "completed" ? (res.message as string) || `${naira(deposit.amount_cents)} credited to the wallet.` : "Deposit marked as failed.");
      await load();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not update deposit");
    } finally {
      setBusy(null);
    }
  }

  return (
    <AdminLayout>
      <PageHeader title="Deposits" description="Wallet top-ups. Card payments are credited automatically; confirm anything still pending." />

      <Tabs<TabId>
        label="Deposit status"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "pending", label: "Pending", count: counts.pending ?? 0, attention: true },
          { id: "completed", label: "Credited", count: counts.completed ?? 0 },
          { id: "failed", label: "Failed", count: counts.failed ?? 0 },
          { id: "all", label: "All", count: counts.all },
        ]}
      />

      <div className="py-4">
        <SearchField value={query} onChange={setQuery} placeholder="Search email, name or reference" className="sm:max-w-md" />
      </div>

      {loading ? (
        <SkeletonRows />
      ) : error ? (
        <Empty icon={<AlertCircle size={28} />} title="Couldn't load deposits" text={error} action={<button className={button.secondary} onClick={() => load()}>Try again</button>} />
      ) : visible.length === 0 ? (
        <Empty icon={<Wallet size={28} />} title={tab === "pending" && !query ? "No deposits waiting" : "No deposits found"} />
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Customer</th>
                <th className={`${table.th} text-right`}>Amount</th>
                <th className={table.th}>Payment</th>
                <th className={table.th}>Reference</th>
                <th className={table.th}>Status</th>
                <th className={`${table.th} text-right`}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((d) => {
                const s = STATUS[d.status] ?? { label: d.status, tone: "gray" as Tone };
                return (
                  <tr key={d.id} className={table.tr}>
                    <td className={table.td}>
                      <p className="truncate font-medium text-slate-800">{d.profiles?.full_name || "Unknown"}</p>
                      <p className="truncate text-xs text-slate-500">{d.profiles?.email || "No email"}</p>
                    </td>
                    <td className={`${table.td} text-right font-bold tabular-nums text-slate-900`}>{naira(d.amount_cents)}</td>
                    <td className={table.td}>
                      <p className="text-slate-700">{METHOD[d.payment_method ?? ""] ?? (d.payment_method || "—")}</p>
                      <p className="text-xs text-slate-400">{timeAgo(d.created_at)}</p>
                    </td>
                    <td className={table.td}>
                      <code className="block max-w-[200px] truncate font-mono text-xs text-slate-500" title={d.payment_reference ?? ""}>
                        {d.payment_reference || "—"}
                      </code>
                    </td>
                    <td className={table.td}>
                      <Status tone={s.tone}>{s.label}</Status>
                    </td>
                    <td className={`${table.td} text-right`}>
                      {d.status === "pending" && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            className={button.approve}
                            disabled={busy === d.id}
                            onClick={() => (confirming === d.id ? decide(d, "completed") : setConfirming(d.id))}
                            onBlur={() => setConfirming((c) => (c === d.id ? null : c))}
                          >
                            {busy === d.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                            {confirming === d.id ? `Credit ${naira(d.amount_cents)}?` : "Confirm"}
                          </button>
                          <button className={button.reject} disabled={busy === d.id} onClick={() => decide(d, "failed")}>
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
