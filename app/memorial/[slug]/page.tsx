import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import MemorialDetailClient from "./MemorialDetailClient";

const supabaseServer = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

type PageProps = {
  params: Promise<{ slug: string }>;
};

const getMemorial = cache(async (slug: string) => {
  const { data, error } = await supabaseServer
    .from("memorials")
    .select(
      "id, slug, full_name, first_name, middle_name, last_name, birth_date, death_date, obituary, life_story, featured_photo_url, headstone_photo_1, is_published, is_living_preplan, nickname, public_creator_credit, military_service, military_branch, military_years, military_rank, military_deployments, gallery_photos, gallery_photo_captions, favorite_song_url, favorite_song_urls, favorite_song_notes, banner_photo_url, banner_position_x, banner_position_y"
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .eq("is_draft", false)
    .is("moderation_removed_at", null)
    .maybeSingle();

  if (error) {
    console.error("PUBLIC MEMORIAL QUERY ERROR:", error);
    throw new Error("Unable to load the public memorial.");
  }

  return data;
});

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getMemorial(slug);

  if (!data || data.is_published !== true) {
    return {
      title: "Memorial Not Available",
      description: "This memorial is not currently available.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const name = data.full_name || "MyEMemorial";
  const isLiving = data.is_living_preplan === true;

  const title = isLiving
    ? `${name} | Living MyEMemorial`
    : `${name} Online Memorial | MyEMemorial`;

  const description = isLiving
    ? `Explore ${name}'s Living MyEMemorial, preserving life stories, photos, videos, family history, memories, and experiences for future generations.`
    : `Remember ${name} through their online MyEMemorial with life stories, photos, videos, family history, obituary details, favorite music, and memories shared by family and friends.`;

  const url = `https://www.myememorial.com/memorial/${data.slug}`;
  // A bounded sharing image avoids sending oversized original uploads to crawlers.
  const photoSource =
    data.featured_photo_url || data.headstone_photo_1 || "default";
  const photoVersion = createHash("sha256")
    .update(photoSource)
    .digest("hex")
    .slice(0, 20);
  const image = `${url}/share-image?v=${photoVersion}`;

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title,
      description,
      url,
      siteName: "MyEMemorial",
      type: "profile",
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: `${name} MyEMemorial`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { slug } = await params;
  const data = await getMemorial(slug);

  if (!data || data.is_published !== true) {
    notFound();
  }

  const name = data.full_name || "MyEMemorial";
  const url = `https://www.myememorial.com/memorial/${slug}`;

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    givenName: data.first_name || undefined,
    additionalName: data.middle_name || undefined,
    familyName: data.last_name || undefined,
    birthDate: data.birth_date || undefined,
    deathDate: data.death_date || undefined,
    description:
      data.is_living_preplan === true
        ? `Living MyEMemorial for ${name}, preserving life stories, photos, videos, family history, memories, and experiences for future generations.`
        : `Online memorial for ${name} featuring life stories, photos, videos, family history, obituary details, favorite music, and memories shared by family and friends.`,
    image:
      data.featured_photo_url || data.headstone_photo_1 || undefined,
    url,
    mainEntityOfPage: url,
  };

  const structuredDataJson = JSON.stringify(structuredData).replace(
    /</g,
    "\\u003c"
  );

  return (
    <>
      <script
        id="memorial-structured-data"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataJson }}
      />

      <MemorialDetailClient
        initialMemorial={{
          id: data.id,
          slug: data.slug,
          full_name: data.full_name ?? undefined,
          first_name: data.first_name ?? undefined,
          middle_name: data.middle_name ?? undefined,
          last_name: data.last_name ?? undefined,
          birth_date: data.birth_date ?? undefined,
          death_date: data.death_date ?? undefined,
          obituary: data.obituary ?? undefined,
          obituary_url: null,
          life_story: data.life_story ?? undefined,
          featured_photo_url: data.featured_photo_url ?? undefined,
          headstone_photo_1: data.headstone_photo_1 ?? undefined,
          nickname: data.nickname ?? undefined,
          public_creator_credit: data.public_creator_credit ?? undefined,
          military_service: data.military_service ?? undefined,
          military_branch: data.military_branch ?? undefined,
          military_years: data.military_years ?? undefined,
          military_rank: data.military_rank ?? undefined,
          military_deployments: data.military_deployments ?? undefined,
          gallery_photos: data.gallery_photos ?? undefined,
          gallery_photo_captions: data.gallery_photo_captions ?? undefined,
          favorite_song_url: data.favorite_song_url ?? undefined,
          favorite_song_urls: data.favorite_song_urls ?? undefined,
          favorite_song_notes: data.favorite_song_notes ?? undefined,
          banner_photo_url: data.banner_photo_url ?? undefined,
          banner_position_x: data.banner_position_x ?? undefined,
          banner_position_y: data.banner_position_y ?? undefined,
          is_published: true,
          is_living_preplan: data.is_living_preplan === true,
        }}
      />
    </>
  );
}
