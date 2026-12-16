import Stripe from "stripe";
import { importUpgradeRefund } from "../../../../lib/upgrade-payment";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { transporter } from "../../../lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ADMIN_EMAIL = "mike@realchoicerealestate.com";
const fields = "id,full_name,slug,plan,is_draft,is_published,moderation_removed_at,owner_id,created_at";

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return fail("Server configuration missing.", 503);
  }

  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });

  const authorization = req.headers.get("authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return fail("Sign in required.", 401);
  }

  const { data: auth, error: authError } =
    await db.auth.getUser(authorization.slice(7));

  if (
    authError ||
    auth.user?.email?.toLowerCase() !== ADMIN_EMAIL ||
    !auth.user?.email_confirmed_at
  ) {
    return fail("Access denied.", 403);
  }

  try {
    const body = await req.json();

    if (body.action === "refundHistory" || body.action === "declineRefund") {
      if (!Number.isSafeInteger(body.id) || body.id < 1 || !body.owner) return fail("Select a memorial.");
      const { data: target, error: lookupError } = await db.from("memorials")
        .select("owner_id").eq("id",body.id).single();
      if (lookupError || !target || target.owner_id !== body.owner) return fail("Reload the memorial before continuing.",409);
      if (body.action === "declineRefund") {
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (reason.length < 12 || reason.length > 700 || !/^[0-9a-f-]{36}$/i.test(body.requestId || "")) {
          return fail("Provide a customer-facing reason of 12 to 700 characters.");
        }
        const {error} = await db.from("owner_refund_declines").insert({
          id:body.requestId, memorial_id:body.id, owner_id:target.owner_id, actor:auth.user.id, reason,
        });
        if (error && error.code !== "23505") return fail("Could not save the decline.",500);
      }
      const [activity,declines] = await Promise.all([
        db.from("presentation_refund_acknowledgments").select("created_at")
          .eq("memorial_id",body.id).order("created_at").limit(1),
        db.from("owner_refund_declines").select("reason,created_at").eq("memorial_id",body.id)
          .eq("owner_id",target.owner_id).order("created_at",{ascending:false}),
      ]);
      if (activity.error || declines.error) return fail("Unable to confirm history. Reload before retrying.",500);
      return NextResponse.json({created:activity.data?.[0]?.created_at,history:declines.data});
    }

    if (body.action === "refunds") {
      const { data, error } = await db.from("memorial_refund_queue")
        .select("*").order("refunded_at", { ascending: false });
      if (error) return fail("Unable to load refund reviews.", 500);
      return NextResponse.json({ reviews: data });
    }

    if (body.action === "importRefund") {
      const intent = String(body.intent || "").trim();
      if (!/^pi_[a-zA-Z0-9]{8,100}$/.test(intent)) return fail("Enter a Stripe payment ID beginning with pi_.");
      if (!process.env.STRIPE_SECRET_KEY) return fail("Stripe is unavailable.", 503);
      try {
        const found = await importUpgradeRefund(db, new Stripe(process.env.STRIPE_SECRET_KEY), intent);
        if (!found) return fail("No matching upgrade found.");
        return NextResponse.json({ message: "Upgrade refund checked. Previously resolved items stay closed." });
      } catch {
        return fail("Could not verify a refunded upgrade. Check the payment ID and try again.", 422);
      }
    }

    if (body.action === "resolveRefund") {
      if (!body.snapshot?.reference || !["restore","restrict","retain"].includes(body.decision) ||
          typeof body.reason !== "string" || body.reason.trim().length < 5 || body.reason.length > 500) {
        return fail("Choose an action and give a reason of 5 to 500 characters.");
      }
      const { data: slug, error } = await db.rpc("resolve_memorial_refund", {
        p_snapshot: body.snapshot, p_decision: body.decision,
        p_reason: body.reason.trim(), p_actor: auth.user.id,
      });
      if (error) return fail("This review could not be saved. Refresh and check the current plan.", 409);
      if (slug && body.decision !== "retain") {
        for (const path of ["/", "/search", "/memorials", "/my-memorials", "/sitemap.xml", "/memorial/" + slug]) {
          revalidatePath(path);
        }
      }
      return NextResponse.json({ message: "Decision recorded. No Stripe payment was changed." });
    }

    if (body.action === "list") {
      const search = String(body.search || "").trim().slice(0, 150);

      let query = db.from("memorials")
        .select(fields)
        .order("id", { ascending: false })
        .limit(100);

      if (/^\d+$/.test(search)) {
        query = query.eq("id", search);
      } else if (search) {
        query = query.ilike("full_name", `%${search}%`);
      }

      const { data, error } = await query;

      if (error) {
        return fail("Unable to load memorials.", 500);
      }

      const owners = [...new Set(
        (data || []).map(item => item.owner_id).filter(Boolean)
      )];

      const bans = new Map<string, string | null>();

      for (let i = 0; i < owners.length; i += 10) {
        await Promise.all(
          owners.slice(i, i + 10).map(async ownerId => {
            try {
              const { data: account, error } =
                await db.auth.admin.getUserById(ownerId);

              if (!error && account.user) {
                bans.set(
                  ownerId,
                  account.user.banned_until || null
                );
              }
            } catch {
              // Account status remains unknown.
            }
          })
        );
      }

      return NextResponse.json({
        memorials: (data || []).map(item => ({
          ...item,
          owner_banned_until: bans.get(item.owner_id)
        }))
      });
    }

    if (["review", "approve"].includes(body.action)) {
      const reference = String(body.reference || "").trim();

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reference)) {
        return fail("Enter a valid rejection reference number.");
      }

      const fields = "id,owner_id,memorial_scope,field_name,content_type,review_text,photo_url,reviewable,created_at,approved_at";

      const { data: review, error } = await db
        .from("memorial_moderation_reviews")
        .select(fields)
        .eq("id", reference)
        .maybeSingle();

      if (error) return fail("Unable to load review.", 500);

      if (!review) return fail("Rejection reference not found.", 404);

      if (!review.reviewable) {
        return fail("This content is not eligible for ordinary administrative approval.", 403);
      }

      if (review.content_type === "photo") {
        const prefix = `review/${review.owner_id}/`;
        const path = String(review.photo_url || "");

        if (
          !path.startsWith(prefix) ||
          !/^[0-9a-f-]{36}\.jpg$/i.test(
            path.slice(prefix.length)
          )
        ) {
          return fail(
            "A secure photograph review is not available.",
            403
          );
        }

        if (body.action === "review") {
          const { data: signed, error: signedError } =
            await db.storage
              .from("memorial-photo-review")
              .createSignedUrl(path, 300);

          if (signedError || !signed?.signedUrl) {
            return fail(
              "Unable to open the private photograph.",
              503
            );
          }

          return NextResponse.json({
            review: {
              ...review,
              photo_url: signed.signedUrl
            }
          }, {
            headers: {
              "Cache-Control": "no-store"
            }
          });
        }
      }

      if (body.action === "review") {
        return NextResponse.json({ review }, {
          headers: {
            "Cache-Control": "no-store"
          }
        });
      }

      if (review.approved_at) {
        return NextResponse.json({ message: "This content has already been approved." });
      }

      const { data: approved, error: approvalError } = await db
        .from("memorial_moderation_reviews")
        .update({
          approved_at: new Date().toISOString(),
          approved_by: auth.user.id
        })
        .eq("id", reference)
        .eq("reviewable", true)
        .is("approved_at", null)
        .select("id")
        .maybeSingle();

      if (approvalError || !approved) {
        return fail("Unable to approve content. Please reload the review.", 409);
      }

      return NextResponse.json({
        message: "Content approved. The owner may now retry saving the same entry."
      });
    }

    const id = Number(body.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return fail("Invalid memorial ID.");
    }

    if (!["remove", "ban", "reinstate"].includes(body.action)) {
      return fail("Invalid action.");
    }

    const { data: memorial, error: lookupError } =
      await db.from("memorials")
        .select(fields)
        .eq("id", id)
        .single();

    if (lookupError || !memorial) {
      return fail("Memorial not found.", 404);
    }

    if (body.action === "reinstate") {
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!reason || reason.length > 500 || body.confirmed !== true) {
        return fail("Confirm reinstatement and provide a reason (1–500 characters).");
      }
      if (!memorial.moderation_removed_at || body.removedAt !== memorial.moderation_removed_at) {
        return fail("Removal status changed. Search again.", 409);
      }

      const { data: published, error } = await db.rpc("reinstate_memorial", {
        p_id: id,
        p_removed_at: memorial.moderation_removed_at,
        p_admin: auth.user.id,
        p_reason: reason
      });
      if (error || typeof published !== "boolean") {
        return fail("Unable to reinstate memorial. Refresh and check its status.", 409);
      }

      revalidatePath(`/memorial/${memorial.slug}`);
      revalidatePath("/memorials");
      revalidatePath("/search");
      revalidatePath("/");
      revalidatePath("/sitemap.xml");
      revalidatePath("/my-memorials");
      return NextResponse.json({
        message: published
          ? "Memorial reinstated and published. Account status unchanged."
          : "Memorial reinstated as unpublished. Account status unchanged."
      });
    }

    if (body.action === "remove") {
      if (memorial.moderation_removed_at) {
        return NextResponse.json({
          message: "Memorial already removed."
        });
      }

      const { data, error } = await db.from("memorials")
        .update({
          is_draft: true,
          is_published: false,
          moderation_removed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("id", id)
        .is("moderation_removed_at", null)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        return fail("Unable to remove memorial.", 409);
      }

      revalidatePath(`/memorial/${memorial.slug}`);
      revalidatePath("/memorials");
      revalidatePath("/search");
      revalidatePath("/");
      revalidatePath("/sitemap.xml");

      let notificationMessage = "";

      try {
        if (!memorial.owner_id) {
          throw new Error("No memorial owner.");
        }

        const { data: owner, error: ownerError } =
          await db.auth.admin.getUserById(memorial.owner_id);

        if (ownerError || !owner.user?.email) {
          throw new Error("Owner email unavailable.");
        }

        const delivery = await transporter.sendMail({
          from: '"MyEMemorial" <help@myememorial.com>',
          replyTo: "help@myememorial.com",
          to: owner.user.email,
          subject: "Notice of MyEMemorial Removal",
          text: [
            "Dear MyEMemorial Member,",
            "Your MyEMemorial has been removed because it appears to contain content that violates our Terms of Service.",
            "Please be advised that repeated violations of our Terms of Service, including the creation or recreation of prohibited memorials, may result in your account being permanently banned from MyEMemorial.",
            "If you believe your MyEMemorial was removed in error, please contact help@myememorial.com for assistance.",
            "MyEMemorial Administration",
            "Where Life's Stories Are Told."
          ].join("\n\n")
        });

        if (!delivery.accepted?.length) {
          throw new Error("Email was not accepted.");
        }

        notificationMessage =
          " Owner notification email sent.";
      } catch (error) {
        console.error(
          "MEMORIAL REMOVAL EMAIL FAILED:",
          id
        );

        notificationMessage =
          " WARNING: Owner notification email could not be sent.";
      }

      return NextResponse.json({
        message:
          "Memorial removed. Database record preserved." +
          notificationMessage
      });
    }

    if (body.action === "ban") {
      if (!memorial.owner_id) {
        return fail("No owner account found.");
      }

      const { data, error } =
        await db.auth.admin.getUserById(memorial.owner_id);

      if (error || !data.user) {
        return fail("Owner account not found.", 404);
      }

      if (
        data.user.id === auth.user.id ||
        data.user.email?.toLowerCase() === ADMIN_EMAIL
      ) {
        return fail("The administrator cannot be banned.", 403);
      }

      const result = await db.auth.admin.updateUserById(
        memorial.owner_id,
        { ban_duration: "87600h" }
      );

      if (result.error) {
        return fail("Unable to ban account.", 500);
      }

      return NextResponse.json({
        message: "Owner account banned for 10 years."
      });
    }

    return fail("Invalid action.");

  } catch (error) {
    console.error("ADMIN MEMORIAL ERROR:", error);
    return fail("Unable to complete request.", 500);
  }
}
