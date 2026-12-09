"use client";

import Link from "next/link";
import { trackFunnel } from "../../lib/funnel-tracking";
import { useEffect, useState } from "react";

export type RecentMemorial = {
  slug: string;
  display_name: string;
  birth_date: string | null;
  death_date: string | null;
  featured_photo_url: string;
};

export default function RecentMemorialCarousel({
  memorials,
}: {
  memorials: RecentMemorial[];
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const count = memorials.length;
  const activeIndex = count ? index % count : 0;
  const rotating = count > 1 && !paused && !hovered && !focused;

  useEffect(() => {
    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    function respectPreference() {
      if (preference.matches) setPaused(true);
    }

    respectPreference();
    preference.addEventListener("change", respectPreference);

    return () =>
      preference.removeEventListener("change", respectPreference);
  }, []);

  useEffect(() => {
    if (!rotating) return;

    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, 7000);

    return () => window.clearInterval(timer);
  }, [count, rotating]);

  if (!count) return null;

  const controlStyle =
    "min-h-10 min-w-10 rounded-full border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-blue-950";

  return (
    <section
      aria-label="Recently Published MyEMemorials"
      aria-roledescription="carousel"
      className="rounded-3xl border border-[#d6ded3] bg-white/95 px-4 py-4 text-center shadow-sm"
      onFocusCapture={(event) => {
        setFocused(event.target.matches(":focus-visible"));
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
        }
      }}
    >
      <h2 className="text-xl font-bold text-[#163a31] md:text-2xl">
        Recently Published MyEMemorials
      </h2>

      <div
        className="mx-auto mt-3 max-w-2xl"
        aria-live={rotating ? "off" : "polite"}
      >
        {memorials.map((memorial, position) => {
          const birthYear = memorial.birth_date?.slice(0, 4);
          const deathYear = memorial.death_date?.slice(0, 4);

          return (
            <div
              key={memorial.slug}
              hidden={position !== activeIndex}
            >
              <div className="flex min-h-[112px] items-center justify-start gap-4 px-2 sm:min-h-[160px] sm:gap-8 sm:px-6">
                <img
                  src={memorial.featured_photo_url}
                  alt={`Featured photo of ${memorial.display_name}`}
                  width={160}
                  height={160}
                  loading="lazy"
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHovered(true);
                  }}
                  onPointerLeave={() => setHovered(false)}
                  className="h-28 w-28 shrink-0 rounded-xl object-contain sm:h-40 sm:w-40"
                />

                <div
                  className="min-w-0 text-left"
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHovered(true);
                  }}
                  onPointerLeave={() => setHovered(false)}
                >
                  <h3 className="break-words text-xl font-extrabold text-stone-900 md:text-2xl">
                    {memorial.display_name}
                  </h3>

                  {(birthYear || deathYear) && (
                    <p className="mt-1 text-base text-stone-700 md:text-lg">
                      {[birthYear, deathYear]
                        .filter(Boolean)
                        .join(" - ")}
                    </p>
                  )}

                  <Link
                    href={`/memorial/${encodeURIComponent(memorial.slug)}`}
                    data-ga4-event="homepage_memorial_clicked"
                    data-ga4-entry-page="home"
                    data-ga4-carousel-position={String(position + 1)}
                    onClick={() => trackFunnel("homepage_memorial_clicked", {
                      entry_page: "home",
                      carousel_position: String(position + 1)
                    })}
                    prefetch={false}
                    className="mt-1 inline-block font-semibold text-blue-900 underline underline-offset-4 hover:text-blue-700"
                  >
                    Visit Their MyEMemorial
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous memorial"
              className={controlStyle}
              onClick={() =>
                setIndex((current) => (current + count - 1) % count)
              }
            >
              &larr;
            </button>

            {memorials.map((memorial, position) => (
              <button
                key={memorial.slug}
                type="button"
                aria-label={`Show ${memorial.display_name}`}
                aria-pressed={position === activeIndex}
                className="flex h-10 w-7 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-blue-950"
                onClick={() => setIndex(position)}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    position === activeIndex
                      ? "bg-[#163a31]"
                      : "bg-stone-300"
                  }`}
                />
              </button>
            ))}

            <button
              type="button"
              aria-label="Next memorial"
              className={controlStyle}
              onClick={() =>
                setIndex((current) => (current + 1) % count)
              }
            >
              &rarr;
            </button>

            <button
              type="button"
              className={controlStyle}
              onClick={() => {
                if (paused) setFocused(false);
                setPaused(!paused);
              }}
            >
              {paused ? "Play" : "Pause"}
            </button>
          </>
        )}

        <Link
          href="/search"
          data-ga4-event="homepage_browse_memorials_clicked"
          data-ga4-entry-page="home"
          onClick={() => trackFunnel("homepage_browse_memorials_clicked", {
            entry_page: "home"
          })}
          className="px-2 py-2 text-sm font-semibold text-blue-900 underline underline-offset-4 hover:text-blue-700"
        >
          Browse All Published MyEMemorials
        </Link>
      </div>
    </section>
  );
}