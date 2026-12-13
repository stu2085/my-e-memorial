import { createClient } from "@supabase/supabase-js";
import type { Listing } from "./partners";
export function published() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
    .from("outreach_partners")
    .select("name,city,state,category,description,website")
    .eq("published", true);
}
export async function directory() {
  const entries: Listing[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await published()
      .order("category")
      .order("state")
      .order("city")
      .order("name")
      .range(start, start + 499);
    if (error) throw Error("Directory unavailable");
    entries.push(...(data as Listing[]));
    if (data.length < 500) return entries;
  }
}
