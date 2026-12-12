import "server-only";
import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { createModerationReviewSession } from "./memorial-moderation-reviews";

const PRIVATE_BUCKET = "memorial-photo-review";
const PUBLIC_BUCKET = "memorial-photos";

export async function releaseScreenedPhotograph(
  ownerId: string,
  memorialSlug: string,
  privatePath: string
) {
  const unavailable = {
    error: "Photograph screening is temporarily unavailable. Please try again.",
    status: 503
  };

  try {
    const key = process.env.OPENAI_MODERATION_API_KEY;

    if (!key) return unavailable;

    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    const { data: file, error } = await db.storage
      .from(PRIVATE_BUCKET)
      .download(privatePath);

    if (error || !file) return unavailable;

    if (file.size > 25 * 1024 * 1024) {
      return {
        error: "Please select a photograph smaller than 25 MB.",
        status: 422
      };
    }

    const original = Buffer.from(await file.arrayBuffer());

    const metadata = await sharp(original, {
      limitInputPixels: 80000000
    }).metadata();

    if (
      !["jpeg", "png", "webp", "gif", "heif", "tiff"].includes(
        metadata.format || ""
      ) ||
      (metadata.pages || 1) > 1
    ) {
      return {
        error: "Please select a supported, non-animated photograph.",
        status: 422
      };
    }

    const image = await sharp(original, {
      limitInputPixels: 80000000
    })
      .rotate()
      .resize(2400, 2400, {
        fit: "inside",
        withoutEnlargement: true
      })
      .jpeg({ quality: 90 })
      .toBuffer();

    const preview = await sharp(image)
      .resize(1024, 1024, {
        fit: "inside",
        withoutEnlargement: true
      })
      .jpeg({ quality: 85 })
      .toBuffer();

    const response = await fetch(
      "https://api.openai.com/v1/moderations",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "omni-moderation-latest",
          input: [{
            type: "image_url",
            image_url: {
              url: `data:image/jpeg;base64,${preview.toString("base64")}`
            }
          }]
        }),
        signal: AbortSignal.timeout(20000)
      }
    );

    if (!response.ok) return unavailable;

    const result = await response.json();
    const categories = result.results?.[0]?.categories;

    if (!categories) return unavailable;

    const review = await createModerationReviewSession(
      ownerId,
      `photo:${memorialSlug}`
    );

    if (categories["sexual/minors"]) {
      return review.reject(
        "photo",
        "photo_upload",
        original,
        "",
        false
      );
    }

    if (
      (categories.sexual || categories["violence/graphic"]) &&
      !review.isApproved("photo", "photo_upload", original)
    ) {
      const reviewPath = `review/${ownerId}/${randomUUID()}.jpg`;

      const saved = await db.storage
        .from(PRIVATE_BUCKET)
        .upload(reviewPath, image, {
          contentType: "image/jpeg",
          upsert: false
        });

      if (saved.error) return unavailable;

      return review.reject(
        "photo",
        "photo_upload",
        original,
        reviewPath
      );
    }

    const publicPath =
      `${memorialSlug}/${randomUUID()}.jpg`;

    const uploaded = await db.storage
      .from(PUBLIC_BUCKET)
      .upload(publicPath, image, {
        contentType: "image/jpeg",
        cacheControl: "3600",
        upsert: false
      });

    if (uploaded.error) return unavailable;

    const { data } = db.storage
      .from(PUBLIC_BUCKET)
      .getPublicUrl(publicPath);

    const source = privatePath.startsWith("visitor/")
      ? "visitor"
      : privatePath.startsWith("backup/")
        ? "backup"
        : "owner";

    const recorded = await db
      .from("memorial_screened_photos")
      .insert({
        public_url: data.publicUrl,
        owner_id: ownerId,
        memorial_slug: memorialSlug,
        upload_source: source
      });

    if (recorded.error) {
      await db.storage
        .from(PUBLIC_BUCKET)
        .remove([publicPath]);

      return unavailable;
    }

    await db.storage
      .from(PRIVATE_BUCKET)
      .remove([privatePath]);

    return {
      publicUrl: data.publicUrl,
      status: 200
    };

  } catch {
    return unavailable;
  }
}
