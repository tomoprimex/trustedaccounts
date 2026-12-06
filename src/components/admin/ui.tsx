"use client";

// Shared building blocks for the admin console. The visual language is deliberately flat:
// no cards-inside-cards, no gradients, no glows. Structure comes from typography, spacing and
// hairline dividers; colour is reserved for status and primary actions.

import { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Search, X, XCircle } from "lucide-react";

/* ---------------- Page header ---------------- */

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ---------------- Metrics: one row, hairline separators, no boxes ---------------- */

export function Metrics({ items }: { items: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "warning" }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-y-5 border-y border-slate-200 py-5 md:flex md:divide-x md:divide-slate-200">
      {items.map((m) => (
        <div key={m.label} className="min-w-0 pr-4 md:flex-1 md:px-6 md:first:pl-0">
          <dt className="text-xs font-medium text-slate-500">{m.label}</dt>
          <dd className={`mt-1 truncate text-2xl font-extrabold tracking-tight tabular-nums ${m.tone === "warning" ? "text-amber-600" : "text-slate-900"}`}>{m.value}</dd>
          {m.hint && <dd className="mt-0.5 truncate text-xs text-slate-400">{m.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

/* ---------------- Section heading ---------------- */

export function SectionTitle({ title, action, count }: { title: string; action?: React.ReactNode; count?: number }) {
  return (
    <div className="flex items-center justify-between gap-3 pb-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        {title}
        {count !== undefined && <span className="text-xs font-semibold text-slate-400 tabular-nums">{count}</span>}
      </h2>
      {action}
    </div>
  );
}

/* ---------------- Underline tabs ---------------- */

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number; attention?: boolean }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} className="flex min-w-max gap-6 border-b border-slate-200">
        {tabs.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.id)}
              className={`relative -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 pb-3 pt-1 text-sm font-semibold transition-colors ${
                active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className={`text-xs tabular-nums ${t.attention && t.count > 0 ? "font-bold text-amber-600" : "font-medium text-slate-400"}`}>{t.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Search field ---------------- */

export function SearchField({ value, onChange, placeholder, className = "" }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{placeholder}</span>
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="app-input w-full pl-9 pr-3" />
    </label>
  );
}

/* ---------------- Status: coloured dot + text ---------------- */

const TONES = {
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-rose-500",
  blue: "bg-sky-500",
  gray: "bg-slate-400",
} as const;
export type Tone = keyof typeof TONES;

export function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-700">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONES[tone]}`} />
      {children}
    </span>
  );
}

/* ---------------- Table ---------------- */

export const table = {
  wrap: "-mx-4 overflow-x-auto sm:mx-0",
  table: "w-full min-w-[640px] text-left text-sm",
  th: "border-b border-slate-200 px-4 pb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 first:pl-4 sm:first:pl-0 last:pr-4 sm:last:pr-0",
  tr: "border-b border-slate-100 last:border-0 transition-colors hover:bg-slate-50/70",
  td: "px-4 py-3.5 align-middle first:pl-4 sm:first:pl-0 last:pr-4 sm:last:pr-0",
};

/* ---------------- Buttons ---------------- */

export const button = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60",
  ghost: "inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50",
  approve: "inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60",
  reject: "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60",
  danger: "inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60",
};

/* ---------------- Empty / loading ---------------- */

export function Empty({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      {icon && <span className="mb-3 text-slate-300">{icon}</span>}
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-xs text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-4">
          <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-100" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-1/5 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-3 w-16 animate-pulse rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

/* ---------------- Toasts ---------------- */

type ToastItem = { id: number; tone: "success" | "error"; text: string };

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (tone: ToastItem["tone"], text: string) => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t, { id, tone, text }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss]
  );
  const view = (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(92vw,380px)] flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="pointer-events-auto flex items-start gap-3 rounded-xl bg-[#0f172a] p-3.5 text-sm text-white shadow-xl"
          >
            {t.tone === "success" ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-400" /> : <XCircle size={17} className="mt-0.5 shrink-0 text-rose-400" />}
            <p className="flex-1 text-white/90">{t.text}</p>
            <button onClick={() => dismiss(t.id)} className="text-white/50 hover:text-white" aria-label="Dismiss">
              <X size={15} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
  return { toast, toasts: view };
}

/* ---------------- Formatting ---------------- */

export const naira = (kobo: number | null | undefined) => `₦${((kobo || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

export const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
  if (mins < 60 * 24 * 30) return `${Math.round(mins / 1440)}d ago`;
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
