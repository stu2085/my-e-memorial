import {deliverGift} from "../../../lib/gift-delivery";
import {prices} from "../../../lib/gift-options";
import {
  PREMIUM_VIDEO_PACK_PRICE_CENTS,
  PREMIUM_VIDEO_PACK_TYPE,
} from "../../../lib/premium-video-pack";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);
import { transporter } from "../../lib/email";
import { activateCelebrationPurchase, cancelFullyRefundedCelebration } from "../../lib/celebration-purchase";
import { preserveLinkedCelebration } from "../../lib/preserve-linked-celebration";

type MetaPurchaseEventInput = {
  eventId: string;
  sessionId: string;
  value: number;
  currency: string;
  email: string | null | undefined;
  contentName: string;
  contentCategory: string;
  eventSourceUrl: string;
};

function hashMetaUserValue(value: string) {
  return createHash("sha256")
    .update(value.trim().toLowerCase())
    .digest("hex");
}

async function sendMetaPurchaseEvent({
  eventId,
  sessionId,
  value,
  currency,
  email,
  contentName,
  contentCategory,
  eventSourceUrl,
}: MetaPurchaseEventInput) {
  const datasetId =
    process.env.META_DATASET_ID ||
    process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID;

  const accessToken =
    process.env.META_CONVERSIONS_API_ACCESS_TOKEN;

  if (!datasetId || !accessToken) {
    console.warn(
      "Meta Purchase event not sent because the Conversions API dataset ID or access token is not configured."
    );
    return;
  }

  if (!email?.trim()) {
    console.warn(
      "Meta Purchase event not sent because the purchaser email is unavailable."
    );
    return;
  }

  const graphVersion =
    process.env.META_GRAPH_API_VERSION || "v26.0";

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        event_source_url: eventSourceUrl,
        user_data: {
          em: [hashMetaUserValue(email)],
        },
        custom_data: {
          value,
          currency: currency.toUpperCase(),
          content_name: contentName,
          content_category: contentCategory,
          order_id: sessionId,
        },
      },
    ],
  };

  const testEventCode =
    process.env.META_TEST_EVENT_CODE?.trim();

  if (testEventCode) {
    payload.test_event_code = testEventCode;
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(
        datasetId
      )}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      console.error(
        "META CONVERSIONS API PURCHASE ERROR:",
        result || {
          status: response.status,
          statusText: response.statusText,
        }
      );
      return;
    }

    console.log("Meta Purchase event sent:", {
      eventId,
      sessionId,
      response: result,
    });
  } catch (error) {
    // Analytics must never block a valid Stripe purchase.
    console.error(
      "META CONVERSIONS API REQUEST ERROR:",
      error
    );
  }
}

export async function POST(req: Request) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSecretKey || !webhookSecret) {
    return NextResponse.json(
      { error: "Missing Stripe webhook settings" },
      { status: 500 }
    );
  }

  const stripe = new Stripe(stripeSecretKey, {
    apiVersion: "2026-04-22.dahlia",
  });

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing Stripe signature" }, { status: 400 });
  }

  let event: Stripe.Event;
let eventId = "";

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    eventId = event.id;

const { data: existingWebhook } = await supabase
  .from("processed_webhooks")
  .select("id")
  .eq("event_id", eventId)
  .maybeSingle();

