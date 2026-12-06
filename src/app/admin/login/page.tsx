"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || "Sign-in failed. Try again.");
        setPassword("");
        setBusy(false);
        return;
      }
      // Pick up the new session in the browser client before entering the console.
      await createClient().auth.getSession();
      window.location.href = "/admin";
    } catch {
      setError("Network error. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden bg-[#0a2342] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-glass">
            <img src="/logo.png" alt="" className="h-8 w-8 object-contain" />
          </span>
          <span className="text-base font-extrabold tracking-tight">TrustedAccounts</span>
        </div>
        <div className="relative max-w-sm">
          <ShieldCheck size={28} strokeWidth={1.6} className="text-blue-300" />
          <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight">Restricted administration area</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/60">
            Only authorised administrators can sign in. Sessions expire automatically after 8 hours, and repeated failed attempts are locked out.
          </p>
        </div>
        <p className="relative text-xs text-white/40">&copy; {new Date().getFullYear()} TrustedAccounts</p>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-white">
              <LockKeyhole size={20} strokeWidth={2} />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Admin sign in</h1>
            <p className="mt-1.5 text-sm text-slate-500">Enter your administrator email and password.</p>
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Email</span>
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="app-input w-full px-3.5"
                placeholder="admin@example.com"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Password</span>
              <span className="relative block">
                <input
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="app-input w-full pl-3.5 pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-700"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>

            {error && (
              <p role="alert" className="flex items-start gap-2 text-sm font-medium text-red-600">
                <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !email || !password}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 size={17} className="animate-spin" /> : <>Sign in <ArrowRight size={16} /></>}
            </button>
          </form>

          <p className="mt-8 text-xs leading-relaxed text-slate-400">
            Not an administrator? <a href="/login" className="font-semibold text-blue-600 hover:underline">Go to customer sign in</a>
          </p>
        </div>
      </section>
    </main>
  );
}
