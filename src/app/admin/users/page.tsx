"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ShieldCheck, Users } from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { Empty, PageHeader, SearchField, SkeletonRows, Tabs, naira, shortDate, table } from "@/components/admin/ui";
import { getUsers } from "@/lib/supabase/queries";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone?: string | null;
  role: string | null;
  wallet_balance_cents?: number | null;
  created_at: string;
}

type TabId = "all" | "customer" | "seller" | "admin";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TabId>("all");

  useEffect(() => {
    (async () => {
      try {
        setUsers(((await getUsers({ limit: 1000 })) ?? []) as Profile[]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load users");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: users.length };
    for (const u of users) c[u.role || "customer"] = (c[u.role || "customer"] ?? 0) + 1;
    return c;
  }, [users]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(
      (u) => (tab === "all" || (u.role || "customer") === tab) && (!q || [u.full_name, u.email, u.phone].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [users, query, tab]);

  return (
    <AdminLayout>
      <PageHeader title="Users" description="Everyone with an account on TrustedAccounts." />

      <Tabs<TabId>
        label="Role"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "all", label: "All", count: counts.all },
          { id: "customer", label: "Customers", count: counts.customer ?? 0 },
          { id: "seller", label: "Sellers", count: counts.seller ?? 0 },
          { id: "admin", label: "Admins", count: counts.admin ?? 0 },
        ]}
      />

      <div className="py-4">
        <SearchField value={query} onChange={setQuery} placeholder="Search name, email or phone" className="sm:max-w-md" />
      </div>

      {loading ? (
        <SkeletonRows />
      ) : error ? (
        <Empty icon={<AlertCircle size={28} />} title="Couldn't load users" text={error} />
      ) : visible.length === 0 ? (
        <Empty icon={<Users size={28} />} title="No users found" text={query ? "Try a different search." : undefined} />
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Name</th>
                <th className={table.th}>Role</th>
                <th className={`${table.th} text-right`}>Wallet</th>
                <th className={`${table.th} text-right`}>Joined</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((u) => {
                const name = u.full_name?.trim() || u.email?.split("@")[0] || "Unknown";
                return (
                  <tr key={u.id} className={table.tr}>
                    <td className={table.td}>
                      <div className="flex items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold uppercase text-slate-600">{name.charAt(0)}</span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{name}</p>
                          <p className="truncate text-xs text-slate-500">
                            {u.email || "No email"}
                            {u.phone ? ` · ${u.phone}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={table.td}>
                      {u.role === "admin" ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                          <ShieldCheck size={14} /> Admin
                        </span>
                      ) : (
                        <span className="text-xs font-medium capitalize text-slate-600">{u.role || "customer"}</span>
                      )}
                    </td>
                    <td className={`${table.td} text-right tabular-nums text-slate-700`}>{naira(u.wallet_balance_cents)}</td>
                    <td className={`${table.td} text-right text-xs text-slate-500`}>{shortDate(u.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
