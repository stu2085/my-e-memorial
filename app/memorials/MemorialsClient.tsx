"use client";

import { getVisitorZip } from "../../lib/visitor-zip";

import { trackFunnel } from "../../lib/funnel-tracking";
import PlanArtwork from "../components/PlanArtwork";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import SideAd from "../components/SideAd";
import MemorialStartForm from "../components/MemorialStartForm";

export default function MemorialsPage({ introduction }: { introduction: string }) {
  const pricingHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const pricingReported = useRef(false);

  useEffect(() => {
    const heading = pricingHeadingRef.current;
    if (!heading || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let visible = false;
    const clearTimer = () => { clearTimeout(timer); timer = undefined; };
    const check = () => {
      clearTimer();
      if (!visible || document.visibilityState !== "visible" || pricingReported.current) return;
      timer = setTimeout(() => {
        pricingReported.current = true;
        trackFunnel("pricing_section_viewed", { entry_page: "memorials", memorial_type: "departed" });
        observer.disconnect();
      }, 1000);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      check();
    }, { threshold: [0, 0.5] });
    observer.observe(heading);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimer();
      observer.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const [resourceZip, setResourceZip] = useState("");
  const [zipInput, setZipInput] = useState("");
  const [zipError, setZipError] = useState("");
  const adGroupRef = useRef<HTMLDivElement | null>(null);
  const [adStickyTop, setAdStickyTop] = useState(160);

  useEffect(() => {
    async function loadVisitorZip() {
      const zip = await getVisitorZip();
      if (!zip) return;
      setResourceZip(zip);
      setZipInput(zip);
    }

    void loadVisitorZip();
  }, []);

  useEffect(() => {
    const adGroup = adGroupRef.current;

    if (!adGroup) {
      return;
    }

    const updateStickyTop = () => {
      const navClearance = 160;
      const bottomGap = 16;
      const groupHeight = adGroup.getBoundingClientRect().height;
      const viewportAwareTop = window.innerHeight - groupHeight - bottomGap;

      setAdStickyTop(Math.min(navClearance, viewportAwareTop));
    };

    updateStickyTop();

    const resizeObserver = new ResizeObserver(updateStickyTop);
    resizeObserver.observe(adGroup);
    window.addEventListener("resize", updateStickyTop);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateStickyTop);
    };
  }, [resourceZip]);

  function handleUpdateResourceZip() {
    const cleanedZip = zipInput.replace(/\D/g, "").slice(0, 5);

    if (cleanedZip.length !== 5) {
      setZipError("Enter a valid 5-digit ZIP code.");
      return;
    }

    setZipInput(cleanedZip);
    setResourceZip(cleanedZip);
    setZipError("");
  }

  function openLocalResourceSearch(searchTerm: string) {
    const zip = resourceZip || zipInput.replace(/\D/g, "").slice(0, 5);
    const query = zip ? `${searchTerm} near ${zip}` : searchTerm;

    window.open(
      `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <main className="memorial-autumn-sky min-h-screen">
      <div className="mx-4 mt-8 rounded-3xl bg-white/90 px-4 py-6 text-center shadow-sm md:mx-8 md:px-8 md:py-8">
        <h1 className="text-3xl font-bold leading-tight text-stone-900 md:text-4xl">
          Create a Memorial Website to Honor Someone You Love
        </h1>

        <p className="mx-auto mt-3 max-w-3xl text-lg leading-8 text-stone-700">
          {introduction}
        </p>
        <div className="mx-auto mt-4 max-w-3xl space-y-1 text-center">
          <p className="text-xl font-bold text-[#163a31]">
            Create Your MyEMemorial for Free
          </p>
          <p className="text-base text-stone-700">
            No payment required to get started. Upgrade anytime if you want additional features.
          </p>
        </div>

        <div id="begin-memorial" className="scroll-mt-24" data-nosnippet="">
          <MemorialStartForm source="memorials" />
        </div>

        <div className="mx-auto mt-5 max-w-3xl space-y-1 text-center">
          <p className="text-lg font-bold text-stone-900">
            Optional Paid Plans From $49.95
          </p>
          <p className="text-base text-stone-700">
            One-time payment. No recurring subscription fees.
          </p>
          <p className="text-base font-semibold text-stone-700">
            Celebration of Life Presentation included with every paid plan.
          </p>
        </div>
        <Link
          href="/best-memorial-websites"
          className="mt-4 inline-block text-sm font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950"
        >
          Compare the Best Memorial Websites
        </Link>

<div className="mx-auto mt-6 max-w-2xl text-center">
  <p className="text-base leading-7 text-stone-700">
    Looking for meaningful ways to remember someone you love?
  </p>
  <p className="mt-1 text-sm leading-6 text-stone-600">
    Discover gentle ideas for preserving their voice, photographs,
    stories, and precious memories.
  </p>
  <Link
    href="/keeping-your-loved-ones-memory-alive"
    className="mt-3 inline-block text-base font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950"
  >
    Explore Ways to Keep Their Memory Alive →
  </Link>
</div>
      </div>
      {/* Gift and sample links */}
      <section className="px-4 py-4 md:px-8 md:py-6">
        <div className="mx-auto max-w-7xl">
          <div className="overflow-hidden rounded-[2rem] bg-white/90 shadow-sm">
            <div className="grid w-full max-w-[748px] auto-rows-fr grid-cols-1 gap-3 bg-white/90 px-6 py-6 sm:grid-cols-2 md:py-7 mx-auto">
              <Link
                href="/gift?type=memorial"
                className="inline-flex min-h-[68px] w-full items-center justify-center rounded-full bg-amber-400 px-6 py-3 text-center text-lg font-bold text-stone-900 shadow-sm transition hover:bg-amber-300"
              >
                🎁 Gift a MyEMemorial
              </Link>

              <Link
                href="/memorial/daniel-james-whitmore"
                data-ga4-event="sample_memorial_clicked"
                data-ga4-entry-page="memorials"
                onClick={() => trackFunnel("sample_memorial_clicked", { entry_page: "memorials" })}
                className="inline-flex min-h-[68px] w-full items-center justify-center gap-3 rounded-full border-2 border-[#163a31] bg-[#f5cf77] px-6 py-3 text-center text-lg font-extrabold leading-snug text-[#163a31] shadow-md transition hover:bg-[#ffde95] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#163a31]"
              >
                <span aria-hidden="true" className="text-xl leading-none">▶</span>
                Experience a Sample MyEMemorial
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT + LOCAL ADS */}
      <section className="px-4 pb-10 md:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="hidden lg:block">
              <div className="space-y-4" data-nosnippet="">
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <p className="text-base font-bold uppercase tracking-[0.16em] text-stone-500">
                    Local Memorial Resources
                  </p>

                  <h2 className="mt-2 text-xl font-bold text-stone-900">
                    Helpful Services
                  </h2>

                  <p className="mt-2 text-base leading-7 text-stone-600">
                    Find local services to help honor someone you love.
                  </p>

                  <label
                    htmlFor="memorial-resource-zip"
                    className="mt-4 block text-base font-bold text-stone-900"
                  >
                    ZIP Code
                  </label>

                  <div className="mt-2 flex gap-2">
                    <input
                      id="memorial-resource-zip"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={zipInput}
                      onChange={(event) => {
                        setZipInput(
                          event.target.value.replace(/\D/g, "").slice(0, 5)
                        );
                        setZipError("");
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          handleUpdateResourceZip();
                        }
                      }}
                      placeholder="Enter ZIP"
                      className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 outline-none focus:border-amber-500"
                      aria-describedby={
                        zipError ? "memorial-resource-zip-error" : undefined
                      }
                    />

                    <button
                      type="button"
                      onClick={handleUpdateResourceZip}
                      className="rounded-xl bg-blue-950 px-3 py-2 text-base font-bold text-white transition hover:bg-blue-900"
                    >
                      Update
                    </button>
                  </div>

                  {zipError && (
                    <p
                      id="memorial-resource-zip-error"
                      className="mt-2 text-base font-semibold text-red-700"
                    >
                      {zipError}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openLocalResourceSearch("funeral homes")}
                  className="w-full rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm transition hover:border-amber-300 hover:bg-amber-50"
                >
                  <span className="text-2xl">🏠</span>
                  <span className="mt-2 block text-base font-bold text-stone-900">
                    Funeral Homes
                  </span>
                  <span className="mt-1 block text-base text-stone-600">
                    Find local funeral homes
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openLocalResourceSearch("cemeteries")}
                  className="w-full rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm transition hover:border-amber-300 hover:bg-amber-50"
                >
                  <span className="text-2xl">🕊️</span>
                  <span className="mt-2 block text-base font-bold text-stone-900">
                    Cemeteries
                  </span>
                  <span className="mt-1 block text-base text-stone-600">
                    Find local cemeteries
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openLocalResourceSearch("monument companies")}
                  className="w-full rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm transition hover:border-amber-300 hover:bg-amber-50"
                >
                  <span className="text-2xl">🪦</span>
                  <span className="mt-2 block text-base font-bold text-stone-900">
                    Monument Companies
                  </span>
                  <span className="mt-1 block text-base text-stone-600">
                    Find local monument companies
                  </span>
                </button>
              </div>

              <div
                ref={adGroupRef}
                data-nosnippet=""
                className="sticky mt-6 space-y-4 [&:not(:has(a))]:hidden"
                style={{ top: `${adStickyTop}px` }}
              >
                <SideAd
                  pageType="home"
                  memorialZip={resourceZip || null}
                  forcedCategory="funeral_home"
                  sticky={false}
                />

                <SideAd
                  pageType="home"
                  memorialZip={resourceZip || null}
                  forcedCategory="monument_company"
                  sticky={false}
                />
              </div>
            </aside>

            <div className="space-y-8">
              {/* PRICING */}
              <section
                id="pricing"
                className="rounded-[2rem] bg-white p-6 shadow-sm md:p-8"
              >
                <div className="text-center">
                  <p className="text-base font-bold uppercase tracking-[0.18em] text-blue-900">
                    MyEMemorial Plans
                  </p>

                  <h2 ref={pricingHeadingRef} className="mt-2 text-3xl font-bold text-stone-900">
                    Memorial Website Plans and Pricing
                  </h2>

                  <p className="mx-auto mt-3 max-w-3xl text-lg leading-8 text-stone-600">
                    Choose the amount of space your family needs for photos,
                    Video Memories, music, family history, and the memories that
                    tell their story.
                  </p>
                </div>

                <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                  <PlanCard
                    title="Free MyEMemorial"
                    price="$0"
                    href="/create?mode=memorial&plan=free"
                    badge="Free Plan"
                    items={[
                      "Featured photo",
                      "Up to 5 gallery photos",
                      "Life story",
                      "Basic personal information",
                      "Obituary & Service Information",
                      "Final Resting Place",
                      "Shared Memories Approval",
                      "Public & shareable MyEMemorial",
                      "Upgrade anytime",
                    ]}
                  />

                  <PlanCard
                    title="Basic MyEMemorial"
                    price="$49.95"
                    href="/create?mode=memorial&plan=basic"
                    items={[
                      "Up to 50 photos",
                      "Up to 15 minutes of Video Memories",
                      "Favorite music",
                      "Life story",
                      "Family history",
                      "Places lived & worked",
                      "Schools & awards",
                      "Social media links",
                      "Obituary & Service Information",
                      "Final Resting Place",
                      "Shared Memories Approval",
                      "Celebration of Life Presentation",
                    ]}
                  />

                  <PlanCard
                    title="Plus MyEMemorial"
                    price="$69.95"
                    href="/create?mode=memorial&plan=plus"
                    dark
                    badge="Most Popular"
                    items={[
                      "Up to 150 photos",
                      "Up to 30 minutes of Video Memories",
                      "Favorite music",
                      "Life story",
                      "Family history",
                      "Places lived & worked",
                      "Schools & awards",
                      "Social media links",
                      "Obituary & Service Information",
                      "Final Resting Place",
                      "Shared Memories Approval",
                      "Celebration of Life Presentation",
                    ]}
                  />

                  <PlanCard
                    title="Premium MyEMemorial"
                    price="$89.95"
                    href="/create?mode=memorial&plan=premium"
                    items={[
                      "Unlimited photos",
                      "Up to 60 minutes of Video Memories",
                      "Favorite music",
                      "Life story",
                      "Family history",
                      "Places lived & worked",
                      "Schools & awards",
                      "Social media links",
                      "Obituary & Service Information",
                      "Final Resting Place",
                      "Shared Memories Approval",
                      "Celebration of Life Presentation",
                    ]}
                  />
                </div>

                <p className="mt-5 text-center text-base leading-7 text-stone-500">
                  Paid plans are one-time payments with no recurring subscription fee.
                </p>
              </section>

              {/* CELEBRATION OF LIFE PRESENTATION */}
              <details className="group overflow-hidden rounded-[2rem] bg-blue-950 text-white shadow-sm">
                <summary className="cursor-pointer p-6 marker:text-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-amber-300 md:p-8">
                  <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8">
                    <div>
                      <h2 className="text-2xl font-bold leading-tight text-amber-300 md:text-3xl">
                        Or Purchase a Celebration of Life Presentation Separately
                      </h2>
                      <p className="mt-3 text-base leading-7 text-stone-200">
                        Included with Basic, Plus, and Premium at no additional charge.
                      </p>
                      <span className="mt-2 block text-base font-semibold text-amber-300 group-open:hidden">
                        View presentation details
                      </span>
                      <span className="mt-2 hidden text-base font-semibold text-amber-300 group-open:block">
                        Hide presentation details
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 group-open:hidden md:justify-end">
                      <div className="text-left md:text-right">
                        <p className="text-2xl font-bold leading-tight text-white">
                          Only $29.95
                        </p>
                      </div>
                    </div>
                  </div>
                </summary>
                <div className="grid items-center gap-0 lg:grid-cols-[0.9fr_1.1fr]">
                  <div className="p-7 md:p-8">
                    <p className="mt-3 text-xl font-semibold leading-snug text-white md:text-2xl">
                      Helping to Simplify Celebration of Life Events.
                    </p>

                    <p className="mt-4 text-lg leading-8 text-stone-200">
                      Basic, Plus, and Premium include an optional Celebration
                      of Life Presentation at no additional charge. Use the
                      photos, captions, Video Memories, and favorite music already
                      preserved in their MyEMemorial.
                    </p>

                    <Link
                      href="/celebration-of-life-presentation"
                      className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full border border-amber-300 bg-white px-5 py-3 text-base font-bold text-blue-950 transition hover:bg-amber-100"
                    >
                      Need only a service presentation? Create one for $29.95
                    </Link>
                    <p className="mt-4 text-base leading-7 text-stone-200">
                      Looking specifically for a funeral or memorial slideshow?{" "}
                      <Link
                        href="/memorial-slideshow-maker"
                        className="font-bold text-amber-200 underline underline-offset-4 hover:text-amber-100"
                      >
                        Learn about our Memorial Slideshow Maker
                      </Link>
                      .
                    </p>
                  </div>

                  <div className="bg-white/5 p-7 md:p-8">
                    <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                      {[
                        "Full-screen presentation",
                        "Photos with captions",
                        "Full Video Memory playback",
                        "Favorite music",
                        "Pause and resume",
                        "Continuous looping",
                        "Temporary viewing link",
                        "No normal website navigation",
                      ].map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-3 text-base font-semibold leading-7 text-white"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-300 text-base font-bold text-blue-950"
                          >
                            ✓
                          </span>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </details>

              {/* GIFT */}
              <section className="rounded-[2rem] border border-amber-200 bg-amber-50 p-6 shadow-sm md:p-7">
                <div className="flex flex-col items-center justify-between gap-5 lg:flex-row">
                  <div>
                    <p className="text-base font-bold uppercase tracking-[0.16em] text-amber-800">
                      A Meaningful Gift After a Loss
                    </p>
                    <h2 className="mt-2 text-2xl font-bold text-stone-900">
                      Give Their Family a Place to Preserve the Memories
                    </h2>
                    <p className="mt-2 max-w-3xl text-base leading-7 text-stone-700">
                      Choose a plan and send it as a gift. The family receives
                      the MyEMemorial and creates it for the person they are remembering.
                    </p>
                  </div>

                  <Link
                    href="/gift?type=memorial"
                    className="inline-flex min-h-[56px] w-full max-w-[300px] shrink-0 items-center justify-center rounded-full bg-amber-400 px-6 text-center text-base font-bold text-stone-900 transition hover:bg-amber-300"
                  >
                    🎁 Gift a MyEMemorial
                  </Link>
                </div>
              </section>

              {/* MAIN VALUE PROPOSITION */}
              <details className="group rounded-[2rem] bg-white shadow-sm">
                <summary className="cursor-pointer p-6 marker:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-blue-900 md:p-8">
                  <p className="text-base font-bold uppercase tracking-[0.18em] text-blue-900">
                    More Than an Obituary
                  </p>
                  <h2 className="mt-2 text-2xl font-bold text-stone-900 md:text-3xl">
                    An Online Memorial Is More Than an Obituary
                  </h2>
                  <span className="mt-2 block text-base font-semibold text-blue-900 group-open:hidden">
                    View why a MyEMemorial is more than an obituary
                  </span>
                  <span className="mt-2 hidden text-base font-semibold text-blue-900 group-open:block">
                    Hide details
                  </span>
                </summary>

                <div className="px-6 pb-6 md:px-8 md:pb-8">
                  <div className="grid items-center gap-8 lg:grid-cols-[0.85fr_1.15fr]">
                    <div>
                      <p className="text-lg leading-8 text-stone-600">
                        An obituary records important facts. A MyEMemorial is a
                        digital memorial that brings those facts to life with the stories,
                        photographs, video, music, family history, and memories that show
                        who they really were.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {[
                        ["📖", "Their Story", "Preserve the experiences and memories that made their life unique."],
                        ["📷", "Photos, Video & Music", "Keep meaningful media together in one lasting place."],
                        ["👨‍👩‍👧‍👦", "Loved Ones Sharing", "Invite family and friends to submit stories, photos and videos."],
                        ["🌳", "Future Generations", "Give family a place to know and remember them for years to come."],
                      ].map(([icon, title, copy]) => (
                        <div
                          key={title}
                          className="rounded-2xl border border-stone-200 bg-stone-50 p-5"
                        >
                          <div className="text-3xl">{icon}</div>
                          <h3 className="mt-2 text-xl font-bold text-stone-900">
                            {title}
                          </h3>
                          <p className="mt-2 text-base leading-7 text-stone-600">
                            {copy}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </details>

              {/* HOW IT WORKS */}
              <details className="group rounded-[2rem] bg-[#eee7dc] p-6 text-stone-900 shadow-sm md:p-8">
                <summary className="cursor-pointer text-center marker:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-900">
                  <p className="text-base font-bold uppercase tracking-[0.18em] text-[#75420e]">
                    How It Works
                  </p>

                  <h2 className="mt-2 text-3xl font-bold text-stone-900">
                    Create an Online Memorial in Three Simple Steps
                  </h2>
                  <span className="mt-2 block text-base font-semibold text-blue-900 group-open:hidden">
                    View the steps
                  </span>
                  <span className="mt-2 hidden text-base font-semibold text-blue-900 group-open:block">
                    Hide the steps
                  </span>
                </summary>

                <div className="mt-8 grid gap-5 md:grid-cols-3">
                  <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-950 text-xl font-bold text-white">
                      1
                    </div>

                    <h3 className="mt-4 text-xl font-bold text-stone-900">
                      Create Their MyEMemorial
                    </h3>

                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Start Free or choose Basic, Plus, or Premium.
                    </p>
                  </div>

                  <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-950 text-xl font-bold text-white">
                      2
                    </div>

                    <h3 className="mt-4 text-xl font-bold text-stone-900">
                      Add Their Story and Memories
                    </h3>

                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Add the stories, photos, video, music, and life details you want remembered.
                    </p>
                  </div>

                  <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-950 text-xl font-bold text-white">
                      3
                    </div>

                    <h3 className="mt-4 text-xl font-bold text-stone-900">
                      Share and Preserve It
                    </h3>

                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Save your MyEMemorial and share it with family and friends so they can add memories, photos and videos.
                    </p>
                  </div>
                </div>
              </details>

              {/* HELPFUL MEMORIAL GUIDES */}
              <details className="group rounded-[2rem] bg-white shadow-sm">
                <summary className="cursor-pointer p-6 marker:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-blue-900 md:p-8">
                  <h2 className="inline text-2xl font-bold text-stone-900 md:text-3xl">
                    Learn More About Online Memorials
                  </h2>
                  <span className="mt-2 block text-base font-semibold text-blue-900 group-open:hidden">View helpful memorial guides</span>
                  <span className="mt-2 hidden text-base font-semibold text-blue-900 group-open:block">Hide helpful memorial guides</span>
                </summary>
                <div className="px-6 pb-6 md:px-8 md:pb-8" data-nosnippet="">
                <div className="text-center">
                  <p className="text-base font-bold uppercase tracking-[0.18em] text-blue-900">
                    Helpful Memorial Guides
                  </p>

                  <p className="mx-auto mt-3 max-w-3xl text-lg leading-8 text-stone-600">
                    Explore practical guides about memorial websites, online memorials,
                    creating a memorial for someone you love, and the difference between
                    a memorial website and an obituary.
                  </p>
                </div>

                <div className="mt-7 grid gap-4 sm:grid-cols-2">
                  <Link
                    href="/best-memorial-websites"
                    className="rounded-2xl border border-amber-300 bg-amber-50 p-5 transition hover:border-amber-400 hover:bg-amber-100"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      Compare Memorial Websites in 2026
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Compare MyEMemorial with leading memorial websites by pricing,
                      photos, video, music, family contributions, privacy, presentations,
                      Living memorial options, and more.
                    </p>
                  </Link>

                  <Link
                    href="/memorial-websites"
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      Memorial Websites: What to Look For
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Learn what memorial websites can preserve and what families may
                      want to consider when choosing one.
                    </p>
                  </Link>

                  <Link
                    href="/what-is-an-online-memorial"
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      What Is an Online Memorial?
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-600">
                      See how an online memorial can preserve stories, photographs,
                      videos, music, family history, and memories in one place.
                    </p>
                  </Link>

                  <Link
                    href="/create-an-online-memorial"
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      How to Create an Online Memorial
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Follow a practical step-by-step guide for gathering memories and
                      building a memorial website for someone you love.
                    </p>
                  </Link>
                  <Link
                    href="/free-online-memorial"
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      Create a Free Online Memorial
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-700">
                      Learn what is included in our free plan and how to get started.
                    </p>
                  </Link>

                  <Link
                    href="/online-memorial-vs-obituary"
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      Online Memorial vs. Obituary
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Understand how an obituary and an online memorial serve different
                      purposes and how families may choose to use both.
                    </p>
                  </Link>

                  <Link
                    href="/memorial-slideshow-maker"
                    className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <h3 className="text-xl font-bold text-stone-900">
                      Memorial Slideshow Maker
                    </h3>
                    <p className="mt-2 text-base leading-7 text-stone-600">
                      Create a memorial or funeral slideshow with photos, videos, captions,
                      and meaningful music, then share it online or download an MP4.
                    </p>
                  </Link>
                </div>
                </div>
              </details>



            </div>
          </div>
        </div>
      </section>
    </main>
  );
}


function PlanCard({
  title,
  price,
  items,
  href,
  dark = false,
  badge,
}: {
  title: React.ReactNode;
  price: string;
  items: string[];
  href: string;
  dark?: boolean;
  badge?: string;
}) {
  return (
  <Link
    href={href}
    className={`relative flex min-w-0 cursor-pointer flex-col rounded-[1.25rem] p-5 pt-8 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-950 ${
        dark
          ? "border-2 border-amber-400 bg-[#fff9ed] text-stone-900"
          : "border border-[#e5d8c7] bg-[#fffdf8] text-stone-900"
      }`}
    >
      {badge && (
        <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2">
          {badge === "Most Popular" ? (
            <div className="whitespace-nowrap rounded-full bg-amber-400 px-5 py-2 text-center text-base font-bold uppercase tracking-[0.12em] text-stone-900 shadow">
              {badge}
            </div>
          ) : (
            <div
              className={`whitespace-nowrap rounded-full px-4 py-2 text-base font-bold uppercase tracking-[0.12em] shadow-sm ${
                dark
                  ? "bg-white text-blue-950"
                  : "border border-stone-300 bg-white text-stone-700"
              }`}
            >
              {badge}
            </div>
          )}
        </div>
      )}

      <PlanArtwork plan={new URLSearchParams(href.split("?")[1]).get("plan") || "basic"} />
      <div className="flex min-h-[94px] flex-col items-center justify-start text-center">
        <p
          className={`text-base font-bold uppercase tracking-[0.12em] ${
            dark ? "text-stone-700" : "text-stone-600"
          }`}
        >
          {title}
        </p>

        <div className="mt-2 flex flex-wrap items-end justify-center gap-2">
          <span className="text-3xl font-bold">{price}</span>
          <span
            className={`pb-1 text-base ${
              dark ? "text-stone-600" : "text-stone-500"
            }`}
          >
            one-time
          </span>
        </div>
      </div>

      <ul
        className={`mt-2 space-y-1.5 text-base leading-6 ${
          dark ? "text-stone-700" : "text-stone-700"
        }`}
      >
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2">
            <span aria-hidden="true" className="shrink-0 font-bold">✓</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-5">
        <span
  className={`inline-flex min-h-[50px] w-full items-center justify-center rounded-full px-5 py-2.5 text-base font-semibold transition ${
            dark
              ? "bg-blue-950 text-white hover:bg-blue-900"
              : "bg-stone-900 text-white hover:bg-stone-700"
          }`}
        >
          {badge === "Free Plan" ? "Free Plan" : "Choose Plan"}
        </span>
      </div>
    </Link>
  );
}

