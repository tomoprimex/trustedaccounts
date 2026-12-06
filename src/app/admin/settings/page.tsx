"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, LogOut } from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { PageHeader, Status, button } from "@/components/admin/ui";
import { adminApi } from "@/lib/admin-api";
import { createClient } from "@/lib/supabase/client";

interface EmailSettings {
  configured: boolean;
  from: string | null;
  recipients: string[];
  recipientsFromEnv: boolean;
}

export default function AdminSettingsPage() {
  const [me, setMe] = useState<string | null>(null);
  const [email, setEmail] = useState<EmailSettings | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await createClient().auth.getUser();
      setMe(data.user?.email ?? null);
      try {
        const res = await adminApi<{ email: EmailSettings }>("settings");
        setEmail(res.email);
      } catch {
        // Shown as "unknown" below.
      }
    })();
  }, []);

  async function signOut() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => {});
    await createClient().auth.signOut();
    window.location.href = "/admin/login";
  }

  return (
    <AdminLayout>
      <PageHeader title="Settings" />

      <div className="divide-y divide-slate-200 border-t border-slate-200">
        <Row title="Admin account" description="The email and password used to sign in at /admin/login. Sessions end automatically after 8 hours.">
          <p className="text-sm text-slate-500">Signed in as</p>
          <p className="mt-0.5 font-semibold text-slate-900">{me ?? "…"}</p>
          <button onClick={signOut} className={`${button.secondary} mt-4`}>
            <LogOut size={15} /> Sign out of admin
          </button>
        </Row>

        <Row title="Change password" description="Use at least 10 characters. You'll stay signed in on this device.">
          <PasswordForm email={me} />
        </Row>

        <Row title="Email notifications" description="Sent through Resend. To change these addresses, edit the environment variables in your hosting dashboard and redeploy.">
          {!email ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : (
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-slate-500">Status</dt>
                <dd className="mt-1">{email.configured ? <Status tone="green">Sending enabled</Status> : <Status tone="red">RESEND_API_KEY is not set: no emails are sent</Status>}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Sent from</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{email.from || "Not set (EMAIL_FROM)"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">New listing alerts go to</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{email.recipients.length ? email.recipients.join(", ") : "Nobody"}</dd>
                <dd className="mt-0.5 text-xs text-slate-400">{email.recipientsFromEnv ? "From ADMIN_NOTIFICATION_EMAILS" : "ADMIN_NOTIFICATION_EMAILS is not set, so every admin account is used"}</dd>
              </div>
            </dl>
          )}
        </Row>
      </div>
    </AdminLayout>
  );
}

function Row({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-12">
      <div>
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function PasswordForm({ email }: { email: string | null }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    if (next.length < 10) return setResult({ ok: false, text: "The new password must be at least 10 characters." });
    if (next !== confirm) return setResult({ ok: false, text: "The new passwords don't match." });
    if (!email) return setResult({ ok: false, text: "Your session has expired. Sign in again." });

    setBusy(true);
    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current });
    if (authError) {
      setBusy(false);
      return setResult({ ok: false, text: "Your current password is incorrect." });
    }
    const { error } = await supabase.auth.updateUser({ password: next });
    setBusy(false);
    if (error) return setResult({ ok: false, text: error.message });
    setCurrent("");
    setNext("");
    setConfirm("");
    setResult({ ok: true, text: "Password changed." });
  }

  const type = show ? "text" : "password";
  return (
    <form onSubmit={submit} className="max-w-sm space-y-3">
      <Field label="Current password">
        <input type={type} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="app-input w-full px-3" required />
      </Field>
      <Field label="New password">
        <input type={type} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="app-input w-full px-3" required />
      </Field>
      <Field label="Confirm new password">
        <input type={type} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="app-input w-full px-3" required />
      </Field>
      <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800">
        {show ? <EyeOff size={14} /> : <Eye size={14} />} {show ? "Hide passwords" : "Show passwords"}
      </button>
      {result && (
        <p role="status" className={`flex items-center gap-2 text-sm font-medium ${result.ok ? "text-emerald-600" : "text-rose-600"}`}>
          {result.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} {result.text}
        </p>
      )}
      <div className="pt-1">
        <button type="submit" disabled={busy || !current || !next || !confirm} className={button.primary}>
          {busy && <Loader2 size={15} className="animate-spin" />} Update password
        </button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}
