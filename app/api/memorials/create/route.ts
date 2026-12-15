import { createModerationReviewSession } from "../../../../lib/memorial-moderation-reviews";
import { screenMemorialPhotos } from "../../../../lib/memorial-photo-moderation";
import { screenMemorialText } from "../../../../lib/memorial-moderation";
import {
  MemorialVideoLimitError,
  memorialVideoDurationRows,
  parseVideoUrls,
  prepareMemorialVideoDurations,
} from "../../../../lib/memorial-video-metadata";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomBytes, scryptSync } from "crypto";
import Stripe from "stripe";
export const runtime = "nodejs";
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

function hashBackupPassword(password: string) {
  const trimmedPassword = String(password || "");

  if (!trimmedPassword) {
    return "";
  }

  const salt = randomBytes(16).toString("hex");

  const hash = scryptSync(
    trimmedPassword,
    salt,
    64
  ).toString("hex");

  return `scrypt$${salt}$${hash}`;
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const token = authHeader?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json(
        { error: "You must be signed in to create a memorial." },
        { status: 401 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || "",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
      {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      }
    );

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);

    if (user && !userError) {
      const { data: currentAccount, error: accountError } =
        await supabaseAdmin.auth.admin.getUserById(user.id);

      if (accountError || !currentAccount.user) {
        return NextResponse.json(
          { error: "Your account status could not be verified." },
          { status: 503 }
        );
      }

      if (
        currentAccount.user.banned_until &&
        Date.parse(currentAccount.user.banned_until) > Date.now()
      ) {
        return NextResponse.json(
          { error: "Your account has been banned from MyEMemorial. Contact help@myememorial.com for assistance." },
          { status: 403 }
        );
      }
    }

    if (userError || !user) {
      return NextResponse.json(
        { error: "Your sign-in session could not be verified." },
        { status: 401 }
      );
    }

    const body = await req.json();

   const slug = String(body?.slug || "").trim();
const memorialData = body?.memorialData;
const giftToken = String(body?.giftToken || "").trim();
const sessionId = String(body?.sessionId || "").trim();
const promoCode = String(body?.promoCode || "")
  .trim()
  .toUpperCase();
const presentationPublicId = String(
  body?.presentationPublicId || ""
).trim();

    if (
      !slug ||
      !memorialData ||
      typeof memorialData !== "object" ||
      Array.isArray(memorialData)
    ) {
      return NextResponse.json(
        { error: "Missing memorial creation information." },
        { status: 400 }
      );
    }
    let verifiedStripePlan: string | null = null;

if (sessionId) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!stripeSecretKey) {
    return NextResponse.json(
      { error: "Stripe payment verification is not configured." },
      { status: 500 }
    );
  }

  const stripe = new Stripe(stripeSecretKey, {
    apiVersion: "2026-04-22.dahlia",
  });

  const session =
    await stripe.checkout.sessions.retrieve(sessionId);

  const stripePlan = session.metadata?.plan;
  const checkoutType =
    session.metadata?.checkoutType || "standard";

  if (session.payment_status !== "paid") {
    return NextResponse.json(
      { error: "Payment has not been completed." },
      { status: 402 }
    );
  }

  if (checkoutType !== "standard") {
    return NextResponse.json(
      { error: "This payment session cannot be used to create a memorial." },
      { status: 403 }
    );
  }

  if (
    stripePlan !== "basic" &&
    stripePlan !== "plus" &&
    stripePlan !== "premium"
  ) {
    return NextResponse.json(
      { error: "This payment session has an invalid memorial plan." },
      { status: 400 }
    );
  }

  verifiedStripePlan = stripePlan;
}
let verifiedGiftPlan: string | null = null;

