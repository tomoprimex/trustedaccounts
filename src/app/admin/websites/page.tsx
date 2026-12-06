"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, BadgeCheck, Check, Eye, EyeOff, Flame, Inbox, Loader2, Mail, MapPin, Pencil, Plus, Trash2, X } from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { Empty, PageHeader, SearchField, SkeletonRows, Status, Tabs, button, timeAgo, useToasts, type Tone } from "@/components/admin/ui";
import { PlatformLogo } from "@/components/platform-logo";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import {
  ACCOUNT_TYPES,
  COUNTRIES,
  PLATFORMS,
  accountTypeName,
  compactNumber,
  country,
  formatNaira,
  platformName,
  type ListingStatus,
} from "@/lib/listings";

/* ------------------------------------------------------------------ */
/* Types + API                                                         */
/* ------------------------------------------------------------------ */

interface Listing {
  id: string;
  platform: string;
  username: string;
  email: string;
  password?: string | null;
  recovery_email?: string | null;
  recovery_phone?: string | null;
  two_factor_secret?: string | null;
  followers_count?: number | null;
  verified?: boolean | null;
  is_hot?: boolean | null;
  account_type?: string | null;
  country?: string | null;
  price_cents: number;
  status: ListingStatus;
  description?: string | null;
  review_note?: string | null;
  created_at: string;
  seller_id?: string | null;
  seller?: { full_name: string | null; email: string | null } | null;
}

const ApiError = AdminApiError;

const api = <T = Record<string, unknown>,>(method: string, body?: unknown, query = "") => adminApi<T>(`listings${query}`, { method, body });

/* ------------------------------------------------------------------ */
/* Presentation helpers                                                */
/* ------------------------------------------------------------------ */

const STATUS: Record<ListingStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending review", tone: "amber" },
  available: { label: "Live", tone: "green" },
  reserved: { label: "Reserved", tone: "blue" },
  sold: { label: "Sold", tone: "gray" },
  removed: { label: "Removed", tone: "red" },
};

const TABS: { id: ListingStatus | "all"; label: string }[] = [
  { id: "pending", label: "Pending review" },
  { id: "available", label: "Live" },
  { id: "reserved", label: "Reserved" },
  { id: "sold", label: "Sold" },
  { id: "removed", label: "Removed" },
  { id: "all", label: "All" },
];

