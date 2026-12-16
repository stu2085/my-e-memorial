import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Refund Policy | MyEMemorial",
  },
  description:
    "Read the MyEMemorial Refund Policy covering memorial purchases, upgrades, additional digital services, advertising purchases, billing errors, and chargebacks.",
  alternates: {
    canonical: "/refund-policy",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "Refund Policy | MyEMemorial",
    description:
      "Review the MyEMemorial policy for refunds, billing errors, advertising purchases, and payment disputes.",
    url: "/refund-policy",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Refund Policy | MyEMemorial",
    description:
      "Review the MyEMemorial policy for refunds, billing errors, advertising purchases, and payment disputes.",
  },
};

export default function RefundPolicyPage() {
  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10 md:px-8">
      <div className="mx-auto max-w-4xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-stone-900">
          Refund Policy
        </h1>

        <p className="mt-2 text-base text-stone-500">
          Last updated: December 16, 2026
        </p>

        <div className="mt-6 space-y-6 text-base leading-relaxed text-stone-700">
          <section>
            <h2 className="font-semibold text-stone-900">
              1. Memorial Purchases
            </h2>

            <p>
              Please review your selection and price before paying. When you confirm a final sale
              at checkout, your purchase is final and nonrefundable once payment is complete.
              This applies to MyEMemorial and Living MyEMemorial plans, upgrades, gift certificates,
              extra video time and standalone Celebration of Life Presentations.
            </p>
            <p className="mt-3">
              The final-sale policy applies even if you change your mind, leave a gift unclaimed,
              or never publish your memorial or finish your presentation.
            </p>
            <h3 className="mt-4 font-semibold">Exceptions and billing problems</h3>
            <p className="mt-2">
              We review duplicate charges, billing errors and unresolved technical problems caused
              by MyEMemorial. We may also grant an exception at our discretion. This policy does
              not limit any refund rights you have under applicable law.
            </p>
            <p className="mt-3">
              Email <a className="underline" href="mailto:help@myememorial.com">help@myememorial.com</a> with
              the email address used for your purchase, your receipt number and a description of
              the problem. If we decline your request, we will explain why.
            </p>
            <h3 className="mt-4 font-semibold">Earlier purchases</h3>
            <p className="mt-2">
              Your original terms still apply to purchases made before the final-sale confirmation
              was introduced. If your checkout offered a 24-hour request period, we use the time
              you sent your request. The original conditions on publication, presentation creation,
              gift redemption and video time still apply to those purchases.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              2. Advertising Purchases
            </h2>

            <p>
              Advertising purchases are generally non-refundable after an
              advertisement has been activated or displayed on the platform.
            </p>

            <p className="mt-2">
              Advertiser plans renew according to the selected billing period unless
              canceled prior to renewal.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              3. Billing Errors
            </h2>

            <p>
              If you believe you were charged incorrectly, please contact us as
              soon as possible so we can review the issue.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              4. Chargebacks and Disputes
            </h2>

            <p>
              Fraudulent, abusive, or unauthorized chargebacks may result in memorial
              suspension, advertiser suspension, account restrictions, removal of content,
              or recovery actions where permitted by law.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              5. Contact
            </h2>

            <p>
              For billing or refund questions, contact:
            </p>

            <p className="mt-2 font-medium">
              help@myememorial.com
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