if (giftToken) {
  const { data: gift, error: giftError } =
    await supabaseAdmin
      .from("memorial_gifts")
      .select(`
        id,
        recipient_email,
        memorial_id,
        gift_type,
        plan,
        status,
        claimed_at,
        claimed_by,
        expires_at
      `)
      .eq("claim_token", giftToken)
      .single();

  if (giftError || !gift) {
    return NextResponse.json(
      { error: "This gift could not be verified." },
      { status: 403 }
    );
  }

  if (
    String(gift.recipient_email || "").toLowerCase() !==
    String(user.email || "").toLowerCase()
  ) {
    return NextResponse.json(
      { error: "This gift belongs to a different account." },
      { status: 403 }
    );
  }

  if (
    gift.status !== "claimed" ||
    !gift.claimed_at ||
    gift.claimed_by !== user.id
  ) {
    return NextResponse.json(
      { error: "This gift has not been claimed by your account." },
      { status: 403 }
    );
  }

  if (
    gift.expires_at &&
    new Date(gift.expires_at).getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: "This gift has expired." },
      { status: 410 }
    );
  }

  if (
    gift.plan !== "basic" &&
    gift.plan !== "plus" &&
    gift.plan !== "premium"
  ) {
    return NextResponse.json(
      { error: "This gift has an invalid memorial plan." },
      { status: 400 }
    );
  }

  if (gift.memorial_id !== null) {
    return NextResponse.json(
      { error: "This gift is already assigned to a memorial." },
      { status: 409 }
    );
  }

  if (
    (gift.gift_type === "personal") !==
    (memorialData.is_living_preplan === true)
  ) {
    return NextResponse.json(
      { error: "This gift is for a different memorial type." },
      { status: 400 }
    );
  }

  verifiedGiftPlan = gift.plan;
}
let verifiedPromoPlan: string | null = null;
let verifiedPromotionCategory: string | null = null;

if (promoCode) {
  const { data: promo, error: promoError } =
    await supabaseAdmin
      .from("promo_codes")
      .select(
        "code, allowed_plan, promotion_category, is_active, max_uses, uses_count, expires_at"
      )
      .eq("code", promoCode)
      .maybeSingle();

  if (promoError) {
    console.error(
      "PROMO CODE VERIFICATION ERROR:",
      promoError
    );

    return NextResponse.json(
      { error: "Could not verify promotional code." },
      { status: 500 }
    );
  }

  if (!promo || promo.is_active !== true) {
    return NextResponse.json(
      { error: "Invalid or inactive promotional code." },
      { status: 403 }
    );
  }

  if (
    promo.max_uses &&
    Number(promo.uses_count || 0) >=
      Number(promo.max_uses)
  ) {
    return NextResponse.json(
      {
        error:
          "This promotional code has reached its usage limit.",
      },
      { status: 403 }
    );
  }

  if (
    promo.expires_at &&
    new Date(promo.expires_at).getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: "This promotional code has expired." },
      { status: 403 }
    );
  }

  if (
    promo.allowed_plan !== "basic" &&
    promo.allowed_plan !== "plus" &&
    promo.allowed_plan !== "premium"
  ) {
    return NextResponse.json(
      { error: "This promotional code has an invalid plan." },
      { status: 400 }
    );
  }

  verifiedPromoPlan = promo.allowed_plan;
  verifiedPromotionCategory =
    promo.promotion_category || null;
}

let verifiedPresentationId: number | null = null;

