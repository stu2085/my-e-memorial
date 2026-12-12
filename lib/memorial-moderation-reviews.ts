import { createHash } from "crypto";
import { createClient } from "@supabase/supabase-js";

type ContentType = "text" | "photo";

export async function createModerationReviewSession(
  ownerId: string,
  scope: string
) {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const hash = (content: string | Buffer) =>
    createHash("sha256").update(content).digest("hex");

  const { data, error } = await db
    .from("memorial_moderation_reviews")
    .select("field_name,content_type,content_hash")
    .eq("owner_id", ownerId)
    .eq("memorial_scope", scope)
    .eq("reviewable", true)
    .not("approved_at", "is", null);

  if (error) {
    throw new Error("Unable to verify moderation approvals.");
  }

  const approved = new Set(
    (data || []).map(row =>
      `${row.content_type}:${row.field_name}:${row.content_hash}`
    )
  );

  return {
    isApproved(
      type: ContentType,
      field: string,
      content: string | Buffer
    ) {
      return approved.has(`${type}:${field}:${hash(content)}`);
    },

    async reject(
      type: ContentType,
      field: string,
      content: string | Buffer,
      displayValue: string,
      reviewable = true
    ) {
      const contentHash = hash(content);

      const record = {
        owner_id: ownerId,
        memorial_scope: scope,
        field_name: field,
        content_type: type,
        content_hash: contentHash,
        reviewable,
        review_text: reviewable && type === "text"
          ? displayValue : null,
        photo_url: reviewable && type === "photo"
          ? displayValue : null
      };

      const saved = await db
        .from("memorial_moderation_reviews")
        .upsert(record, {
          onConflict: "owner_id,memorial_scope,field_name,content_type,content_hash",
          ignoreDuplicates: true
        });

      if (saved.error) {
        return {
          error: "Content could not be accepted. Please contact help@myememorial.com.",
          status: 422
        };
      }

      if (!reviewable) {
        const restricted = await db
          .from("memorial_moderation_reviews")
          .update({
            reviewable: false,
            review_text: null,
            photo_url: null,
            approved_at: null,
            approved_by: null
          })
          .eq("owner_id", ownerId)
          .eq("memorial_scope", scope)
          .eq("field_name", field)
          .eq("content_type", type)
          .eq("content_hash", contentHash);

        if (restricted.error) {
          throw new Error("Unable to restrict moderation review.");
        }
      }

      const result = await db
        .from("memorial_moderation_reviews")
        .select("id")
        .eq("owner_id", ownerId)
        .eq("memorial_scope", scope)
        .eq("field_name", field)
        .eq("content_type", type)
        .eq("content_hash", contentHash)
        .single();

      const label = field.replace(/_/g, " ");
      const reference = result.data?.id || "Unavailable";

      return {
        error: `Your ${label} entry could not be accepted because it appears to contain content that violates the MyEMemorial Terms of Service. Please revise your entry and try again. If you believe your content was incorrectly rejected, please contact help@myememorial.com and provide this reference number: ${reference}`,
        status: 422
      };
    }
  };
}

export type ModerationReviewSession =
  Awaited<ReturnType<typeof createModerationReviewSession>>;
