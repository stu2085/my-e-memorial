"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

type Review = {
  reference: string; kind: string; memorial_id: number | null; full_name: string | null;
  original_plan: string; purchased_plan: string; plan: string | null;
  paid: number; refunded: number; payment_status: string | null; is_published: boolean;
  is_draft: boolean; can_restore: boolean;
};

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const button = "rounded-lg bg-teal-900 px-4 py-2 text-white disabled:opacity-50";

async function request(action: string, fields = {}) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in as an administrator to review refunds.");
  const response = await fetch("/api/admin/memorials", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token },
    body: JSON.stringify({ action, ...fields }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}

export default function RefundReviews({ onChange }: { onChange: () => void }) {
  const [rows, setRows] = useState<Review[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [intent, setIntent] = useState("");

  async function refresh(action?: string, fields?: object) {
    setBusy(true);
    setMessage("");
    let saved = "";
    try {
      if (action) {
        saved = (await request(action, fields)).message;
        if (action === "resolveRefund") onChange();
        else setIntent("");
      }
      setRows((await request("refunds")).reviews);
      setMessage(saved);
    } catch (error) {
      setRows(null);
      setMessage(saved + " " + (error instanceof Error ? error.message : "Refresh failed."));
    } finally {
      setBusy(false);
    }
  }

  return <section className="mb-8 rounded-xl border border-stone-300 bg-stone-50 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Refunds Requiring Review {rows && "(" + rows.length + ")"}</h2>
      <button className={button} disabled={busy} onClick={() => void refresh()}>
        {busy ? "Checking…" : rows ? "Refresh" : "Load refunds"}
      </button>
    </div>
    <p className="mt-2 text-sm">Issue refunds in Stripe. These controls only change memorial access. All content and payment records are preserved.</p>
    <p role="status" className="mt-2 font-medium">{message}</p>
    {rows?.length === 0 && <p>No refunds need review.</p>}
    {rows?.map(row => <form key={JSON.stringify(row)} className="mt-4 grid gap-3 rounded-lg border bg-white p-4"
      onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const decision = form.get("decision");
        const effect = decision === "retain" ? "Keep current access as an exception"
          : "Unpublish and save as a " + (decision === "restore" ? row.original_plan : "free") + " draft";
        if (window.confirm(effect + " for " + (row.full_name || "this gift") + " (" + row.kind + ", " + money(row.refunded) + ")?")) {
          void refresh("resolveRefund", { snapshot: row, decision, reason: form.get("reason") });
        }
      }}>
      <h3 className="font-bold">{row.full_name || "No linked memorial"} {row.memorial_id && "#" + row.memorial_id}</h3>
      <p>{row.kind} · {money(row.refunded)} of {money(row.paid)} refunded · {row.refunded === row.paid ? "Full" : "Partial"}</p>
      <p className="capitalize">Original {row.original_plan} {row.kind === "Upgrade" && " → " + row.purchased_plan} · Current {row.plan || "—"} · {row.payment_status} {row.plan && (row.is_published ? "· Published" : row.is_draft ? "· Draft" : "· Unpublished")}</p>
      <select required name="decision" aria-label="Access decision" defaultValue="" className="min-w-0 w-full rounded border p-2">
        <option value="">Choose a decision</option>
        {row.can_restore && <option value="restore">Restore {row.original_plan} and unpublish</option>}
        {row.plan && <option value="restrict">Restrict to Free and unpublish</option>}
        <option value="retain">{row.plan ? "Keep benefits as an exception" : "Close without granting access"}</option>
      </select>
      <textarea required name="reason" aria-label="Reason for decision" minLength={5} maxLength={500} placeholder="Reason for this decision" className="w-full rounded border p-2" />
      <button disabled={busy} className={button}>Review decision</button>
    </form>)}
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer font-medium">Check an earlier upgrade refund</summary>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault();
        void refresh("importRefund", { intent });
      }}>
        <input value={intent} onChange={event => setIntent(event.target.value)} required placeholder="Stripe payment ID (pi_…)" aria-label="Stripe payment ID" className="min-w-0 flex-1 rounded border p-2" />
        <button disabled={busy} className={button}>Check Stripe</button>
      </form>
    </details>
  </section>;
}
