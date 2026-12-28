import type { Metadata } from "next";
export const metadata: Metadata = {
  title: { absolute: "Privacy Policy | MyEMemorial" },
  description: "Learn how MyEMemorial collects, uses, and protects account details, memorial content, payment information, and visitor data, and how to contact us.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10 md:px-8">
      <div className="mx-auto max-w-4xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-stone-900">
          Privacy Policy
        </h1>

        <p className="mt-2 text-base text-stone-500">
          Last updated: December 27, 2026
        </p>

        <div className="mt-6 space-y-6 text-base leading-relaxed text-stone-700">

          <section>
            <h2 className="font-semibold text-stone-900">
              1. Information We Collect
            </h2>

            <p className="mt-2">
              MyEMemorial collects information you provide when you create an
              account, create or manage a memorial, purchase a plan, give or
              receive a gifted memorial, submit a contribution, contact us, or
              otherwise use the service.
            </p>

            <p className="mt-2">
              Information may include:
            </p>

            <ul className="ml-5 mt-2 list-disc space-y-1">
              <li>Name, email address, and account information</li>
              <li>Billing and transaction information</li>
              <li>
                Gift purchaser and recipient names, email addresses, personal
                messages, delivery information, and gift claim information
              </li>
              <li>
                Memorial names, dates, life stories, obituary information,
                family history, and family-tree information
              </li>
              <li>
                Places lived, places worked, schools attended, awards, social
                media links, and related biographical information
              </li>
              <li>
                Cemetery, final resting place, burial, cremation, and location
                information
              </li>
              <li>Headstone and memorial marker photographs</li>
              <li>Photographs, videos, audio, favorite songs, and captions</li>
              <li>
                Contributor names, email addresses, messages, photographs,
                videos, corrections, and other submissions
              </li>
              <li>
                Backup-person contact information and information associated
                with authorized backup access
              </li>
              <li>
                Information associated with Living MyEMemorials created for
                living individuals
              </li>
              <li>
                Communications you send to MyEMemorial, including support,
                billing, copyright, and content-removal requests
              </li>
            </ul>

            <p className="mt-3">
              We may also automatically collect technical and usage information
              such as IP address, browser type, device information, pages
              visited, referring pages, approximate geographic information,
              interactions with the service, and traffic or performance data.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              2. How We Use Information
            </h2>

            <p className="mt-2">
              We may use information to:
            </p>

            <ul className="ml-5 mt-2 list-disc space-y-1">
              <li>Create and maintain user accounts</li>
              <li>Create, store, manage, and display memorials</li>
              <li>Provide Living MyEMemorial features</li>
              <li>Provide backup-person and after-death access features</li>
              <li>Process memorial gifts and gift claims</li>
              <li>Process payments, upgrades, and additional media purchases</li>
              <li>Deliver transactional and service-related emails</li>
              <li>
                Notify memorial owners about contributor submissions and other
                account activity
              </li>
              <li>Provide customer support</li>
              <li>Improve the platform and user experience</li>
              <li>Measure website and campaign performance</li>
              <li>Display relevant local advertisements</li>
              <li>
                Estimate general location, including ZIP-code-level location,
                when needed for local advertising or service functionality
              </li>
              <li>Monitor traffic, media usage, and platform performance</li>
              <li>Detect fraud, abuse, excessive bandwidth, or security risks</li>
              <li>Automatically screen submitted memorial text and photographs for inappropriate or prohibited content</li>
              <li>Review rejected content and investigate inappropriate memorials</li>
              <li>Enforce our Terms of Service and other policies</li>
              <li>Comply with legal obligations and lawful requests</li>
            </ul>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              3. Public and Private Memorial Information
            </h2>

            <p className="mt-2">
              Memorials created for individuals who have passed away may be
              made publicly accessible when published by the memorial owner.
              Information included in a public memorial may be viewed by other
              visitors to MyEMemorial.
            </p>

            <p className="mt-2">
              Living MyEMemorials created for living individuals are intended
              to remain private or unpublished while the person is living,
              except where the memorial owner intentionally uses a feature that
              makes specific information available to others.
            </p>

            <p className="mt-2">
              Users should carefully consider what personal information they
              choose to place in a public memorial. Public content may be viewed,
              copied, shared, or indexed by third parties outside MyEMemorial&apos;s
              control.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              4. Payments
            </h2>

            <p className="mt-2">
              Payments are processed through third-party payment providers,
              including Stripe. MyEMemorial does not directly store complete
              payment card numbers or full card-security information on its own
              servers.
            </p>

            <p className="mt-2">
              We may retain transaction information such as purchase type,
              amount, payment status, plan selected, transaction identifiers,
              and dates for accounting, customer service, fraud prevention, and
              legal compliance.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              5. Service Providers and Third Parties
            </h2>

            <p className="mt-2">
              MyEMemorial uses third-party service providers to operate the
              platform. Depending on the feature used, information may be
              processed by providers that support:
            </p>

            <ul className="ml-5 mt-2 list-disc space-y-1">
              <li>Website hosting and application delivery</li>
              <li>Database storage, authentication, and file storage</li>
              <li>Video processing, hosting, and streaming</li>
              <li>Payment processing</li>
              <li>Email delivery</li>
              <li>Website analytics</li>
              <li>Advertising measurement and campaign attribution</li>
              <li>Automated content screening and moderation</li>
              <li>Security, monitoring, and technical operations</li>
            </ul>

            <p className="mt-3">
              Current providers may include services such as Supabase, Mux,
              Stripe, Vercel, Google Analytics, and OpenAI.
            </p>

            <p className="mt-2">
              MyEMemorial uses automated content screening to help maintain
              a respectful environment. Newly submitted or changed memorial
              text and photographs, including unpublished content and
              visitor contributions, may be transmitted to OpenAI for
              safety screening. Content may be rejected based on automated
              screening results.
            </p>

            <p className="mt-2">
              Content screening is a safety function and is separate from
              optional analytics and advertising preferences. If you believe
              content was incorrectly rejected, you may request a review by
              contacting{" "}
              <a
                href="mailto:info@myememorial.com"
                className="text-blue-900 underline"
              >
                info@myememorial.com
              </a>.
            </p>

            <p className="mt-2">
              These providers may process information only as necessary to
              provide their services to MyEMemorial and are subject to their
              own privacy and security practices.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              6. Sharing of Information
            </h2>

            <p className="mt-2">
              MyEMemorial does not sell personal information to advertisers or
              other third parties.
            </p>

            <p className="mt-2">
              We may share information:
            </p>

            <ul className="ml-5 mt-2 list-disc space-y-1">
              <li>
                With service providers as reasonably necessary to operate the
                platform
              </li>
              <li>
                With memorial owners when contributors submit content for
                review
              </li>
              <li>
                With gift recipients or purchasers as necessary to process and
                deliver a gift transaction
              </li>
              <li>
                When you intentionally publish or share information through a
                memorial
              </li>
              <li>
                When required by law, court order, subpoena, or other lawful
                government request
              </li>
              <li>
                When reasonably necessary to investigate fraud, abuse,
                security threats, or violations of our policies
              </li>
              <li>
                In connection with a business transfer, restructuring, or sale,
                subject to applicable law
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              7. Contributor Information
            </h2>

            <p className="mt-2">
              Family members, friends, and other contributors may submit
              written memories, photographs, videos, corrections, or other
              information to memorial owners.
            </p>

            <p className="mt-2">
              Contributor information and submissions may be shared with the
              memorial owner so the owner can review, approve, reject, or
              manage the submission.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              8. Gift Information
            </h2>

            <p className="mt-2">
              When a memorial plan is purchased as a gift, MyEMemorial may
              collect and use the purchaser&apos;s and recipient&apos;s names,
              email addresses, gift type, plan information, personal message,
              delivery timing, payment status, claim information, and related
              transaction records.
            </p>

            <p className="mt-2">
              This information is used to process the purchase, send gift
              notifications and confirmations, allow the recipient to claim
              the gift, provide customer support, and prevent fraud or misuse.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              9. Backup-Person Information
            </h2>

            <p className="mt-2">
              A Living MyEMemorial owner may provide information identifying
              a backup person. MyEMemorial may use this information to support
              authorized backup access and after-death memorial transition
              features.
            </p>

            <p className="mt-2">
              MyEMemorial may retain information relating to backup access,
              authorization attempts, and account activity for security,
              fraud-prevention, and dispute-resolution purposes.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              10. Cookies, Analytics, and Advertising Technologies
            </h2>

            <p className="mt-2">
              MyEMemorial may use cookies, pixels, local storage, and similar
              technologies to provide site functionality, remember settings,
              measure traffic, understand how visitors use the service, and
              evaluate advertising campaigns.
            </p>

            <p className="mt-2">
              We use Google Analytics to measure website traffic and understand
              how visitors use MyEMemorial. Google Analytics may receive
              analytics identifiers, information about your browser and device,
              approximate location, page categories, website interactions,
              and referral information. We configure analytics to limit personal
              information, disable Google Signals and advertising personalization,
              and avoid transmitting memorial contents. Optional Google Ads,
              Microsoft advertising and Meta Pixel tracking are currently paused.
            </p>

            <p className="mt-2">
              We may also report checkout and purchase events directly from
              our servers to Google Analytics. These events may include
              analytics identifiers, plan information, transaction values,
              and currency. Payment card details and memorial contents are
              not included in these server-side analytics events.
            </p>

            <p className="mt-2">
              Analytics uses cookies or similar technologies. In regions where
              default analytics is permitted and enabled, it may run without
              a prior selection; in other or unknown regions it remains off
              until you allow it. You can decline analytics at any time, and
              we honor recognized browser privacy signals. See how
              <a href="https://policies.google.com/technologies/partner-sites"
                className="text-blue-900 underline"> Google uses information from sites that use its services</a>.
            </p>

            <p className="mt-2">
              You can manage optional website analytics and view the status of
              advertising measurement through our{" "}
              <a
                href="/privacy-preferences"
                className="text-blue-900 underline"
              >
                Privacy Preferences
              </a>
              {" "}page, also available in the website footer.
              Your preferences are saved in your browser and may be
              changed at any time. Declining optional tracking does not
              prevent you from creating a memorial, accessing your
              account, or completing a purchase.
            </p>

            <p className="mt-2">
              Changing your preferences does not retract information
              previously transmitted to analytics or advertising
              providers.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              11. Local Advertising and Approximate Location
            </h2>

            <p className="mt-2">
              MyEMemorial may use approximate location information, including
              information derived from an IP address or ZIP code, to determine
              whether local advertisements or sponsored content are relevant
              to a visitor.
            </p>

            <p className="mt-2">
              We do not use this feature to determine a visitor&apos;s precise
              physical location.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              12. Data Storage and Security
            </h2>

            <p className="mt-2">
              MyEMemorial uses reasonable administrative, technical, and
              organizational measures intended to protect information against
              unauthorized access, loss, misuse, alteration, or disclosure.
            </p>

            <p className="mt-2">
              No website, database, storage service, or internet transmission
              can be guaranteed to be completely secure. MyEMemorial therefore
              cannot guarantee absolute security.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              13. Data Retention
            </h2>

            <p className="mt-2">
              MyEMemorial may retain account information, memorial content,
              transaction records, contributor records, gift records, backup
              access information, support communications, and technical logs
              for as long as reasonably necessary to provide the service,
              maintain memorials, comply with legal obligations, resolve
              disputes, prevent fraud, and enforce our agreements.
            </p>

            <p className="mt-2">
              Rejected content, moderation records, administrative decisions,
              and removed memorial records may be retained as reasonably
              necessary to investigate abuse, review disputed decisions,
              enforce our policies, and comply with legal obligations.
            </p>

            <p className="mt-2">
              Deleted information may remain temporarily in backups, logs, or
              systems used for security, disaster recovery, legal compliance,
              or technical operations.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              14. Your Choices and Requests
            </h2>

            <p className="mt-2">
              Depending on your relationship to the information and applicable
              law, you may request correction, access, deletion, or removal of
              certain personal information or content by contacting
              MyEMemorial.
            </p>

            <p className="mt-2">
              Some information may need to be retained where required for
              legal, security, fraud-prevention, payment, recordkeeping,
              dispute-resolution, or other legitimate purposes.
            </p>

            <p className="mt-2">
              Public memorial content may also be subject to memorial ownership,
              contributor, family, estate, copyright, or other legal rights
              that may affect whether a requested change can be made.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              15. Children&apos;s Privacy
            </h2>

            <p className="mt-2">
              MyEMemorial is not intended for use by children under 13, and we
              do not knowingly collect personal information directly from
              children under 13 through account registration.
            </p>

            <p className="mt-2">
              Memorial owners or family members may include historical or
              family information concerning minors as part of a memorial or
              family tree. Users are responsible for ensuring they have the
              right to submit that information.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              16. Legal and Safety Disclosures
            </h2>

            <p className="mt-2">
              MyEMemorial may preserve, review, or disclose information when
              reasonably necessary to comply with law, respond to legal
              process, protect users or the public, investigate fraud or abuse,
              enforce our Terms of Service, or protect the rights, property, or
              security of MyEMemorial.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              17. Changes to This Privacy Policy
            </h2>

            <p className="mt-2">
              MyEMemorial may update this Privacy Policy from time to time. The
              &quot;Last updated&quot; date at the top of this page identifies
              the most recent revision.
            </p>

            <p className="mt-2">
              When changes are material, we may provide additional notice where
              appropriate.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-stone-900">
              18. Contact
            </h2>

            <p className="mt-2">
              If you have questions about this Privacy Policy or want to make a
              privacy-related request, contact:
            </p>

            <p className="mt-2 font-medium">
              MyEMemorial
              <br />
              Email:{" "}
              <a
                href="mailto:help@myememorial.com"
                className="text-blue-900 underline hover:text-blue-700"
              >
                help@myememorial.com
              </a>
            </p>
          </section>

        </div>
      </div>
    </main>
  );
}
