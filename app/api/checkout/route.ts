import { confirmPurchase } from "../../../lib/confirm-purchase";
import { checkoutGa4Metadata } from "../../../lib/ga4-server-config";
import { NextResponse, after } from "next/server";
import { requestTrackingPreferences } from "../../../lib/privacy-preferences";
import { parseGa4Context } from "../../../lib/ga4-purchase";
import {
  canReportServerCheckout,
  buildGa4Checkout,
  deliverGa4Checkout,
} from "../../../lib/ga4-checkout";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);


export async function POST(req: Request) {
  const body = await req.json();

  const {
    plan,
    amount,
    quantity,
    returnUrl,
    cancelUrl,
    advertiserId,
    isRenewal,
    billingPlan,
    memorialId,
    submissionId,
    checkoutType,
    fromPlan,
    toPlan,
  } = body;

  let verifiedFromPlan = fromPlan;
  let verifiedMemorialType: "living" | "departed" | null = null;

  if (checkoutType === "upgrade") {


  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "");

  if (!token) {
    return NextResponse.json(
      { error: "You must be signed in to upgrade this memorial." },
      { status: 401 }
    );
  }

  const {
    data: { user },
    error: userError,
  } = await supabaseAdmin.auth.getUser(token);

  if (userError || !user) {
    return NextResponse.json(
      { error: "Your sign-in session could not be verified." },
      { status: 401 }
    );
  }

  if (!memorialId) {
    return NextResponse.json(
      { error: "Missing memorial ID." },
      { status: 400 }
    );
  }

  const { data: memorial, error: memorialError } =
    await supabaseAdmin
      .from("memorials")
      .select("id, owner_id, plan, is_living_preplan")
      .eq("id", memorialId)
      .single();

  if (memorialError || !memorial) {
    return NextResponse.json(
      { error: "Memorial not found." },
      { status: 404 }
    );
  }

  if (memorial.owner_id !== user.id) {
    return NextResponse.json(
      { error: "You do not have permission to upgrade this memorial." },
      { status: 403 }
    );
  }

  verifiedFromPlan = memorial.plan;
  verifiedMemorialType =
    memorial.is_living_preplan === true
      ? "living"
      : memorial.is_living_preplan === false
        ? "departed"
        : null;

  if (verifiedFromPlan === "free") {
    const { data: linked, error: linkedError } = await supabaseAdmin
      .from("celebration_presentations")
      .select("claimed_by, status, payment_status, expires_at, converted_memorial_id")
      .eq("memorial_id", memorial.id)
      .maybeSingle();

    if (linkedError) {
      return NextResponse.json(
        { error: "The connected Presentation could not be checked before checkout." },
        { status: 500 }
      );
    }

    if (linked && !linked.converted_memorial_id && (
      linked.claimed_by !== user.id ||
      linked.status !== "active" ||
      linked.payment_status !== "paid" ||
      !linked.expires_at ||
      new Date(linked.expires_at).getTime() <= Date.now()
    )) {
      return NextResponse.json(
        { error: "This connected Presentation can no longer be preserved through a plan upgrade." },
        { status: 409 }
      );
    }
  }
}
if (plan === "extra_videos" && memorialId) {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "");

  if (!token) {
    return NextResponse.json(
      {
        error:
          "You must be signed in to purchase additional Video Memory time.",
      },
      { status: 401 }
    );
  }

  const {
    data: { user },
    error: userError,
  } = await supabaseAdmin.auth.getUser(token);

  if (userError || !user) {
    return NextResponse.json(
      { error: "Your sign-in session could not be verified." },
      { status: 401 }
    );
  }

  const { data: memorial, error: memorialError } =
    await supabaseAdmin
      .from("memorials")
      .select("id, owner_id")
      .eq("id", memorialId)
      .single();

  if (memorialError || !memorial) {
    return NextResponse.json(
      { error: "Memorial not found." },
      { status: 404 }
    );
  }

  if (memorial.owner_id !== user.id) {
    return NextResponse.json(
      {
        error:
          "You do not have permission to purchase additional Video Memory time for this memorial.",
      },
      { status: 403 }
    );
  }
}
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!stripeSecretKey) {
    return NextResponse.json(
      { error: "Missing STRIPE_SECRET_KEY in .env.local" },
      { status: 500 }
    );
  }

  const stripe = new Stripe(stripeSecretKey, {
    apiVersion: "2026-04-22.dahlia",
  });

  try {
    const unitAmount = Number(amount);
let safeUnitAmount = unitAmount;

if (plan === "extra_videos") {
  const safeQuantity = Number(quantity);

  if (
    !Number.isInteger(safeQuantity) ||
    safeQuantity < 1 ||
    safeQuantity > 20
  ) {
    return NextResponse.json(
      { error: "Invalid Video Memory Pack quantity." },
      { status: 400 }
    );
  }

  safeUnitAmount = safeQuantity * 995;
}

if (checkoutType === "upgrade") {
  const validUpgradeAmounts: Record<string, number> = {
    "free:basic": 4995,
    "free:plus": 6995,
    "free:premium": 8995,
    "basic:plus": 2000,
    "basic:premium": 4000,
    "plus:premium": 2000,
  };

  const upgradeKey = `${verifiedFromPlan}:${toPlan}`;
  const serverCalculatedAmount =
    validUpgradeAmounts[upgradeKey];

  if (!serverCalculatedAmount) {
    return NextResponse.json(
      { error: "Invalid memorial plan upgrade." },
      { status: 400 }
    );
  }

  safeUnitAmount = serverCalculatedAmount;
} else {
  if (plan === "basic") {
    safeUnitAmount = 4995;
  }

  if (plan === "plus") {
    safeUnitAmount = 6995;
  }

  if (plan === "premium") {
    safeUnitAmount = 8995;
  }
}

    

    const productionSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://myememorial.com";

const allowedOrigins = new Set([
  new URL(productionSiteUrl).origin,
  "http://localhost:3000",
]);

let safeReturnUrl = productionSiteUrl;

if (returnUrl) {
  try {
    const parsedReturnUrl = new URL(
      returnUrl,
      productionSiteUrl
    );

    if (allowedOrigins.has(parsedReturnUrl.origin)) {
      safeReturnUrl = parsedReturnUrl.toString();
    }
  } catch {
    safeReturnUrl = productionSiteUrl;
  }
}

const separator =
  safeReturnUrl.includes("?") ? "&" : "?";

// Keep existing cancellation behavior unless a new-plan entry supplies a
// same-origin plan-selection page. Never redirect to an arbitrary origin.
let safeCancelUrl = `${safeReturnUrl}${separator}success=false`;
if (
  typeof cancelUrl === "string" &&
  (!checkoutType || checkoutType === "standard") &&
  (plan === "basic" || plan === "plus" || plan === "premium")
) {
  try {
    const parsedCancelUrl = new URL(cancelUrl, productionSiteUrl);
    if (
      allowedOrigins.has(parsedCancelUrl.origin) &&
      (parsedCancelUrl.pathname === "/memorials" ||
        parsedCancelUrl.pathname === "/personal-e-memorials")
    ) {
      safeCancelUrl = parsedCancelUrl.toString();
    }
  } catch {
    // Retain the existing cancellation URL.
  }
}


const isPersonalCheckout = (() => {
  try {
    const parsedReturnUrl = new URL(
      safeReturnUrl,
      productionSiteUrl
    );

    return (
      parsedReturnUrl.searchParams.get("mode") === "personal"
    );
  } catch {
    return false;
  }
})();

const normalizedPlanLabel =
  plan === "premium"
    ? "Premium"
    : plan === "plus"
      ? "Plus"
      : "Basic";

const memorialProductName =
  isPersonalCheckout
    ? `${normalizedPlanLabel} Living MyEMemorial`
    : `${normalizedPlanLabel} MyEMemorial`;

const memorialProductDescription =
  isPersonalCheckout
    ? "Keep your stories, photos, and memories together for generations."
    : "Keep their stories, photos, and memories together for generations.";

    const shouldCollectTax =
      plan !== "advertiser" && !isRenewal;

    const advertising = plan === "advertiser" || plan === "advertiser_renewal";
    const paidPlan = ["basic","plus","premium"].includes(plan);
    const upgrade = checkoutType === "upgrade";
    if ((upgrade && (!paidPlan || plan !== toPlan)) || (!paidPlan && plan !== "extra_videos" && !advertising)) {
      return NextResponse.json({error:"Invalid purchase selection."},{status:400});
    }
    const planName = (value:string) => value.charAt(0).toUpperCase() + value.slice(1);
    const product = (verifiedMemorialType ? verifiedMemorialType === "living" : isPersonalCheckout)
      ? "Living MyEMemorial" : "MyEMemorial";
    const item = plan === "extra_videos"
      ? Number(quantity) * 10 + " extra Video Memory minutes"
      : upgrade
        ? product + " upgrade from " + planName(verifiedFromPlan) + " to " + planName(toPlan)
        : memorialProductName + " Plan";
    const confirmation = advertising ? {} : confirmPurchase(body, {
      item, cents: safeUnitAmount, taxable: shouldCollectTax,
    }, JSON.stringify([memorialId,submissionId,plan,checkoutType]));
    if (confirmation instanceof Response) return confirmation;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      ...(["basic", "plus", "premium"].includes(plan) ? {
        branding_settings: {
          background_color: "#f3e9db",
          button_color: "#172554",
          border_style: "rounded" as const,
          font_family: "lora" as const,
          display_name: "MyEMemorial",
        },
        ...(!checkoutType || checkoutType === "standard" ? {
          custom_text: { submit: { message: "After payment, return to MyEMemorial to create an account or sign in." } },
        } : {}),
      } : {}),
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: isRenewal
                ? "Advertiser Renewal"
                : plan === "extra_videos"
                  ? item
                  : plan === "advertiser"
                    ? "MyEMemorial Advertising"
                    : advertising ? memorialProductName : item,
              description: isRenewal
                ? "Renew advertising placement on MyEMemorial"
                : plan === "extra_videos"
                  ? "Additional Video Memory time for this memorial"
                  : plan === "advertiser"
                    ? "Advertising placement on MyEMemorial"
                    : memorialProductDescription,
              ...(["basic", "plus", "premium"].includes(plan) ? {
                images: [
                  new URL(`/Images/plans/${plan}-checkout.png`, productionSiteUrl).href,
                ],
              } : {}),
            },
            unit_amount: safeUnitAmount,
          },
          quantity: 1,
        },
      ],
      mode: "payment",

      allow_promotion_codes:
        (plan === "basic" || plan === "plus" || plan === "premium") &&
        (!checkoutType || checkoutType === "standard" ||
          (checkoutType === "upgrade" && verifiedFromPlan === "free")),

      automatic_tax: {
        enabled: shouldCollectTax,
      },

      metadata: {
        ...checkoutGa4Metadata(req, body.ga4Context),
        ...confirmation,
        plan: plan || "",
        advertiserId: advertiserId || "",
        billingPlan: billingPlan || "",
        memorialId: memorialId ? String(memorialId) : "",
        submissionId: submissionId ? String(submissionId) : "",
        quantity: quantity ? String(quantity) : "",
        checkoutType: checkoutType
  ? String(checkoutType)
  : isRenewal
    ? "renewal"
    : plan === "extra_videos"
      ? "extra_videos"
      : "standard",
fromPlan: verifiedFromPlan || "",
memorial_type: checkoutType === "upgrade"
  ? verifiedMemorialType || ""
  : isPersonalCheckout ? "living" : "departed",
toPlan: toPlan || "",
      },

      success_url:
  `${safeReturnUrl}${separator}success=true&session_id={CHECKOUT_SESSION_ID}`,

cancel_url:
  safeCancelUrl,
    });

    let ga4CheckoutOwner: "browser" | "server" = "browser";

    try {
      const secret = process.env.GA4_API_SECRET;
      const preferences = requestTrackingPreferences(req);
      const context = parseGa4Context(body.ga4Context);

      const analyticsSession = {
        ...session,
        metadata: {
          ...session.metadata,
          ga4_client_id: context?.clientId || "",
          ga4_session_id: context?.sessionId || ""
        }
      };

      if (
        session.url &&
        secret &&
        canReportServerCheckout(
          req,
          preferences.analytics
        ) &&
        buildGa4Checkout(analyticsSession)
      ) {
        after(async () => {
          try {
            await deliverGa4Checkout(
              supabaseAdmin,
              analyticsSession,
              secret
            );
          } catch {
            console.error("GA4 checkout delivery failed.");
          }
        });

        ga4CheckoutOwner = "server";
      }
    } catch {
      console.error("GA4 checkout scheduling failed.");
    }

    return NextResponse.json({
      url: session.url,
      ga4CheckoutOwner
    });
  } catch (err) {
    console.error("Stripe checkout error:", err);
    return NextResponse.json(
      { error: "Error creating Stripe checkout session" },
      { status: 500 }
    );
  }
}
