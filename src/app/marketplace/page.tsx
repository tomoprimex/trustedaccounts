"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  Lock,
  MailCheck,
  MapPin,
  MessageCircle,
  SearchX,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Tag,
  Users,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { PlatformLogo } from "@/components/platform-logo";
import { CheckoutModal } from "@/components/payment/checkout-modal";
import { getMarketplaceAccounts } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/client";
import {
  ACCOUNT_TYPES,
  COUNTRIES,
  PLATFORMS,
  accountTypeName,
  compactNumber,
  country,
  formatNaira,
  platformName,
} from "@/lib/listings";

const supabase = createClient();
const SUPPORT_URL = "https://wa.link/tr16oc";

interface MarketListing {
  id: string;
  platform: string;
  account_type?: string | null;
  country?: string | null;
  followers_count?: number | null;
  verified?: boolean | null;
  is_hot?: boolean | null;
  price_cents: number;
  description?: string | null;
  created_at: string;
}

const FOLLOWER_RANGES = [
  { id: "all", name: "Any followers", min: 0, max: Infinity },
  { id: "0-1k", name: "Under 1K", min: 0, max: 1_000 },
  { id: "1k-10k", name: "1K – 10K", min: 1_000, max: 10_000 },
  { id: "10k-100k", name: "10K – 100K", min: 10_000, max: 100_000 },
  { id: "100k-1m", name: "100K – 1M", min: 100_000, max: 1_000_000 },
  { id: "1m+", name: "1M+", min: 1_000_000, max: Infinity },
];

const SORTS = [
  { id: "featured", name: "Featured" },
  { id: "newest", name: "Newest" },
  { id: "price-asc", name: "Price: low to high" },
  { id: "price-desc", name: "Price: high to low" },
  { id: "followers", name: "Most followers" },
];

