import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

const BASE_URL = "https://www.myememorial.com";
const DIRECTORY_PAGE_SIZE = 24;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: "2026-12-08",
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/personal-e-memorials`,
      lastModified: "2026-12-08",
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/memorials`,
      lastModified: "2026-12-08",
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
  url: `${BASE_URL}/keeping-your-loved-ones-memory-alive`,
  changeFrequency: "monthly",
  priority: 0.8,
},
    {
      url: `${BASE_URL}/plans-pricing`,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/free-online-memorial`,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
  url: `${BASE_URL}/celebration-of-life-presentation`,
  changeFrequency: "weekly",
  priority: 0.8,
},
{
  url: `${BASE_URL}/memorial-slideshow-maker`,
  changeFrequency: "weekly",
  priority: 0.8,
},
{
  url: `${BASE_URL}/how-to-make-a-celebration-of-life-presentation`,
  changeFrequency: "monthly",
  priority: 0.7,
},
    {
      url: `${BASE_URL}/best-memorial-websites`,
      lastModified: "2026-12-08",
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/memorial-websites`,
      lastModified: "2026-12-08",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/what-is-an-online-memorial`,
      lastModified: "2026-12-08",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/create-an-online-memorial`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/online-memorial-vs-obituary`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/preserve-your-life-story`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/digital-legacy`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/life-story-gift`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/meaningful-gifts-for-parents`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/gift`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/search`,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/how-to-add-music`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/our-story`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/contact`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/advertise`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/terms`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/content-removal`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/refund-policy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/dmca`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/best-memorial-slideshow-makers`,
      changeFrequency: "monthly",
      priority: 0.8,
    },  ];

  const { data: memorials, error } = await supabase
    .from("memorials")
    .select("slug, updated_at")
    .eq("is_published", true)
    .eq("is_draft", false)
    .is("moderation_removed_at", null)
    .not("slug", "is", null)
    .neq("slug", "");

  if (error) {
    console.error("SITEMAP MEMORIAL QUERY ERROR:", error);
    return staticPages;
  }

  const memorialPages: MetadataRoute.Sitemap = (memorials || [])
    .filter((memorial) => Boolean(memorial.slug))
    .map((memorial) => ({
      url: `${BASE_URL}/memorial/${encodeURIComponent(memorial.slug)}`,
      lastModified: memorial.updated_at
        ? new Date(memorial.updated_at)
        : undefined,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    }));

  const totalDirectoryPages = Math.ceil(
    memorialPages.length / DIRECTORY_PAGE_SIZE
  );

  const paginatedDirectoryPages: MetadataRoute.Sitemap = Array.from(
    { length: Math.max(0, totalDirectoryPages - 1) },
    (_, index) => ({
      url: `${BASE_URL}/search?page=${index + 2}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })
  );

  return [...staticPages, ...paginatedDirectoryPages, ...memorialPages];
}
