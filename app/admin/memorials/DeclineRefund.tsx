"use client";

import { useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

const reasons = [
  "We received your refund request more than 24 hours after the purchase.",
  "This memorial was published before the refund request. Unpublishing it does not restore refund eligibility.",
  "The gift certificate was already redeemed.",
  "Some of the extra video time purchased has already been used.",
];

export default function DeclineRefund({ id, owner, name }: {
  id: number; owner: string; name: string;
}) {
  const [reason,setReason] = useState("");
  const [history,setHistory] = useState<{created_at:string;reason:string}[]>([]);
  const [created,setCreated] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [loaded,setLoaded] = useState(false);
  const requestId = useRef("");
  const presentation = created ? "A Celebration of Life Presentation was created for this memorial on " +
    new Date(created).toLocaleString("en-US",{timeZone:"America/New_York",timeZoneName:"short"}) +
    ". Creating it ends refund eligibility even if it was never completed, downloaded or used." : "";

  async function submit(save: boolean) {
    if (busy) return;
    if (save && !window.confirm("Show this refund decline to the owner of " + name + " (#" + id + ")?\n\n" + reason.trim())) return;
    setBusy(true);
    setMessage("");
    try {
      const {data} = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in again.");
      if (save && !requestId.current) requestId.current = crypto.randomUUID();
      const response = await fetch("/api/admin/memorials",{
        method:"POST", headers:{ "Content-Type":"application/json", Authorization:"Bearer " + data.session.access_token },
        body:JSON.stringify({action:save?"declineRefund":"refundHistory",id,owner,reason:reason.trim(),requestId:requestId.current}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Reload to check the decision.");
      setCreated(result.created || "");
      setHistory(result.history);
      setLoaded(true);
      if (save) {
        setReason("");
        requestId.current="";
        setMessage("Reason posted to the owner’s MyEMemorials page. No email or Stripe refund was sent.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load refund history.");
    } finally { setBusy(false); }
  }

  return <details className="my-3 rounded-xl border p-4" onToggle={e=>{
    if(e.currentTarget.open && !loaded) void submit(false);
  }}>
    <summary className="cursor-pointer font-semibold">Refund requests and decline reasons</summary>
    <p role="status" className="mt-2">{busy ? "Checking…" : message}</p>
    {!loaded && !busy && <button onClick={()=>void submit(false)}>Load history</button>}
    {loaded && <>
      <p className="my-3 text-sm">{presentation || "No presentation acknowledgment on file. Check earlier activity before deciding."}</p>
      {history.map(row=><div key={row.created_at} className="my-3 rounded bg-amber-50 p-3">
        <strong>Refund declined · {new Date(row.created_at).toLocaleDateString()}</strong>
        <p className="whitespace-pre-wrap break-words">{row.reason}</p>
        <button className="mt-2 underline" onClick={async()=>{
          try {
            await navigator.clipboard.writeText("Thank you for contacting MyEMemorial. We declined your refund request for " + name + ".\n\n" + row.reason + "\n\nYou can read our refund policy at https://www.myememorial.com/refund-policy");
            setMessage("Reply copied.");
          } catch { setMessage("Please select and copy the reason above."); }
        }}>Copy email reply</button>
      </div>)}
      <form className="grid gap-3" onSubmit={e=>{e.preventDefault(); void submit(true);}}>
        <p className="text-sm">For requests from this owner only. Verify the purchase and request dates before declining. The owner will see this explanation.</p>
        <select className="min-w-0 w-full rounded border p-2" aria-label="Suggested decline reason" value="" disabled={busy}
          onChange={e=>{setReason(e.target.value);requestId.current="";}}>
          <option value="">Choose a suggested reason or write your own</option>
          {presentation && <option value={presentation}>Presentation created</option>}
          {reasons.map(r=><option key={r} value={r}>{r}</option>)}
        </select>
        <textarea required minLength={12} maxLength={700} disabled={busy} rows={4} value={reason}
          onChange={e=>{setReason(e.target.value);requestId.current="";}}
          aria-label="Reason shown to owner" placeholder="Explain why the request was declined. Do not include private notes." className="w-full rounded border p-2"/>
        <button className="rounded-lg bg-teal-900 px-4 py-2 text-white disabled:opacity-50" disabled={busy || reason.trim().length<12}>Decline refund and show reason to owner</button>
      </form>
    </>}
  </details>;
}
