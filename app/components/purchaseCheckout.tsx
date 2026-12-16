"use client";

import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useState } from "react";
import { SALE_AGREEMENT, SALE_NOTICE, SALE_VERSION, type PurchaseSummary } from "../../lib/purchase-policy";

function Confirmation({summary, close}: {summary: PurchaseSummary; close: (result:string)=>void}) {
  const [accepted, setAccepted] = useState(false);
  const price = (summary.cents / 100).toLocaleString("en-US", {style:"currency", currency:"USD"});
  return <form className="p-6 sm:p-8" onSubmit={event=>{
    event.preventDefault();
    if (accepted && event.currentTarget.checkValidity()) close("continue");
  }}>
    <h2 id="purchase-title" className="text-2xl font-bold">Confirm your purchase</h2>
    <div className="my-5 rounded-xl bg-stone-100 p-4">
      <p className="text-lg font-semibold">{summary.item}</p>
      <p className="mt-1">One-time payment of <strong>{price}</strong>{summary.taxable && ", plus applicable tax"}</p>
      {summary.gift && <p className="mt-2 text-sm">The recipient must claim this gift before beginning their memorial.</p>}
    </div>
    <p>{SALE_NOTICE}<br /><a className="underline" href="/refund-policy" target="_blank" rel="noopener noreferrer">Read the Refund Policy</a></p>
    <label className="my-5 flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" required checked={accepted}
        onChange={e=>setAccepted(e.target.checked)} />
      {SALE_AGREEMENT}
    </label>
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <button type="button" className="rounded-xl border border-stone-400 px-4 py-3" onClick={()=>close("back")}>Go Back</button>
      <button type="submit" disabled={!accepted} className="rounded-xl bg-teal-900 px-5 py-3 font-semibold text-white disabled:opacity-50">Continue to Payment</button>
    </div>
  </form>;
}

function ask(summary: PurchaseSummary): Promise<boolean> {
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl bg-white p-0 text-stone-900 shadow-xl backdrop:bg-black/50";
    dialog.setAttribute("aria-labelledby","purchase-title");
    document.body.appendChild(dialog);
    const root = createRoot(dialog);
    const leave = () => dialog.close("back");
    dialog.addEventListener("close",()=>{
      window.removeEventListener("pagehide",leave);
      root.unmount();
      dialog.remove();
      resolve(dialog.returnValue === "continue");
    },{once:true});
    window.addEventListener("pagehide",leave);
    flushSync(()=>root.render(<Confirmation summary={summary} close={value=>dialog.close(value)} />));
    dialog.showModal();
  });
}

export async function purchaseCheckout(url:string, init: RequestInit): Promise<Response | null> {
  const initial = await fetch(url,init);
  if (initial.status !== 428) return initial;
  const {summary, version, issued, signature} = await initial.json();
  if (!summary || version !== SALE_VERSION) throw new Error("Please refresh to review the current refund policy.");
  if (!await ask(summary)) return null;
  const headers = new Headers(init.headers);
  headers.set("Content-Type","application/json");
  return fetch(url,{...init, headers, body: JSON.stringify({
    ...JSON.parse(String(init.body || "{}")),
    purchaseAcceptance: {version, issued, signature, accepted:true},
  })});
}
