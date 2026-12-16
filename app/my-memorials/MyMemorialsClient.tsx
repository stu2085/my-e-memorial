"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Memorial = {
  id: number;
  slug: string;
  full_name: string | null;
  is_published: boolean | null;
  is_living_preplan: boolean | null;
  is_draft: boolean | null;
  guided_current_chapter: string | null;
  plan: string | null;
  created_at: string | null;
  moderation_removed_at: string | null;
};

function getPlanLabel(plan: string | null) {
  switch ((plan || "").toLowerCase()) {
    case "free":
      return "Free Plan";
    case "basic":
      return "Basic Plan";
    case "plus":
      return "Plus Plan";
    case "premium":
      return "Premium Plan";
    default:
      return null;
  }
}

function getPlanMediaSummary(plan: string | null) {
  switch ((plan || "").toLowerCase()) {
    case "free":
      return "Up to 5 gallery photos • Video Memories available with paid plans";
    case "basic":
      return "Up to 50 gallery photos • 15 minutes total of Video Memories • 5 minutes maximum per video";
    case "plus":
      return "Up to 150 gallery photos • 30 minutes total of Video Memories • 5 minutes maximum per video";
    case "premium":
      return "Unlimited gallery photos • 60 minutes total of Video Memories • 5 minutes maximum per video";
    default:
      return null;
  }
}

