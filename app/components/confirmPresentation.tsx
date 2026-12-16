"use client";

import { createRoot } from "react-dom/client";
import { PRESENTATION_NOTICE, PRESENTATION_POLICY_VERSION } from "../../lib/presentation-refund-policy";

function confirmCreation(): Promise<boolean> {
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl p-6 text-stone-900 shadow-xl backdrop:bg-black/50";
    dialog.setAttribute("aria-labelledby", "presentation-notice-title");
    document.body.appendChild(dialog);
    const root = createRoot(dialog);
    dialog.addEventListener("close", () => {
      root.unmount();
      dialog.remove();
      resolve(dialog.returnValue === "accept");
    }, { once: true });
    root.render(
      <form onSubmit={event => {
        event.preventDefault();
        if (event.currentTarget.checkValidity()) dialog.close("accept");
      }}>
        <h2 id="presentation-notice-title" className="text-xl font-bold">Before you begin</h2>
        <p className="my-4">{PRESENTATION_NOTICE}</p>
        <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="underline">Read the Refund Policy and exceptions</a>
        <label className="my-5 flex items-start gap-3">
          <input type="checkbox" required className="mt-1 h-5 w-5 shrink-0" />
          I understand and agree to this condition.
        </label>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="rounded-lg border px-4 py-3" onClick={() => dialog.close()}>Cancel</button>
          <button type="submit" className="rounded-lg bg-teal-900 px-4 py-3 font-semibold text-white">Create Presentation</button>
        </div>
      </form>
    );
    dialog.showModal();
  });
}

// Ask the server first so reopening an existing project never prompts for consent.
export async function openIncludedPresentation(memorialId: number | string, token: string) {
  const send = (policyVersion?: string) => fetch("/api/celebration-presentations/from-memorial", {
    method: "POST", credentials: "include", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ memorialId, policyVersion }),
  });
  let response = await send();
  if (response.status === 428) {
    if (!await confirmCreation()) return false;
    response = await send(PRESENTATION_POLICY_VERSION);
  }
  const result = await response.json();
  if (!response.ok || !result?.url) {
    throw new Error(result?.error || "The Celebration of Life Presentation could not be opened.");
  }
  window.location.assign(result.url);
  return true;
}
