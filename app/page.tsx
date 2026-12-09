import type { Metadata } from "next";
import HomePageClient from "./HomePageClient";
import { createClient } from "@supabase/supabase-js";
import type { RecentMemorial } from "./components/RecentMemorialCarousel";

export const dynamic = "force-dynamic";

const homepageTitle =
  "Create an Online Memorial for Your Loved One | MyEMemorial";

const homepageDescription =
  "Honor and remember your loved one with an online memorial, or preserve your own life story. Share photos, videos, family history and cherished memories.";

export const metadata: Metadata = {
  title: {
    absolute: homepageTitle,
  },
  description: homepageDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: homepageTitle,
    description: homepageDescription,
    url: "/",
    siteName: "MyEMemorial",
    type: "website",
    images: [
      {
        url: "/myememorial-logo.png",
        width: 1200,
        height: 630,
        alt: "MyEMemorial",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: homepageTitle,
    description: homepageDescription,
    images: ["/myememorial-logo.png"],
  },
};

async function loadRecentMemorials(): Promise<RecentMemorial[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return [];

  try {
    const supabase = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });

    const { data, error } = await supabase
      .rpc("homepage_recent_memorials")
      .abortSignal(AbortSignal.timeout(3000));

    if (error) {
      console.error("Homepage memorial carousel:", error.message);
      return [];
    }

    return (data ?? []) as RecentMemorial[];
  } catch (error) {
    console.error("Homepage memorial carousel:", error);
    return [];
  }
}

export default async function HomePage() {
  const recentMemorials = await loadRecentMemorials();

  return <HomePageClient recentMemorials={recentMemorials} />;
}