if (presentationPublicId) {
  const {
    data: presentation,
    error: presentationError,
  } = await supabaseAdmin
    .from("celebration_presentations")
    .select(`
      id,
      customer_email,
      status,
      payment_status,
      expires_at,
      claimed_by,
      claimed_at,
      memorial_id
    `)
    .eq("public_id", presentationPublicId)
    .maybeSingle();

  if (presentationError) {
    console.error(
      "PRESENTATION ENTITLEMENT VERIFICATION ERROR:",
      presentationError
    );

    return NextResponse.json(
      {
        error:
          "Could not verify this Celebration Presentation.",
      },
      { status: 500 }
    );
  }

  if (!presentation) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation could not be verified.",
      },
      { status: 403 }
    );
  }

  if (
    String(presentation.customer_email || "").toLowerCase() !==
    String(user.email || "").toLowerCase()
  ) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation belongs to a different account.",
      },
      { status: 403 }
    );
  }

  if (
    presentation.payment_status !== "paid" ||
    presentation.status !== "active"
  ) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation is not eligible to create a MyEMemorial.",
      },
      { status: 403 }
    );
  }

  if (
    presentation.expires_at &&
    new Date(presentation.expires_at).getTime() <
      Date.now()
  ) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation's 60-day access period has expired.",
      },
      { status: 410 }
    );
  }

  if (
    !presentation.claimed_at ||
    presentation.claimed_by !== user.id
  ) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation has not been claimed by your account.",
      },
      { status: 403 }
    );
  }

  if (presentation.memorial_id) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation is already linked to a MyEMemorial.",
      },
      { status: 409 }
    );
  }

  const parsedPresentationId = Number(presentation.id);

  if (
    !Number.isFinite(parsedPresentationId) ||
    parsedPresentationId <= 0
  ) {
    return NextResponse.json(
      {
        error:
          "This Celebration Presentation could not be verified.",
      },
      { status: 500 }
    );
  }

  verifiedPresentationId = parsedPresentationId;
}

const hasVerifiedEntitlement =
  Boolean(verifiedGiftPlan) ||
  Boolean(verifiedStripePlan) ||
  Boolean(verifiedPromoPlan) ||
  Boolean(verifiedPresentationId);

const isDraft =
  memorialData.is_draft !== false;

if (!isDraft && memorialData.is_living_preplan !== true) {
  const firstName = user.user_metadata?.first_name;
  const lastName = user.user_metadata?.last_name;
  if (typeof firstName !== "string" || !firstName.trim() || typeof lastName !== "string" || !lastName.trim()) {
    return NextResponse.json({ error: "Please save your first and last name in Basic Information before publishing." }, { status: 400 });
  }
}

