import type { Metadata } from "next";
import PersonalEMemorialClient from "./PersonalEMemorialClient";
import { memorialServiceSchema } from "../lib/memorial-service-schema";

export const metadata: Metadata = {
  title: {
    absolute: "Preserve Your Own Life Story | Living MyEMemorial",
  },
  description:
    "Tell your life story in your own words. Create a Living MyEMemorial to preserve your photos, videos, family history and memories for future generations.",
  keywords: [
    "Living MyEMemorial",
    "living memorial",
    "living legacy",
    "life story website",
    "preserve my life story",
    "digital legacy",
    "online life story",
    "legacy website",
    "family history memorial",
    "video memories",
    "Celebration of Life Presentation",
  ],
  alternates: {
    canonical: "/personal-e-memorials",
  },
  openGraph: {
    title: "Preserve Your Own Life Story | Living MyEMemorial",
    description:
      "Tell your story in your own words and preserve your memories, photos, videos, family history, and legacy for future generations.",
    url: "/personal-e-memorials",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Preserve Your Own Life Story | Living MyEMemorial",
    description:
      "Tell your story in your own words and preserve your memories, photos, videos, family history, and legacy for future generations.",
  },
};

export default async function PersonalEMemorialPage({
  searchParams,
}: {
  searchParams: Promise<{ upgrade?: string | string[] }>;
}) {
  const resolvedSearchParams = await searchParams;
  const rawUpgrade = Array.isArray(resolvedSearchParams.upgrade)
    ? resolvedSearchParams.upgrade[0]
    : resolvedSearchParams.upgrade;
  const upgradeMemorialId = Number(rawUpgrade || 0);

  const serviceJsonLd = memorialServiceSchema(
    "Living MyEMemorial",
    "Preserve your own life story, photographs, videos, family history and treasured memories for future generations.",
    "/personal-e-memorials",
    !(Number.isInteger(upgradeMemorialId) && upgradeMemorialId > 0)
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(serviceJsonLd),
        }}
      />
      <PersonalEMemorialClient upgradeMemorialId={upgradeMemorialId} />
    </>
  );
}
