import "server-only";
import { createClient } from "@supabase/supabase-js";

export const MODERATED_PHOTO_FIELDS = [
  "featured_photo_url",
  "banner_photo_url",
  "banner_source_photo_url",
  "obituary_image_url",
  "headstone_photo_1",
  "headstone_photo_2",
  "headstone_photos",
  "gallery_photos",
  "video_link_thumbnail_urls"
] as const;

function photoUrls(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(photoUrls);
  }

  if (typeof value !== "string") return [];

  return value.split(",")
    .map(url => url.trim())
    .filter(Boolean);
}

export async function verifyScreenedPhotographs(
  urls: string[],
  ownerId: string,
  slug: string,
  sources: string[]
): Promise<{ error: string; status: number } | null> {
  if (!urls.length) return null;

  try {
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    const unique = [...new Set(urls)];

    for (let i = 0; i < unique.length; i += 20) {
      const batch = unique.slice(i, i + 20);

      const { data, error } = await db
        .from("memorial_screened_photos")
        .select("public_url")
        .eq("owner_id", ownerId)
        .eq("memorial_slug", slug)
        .in("upload_source", sources)
        .in("public_url", batch);

      if (error) {
        return {
          error: "Photograph verification is temporarily unavailable.",
          status: 503
        };
      }

      const accepted = new Set(
        (data || []).map(row => row.public_url)
      );

      if (batch.some(url => !accepted.has(url))) {
        return {
          error: "A new photograph has not passed screening. Please upload it again or contact info@myememorial.com.",
          status: 422
        };
      }
    }

    return null;

  } catch {
    return {
      error: "Photograph verification is temporarily unavailable.",
      status: 503
    };
  }
}

export async function screenMemorialPhotos(
  payload: Record<string, unknown>,
  previous: Record<string, unknown>,
  ownerId: string,
  slug: string
) {
  const pending = new Set<string>();

  for (const field of MODERATED_PHOTO_FIELDS) {
    if (!(field in payload)) continue;

    const existing = new Set(photoUrls(previous[field]));

    for (const url of photoUrls(payload[field])) {
      if (!existing.has(url)) {
        pending.add(url);
      }
    }
  }

  return verifyScreenedPhotographs(
    [...pending],
    ownerId,
    slug,
    ["owner", "backup"]
  );
}