if (!hasVerifiedEntitlement && !isDraft) {
  return NextResponse.json(
    {
      error:
        "A valid payment, gift, promotional code, or claimed Celebration Presentation is required before completing this memorial.",
    },
    { status: 403 }
  );
}
    const backupPassword =
      typeof memorialData.backup_password === "string"
        ? memorialData.backup_password
        : "";

    const insertData = {
  ...memorialData,

  ...(!hasVerifiedEntitlement && isDraft
    ? {
        payment_status: null,
        payment_source: null,
        beta_code_used: null,
        promotion_category: null,
        is_published: false,
        needs_review: false,
      }
    : {}),

  ...(verifiedGiftPlan
  ? {
      plan: verifiedGiftPlan,
      payment_status: "paid",
      payment_source: "gift",
      beta_code_used: null,
      promotion_category: null,
    }
  : verifiedStripePlan
    ? {
        plan: verifiedStripePlan,
        payment_status: "paid",
        payment_source: "stripe",
        beta_code_used: null,
        promotion_category: null,
      }
    : verifiedPromoPlan
      ? {
          plan: verifiedPromoPlan,
          payment_status: "free_beta",
          payment_source: "beta_code",
          beta_code_used: promoCode,
          promotion_category:
            verifiedPromotionCategory,
        }
      : verifiedPresentationId
        ? {
            plan: "free",
            payment_status: "free",
            payment_source: "free_plan",
            beta_code_used: null,
            promotion_category: null,
            is_published: false,
            needs_review: false,
          }
        : {}),

      /*
       * Never accept ownership from the browser.
       * The signed-in user becomes the owner.
       */
      owner_id: user.id,
      is_draft: isDraft,
      ...(isDraft ? { is_published: false } : {}),

      /*
       * Make sure the slug sent separately matches
       * the slug stored in the memorial record.
       */
      slug,

      /*
       * Never store a new backup password as plain text.
       */
      backup_password: hashBackupPassword(
        backupPassword
      ),
    };

    const review = await createModerationReviewSession(
      user.id,
      `new:${slug}`
    );

    const screening = await screenMemorialText(insertData, {}, review);

    if (screening) {
      return NextResponse.json(
        { error: screening.error },
        { status: screening.status }
      );
    }

    const photoScreening = await screenMemorialPhotos(insertData, {}, user.id, slug);

    if (photoScreening) {
      return NextResponse.json(
        { error: photoScreening.error },
        { status: photoScreening.status }
      );
    }

    const playbackIds = parseVideoUrls(insertData.video_urls);
    const verifiedDurations = await prepareMemorialVideoDurations({
      playbackIds,
      previousPlaybackIds: [],
      knownDurations: new Map(),
      plan: String(insertData.plan ?? ""),
      extraMinutes: 0,
    });

    if (verifiedGiftPlan) {
      const videoRows = memorialVideoDurationRows(
        0, playbackIds, insertData.video_notes, verifiedDurations
      );

      const { data: giftMemorialId, error: giftCreateError } =
        await supabaseAdmin.rpc("create_gift_memorial", {
          p_gift_token: giftToken,
          p_user_id: user.id,
          p_user_email: user.email,
          p_memorial: insertData,
          p_video_rows: videoRows,
        });

      if (giftCreateError || !giftMemorialId) {
        console.error("GIFT MEMORIAL CREATE ERROR:", giftCreateError);

        return NextResponse.json(
          {
            error: giftCreateError?.message === "Gift has already been used"
              ? "This gift has already been used."
              : "Your gifted memorial could not be created. Please try again.",
          },
          {
            status: giftCreateError?.message === "Gift has already been used"
              ? 409 : 500,
          }
        );
      }

      return NextResponse.json({
        success: true,
        memorialId: Number(giftMemorialId),
        slug,
      });
    }

    const { data: createdMemorial, error: insertError } =
      await supabaseAdmin
        .from("memorials")
        .insert(insertData)
        .select("id")
        .single();

    if (insertError) {
      console.error(
        "MEMORIAL CREATE API INSERT ERROR:",
        insertError
      );

      return NextResponse.json(
        { error: insertError.message },
        { status: 500 }
      );
    }

    if (!createdMemorial) {
      return NextResponse.json(
        { error: "The memorial was not created." },
        { status: 500 }
      );
    }

    const durationRows = memorialVideoDurationRows(
      createdMemorial.id, playbackIds, insertData.video_notes, verifiedDurations,
    );
    if (durationRows.length > 0) {
      const { error } = await supabaseAdmin.from("memorial_videos").insert(durationRows);
      if (error) {
        const rollback = await supabaseAdmin.from("memorials")
          .delete().eq("id", createdMemorial.id).eq("owner_id", user.id);
        if (rollback.error) console.error("MEMORIAL CREATE ROLLBACK ERROR:", rollback.error);
        throw error;
      }
    }

    if (verifiedPresentationId) {
      const {
        data: linkedPresentation,
        error: linkError,
      } = await supabaseAdmin
        .from("celebration_presentations")
        .update({
          memorial_id: createdMemorial.id,
        })
        .eq("id", verifiedPresentationId)
        .eq("claimed_by", user.id)
        .is("memorial_id", null)
        .select("id")
        .maybeSingle();

      if (linkError || !linkedPresentation) {
        console.error(
          "PRESENTATION MEMORIAL LINK ERROR:",
          linkError ||
            "Presentation was linked by another request."
        );

        const { error: rollbackError } =
          await supabaseAdmin
            .from("memorials")
            .delete()
            .eq("id", createdMemorial.id)
            .eq("owner_id", user.id);

        if (rollbackError) {
          console.error(
            "PRESENTATION MEMORIAL ROLLBACK ERROR:",
            rollbackError
          );
        }

        return NextResponse.json(
          {
            error:
              "The MyEMemorial could not be linked to this Celebration Presentation. Please try again.",
          },
          { status: linkError ? 500 : 409 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      memorialId: createdMemorial.id,
      slug,
    });
  } catch (error) {
    if (error instanceof MemorialVideoLimitError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error(
      "MEMORIAL CREATE API ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Server error." },
      { status: 500 }
    );
  }
}