function StatusBadge({ status }: { status: ListingStatus }) {
  const s = STATUS[status] ?? STATUS.pending;
  return <Status tone={s.tone}>{s.label}</Status>;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function AdminListingsPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<ListingStatus | "all">("pending");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [editing, setEditing] = useState<Listing | "new" | null>(null);
  const [rejecting, setRejecting] = useState<Listing | null>(null);
  const [deleting, setDeleting] = useState<Listing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const { toast, toasts } = useToasts();

  const load = useCallback(async (applyUrl = false) => {
    try {
      const { listings } = await api<{ listings: Listing[] }>("GET");
      setListings(listings);
      setLoadError("");
      if (applyUrl) {
        const params = new URLSearchParams(window.location.search);
        const wanted = params.get("tab");
        const focus = params.get("listing");
        const focused = focus ? listings.find((l) => l.id === focus) : undefined;
        if (focused) {
          setTab(focused.status);
          setHighlight(focused.id);
        } else if (wanted && TABS.some((t) => t.id === wanted)) {
          setTab(wanted as ListingStatus);
        } else if (!listings.some((l) => l.status === "pending")) {
          setTab("available");
        }
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load listings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await load(true);
    })();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: listings.length };
    for (const l of listings) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [listings]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter(
      (l) =>
        (tab === "all" || l.status === tab) &&
        (platform === "all" || l.platform === platform) &&
        (!q ||
          [l.username, l.email, l.seller?.full_name, l.seller?.email].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [listings, tab, platform, query]);

  const replace = (updated: Listing) =>
    setListings((all) => all.map((l) => (l.id === updated.id ? { ...updated, seller: l.seller } : l)));

  async function approve(listing: Listing) {
    setBusyId(listing.id);
    try {
      const res = await api<{ listing: Listing; notified: boolean }>("PATCH", { id: listing.id, status: "available" });
      replace(res.listing);
      toast("success", res.notified ? `@${listing.username} is live. The seller has been emailed.` : `@${listing.username} is live.`);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not approve listing");
    } finally {
      setBusyId(null);
    }
  }

  async function reject(listing: Listing, note: string) {
    setBusyId(listing.id);
    try {
      const res = await api<{ listing: Listing; notified: boolean }>("PATCH", { id: listing.id, status: "removed", review_note: note });
      replace(res.listing);
      setRejecting(null);
      toast("success", res.notified ? "Listing rejected. The seller has been emailed." : "Listing rejected.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not reject listing");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(listing: Listing) {
    setBusyId(listing.id);
    try {
      const res = await api<{ removed?: boolean }>("DELETE", undefined, `?id=${encodeURIComponent(listing.id)}`);
      if (res.removed) {
        setListings((all) => all.map((l) => (l.id === listing.id ? { ...l, status: "removed" } : l)));
        toast("success", "This listing has orders, so it was marked as removed instead of deleted.");
      } else {
        setListings((all) => all.filter((l) => l.id !== listing.id));
        toast("success", "Listing deleted.");
      }
      setDeleting(null);
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not delete listing");
    } finally {
      setBusyId(null);
    }
  }

  function saved(listing: Listing, isNew: boolean, notified: boolean) {
    if (isNew) setListings((all) => [listing, ...all]);
    else replace(listing);
    setEditing(null);
    toast("success", isNew ? "Listing created." : notified ? "Changes saved. The seller has been emailed." : "Changes saved.");
  }

  return (
    <AdminLayout>
      <div>
        <PageHeader
          title="Listings"
          description="Review seller submissions and manage what buyers see on the marketplace."
          actions={
            <button onClick={() => setEditing("new")} className={button.primary}>
              <Plus size={16} /> New listing
            </button>
          }
        />

        <Tabs<ListingStatus | "all">
          label="Listing status"
          value={tab}
          onChange={setTab}
          tabs={TABS.map((t) => ({ id: t.id, label: t.label, count: counts[t.id] ?? 0, attention: t.id === "pending" }))}
        />

        {/* Toolbar */}
        <div className="flex flex-col gap-2 py-4 sm:flex-row">
          <SearchField value={query} onChange={setQuery} placeholder="Search by username, login email or seller" className="flex-1 sm:max-w-md" />
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="app-input px-3 sm:w-48" aria-label="Filter by platform">
            <option value="all">All platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* List */}
        <section>
          <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_110px_130px_250px] gap-4 border-b border-slate-200 pb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 xl:grid">
            <span>Account</span>
            <span>Details · seller</span>
            <span>Price</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>

          {loading ? (
            <SkeletonRows />
          ) : loadError ? (
            <Empty
              icon={<AlertCircle size={28} />}
              title="Couldn't load listings"
              text={loadError}
              action={
                <button onClick={() => load()} className={button.secondary}>
                  Try again
                </button>
              }
            />
          ) : visible.length === 0 ? (
            <Empty
              icon={<Inbox size={28} />}
              title={tab === "pending" && !query ? "You're all caught up" : "No listings here"}
              text={tab === "pending" && !query ? "New seller submissions will show up here for review." : "Try another tab, platform or search."}
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {visible.map((l) => (
                <ListingRow
                  key={l.id}
                  listing={l}
                  busy={busyId === l.id}
                  highlighted={highlight === l.id}
                  onApprove={() => approve(l)}
                  onReject={() => setRejecting(l)}
                  onEdit={() => setEditing(l)}
                  onDelete={() => setDeleting(l)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      <AnimatePresence>
        {editing && (
          <ListingEditor
            key={editing === "new" ? "new" : editing.id}
            listing={editing === "new" ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={saved}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {rejecting && (
          <RejectDialog listing={rejecting} busy={busyId === rejecting.id} onCancel={() => setRejecting(null)} onConfirm={(note) => reject(rejecting, note)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleting && (
          <Dialog onClose={() => setDeleting(null)} labelledBy="delete-title">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600">
                <Trash2 size={18} />
              </span>
              <div>
                <h3 id="delete-title" className="text-base font-bold text-slate-900">
                  Delete @{deleting.username}?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  If this listing has orders it will be marked as removed instead, so order history stays intact. Otherwise this can&apos;t be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setDeleting(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button
                onClick={() => remove(deleting)}
                disabled={busyId === deleting.id}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyId === deleting.id && <Loader2 size={14} className="animate-spin" />}
                Delete listing
              </button>
            </div>
          </Dialog>
        )}
      </AnimatePresence>

      {toasts}
    </AdminLayout>
  );
}

/* ------------------------------------------------------------------ */
/* Row                                                                 */
/* ------------------------------------------------------------------ */

function ListingRow({
  listing: l,
  busy,
  highlighted,
  onApprove,
  onReject,
  onEdit,
  onDelete,
}: {
  listing: Listing;
  busy: boolean;
  highlighted: boolean;
  onApprove: () => void;
  onReject: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const c = country(l.country);
  const type = accountTypeName(l.account_type);
  return (
    <li
      className={`grid grid-cols-1 gap-3 py-4 transition-colors xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_110px_130px_250px] xl:items-center xl:gap-4 ${
        highlighted ? "-mx-3 bg-blue-50/70 px-3" : ""
      }`}
    >
      {/* Account */}
      <div className="flex min-w-0 items-center gap-3">
        <PlatformLogo platform={l.platform} size="sm" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-slate-900">@{l.username}</p>
            {l.verified && <BadgeCheck size={15} className="shrink-0 text-blue-600" aria-label="Verified" />}
            {l.is_hot && <Flame size={14} className="shrink-0 text-orange-500" aria-label="Marked HOT" />}
          </div>
          <p className="truncate text-xs text-slate-500">
            {platformName(l.platform)} · {l.email}
          </p>
        </div>
        <div className="ml-auto xl:hidden">
          <StatusBadge status={l.status} />
        </div>
      </div>

      {/* Details + seller */}
      <div className="min-w-0 space-y-1 text-xs">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600">
          <span>{type ?? "Type not set"}</span>
          <span className="text-slate-300">•</span>
          <span className="inline-flex items-center gap-1"><MapPin size={12} className="text-slate-400" />{c ? c.name : "No country"}</span>
          <span className="text-slate-300">•</span>
          <span className="font-medium text-slate-700">{compactNumber(l.followers_count)} followers</span>
        </p>
        <p className="truncate text-slate-400">
          by <span className="font-medium text-slate-600">{l.seller?.full_name || l.seller?.email || "Admin"}</span> · {timeAgo(l.created_at)}
        </p>
      </div>

      {/* Price */}
      <p className="text-sm font-bold tabular-nums text-slate-900">{formatNaira(l.price_cents)}</p>

      {/* Status */}
      <div className="hidden xl:block">
        <StatusBadge status={l.status} />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 xl:justify-end">
        {l.status === "pending" && (
          <>
            <button onClick={onApprove} disabled={busy} className={button.approve}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              Approve
            </button>
            <button onClick={onReject} disabled={busy} className={button.reject}>
              <X size={13} />
              Reject
            </button>
          </>
        )}
        <button onClick={onEdit} className={button.ghost} aria-label={`Edit @${l.username}`} title="Edit">
          <Pencil size={14} /> Edit
        </button>
        <button onClick={onDelete} className={`${button.ghost} hover:!bg-rose-50 hover:!text-rose-600`} aria-label={`Delete @${l.username}`} title="Delete">
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Editor (slide-over)                                                 */
/* ------------------------------------------------------------------ */

function toForm(l: Listing | null) {
  return {
    platform: l?.platform ?? "instagram",
    username: l?.username ?? "",
    account_type: l?.account_type ?? "",
    country: l?.country ?? "",
    followers_count: l ? String(l.followers_count ?? 0) : "",
    verified: Boolean(l?.verified),
    is_hot: Boolean(l?.is_hot),
    price: l ? String(l.price_cents / 100) : "",
    description: l?.description ?? "",
    email: l?.email ?? "",
    password: "",
    recovery_email: l?.recovery_email ?? "",
    recovery_phone: l?.recovery_phone ?? "",
    two_factor_secret: l?.two_factor_secret ?? "",
    status: (l?.status ?? "available") as ListingStatus,
  };
}

function ListingEditor({
  listing,
  onClose,
  onSaved,
}: {
  listing: Listing | null;
  onClose: () => void;
  onSaved: (listing: Listing, isNew: boolean, notified: boolean) => void;
}) {
  const [form, setForm] = useState(() => toForm(listing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [showSecrets, setShowSecrets] = useState(false);
  const isNew = !listing;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose, saving]);

  const set = <K extends keyof ReturnType<typeof toForm>>(key: K, value: ReturnType<typeof toForm>[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (error?.field === key || (key === "price" && error?.field === "price")) setError(null);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form, ...(isNew ? {} : { id: listing!.id }) };
      const res = await api<{ listing: Listing; notified?: boolean }>(isNew ? "POST" : "PATCH", payload);
      onSaved(res.listing, isNew, Boolean(res.notified));
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, field: err.field } : { message: "Could not save listing" });
      setSaving(false);
    }
  }

  const fieldError = (name: string) => (error?.field === name ? error.message : undefined);
  const approving = listing?.status === "pending" && form.status === "available";

  return (
    <div className="fixed inset-0 z-[70]">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={() => !saving && onClose()} />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 32, stiffness: 320 }}
        className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <PlatformLogo platform={form.platform} size="sm" />
          <div className="min-w-0 flex-1">
            <h2 id="editor-title" className="truncate text-base font-bold text-slate-900">
              {isNew ? "New listing" : `Edit @${listing!.username}`}
            </h2>
            {!isNew && (
              <div className="mt-0.5">
                <StatusBadge status={listing!.status} />
              </div>
            )}
          </div>
          <button onClick={onClose} disabled={saving} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40" aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <form id="listing-form" onSubmit={submit} className="flex-1 space-y-7 overflow-y-auto px-5 py-6">
          {error && !error.field && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span className="break-words">{error.message}</span>
            </div>
          )}

          <Section title="Listing" hint="What buyers see on the marketplace.">
            <Field label="Platform" error={fieldError("platform")}>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS.map((p) => {
                  const active = form.platform === p.id;
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => set("platform", p.id)}
                      title={p.name}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-semibold transition ${
                        active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                      }`}
                    >
                      <PlatformLogo platform={p.id} size="xs" className="!rounded-full !shadow-none !ring-0" />
                      {p.name.split(" ")[0]}
                    </button>
                  );
                })}
              </div>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Username" error={fieldError("username")}>
                <input className="app-input w-full px-3" value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="@handle" required />
              </Field>
              <Field label="Price (₦)" error={fieldError("price")}>
                <input className="app-input w-full px-3" inputMode="decimal" value={form.price} onChange={(e) => set("price", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="10,000" required />
              </Field>
              <Field label="Account type" error={fieldError("account_type")}>
                <select className="app-input w-full px-3" value={form.account_type} onChange={(e) => set("account_type", e.target.value)}>
                  <option value="">Not set</option>
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Country" error={fieldError("country")}>
                <select className="app-input w-full px-3" value={form.country} onChange={(e) => set("country", e.target.value)}>
                  <option value="">Not set</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Followers" error={fieldError("followers_count")}>
                <input className="app-input w-full px-3" inputMode="numeric" value={form.followers_count} onChange={(e) => set("followers_count", e.target.value.replace(/[^\d,]/g, ""))} placeholder="0" />
              </Field>
              <Field label="Status" error={fieldError("status")}>
                <select className="app-input w-full px-3" value={form.status} onChange={(e) => set("status", e.target.value as ListingStatus)}>
                  {(Object.keys(STATUS) as ListingStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS[s].label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {approving && (
              <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                <Mail size={14} /> Saving as Live will email the seller that their listing was approved.
              </p>
            )}

            <div className="divide-y divide-slate-100 border-y border-slate-100">
              <Toggle checked={form.verified} onChange={(v) => set("verified", v)} label="Verified account" hint="Shows a blue check next to the listing" icon={<BadgeCheck size={16} className="text-blue-600" />} />
              <Toggle checked={form.is_hot} onChange={(v) => set("is_hot", v)} label="Mark as HOT" hint="Adds a HOT badge and highlights the listing" icon={<Flame size={16} className="text-orange-500" />} />
            </div>

            <Field label="Description" optional>
              <textarea className="app-input w-full resize-none px-3 py-2.5" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Anything buyers should know" />
            </Field>
          </Section>

          <Section
            title="Login details"
            hint="Only shown to the buyer after payment."
            action={
              <button type="button" onClick={() => setShowSecrets((s) => !s)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700">
                {showSecrets ? <EyeOff size={14} /> : <Eye size={14} />}
                {showSecrets ? "Hide" : "Show"}
              </button>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Login email" error={fieldError("email")}>
                <input className="app-input w-full px-3" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} required />
              </Field>
              <Field label="Password" error={fieldError("password")} hint={isNew ? undefined : "Leave blank to keep the current password"}>
                <input
                  className="app-input w-full px-3"
                  type={showSecrets ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  placeholder={isNew ? "" : "••••••••"}
                  required={isNew}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Recovery email" optional error={fieldError("recovery_email")}>
                <input className="app-input w-full px-3" type="email" value={form.recovery_email} onChange={(e) => set("recovery_email", e.target.value)} />
              </Field>
              <Field label="Recovery phone" optional>
                <input className="app-input w-full px-3" type="tel" value={form.recovery_phone} onChange={(e) => set("recovery_phone", e.target.value)} />
              </Field>
            </div>
            <Field label="2FA secret / backup codes" optional>
              <input className="app-input w-full px-3 font-mono" type={showSecrets ? "text" : "password"} value={form.two_factor_secret} onChange={(e) => set("two_factor_secret", e.target.value)} autoComplete="off" />
            </Field>
          </Section>
        </form>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button type="button" onClick={onClose} disabled={saving} className={button.secondary}>
            Cancel
          </button>
          <button type="submit" form="listing-form" disabled={saving} className={`${button.primary} min-w-[130px]`}>
            {saving && <Loader2 size={15} className="animate-spin" />}
            {isNew ? "Create listing" : "Save changes"}
          </button>
        </footer>
      </motion.aside>
    </div>
  );
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3 border-b border-slate-100 pb-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, error, hint, optional, children }: { label: string; error?: string; hint?: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
        {label}
        {optional && <span className="font-normal text-slate-400">(optional)</span>}
      </span>
      <div className={error ? "[&_.app-input]:border-rose-400 [&_.app-input]:ring-2 [&_.app-input]:ring-rose-500/10" : ""}>{children}</div>
      {error ? <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}

function Toggle({ checked, onChange, label, hint, icon }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 py-3 text-left"
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-slate-800">{label}</span>
        <span className="block text-[11px] text-slate-500">{hint}</span>
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-blue-600" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-glass shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Dialogs                                                             */
/* ------------------------------------------------------------------ */

function Dialog({ children, onClose, labelledBy }: { children: React.ReactNode; onClose: () => void; labelledBy: string }) {
  return (
    <div className="fixed inset-0 z-[75] grid place-items-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97 }}
        className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        {children}
      </motion.div>
    </div>
  );
}

function RejectDialog({ listing, busy, onCancel, onConfirm }: { listing: Listing; busy: boolean; onCancel: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <Dialog onClose={onCancel} labelledBy="reject-title">
      <h3 id="reject-title" className="text-base font-bold text-slate-900">
        Reject @{listing.username}?
      </h3>
      <p className="mt-1 text-sm text-slate-600">The listing stays hidden from buyers and the seller gets an email.</p>
      <label className="mt-4 block">
        <span className="mb-1.5 block text-xs font-semibold text-slate-700">
          Reason for the seller <span className="font-normal text-slate-400">(optional)</span>
        </span>
        <textarea
          autoFocus
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. The login details didn't work, please check them and resubmit."
          className="app-input w-full resize-none px-3 py-2.5"
        />
      </label>
      <div className="mt-6 flex justify-end gap-2">
        <button onClick={onCancel} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          Cancel
        </button>
        <button
          onClick={() => onConfirm(note)}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
        >
          {busy && <Loader2 size={14} className="animate-spin" />}
          Reject listing
        </button>
      </div>
    </Dialog>
  );
}