if (existingWebhook) {
  

  return NextResponse.json({ received: true });
}


  } catch (err) {
    console.error("Stripe webhook verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

 if (event.type === "checkout.session.completed" ||
     (event.type === "checkout.session.async_payment_succeeded" && event.data.object.metadata?.checkoutType === "gift")) {
  const session = event.data.object as Stripe.Checkout.Session;

  console.log("Stripe checkout completed metadata:", session.metadata);

    const advertiserId = session.metadata?.advertiserId;
    const plan = session.metadata?.plan;
const billingPlanFromCheckout = session.metadata?.billingPlan;
const customerEmail = session.customer_details?.email;
const canSendCustomerEmail =
  customerEmail &&
  !customerEmail.toLowerCase().endsWith("@example.com");
const checkoutType =
  session.metadata?.checkoutType ||
  session.metadata?.type;
if (checkoutType === PREMIUM_VIDEO_PACK_TYPE) {
  const memorialId = Number(session.metadata?.memorialId);
  const attemptId = session.metadata?.attemptId;
  if (
    session.mode !== "payment" || session.payment_status !== "paid" ||
    session.currency !== "usd" || session.amount_subtotal !== PREMIUM_VIDEO_PACK_PRICE_CENTS ||
    !Number.isSafeInteger(memorialId) || memorialId <= 0 || !attemptId
  ) {
    return NextResponse.json({ error: "Invalid Premium video add-on payment." }, { status: 400 });
  }

  const { error } = await supabase.rpc("fulfill_premium_video_pack", {
    p_memorial_id: memorialId,
    p_attempt_id: attemptId,
    p_stripe_session_id: session.id,
  });
  if (error) {
    console.error("PREMIUM VIDEO PACK FULFILLMENT ERROR:", error);
    return NextResponse.json({ error: "Could not add purchased video time." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
if (checkoutType === "celebration_presentation") {
  try {
    await activateCelebrationPurchase(stripe, session, event.created);
    const { error: processedError } = await supabase.from("processed_webhooks")
      .upsert({ event_id: eventId }, { onConflict: "event_id", ignoreDuplicates: true });
    if (processedError) throw processedError;
    return NextResponse.json({ received: true });
  } catch (purchaseError) {
    console.error("CELEBRATION PURCHASE WEBHOOK ERROR:", purchaseError);
    return NextResponse.json({ error: "Presentation payment processing could not be completed." }, { status: 500 });
  }
}
const fromPlan = session.metadata?.fromPlan;
const toPlan = session.metadata?.toPlan;

const memorialAmountPaid = session.amount_total
  ? `$${(session.amount_total / 100).toFixed(2)}`
  : "";
  const memorialId = session.metadata?.memorialId;
const quantity = Number(session.metadata?.quantity || 0);

const isPrimaryMemorialPurchase =
  (plan === "basic" || plan === "plus" || plan === "premium") &&
  checkoutType !== "gift" &&
  checkoutType !== "upgrade";

if (
  event.livemode && session.livemode &&
  isPrimaryMemorialPurchase &&
  session.payment_status === "paid" &&
  typeof session.amount_total === "number" &&
  session.amount_total > 0
) {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  await sendMetaPurchaseEvent({
    eventId: `memorial_${session.id}`,
    sessionId: session.id,
    value: session.amount_total / 100,
    currency: session.currency?.toUpperCase() || "USD",
    email: customerEmail,
    contentName: `${plan} MyEMemorial`,
    contentCategory: "MyEMemorial purchase",
    eventSourceUrl: siteUrl,
  });
}

if (plan === "extra_videos") {
  const expectedAmount = quantity * 995;

  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 20
  ) {
    console.error(
      "Invalid Video Memory Pack quantity:",
      quantity
    );

    return NextResponse.json(
      { error: "Invalid Video Memory Pack quantity." },
      { status: 400 }
    );
  }

  if (
    session.payment_status !== "paid" ||
    session.amount_total !== expectedAmount
  ) {
    console.error(
      "Video Memory Pack payment verification failed:",
      {
        quantity,
        expectedAmount,
        actualAmount: session.amount_total,
        paymentStatus: session.payment_status,
      }
    );

    return NextResponse.json(
      { error: "Video Memory Pack payment could not be verified." },
      { status: 400 }
    );
  }

  
}
if (
  plan === "extra_videos" &&
  canSendCustomerEmail
) {
  await transporter.sendMail({
    from: `"MyEMemorial" <help@myememorial.com>`,
    to: customerEmail,

    subject: "Your Video Memory PackReceipt",

    html: `
      <p>Hello,</p>

      <p>
        Thank you for purchasing additional Video Memory time for your memorial.
      </p>

      <p><strong>Receipt Details:</strong></p>

    <ul>
  <li><strong>10-Minute Video Memory Packs Purchased:</strong> ${quantity}</li>
  <li><strong>Video Memory Added:</strong> ${quantity * 10} minutes</li>
  <li><strong>Amount Paid:</strong> ${memorialAmountPaid}</li>
  <li><strong>Status:</strong> Paid</li>
</ul>

      <p>
        Your additional video upload capacity is now active.
      </p>

      <p>Please keep this email for your records.</p>

      <p>Thank you,<br/>MyEMemorial</p>
    `,
  });
}

if (plan === "extra_videos" && memorialId) {
  const { data: memorial, error: memorialError } =
    await supabase
      .from("memorials")
      .select("id, extra_video_minutes")
      .eq("id", memorialId)
      .single();

  if (memorialError || !memorial) {
    console.error(
  "Video Memory Pack memorial lookup error:",
  memorialError
);

    return NextResponse.json(
      { error: "Memorial not found." },
      { status: 404 }
    );
  }

  const currentMinutes = Number(
  memorial.extra_video_minutes || 0
);

const newTotal = currentMinutes + quantity * 10;

const { error: updateError } = await supabase
  .from("memorials")
  .update({
    extra_video_minutes: newTotal,
  })
  .eq("id", memorialId);

  if (updateError) {
    console.error(
  "Video Memory Pack update error:",
  updateError
);

    return NextResponse.json(
      { error: updateError.message },
      { status: 500 }
    );
  }

  
}
    if (plan === "advertiser" && advertiserId) {
      

const advertiserIdNumber = Number(advertiserId);

if (!advertiserId || Number.isNaN(advertiserIdNumber)) {
  console.error("Missing or invalid advertiserId:", advertiserId);

  return NextResponse.json(
    { error: "Invalid advertiserId" },
    { status: 400 }
  );
}

const {
  data: existingAdvertiser,
  error: fetchAdvertiserError,
} = await supabase
  .from("advertisers")
  .select("billing_plan, expires_at")
  .eq("id", advertiserIdNumber)
  .single();

if (fetchAdvertiserError) {
  console.error("Advertiser fetch error:", fetchAdvertiserError);
  return NextResponse.json(
    { error: fetchAdvertiserError.message },
    { status: 500 }
  );
}

const now = new Date();

const currentExpiration = existingAdvertiser?.expires_at
  ? new Date(existingAdvertiser.expires_at)
  : null;

const expiresAt =
  currentExpiration && currentExpiration > now
    ? new Date(currentExpiration)
    : new Date();

const billingPlan =
  billingPlanFromCheckout ||
  existingAdvertiser?.billing_plan ||
  "monthly";

if (billingPlan === "yearly") {
  expiresAt.setMonth(expiresAt.getMonth() + 12);
} else if (billingPlan === "quarterly") {
  expiresAt.setMonth(expiresAt.getMonth() + 3);
} else {
  expiresAt.setMonth(expiresAt.getMonth() + 1);
}

const editToken =
  crypto.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const { data: advertiser, error } = await supabase
  .from("advertisers")
  .update({
    active: true,
    is_active: true,
    billing_plan: billingPlan,
    expires_at: expiresAt.toISOString(),
    reminder_7_sent: false,
    reminder_3_sent: false,
    reminder_1_sent: false,
    edit_token: editToken,
  })
  .eq("id", advertiserIdNumber)
  .select("*")
  .single();

if (error) {
  console.error("Advertiser activation error:", error);
  return NextResponse.json({ error: error.message }, { status: 500 });
}
const amountPaid =
  billingPlan === "yearly"
    ? "$999.00"
    : billingPlan === "quarterly"
      ? "$279.00"
      : "$99.00";

const billingPlanLabel =
  billingPlan === "yearly"
    ? "Yearly"
    : billingPlan === "quarterly"
      ? "Quarterly"
      : "Monthly";
      await transporter.sendMail({
        from: `"MyEMemorial" <help@myememorial.com>`,
        to: advertiser.advertiser_email,
        subject: "Your MyEMemorial Advertising is Active",
        html: `
          <p>Hello ${advertiser.contact_name || advertiser.business_name || "Advertiser"},</p>

          <p>Thank you for your payment. Your advertising on <strong>MyEMemorial</strong> is now active.</p>

          <p><strong>Advertising Details:</strong></p>
          <ul>
            <li><strong>Business:</strong> ${advertiser.business_name}</li>
            <li><strong>ZIP Code:</strong> ${advertiser.service_zip}</li>
            <li><strong>Category:</strong> ${advertiser.business_type}</li>
            <li><strong>Billing Plan:</strong> ${billingPlanLabel}</li>
<li><strong>Amount Paid:</strong> ${amountPaid}</li>
            <li><strong>Expires:</strong> ${expiresAt.toLocaleDateString()}</li>
          </ul>

          <p>
  Your advertising will remain active until
  <strong>${expiresAt.toLocaleDateString()}</strong>.
</p>

<p>
  Renewal reminder emails will be sent before expiration so you can continue reserving your ZIP code placement.
</p>

<p>
  You can manage your advertisement here:
  <br />
  <a href="${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/advertiser/${advertiser.id}/edit?token=${editToken}">
    Edit Your Advertisement
  </a>
</p>

<p>
  You can view your advertiser dashboard here:
  <br />
  <a href="${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/advertiser/${advertiser.id}/dashboard">
    View Advertiser Dashboard
  </a>
</p>

<p>Please keep this email for your records.</p>

          <p>Thank you,<br/>MyEMemorial</p>
        `,
      });
    }
    if (
  checkoutType === "upgrade" &&
  memorialId &&
  fromPlan &&
  toPlan
) {
  const validUpgradeAmounts: Record<string, number> = {
    "free:basic": 4995,
    "free:plus": 6995,
    "free:premium": 8995,
    "basic:plus": 2000,
    "basic:premium": 4000,
    "plus:premium": 2000,
  };

  const upgradeKey = `${fromPlan}:${toPlan}`;
  const expectedUpgradeAmount =
    validUpgradeAmounts[upgradeKey];

  if (!expectedUpgradeAmount) {
    console.error(
      "Invalid memorial upgrade metadata:",
      {
        memorialId,
        fromPlan,
        toPlan,
      }
    );

    return NextResponse.json(
      { error: "Invalid memorial plan upgrade." },
      { status: 400 }
    );
  }

  if (
    session.payment_status !== "paid" ||
    session.metadata?.plan !== toPlan ||
    session.amount_subtotal !== expectedUpgradeAmount
  ) {
    console.error(
      "Upgrade payment verification failed:",
      {
        memorialId,
        expectedUpgradeAmount,
        actualAmount: session.amount_total,
        paymentStatus: session.payment_status,
      }
    );

    return NextResponse.json(
      { error: "Upgrade payment could not be verified." },
      { status: 400 }
    );
  }

  const {
    data: currentMemorial,
    error: memorialLookupError,
  } = await supabase
    .from("memorials")
    .select("id, plan, owner_id, payment_status")
    .eq("id", memorialId)
    .single();

  if (memorialLookupError || !currentMemorial) {
    console.error(
      "Upgrade memorial lookup error:",
      memorialLookupError
    );

    return NextResponse.json(
      { error: "Memorial not found." },
      { status: 404 }
    );
  }

  if (currentMemorial.plan !== fromPlan && currentMemorial.plan !== toPlan) {
    console.error(
      "Upgrade memorial plan mismatch:",
      {
        memorialId,
        expectedCurrentPlan: fromPlan,
        actualCurrentPlan: currentMemorial.plan,
      }
    );

    return NextResponse.json(
      { error: "The memorial plan has changed since checkout began." },
      { status: 409 }
    );
  }

  const upgradeFields: Record<string, unknown> = {
    plan: toPlan,
  };

  if (fromPlan === "free") {
    upgradeFields.payment_status = "paid";
    upgradeFields.payment_source = "stripe";
  }

  if (currentMemorial.plan === fromPlan) {
    const { error: upgradeError } = await supabase
      .from("memorials")
      .update(upgradeFields)
      .eq("id", memorialId)
      .eq("plan", fromPlan);

    if (upgradeError) {
      console.error("Plan upgrade error:", upgradeError);
      return NextResponse.json({ error: upgradeError.message }, { status: 500 });
    }
  }

  if (currentMemorial.plan === toPlan && fromPlan === "free" &&
      currentMemorial.payment_status !== "paid") {
    const { error: paidStateError } = await supabase
      .from("memorials")
      .update({ payment_status: "paid", payment_source: "stripe" })
      .eq("id", memorialId)
      .eq("owner_id", currentMemorial.owner_id);

    if (paidStateError) {
      return NextResponse.json({ error: "The paid plan state could not be confirmed." }, { status: 500 });
    }
  }

  if (!currentMemorial.owner_id) {
    return NextResponse.json({ error: "The MyEMemorial owner could not be verified." }, { status: 500 });
  }

  try {
      await preserveLinkedCelebration(
        supabase,
        Number(memorialId),
        currentMemorial.owner_id
      );
    } catch (preservationError) {
      console.error("PAID PRESENTATION PRESERVATION ERROR:", preservationError);
      return NextResponse.json(
        { error: "The paid plan was activated, but the connected Presentation could not be preserved." },
        { status: 500 }
      );
  }

  if (canSendCustomerEmail) {
    const toPlanLabel =
      toPlan === "premium"
        ? "Premium"
        : toPlan === "plus"
          ? "Plus"
          : "Basic";

    await transporter.sendMail({
      from: `"MyEMemorial" <help@myememorial.com>`,
      to: customerEmail,
      subject: "Your Memorial Plan Upgrade Receipt",
      html: `
        <p>Hello,</p>

        <p>
          Your memorial plan has been successfully upgraded to
          <strong>${toPlanLabel}</strong>.
        </p>

        <ul>
          <li><strong>Previous Plan:</strong> ${fromPlan}</li>
          <li><strong>New Plan:</strong> ${toPlanLabel}</li>
          <li><strong>Amount Paid:</strong> ${memorialAmountPaid}</li>
        </ul>

        <p>
          Your new memorial features are now active.
        </p>

        <p>Thank you,<br/>MyEMemorial</p>
      `,
    });
  }
}
if (checkoutType === "gift") {
  const giftId = session.metadata?.giftId;

  if (!giftId) {
    console.error("Gift purchase missing giftId.");

    return NextResponse.json(
      { error: "Missing giftId." },
      { status: 400 }
    );
  }

  const { data: gift, error: giftError } = await supabase
  .from("memorial_gifts")
  .select("*")
  .eq("id", giftId)
  .single();




if (giftError || !gift) {
  console.error("Gift lookup error:", giftError);

  return NextResponse.json(
    { error: "Gift not found." },
    { status: 404 }
  );
}





if (session.payment_status !== "paid") return NextResponse.json({received:true});
if (gift.stripe_checkout_session_id !== session.id || session.currency !== "usd" ||
    session.amount_subtotal !== prices[gift.plan] || session.mode !== "payment") {
  return NextResponse.json({error:"Gift payment mismatch."},{status:400});
}
const purchasedAt = new Date();
const expiresAt = new Date(Math.max(purchasedAt.getTime(), gift.delivery_at ? Date.parse(gift.delivery_at) : 0));
expiresAt.setUTCFullYear(expiresAt.getUTCFullYear()+1);

const {
  data: processedGift,
  error: giftUpdateError,
} = await supabase
  .from("memorial_gifts")
  .update({
    status: "purchased",
    stripe_payment_intent_id:
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : null,
    amount_paid: session.amount_total || 0,
    delivery_retry_at: purchasedAt.toISOString(),
    purchased_at: purchasedAt.toISOString(),
    expires_at: expiresAt.toISOString(),
  })
  .eq("id", gift.id)
  .eq("status", "pending_payment")
  .eq("stripe_checkout_session_id", session.id)
  .select("id")
  .maybeSingle();

if (giftUpdateError) {
  console.error("Gift purchase update error:", giftUpdateError);

  return NextResponse.json(
    { error: "Could not update gift purchase." },
    { status: 500 }
  );
}

if (!processedGift) {
  console.log(
    `Gift ${gift.id} was already processed. Skipping duplicate webhook emails.`
  );

  return NextResponse.json({
    received: true,
    duplicate: true,
  });
}

const giftPurchaserEmail =
  gift.purchaser_email || customerEmail;

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

if (
  session.payment_status === "paid" &&
  typeof session.amount_total === "number" &&
  session.amount_total > 0
) {
  await sendMetaPurchaseEvent({
    eventId: `gift_${session.id}`,
    sessionId: session.id,
    value: session.amount_total / 100,
    currency: session.currency?.toUpperCase() || "USD",
    email: giftPurchaserEmail,
    contentName: gift.plan
      ? `${gift.plan} MyEMemorial Gift`
      : "MyEMemorial Gift",
    contentCategory: gift.gift_type
      ? `${gift.gift_type} gift`
      : "gift",
    eventSourceUrl:
      `${siteUrl}/gift/success?session_id=${encodeURIComponent(session.id)}`,
  });
}

try {
  await deliverGift(supabase, gift.id);
} catch {
  console.error("Gift delivery failed. Check delivery queue for gift",gift.id);
}
}
if (
  canSendCustomerEmail &&
  checkoutType !== "upgrade" &&
checkoutType !== "gift" &&
  (plan === "basic" || plan === "plus" || plan === "premium")
) {
  const planLabel =
    plan === "premium"
      ? "Premium Memorial"
      : plan === "plus"
        ? "Plus Memorial"
        : "Basic Memorial";

  await transporter.sendMail({
    from: `"MyEMemorial" <help@myememorial.com>`,
    to: customerEmail,

    subject: "Your MyEMemorial Memorial Purchase Receipt",
    html: `
      <p>Hello,</p>

      <p>
        Thank you for your payment. Your
        <strong>${planLabel}</strong>
        purchase on <strong>MyEMemorial</strong> has been received.
      </p>

      <p><strong>Receipt Details:</strong></p>

      <ul>
        <li><strong>Plan:</strong> ${planLabel}</li>
        <li><strong>Amount Paid:</strong> ${memorialAmountPaid}</li>
        <li><strong>Status:</strong> Paid</li>
      </ul>

      <p>
        You may now continue creating and saving your memorial.
      </p>

      <p>Please keep this email for your records.</p>

           <p>Thank you,<br/>MyEMemorial</p>
    `,
  });
}

const { error: processedError } = await supabase
  .from("processed_webhooks")
  .upsert(
    {
      event_id: eventId,
    },
    {
      onConflict: "event_id",
      ignoreDuplicates: true,
    }
  );

if (processedError) {
  console.error("Processed webhook insert error:", processedError);

  return NextResponse.json(
    { error: "Could not record processed webhook." },
    { status: 500 }
  );
}

}

if (event.type === "charge.refunded") {
  try {
    const charge=event.data.object as Stripe.Charge;
    const paymentIntent = typeof charge.payment_intent === "string"
      ? charge.payment_intent : charge.payment_intent?.id;
    if (paymentIntent && charge.amount_refunded > 0) {
      const { error } = await supabase.rpc("record_gift_refund", {
        p_payment_intent: paymentIntent,
        p_amount_refunded: charge.amount_refunded,
        p_full_refund: charge.refunded,
        p_refunded_at: new Date(event.created * 1000).toISOString(),
      });
      if (error) throw error;
    }
    await cancelFullyRefundedCelebration(stripe, event.data.object as Stripe.Charge);
    const { error: processedError } = await supabase.from("processed_webhooks")
      .upsert({ event_id: eventId }, { onConflict: "event_id", ignoreDuplicates: true });
    if (processedError) throw processedError;
  } catch (refundError) {
    console.error("CELEBRATION REFUND WEBHOOK ERROR:", refundError);
    return NextResponse.json({ error: "Presentation refund could not be recorded." }, { status: 500 });
  }
}

return NextResponse.json({ received: true });
}
