import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Claim your gift | MyEMemorial",
  robots: { index: false },
};

async function redeem(form: FormData) {
  "use server";
  const code = String(form.get("code") || "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
  if (/^[0-9A-F]{20}$/.test(code)) {
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
    const { data, error } = await db
      .from("memorial_gifts")
      .select("claim_token")
      .eq("delivery_mode", "print")
      .eq("redemption_code", code)
      .eq("status", "purchased")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) redirect("/redeem?retry=1");
    if (data?.claim_token) redirect("/gift/claim/" + data.claim_token);
  }
  redirect("/redeem?invalid=1");
}

export default async function Redeem({
  searchParams,
}: {
  searchParams: Promise<{ invalid?: string; retry?: string }>;
}) {
  const { invalid, retry } = await searchParams;
  return (
    <main className="mx-auto max-w-lg my-16 p-8 rounded-xl bg-white shadow text-stone-900">
      <h1 className="text-3xl font-serif">Claim your MyEMemorial gift</h1>
      <p className="my-4">
        Enter the code on your certificate. You’ll need to sign in or create an
        account with the recipient’s email address.
      </p>
      <form action={redeem}>
        <label>
          Gift code
          <input
            className="block w-full rounded border p-3 my-3 uppercase font-mono"
            name="code"
            required
            maxLength={40}
            autoComplete="off"
          />
        </label>
        {(invalid || retry) && (
          <p className="text-red-800 mb-3" role="alert">
            {retry
              ? "Please try again shortly."
              : "Check your code. This gift may already be claimed or expired."}
          </p>
        )}
        <button className="bg-[#082454] text-white px-6 py-3 rounded-full">
          Continue
        </button>
      </form>
    </main>
  );
}
