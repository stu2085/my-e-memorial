"use client";

import DeclineRefund from "./DeclineRefund";
import RefundReviews from "./RefundReviews";
import { useState } from "react";
import { supabase } from "../../lib/supabase";

type Memorial = {
  id: number;
  full_name: string | null;
  slug: string;
  plan: string | null;
  is_draft: boolean;
  is_published: boolean;
  moderation_removed_at: string | null;
  owner_id: string | null;
  owner_banned_until?: string | null;
  created_at: string;
};

type ContentReview = {
  id: string;
  owner_id: string;
  memorial_scope: string;
  field_name: string;
  content_type: "text" | "photo";
  review_text: string | null;
  photo_url: string | null;
  approved_at: string | null;
};

export default function MemorialsAdminClient() {
  const [reference, setReference] = useState("");
  const [review, setReview] = useState<ContentReview | null>(null);
  const [search, setSearch] = useState("");
  const [memorials, setMemorials] = useState<Memorial[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  async function request(action: string, id?: number, reviewReference?: string,
    restore?: { reason: string; removedAt: string; confirmed: true }) {
    const { data } = await supabase.auth.getSession();

    if (!data.session?.access_token) {
      throw new Error("Please sign in using your administrator account.");
    }

    const response = await fetch("/api/admin/memorials", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`
      },
      body: JSON.stringify({ action, id, search, reference: reviewReference, ...restore })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Request failed.");
    }

    return result;
  }

  async function loadReview() {
    setBusy(true);
    setMessage("");
    setReview(null);

    try {
      const result = await request("review", undefined, reference);
      setReview(result.review);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed.");
    } finally {
      setBusy(false);
    }
  }

  async function approveReview() {
    if (!review || review.approved_at) return;

    if (!window.confirm("Approve this specific rejected content?")) return;

    setBusy(true);
    setMessage("");

    try {
      const result = await request("approve", undefined, review.id);

      setMessage(result.message);
      setReview({ ...review, approved_at: new Date().toISOString() });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Approval failed.");
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    setBusy(true);
    setMessage("");

    try {
      const result = await request("list");
      setMemorials(result.memorials || []);
      setLoaded(true);
    } catch (error) {
      setMemorials([]);
      setMessage(error instanceof Error ? error.message : "Unable to load memorials.");
    } finally {
      setBusy(false);
    }
  }

  async function moderate(action: "remove" | "ban" | "reinstate", memorial: Memorial) {
    const name = memorial.full_name || `Memorial ${memorial.id}`;

    let restore: { reason: string; removedAt: string; confirmed: true } | undefined;
    if (action === "reinstate") {
      if (!memorial.moderation_removed_at) return;
      const reason = window.prompt(`Reason for reinstating ${name} (#${memorial.id})?`)?.trim();
      if (reason === undefined) return;
      if (!reason || reason.length > 500) {
        window.alert("Enter a reason between 1 and 500 characters.");
        return;
      }
      restore = { reason, removedAt: memorial.moderation_removed_at, confirmed: true };
    }

    const warning = action === "reinstate"
      ? `Reinstate ${name} (#${memorial.id})? Previously published memorials will immediately become public again. Older removals without a saved status will return as drafts. Any account ban will remain in place.`
      : action === "remove"
      ? `Remove ${name} from public view? Its database record will be preserved and republication blocked.`
      : `Ban the owner of ${name} for 10 years? This affects their entire account.`;

    if (!window.confirm(warning)) return;

    setBusy(true);
    setMessage("");

    try {
      const result = await request(action, memorial.id, undefined, restore);
      setMessage(result.message);

      if (action !== "remove") window.alert(result.message);
      setMemorials([]);
      const refreshed = await request("list");
      setMemorials(refreshed.memorials || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">
        Memorial Administration
      </h1>

      <p className="mb-6 text-stone-600">
        Remove or reinstate memorials and manage account bans.
        Removed memorial records remain in the database.
      </p>

      <RefundReviews onChange={() => { if (loaded) void load(); }} />

      <form
        className="mb-6 flex flex-col gap-3 sm:flex-row"
        onSubmit={event => {
          event.preventDefault();
          void load();
        }}
      >
        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Memorial name or ID"
          aria-label="Memorial name or ID"
          className="min-w-0 flex-1 rounded-lg border border-stone-400 p-3"
        />

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-stone-800 px-5 py-3 text-white disabled:opacity-50"
        >
          {busy ? "Please wait..." : "Find Memorials"}
        </button>
      </form>

      {message && (
        <p role="status" className="mb-5 rounded-lg border p-3">
          {message}
        </p>
      )}

      {loaded && memorials.length === 0 && (
        <p>No matching memorials found.</p>
      )}

      <section className="mb-8 rounded-xl border p-4">
        <h2 className="mb-2 text-xl font-semibold">
          Review Rejected Content
        </h2>

        <p className="mb-3 text-sm">
          Enter the rejection reference number provided by the memorial owner.
        </p>

        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={event => {
            event.preventDefault();
            void loadReview();
          }}
        >
          <input
            value={reference}
            onChange={event => {
              setReference(event.target.value);
              setReview(null);
            }}
            placeholder="Rejection reference number"
            aria-label="Rejection reference number"
            disabled={busy}
            className="min-w-0 flex-1 rounded-lg border p-3"
          />

          <button
            type="submit"
            disabled={busy || !reference.trim()}
            className="rounded-lg bg-stone-800 px-4 py-3 text-white disabled:opacity-40"
          >
            Review Content
          </button>
        </form>

        {review && (
          <div className="mt-4 space-y-3 rounded-lg border p-4">
            <p className="break-all text-sm">
              Reference: {review.id}
            </p>

            <p className="break-all text-sm">
              Memorial: {review.memorial_scope}
            </p>

            <p className="break-all text-sm">
              Owner: {review.owner_id}
            </p>

            <p className="font-medium">
              Field: {review.field_name.replace(/_/g, " ")}
            </p>

            {review.content_type === "text" && (
              <p className="whitespace-pre-wrap break-words rounded-lg border p-3">
                {review.review_text}
              </p>
            )}

            {review.content_type === "photo" && review.photo_url && (
              <a
                href={review.photo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-medium underline"
              >
                View rejected photograph
              </a>
            )}

            {review.approved_at ? (
              <p className="font-medium text-green-700">
                Previously approved
              </p>
            ) : (
              <button
                disabled={busy}
                onClick={() => void approveReview()}
                className="rounded-lg bg-green-800 px-4 py-3 text-white disabled:opacity-40"
              >
                Approve Rejected Content
              </button>
            )}
          </div>
        )}
      </section>

      <div className="space-y-4">
        {memorials.map(memorial => (
          <section key={memorial.id} className="rounded-xl border p-4">
            <h2 className="text-lg font-semibold">
              {memorial.full_name || "Unnamed memorial"}
            </h2>

            <p className="text-sm">
              ID: {memorial.id} | Plan: {memorial.plan || "Unknown"}
            </p>

            <p className="break-all text-sm">
              Owner: {memorial.owner_id || "Unknown"}
            </p>

            {memorial.owner_id && <DeclineRefund key={memorial.owner_id} id={memorial.id}
              owner={memorial.owner_id} name={memorial.full_name || "this memorial"} />}

            {memorial.owner_banned_until &&
              Date.parse(memorial.owner_banned_until) > Date.now() && (
                <p className="my-2 rounded-lg bg-red-100 p-3 font-semibold text-red-800">
                  Account Banned until{" "}
                  {new Date(memorial.owner_banned_until).toLocaleDateString()}
                </p>
            )}

            {memorial.owner_id &&
              memorial.owner_banned_until === undefined && (
                <p className="my-2 text-sm text-amber-700">
                  Account ban status unavailable.
                </p>
            )}

            <p className="my-2 font-medium">
              {memorial.moderation_removed_at
                ? "Administratively removed"
                : memorial.is_published && !memorial.is_draft
                  ? "Published"
                  : "Unpublished / Draft"}
            </p>

            {memorial.moderation_removed_at && (
              <p className="mb-2 text-sm">
                Removed: {new Date(memorial.moderation_removed_at).toLocaleString()}
              </p>
            )}

            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              {memorial.moderation_removed_at ? (
                <button
                  disabled={busy}
                  onClick={() => void moderate("reinstate", memorial)}
                  className="rounded-lg bg-emerald-800 px-4 py-3 text-white disabled:opacity-40"
                >
                  Reinstate Memorial
                </button>
              ) : (
                <button
                  disabled={busy}
                  onClick={() => void moderate("remove", memorial)}
                  className="rounded-lg bg-stone-800 px-4 py-3 text-white disabled:opacity-40"
                >
                  Remove Memorial
                </button>
              )}

              <button
                disabled={busy || !memorial.owner_id ||
                  Boolean(memorial.owner_banned_until &&
                    Date.parse(memorial.owner_banned_until) > Date.now())}
                onClick={() => void moderate("ban", memorial)}
                className="rounded-lg border border-red-700 px-4 py-3 text-red-700 disabled:opacity-40"
              >
                Ban Account
              </button>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