export default function MyMemorialsClient() {
  const [memorials, setMemorials] = useState<Memorial[]>([]);
  const [declines, setDeclines] = useState<{memorial_id:number;reason:string;created_at:string}[]>([]);
  const [declineError, setDeclineError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
  let cancelled = false;

  let generation = 0;
  async function loadMemorialsForUser(userId: string) {
    const current = ++generation;
    setDeclines([]);
    setDeclineError(false);
    setMemorials([]);
    setLoading(true);
    const { data, error } = await supabase
      .from("memorials")
      .select(
        "id, slug, full_name, is_published, is_living_preplan, is_draft, guided_current_chapter, plan, created_at, moderation_removed_at"
      )
      .eq("owner_id", userId)
      .order("created_at", { ascending: false });

    if (cancelled || current !== generation) return;

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    // RLS restricts these messages to the original recipient, including after ownership changes.
    const history = await supabase.from("owner_refund_declines")
      .select("memorial_id,reason,created_at").order("created_at",{ascending:false});
    if (cancelled || current !== generation) return;
    setDeclineError(!!history.error);
    setDeclines(history.data || []);
    setMemorials((data as Memorial[]) || []);
    setMessage("");
    setLoading(false);
  }

  async function initializeAuth() {
    setLoading(true);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (cancelled) return;

    if (session?.user) {
      await loadMemorialsForUser(session.user.id);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (cancelled) return;

    if (user) {
      await loadMemorialsForUser(user.id);
      return;
    }

    setMessage("Please log in to view your memorials.");
    setLoading(false);
  }

  initializeAuth();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (cancelled) return;

    if (session?.user) {
      void loadMemorialsForUser(session.user.id);
    } else if (_event === "SIGNED_OUT") {
      generation++;
      setMemorials([]);
      setDeclines([]);
      setMessage("Please log in to view your memorials.");
      setLoading(false);
    }
  });

  return () => {
    cancelled = true;
    subscription.unsubscribe();
  };
}, []);

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10">
      <section className="mx-auto max-w-5xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-stone-900">MyEMemorials</h1>

        <p className="mt-3 text-stone-600">
          View and manage MyEMemorials you created, including unpublished Personal
          MyEMemorials.
        </p>

        {loading && (
          <p className="mt-8 text-stone-500">Loading your memorials...</p>
        )}

        {!loading && message && (
          <p className="mt-8 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
            {message}
          </p>
        )}

        {!loading && declineError && <p role="alert" className="mt-4">Refund messages could not be loaded. Refresh to try again.</p>}
        {!loading && declines.map(row => {
          const memorial = memorials.find(m => m.id === row.memorial_id);
          return <section data-clarity-mask="true" key={row.memorial_id + row.created_at}
            className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5 text-stone-900">
            <h2 className="text-lg font-semibold">Refund request declined — {memorial?.full_name || "Memorial #" + row.memorial_id}</h2>
            <p className="mt-1 text-sm">{new Date(row.created_at).toLocaleDateString()}</p>
            <p className="my-3 whitespace-pre-wrap break-words"><strong>Why we declined your request</strong><br />{row.reason}</p>
            <Link href="/refund-policy" className="underline">Read the Refund Policy and exceptions</Link>
          </section>;
        })}

        {!loading && !message && memorials.length === 0 && (
          <p className="mt-8 rounded-2xl bg-stone-50 p-4 text-sm text-stone-600">
            You have not created any memorials yet.
          </p>
        )}

        {!loading && memorials.length > 0 && (
          <div className="mt-8 space-y-4">
            {memorials.map((memorial) => (
              <div
                key={memorial.id}
                className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-5 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <h2 className="text-lg font-semibold text-stone-900">
                    {memorial.full_name || "Unnamed Memorial"}
                  </h2>

                  <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                    {memorial.is_living_preplan && (
                      <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-700">
                        Living MyEMemorial
                      </span>
                    )}

                    {getPlanLabel(memorial.plan) && (
                      <span className="rounded-full bg-violet-100 px-3 py-1 text-violet-700">
                        {getPlanLabel(memorial.plan)}
                      </span>
                    )}

                    {memorial.moderation_removed_at ? (
  <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">
    Administratively Removed
  </span>
) : memorial.is_draft ? (
  <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-700">
    Draft
  </span>
) : memorial.is_published ? (
  <span className="rounded-full bg-green-100 px-3 py-1 text-green-700">
    Published
  </span>
) : (
  <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-700">
    Unpublished
  </span>
)}
                  </div>

                  {memorial.moderation_removed_at && (
                    <section className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                      <p className="font-semibold">
                        Notice of MyEMemorial Removal
                      </p>
                      <p className="mt-2">
                        Your MyEMemorial has been removed because it appears to contain content that violates our Terms of Service.
                      </p>
                      <p className="mt-2">
                        Please be advised that repeated violations of our Terms of Service, including the creation or recreation of prohibited memorials, may result in your account being permanently banned from MyEMemorial.
                      </p>
                      <p className="mt-2">
                        If you believe your MyEMemorial was removed in error, please contact{" "}
                        <a href="mailto:help@myememorial.com" className="font-semibold underline">
                          help@myememorial.com
                        </a>{" "}
                        for assistance.
                      </p>
                    </section>
                  )}

                  {!memorial.moderation_removed_at && getPlanMediaSummary(memorial.plan) && (
                    <p className="mt-3 text-base text-stone-600">
                      {getPlanMediaSummary(memorial.plan)}
                    </p>
                  )}

                  {memorial.created_at && (
                    <p className="mt-2 text-xs text-stone-500">
                      Created {new Date(memorial.created_at).toLocaleDateString()}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3">
  {memorial.moderation_removed_at ? null : memorial.is_draft ? (
    <>
      <Link
        href={`/create?draft=${memorial.id}`}
        className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700"
      >
        Continue Creating
      </Link>

      <Link
        href={`/memorial/${memorial.slug}/manage`}
        className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
      >
        Manage
      </Link>
    </>
  ) : (
    <>
      <Link
        href={`/memorial/${memorial.slug}`}
        className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
      >
        {memorial.is_published ? "View" : "Preview"}
      </Link>

      <Link
  href={`/create?edit=${memorial.id}`}
  className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700"
>
  Edit
</Link>
<Link
  href={`/memorial/${memorial.slug}/manage`}
  className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
>
  Manage
</Link>
    </>
  )}
</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
