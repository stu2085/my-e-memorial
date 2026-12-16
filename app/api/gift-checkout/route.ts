import { confirmPurchase } from "../../../lib/confirm-purchase";
import crypto from "crypto";
import { checkoutGa4Metadata } from "../../../lib/ga4-server-config";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

import {
  prices as PLAN_PRICES,
  modes,
  occasions,
  scheduledTime,
} from "../../../lib/gift-options";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      purchaserName,
      purchaserEmail,
      recipientName,
      recipientEmail,
      personalMessage,
      deliveryMode = "immediate",
      deliveryDate,
      certificate,
      plan,
      giftType,
      ga4Context,
    } = body;

    const cleanPurchaserName =
      typeof purchaserName === "string" ? purchaserName.trim() : "";

    const cleanPurchaserEmail =
      typeof purchaserEmail === "string"
        ? purchaserEmail.trim().toLowerCase()
        : "";

    const cleanRecipientName =
      typeof recipientName === "string" ? recipientName.trim() : "";

    const cleanRecipientEmail =
      typeof recipientEmail === "string"
        ? recipientEmail.trim().toLowerCase()
        : "";

    const cleanMessage =
      typeof personalMessage === "string"
        ? personalMessage.trim().slice(0, 2000)
        : "";

    const cleanPlan = typeof plan === "string" ? plan.trim().toLowerCase() : "";
    const cleanGiftType = giftType === "personal" ? "personal" : "memorial";
    if (
      !cleanPurchaserName ||
      !cleanPurchaserEmail ||
      !cleanRecipientName ||
      !cleanRecipientEmail ||
      !Object.hasOwn(PLAN_PRICES, cleanPlan) ||
      !modes.includes(deliveryMode) ||
      !["personal", "memorial"].includes(giftType) ||
      ![cleanPurchaserEmail, cleanRecipientEmail].every((address) =>
        /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address),
      )
    ) {
      return NextResponse.json(
        { error: "Missing or invalid gift information." },
        { status: 400 },
      );
    }
    const deliveryAt =
      deliveryMode === "scheduled" ? scheduledTime(deliveryDate) : null;
    if (deliveryMode === "scheduled" && !deliveryAt) {
      return NextResponse.json(
        { error: "Choose a future date within one year, Eastern time." },
        { status: 400 },
      );
    }
    if (
      deliveryMode !== "immediate" &&
      cleanRecipientEmail === cleanPurchaserEmail
    ) {
      return NextResponse.json(
        {
          error: "Use a separate purchaser email to keep this gift a surprise.",
        },
        { status: 400 },
      );
    }
    const label = (value: unknown) =>
      typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    const card = certificate && {
      from: label(certificate.from),
      to: label(certificate.to),
      honor: cleanGiftType === "personal" ? "" : label(certificate.honor),
      occasion: label(certificate.occasion),
    };
    if (
      (deliveryMode === "print" && !card) ||
      (card &&
        (!occasions.includes(card.occasion) ||
          !card.from ||
          !card.to ||
          (cleanGiftType === "memorial" && !card.honor) ||
          Math.max(card.from.length, card.to.length, card.honor.length) > 48 ||
          typeof personalMessage !== "string" ||
          personalMessage.length > 360))
    ) {
      return NextResponse.json(
        { error: "Check your gift names, occasion and message." },
        { status: 400 },
      );
    }
    // Reject glyphs missing from the embedded Latin fonts before taking payment.
    if (deliveryMode === "print") {
      const printed = [
        card.from,
        card.to,
        card.honor,
        cleanMessage,
        cleanGiftType === "personal" ? cleanRecipientName : "",
      ].join(" ");
      const unsupported = printed.match(
        /[^\s\x20-\x7E\u00A0-\u00B4\u00B6-\u00FF‘’“”–—…•]/u,
      );
      if (unsupported)
        return NextResponse.json(
          {
            error:
              "The certificate font cannot print “" +
              unsupported[0] +
              "”. Please replace it before checkout.",
          },
          { status: 400 },
        );
    }
    const confirmation = confirmPurchase(body, {
      item: (cleanGiftType === "personal" ? "Living MyEMemorial" : "MyEMemorial") +
        " " + cleanPlan.charAt(0).toUpperCase() + cleanPlan.slice(1) + " gift certificate",
      cents: PLAN_PRICES[cleanPlan], taxable: false, gift: true,
    }, JSON.stringify([cleanPurchaserEmail,cleanRecipientEmail,deliveryMode,deliveryAt]));
    if (confirmation instanceof Response) return confirmation;
    const claimToken = crypto.randomBytes(32).toString("hex");
    const { data: gift, error: giftError } = await supabaseAdmin
      .from("memorial_gifts")
      .insert({
        purchaser_name: cleanPurchaserName,
        purchaser_email: cleanPurchaserEmail,
        recipient_name: cleanRecipientName,
        recipient_email: cleanRecipientEmail,
        personal_message: cleanMessage,
        plan: cleanPlan,
        gift_type: cleanGiftType,
        status: "pending_payment",
        claim_token: claimToken,
        delivery_mode: deliveryMode,
        delivery_at: deliveryAt,
        certificate: card || null,
        redemption_code:
          deliveryMode === "print"
            ? crypto.randomBytes(10).toString("hex").toUpperCase()
            : null,
      })
      .select("id")
      .single();

    if (giftError || !gift) {
      console.error("GIFT INSERT ERROR:", giftError);

      return NextResponse.json(
        { error: "Could not create the gift purchase." },
        { status: 500 },
      );
    }

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",

      customer_email: cleanPurchaserEmail,

      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: PLAN_PRICES[cleanPlan],
            product_data: {
              name: `${
                cleanGiftType === "personal"
                  ? "Gift a Living MyEMemorial"
                  : "Gift a MyEMemorial"
              } — ${cleanPlan.charAt(0).toUpperCase() + cleanPlan.slice(1)} Plan`,

              description:
                cleanGiftType === "personal"
                  ? `A Living MyEMemorial gift for ${cleanRecipientName}`
                  : `A MyEMemorial gift for ${cleanRecipientName}`,
            },
          },
        },
      ],

      metadata: {
        ...checkoutGa4Metadata(req, ga4Context),
        ...confirmation,
        checkoutType: "gift",
        deliveryMode,
        deliveryDate: deliveryAt?.slice(0, 10) || "",
        giftId: gift.id,
        plan: cleanPlan,
        giftType: cleanGiftType,
      },

      success_url: `${baseUrl}/gift/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:
        cleanGiftType === "personal"
          ? `${baseUrl}/gift?type=personal&cancelled=true`
          : `${baseUrl}/gift?cancelled=true`,
    });

    const { error: updateError } = await supabaseAdmin
      .from("memorial_gifts")
      .update({
        stripe_checkout_session_id: session.id,
      })
      .eq("id", gift.id);

    if (updateError) {
      console.error("GIFT SESSION UPDATE ERROR:", updateError);

      return NextResponse.json(
        { error: "Could not save the Stripe Checkout session." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      giftId: gift.id,
      checkoutUrl: session.url,
    });
  } catch (error) {
    console.error("GIFT CHECKOUT ERROR:", error);

    return NextResponse.json(
      { error: "Could not begin gift checkout." },
      { status: 500 },
    );
  }
}