export default function MarketplacePage() {
  const [listings, setListings] = useState<MarketListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [platform, setPlatform] = useState("all");
  const [accountType, setAccountType] = useState("all");
  const [countryId, setCountryId] = useState("all");
  const [followers, setFollowers] = useState("all");
  const [sort, setSort] = useState("featured");
  const [checkout, setCheckout] = useState<MarketListing | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const platformRowRef = useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });

  const updateScrollEdges = () => {
    const el = platformRowRef.current;
    if (!el) return;
    setScrollEdges({
      left: el.scrollLeft > 2,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    });
  };

  const scrollPlatforms = (dir: 1 | -1) => {
    platformRowRef.current?.scrollBy({ left: dir * 340, behavior: "smooth" });
  };

  useEffect(() => {
    updateScrollEdges();
    window.addEventListener("resize", updateScrollEdges);
    return () => window.removeEventListener("resize", updateScrollEdges);
  }, [listings.length]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ data }, rows] = await Promise.all([supabase.auth.getUser(), getMarketplaceAccounts({ limit: 200 })]);
        if (cancelled) return;
        setSignedIn(Boolean(data.user));
        setListings((rows ?? []) as MarketListing[]);
        const params = new URLSearchParams(window.location.search);
        if (params.get("mode") === "sell") setMode("sell");
        const wanted = params.get("listing");
        if (wanted) setFocusId(wanted);
      } catch (error) {
        console.error("Error loading marketplace:", error);
        if (!cancelled) setLoadError("We couldn't load the marketplace. Please refresh to try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const range = FOLLOWER_RANGES.find((r) => r.id === followers) ?? FOLLOWER_RANGES[0];
    const rows = listings.filter((l) => {
      const f = l.followers_count || 0;
      return (
        (platform === "all" || l.platform === platform) &&
        (accountType === "all" || l.account_type === accountType) &&
        (countryId === "all" || l.country === countryId) &&
        f >= range.min &&
        f < range.max
      );
    });
    const by: Record<string, (a: MarketListing, b: MarketListing) => number> = {
      featured: (a, b) => Number(Boolean(b.is_hot)) - Number(Boolean(a.is_hot)) || +new Date(b.created_at) - +new Date(a.created_at),
      newest: (a, b) => +new Date(b.created_at) - +new Date(a.created_at),
      "price-asc": (a, b) => a.price_cents - b.price_cents,
      "price-desc": (a, b) => b.price_cents - a.price_cents,
      followers: (a, b) => (b.followers_count || 0) - (a.followers_count || 0),
    };
    return [...rows].sort(by[sort] ?? by.featured);
  }, [listings, platform, accountType, countryId, followers, sort]);

  const activeFilters = [accountType, countryId, followers].filter((v) => v !== "all").length + (platform !== "all" ? 1 : 0);
  const clearFilters = () => {
    setPlatform("all");
    setAccountType("all");
    setCountryId("all");
    setFollowers("all");
  };

  const platformCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const l of listings) c[l.platform] = (c[l.platform] ?? 0) + 1;
    return c;
  }, [listings]);

  function buy(listing: MarketListing) {
    if (!signedIn) {
      window.location.assign(`/login`);
      return;
    }
    setCheckout(listing);
  }

  return (
    <DashboardLayout>
      <div className="mx-auto min-w-0 max-w-6xl space-y-5">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="app-page-title flex items-center gap-2">
              <Store size={22} className="text-blue-600" /> Marketplace
            </h1>
            <p className="app-page-subtitle mt-1">Verified social media accounts, delivered instantly after payment.</p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-700"
            >
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#25D366] text-white">
                <MessageCircle size={12} strokeWidth={2.6} />
              </span>
              Customer care
            </a>
          </div>
        </header>

        {/* Buy / Sell */}
        <div role="tablist" aria-label="Marketplace mode" className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 sm:inline-grid sm:w-auto">
          {(["buy", "sell"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                mode === m ? "bg-ink-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {m === "buy" ? <ShoppingBag size={16} /> : <Tag size={16} />}
              {m === "buy" ? "Buy accounts" : "Sell an account"}
            </button>
          ))}
        </div>

        {mode === "buy" ? (
          <>
            {/* Filters */}
            <section className="app-surface space-y-4 p-4 sm:p-5">
              <div>
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Platform</p>
                <div className="relative">
                  <div
                    ref={platformRowRef}
                    onScroll={updateScrollEdges}
                    className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] scroll-smooth"
                  >
                    <PlatformChip active={platform === "all"} onClick={() => setPlatform("all")} label="All" count={listings.length} />
                    {PLATFORMS.map((p) => (
                      <PlatformChip
                        key={p.id}
                        active={platform === p.id}
                        onClick={() => setPlatform(p.id)}
                        label={p.name}
                        count={platformCounts[p.id] ?? 0}
                        logo={<PlatformLogo platform={p.id} size="sm" className="!h-6 !w-6 !rounded-md" />}
                      />
                    ))}
                  </div>
                  {scrollEdges.left && (
                    <button
                      onClick={() => scrollPlatforms(-1)}
                      aria-label="Scroll platforms left"
                      className="absolute left-0 top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <ChevronLeft size={16} strokeWidth={2.5} />
                    </button>
                  )}
                  {scrollEdges.right && (
                    <button
                      onClick={() => scrollPlatforms(1)}
                      aria-label="Scroll platforms right"
                      className="absolute right-0 top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <ChevronRight size={16} strokeWidth={2.5} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <FilterSelect label="Account type" value={accountType} onChange={setAccountType} options={[{ id: "all", name: "All types" }, ...ACCOUNT_TYPES]} />
                <FilterSelect label="Country" value={countryId} onChange={setCountryId} options={[{ id: "all", name: "All countries" }, ...COUNTRIES.map((c) => ({ id: c.id, name: c.name }))]} />
                <FilterSelect label="Followers" value={followers} onChange={setFollowers} options={FOLLOWER_RANGES} />
                <FilterSelect label="Sort by" value={sort} onChange={setSort} options={SORTS} />
              </div>
            </section>

            {/* Results header */}
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="text-sm text-slate-600">
                {loading ? (
                  "Loading accounts…"
                ) : (
                  <>
                    <span className="font-bold text-slate-900">{visible.length}</span> {visible.length === 1 ? "account" : "accounts"} available
                  </>
                )}
              </p>
              {activeFilters > 0 && (
                <button onClick={clearFilters} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50">
                  <SlidersHorizontal size={13} /> Clear {activeFilters} {activeFilters === 1 ? "filter" : "filters"}
                </button>
              )}
            </div>

            {/* Listings */}
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="app-surface flex items-center gap-4 p-4">
                    <div className="h-14 w-14 animate-pulse rounded-2xl bg-slate-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-40 animate-pulse rounded bg-slate-100" />
                      <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                    </div>
                    <div className="hidden h-10 w-28 animate-pulse rounded-xl bg-slate-100 sm:block" />
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <EmptyState icon={<AlertCircle size={22} />} title="Something went wrong" text={loadError} />
            ) : visible.length === 0 ? (
              <EmptyState
                icon={<SearchX size={22} />}
                title="No accounts match these filters"
                text="Try a different platform or widen your filters. New accounts are added every day."
                action={
                  activeFilters > 0 ? (
                    <button onClick={clearFilters} className="rounded-xl bg-ink-900 px-4 py-2 text-xs font-semibold text-white hover:bg-ink-800">
                      Clear filters
                    </button>
                  ) : null
                }
              />
            ) : (
              <ul className="space-y-3">
                {visible.map((l, i) => (
                  <ListingCard key={l.id} listing={l} index={i} focused={focusId === l.id} onBuy={() => buy(l)} />
                ))}
              </ul>
            )}

            {/* Trust strip */}
            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              <Trust icon={<ShieldCheck size={18} />} title="Verified before listing" text="Every account is checked by our team." />
              <Trust icon={<Lock size={18} />} title="Secure checkout" text="Paystack, Ercas Pay or your wallet." />
              <Trust icon={<CheckCircle2 size={18} />} title="Instant delivery" text="Login details appear in My Accounts." />
            </div>
          </>
        ) : (
          <SellPanel signedIn={signedIn} />
        )}
      </div>

      {checkout && (
        <CheckoutModal
          account={{ id: checkout.id, platform: platformName(checkout.platform), price_cents: checkout.price_cents }}
          onPurchased={(id) => setListings((all) => all.filter((l) => l.id !== id))}
          onClose={() => setCheckout(null)}
        />
      )}
    </DashboardLayout>
  );
}

