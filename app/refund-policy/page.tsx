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
              If you bought a memorial plan, upgrade, gift certificate or extra video time
              by mistake, email <a className="underline" href="mailto:help@myememorial.com">help@myememorial.com</a> within
              24 hours of the purchase. We use the time you send your request, even if we review it later.
              Please include your purchase email and receipt number.
            </p>
            <p className="mt-3 font-semibold">When a purchase becomes nonrefundable</p>
            <ul className="mt-2 list-disc space-y-2 pl-6">
              <li>Publishing the memorial ends eligibility for a memorial plan refund, even if you later unpublish it.</li>
              <li>Creating the included Celebration of Life Presentation ends eligibility for a memorial
                plan refund immediately, even within 24 hours. This applies even if you never finish,
                download, share or use it, or if you delete it. Canceling before creation or a failed
                creation attempt does not count.</li>
              <li>Gift certificates become nonrefundable once redeemed.</li>
              <li>Extra video time becomes nonrefundable once you use any of the purchased allowance.</li>
            </ul>
            <p className="mt-3">
              We review duplicate charges, verified billing errors and unresolved technical failures
              caused by MyEMemorial separately, even after 24 hours. We honor any refund rights
              required by applicable law. If we decline your request, we will explain why.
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