/* ------------------------------------------------------------------ */
/* Buy view pieces                                                     */
/* ------------------------------------------------------------------ */

function PlatformChip({ active, onClick, label, count, logo }: { active: boolean; onClick: () => void; label: string; count: number; logo?: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
        active ? "border-ink-900 bg-ink-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
      }`}
    >
      {logo}
      {label}
      <span className={`rounded-md px-1.5 py-0.5 text-[10px] ${active ? "bg-glass/20 text-white" : "bg-slate-100 text-slate-500"}`}>{count}</span>
    </button>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: readonly { id: string; name: string }[] }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="app-input w-full px-3 font-medium">
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ListingCard({ listing: l, index, focused, onBuy }: { listing: MarketListing; index: number; focused: boolean; onBuy: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const c = country(l.country);
  const type = accountTypeName(l.account_type);

  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focused]);

  return (
    <motion.li
      ref={ref}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.03 }}
      className={`group relative overflow-hidden rounded-2xl border bg-white transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgb(15_35_65/0.10)] ${
        focused ? "border-blue-400 ring-4 ring-blue-500/15" : l.is_hot ? "border-orange-200" : "border-slate-200"
      }`}
    >
      {l.is_hot && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-orange-400 to-rose-500" />}

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-4 sm:p-5 md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:gap-x-6">
        {/* Logo + type */}
        <PlatformLogo platform={l.platform} size="lg" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-bold tracking-tight text-slate-900">{type ? `${type} account` : `${platformName(l.platform)} account`}</h3>
            {l.verified && <BadgeCheck size={17} className="shrink-0 text-blue-600" aria-label="Verified" />}
            {l.is_hot && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm shadow-orange-500/30">
                <Flame size={11} strokeWidth={2.6} aria-hidden /> Hot
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-500">{platformName(l.platform)}</p>
        </div>

        {/* Country + followers: side by side on mobile, their own columns on desktop */}
        <div className="col-span-2 grid grid-cols-2 gap-4 md:contents">
        <Stat label="Country">
          {c ? (
            <>
              <MapPin size={14} className="text-slate-400" /> {c.name}
            </>
          ) : (
            <><MapPin size={14} className="text-slate-400" /> <span className="text-slate-500">Worldwide</span></>
          )}
        </Stat>

        {/* Followers */}
        <Stat label="Followers">
          <Users size={14} className="text-slate-400" /> {compactNumber(l.followers_count)}
        </Stat>
        </div>

        {/* Price + buy */}
        <div className="col-span-2 flex items-center justify-between gap-4 border-t border-slate-100 pt-3 md:col-span-1 md:flex-col md:items-end md:border-0 md:pt-0">
          <p className="text-xl font-extrabold tabular-nums tracking-tight text-slate-900">{formatNaira(l.price_cents)}</p>
          <button
            onClick={onBuy}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/30 transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30"
          >
            Buy now <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </motion.li>
  );
}

function Stat({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-semibold text-slate-800">{children}</p>
    </div>
  );
}

function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="app-surface flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">{icon}</span>
      <p className="mt-1 text-sm font-bold text-slate-900">{title}</p>
      <p className="max-w-sm text-xs leading-5 text-slate-500">{text}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

function Trust({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/60 p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">{icon}</span>
      <div>
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <p className="text-xs text-slate-500">{text}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sell view                                                           */
/* ------------------------------------------------------------------ */

const EMPTY_SELL_FORM = {
  platform: "",
  username: "",
  accountType: "",
  country: "",
  followersCount: "",
  verified: false,
  price: "",
  description: "",
  email: "",
  password: "",
  recoveryEmail: "",
};

function SellPanel({ signedIn }: { signedIn: boolean | null }) {
  const [form, setForm] = useState(EMPTY_SELL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const set = <K extends keyof typeof EMPTY_SELL_FORM>(key: K, value: (typeof EMPTY_SELL_FORM)[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.platform) {
      setError("Choose the platform of the account you're selling");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) throw new Error(result.error || "Could not submit your listing");
      setDone(true);
      setForm(EMPTY_SELL_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your listing");
    } finally {
      setSubmitting(false);
    }
  }

  if (signedIn === false) {
    return (
      <EmptyState
        icon={<Lock size={22} />}
        title="Sign in to sell an account"
        text="Create a free account or sign in to list your social media account on the marketplace."
        action={
          <Link href="/login" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            Sign in <ArrowRight size={15} />
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <AnimatePresence mode="wait">
        {done ? (
          <motion.section key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="app-surface flex flex-col items-center px-6 py-14 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
              <MailCheck size={28} />
            </span>
            <h2 className="mt-5 text-lg font-extrabold tracking-tight text-slate-900">Listing submitted for review</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">
              We&apos;ve sent you a confirmation email. Our team will review your account, usually within 24 hours, and email you as soon as it&apos;s live.
            </p>
            <button onClick={() => setDone(false)} className="mt-6 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              List another account
            </button>
          </motion.section>
        ) : (
          <motion.form key="form" onSubmit={submit} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="app-surface space-y-7 p-5 sm:p-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">List your account</h2>
              <p className="text-xs text-slate-500">Buyers see the platform, type, country, followers and price. Login details stay private until someone pays.</p>
            </div>

            {/* Platform */}
            <fieldset>
              <legend className="mb-2 text-xs font-semibold text-slate-700">Platform</legend>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {PLATFORMS.map((p) => {
                  const active = form.platform === p.id;
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => set("platform", p.id)}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition ${
                        active ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500/20" : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <PlatformLogo platform={p.id} size="sm" />
                      <span className="w-full truncate text-center text-[10px] font-medium text-slate-600">{p.name.split(" ")[0]}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Account details */}
            <div className="grid gap-4 sm:grid-cols-2">
              <SellField label="Username">
                <input className="app-input w-full px-3" value={form.username} onChange={(e) => set("username", e.target.value)} placeholder="@handle" required />
              </SellField>
              <SellField label="Followers">
                <input className="app-input w-full px-3" inputMode="numeric" value={form.followersCount} onChange={(e) => set("followersCount", e.target.value.replace(/[^\d,]/g, ""))} placeholder="e.g. 12,500" required />
              </SellField>
              <SellField label="Account type">
                <select className="app-input w-full px-3" value={form.accountType} onChange={(e) => set("accountType", e.target.value)} required>
                  <option value="">Select type</option>
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </SellField>
              <SellField label="Country">
                <select className="app-input w-full px-3" value={form.country} onChange={(e) => set("country", e.target.value)} required>
                  <option value="">Select country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </SellField>
              <SellField label="Asking price (₦)">
                <input className="app-input w-full px-3" inputMode="decimal" value={form.price} onChange={(e) => set("price", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="e.g. 25,000" required />
              </SellField>
              <div className="flex items-end">
                <label className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:border-slate-300">
                  <input type="checkbox" checked={form.verified} onChange={(e) => set("verified", e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-blue-600" />
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <BadgeCheck size={15} className="text-blue-600" /> Verified account
                  </span>
                </label>
              </div>
            </div>
            <SellField label="Description" optional>
              <textarea className="app-input w-full resize-none px-3 py-2.5" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Niche, audience, account age, anything that makes it valuable" />
            </SellField>

            {/* Credentials */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center gap-2">
                <Lock size={15} className="text-slate-500" />
                <p className="text-xs font-semibold text-slate-700">Login details</p>
                <span className="text-[11px] text-slate-500">· kept private, only revealed to the buyer after payment</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <SellField label="Login email">
                  <input className="app-input w-full px-3" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} required autoComplete="off" />
                </SellField>
                <SellField label="Password">
                  <div className="relative">
                    <input className="app-input w-full pl-3 pr-10" type={showPassword ? "text" : "password"} value={form.password} onChange={(e) => set("password", e.target.value)} required autoComplete="new-password" />
                    <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600" aria-label={showPassword ? "Hide password" : "Show password"}>
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </SellField>
                <SellField label="Recovery email" optional>
                  <input className="app-input w-full px-3" type="email" value={form.recoveryEmail} onChange={(e) => set("recoveryEmail", e.target.value)} autoComplete="off" />
                </SellField>
              </div>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-600/30 transition hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
              {submitting ? "Submitting…" : "Submit for review"}
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      <aside className="space-y-4">
        <div className="app-surface p-5">
          <h3 className="text-sm font-bold text-slate-900">How selling works</h3>
          <ol className="mt-4 space-y-4">
            {[
              ["Submit your account", "Share the details and your asking price."],
              ["We review it", "Our team checks the login, usually within 24 hours."],
              ["It goes live", "You get an email the moment buyers can see it."],
              ["Get paid", "We contact you once it sells."],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-blue-600 text-[11px] font-bold text-white">{i + 1}</span>
                <div>
                  <p className="text-xs font-semibold text-slate-800">{title}</p>
                  <p className="text-xs text-slate-500">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="app-surface flex items-center gap-3 p-4 transition hover:border-emerald-300">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#25D366] text-white">
            <MessageCircle size={18} />
          </span>
          <span className="flex-1">
            <span className="block text-sm font-semibold text-slate-900">Questions about selling?</span>
            <span className="block text-xs text-slate-500">Chat with us on WhatsApp</span>
          </span>
          <ArrowRight size={16} className="text-slate-400" />
        </a>
      </aside>
    </div>
  );
}

function SellField({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label} {optional && <span className="font-normal text-slate-400">(optional)</span>}
      </span>
      {children}
    </label>
  );
}

