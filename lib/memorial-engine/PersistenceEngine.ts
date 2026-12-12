import { supabase } from "../../app/lib/supabase";
import type { MemorialCreationResult } from "./MemorialCreationResult";

type MemorialInsertData = Record<string, unknown>;

type CreateMemorialOptions = {
  slug: string;
  memorialData: MemorialInsertData;
  giftToken?: string | null;
  sessionId?: string | null;
  promoCode?: string | null;
  presentationPublicId?: string | null;
};
type MemorialVideoInsert = {
  playbackId: string;
  durationSeconds: number;
  note: string;
  originalFilename: string;
  fileSize: number;
};
type MemorialFormData = {
  plan: "free" | "basic" | "plus" | "premium";
  firstName: string;
  middleName: string;
  lastName: string;
  maidenName: string;
  nickname: string;
  gender: string;
  birthDate: string;
  deathDate: string;
  obituary: string;
  obituaryUrl: string;
  lifeStory: string;
  militaryService?: string;
  militaryBranch?: string;
  militaryYears?: string;
  militaryRank?: string;
  militaryDeployments?: string;

  greatGrandparentsNames: string;
  grandparentsFatherSide: string;
  grandparentsMotherSide: string;
  parentsNames: string;
siblingsNames: string;
spouseNames: string;
childrenNames: string;
grandchildrenNames: string;
greatGrandchildrenNames: string;
cemeteryName: string;
  graveSection: string;
  graveRow: string;
  gravePlot: string;
  graveLat: string;
  graveLng: string;
  graveDirections: string;
  mapStreet: string;
  mapCity: string;
  mapState: string;
  mapZip: string;
  mapCountry: string;
  placesLived: string;
  placesWorked: string;
  schoolsAttended: string;
  awardsWon: string;
  socialLink1: string;
  socialLink2: string;
  socialLink3: string;
  socialLink4: string;
  socialLink5: string;
videoLinkUrls: string[];
videoLinkNotes: string[];
finalRestingType: string;
  ashesLocationDescription: string;
  backupPersonName: string;
  backupEmail: string;
  backupPassword: string;
  backupStreet: string;
  backupCity: string;
  backupState: string;
  backupZip: string;
  creatorStreet: string;
  creatorCity: string;
  creatorState: string;
  creatorZip: string;
  betaCode: string;
  promotionCategory: string;
  isLivingPreplan: boolean;
  funeralPresentationMusicSource: "favorite_songs" |"funeral_home";
  bannerPositionX: number;
  bannerPositionY: number;
  bannerNeedsExtension: boolean;
};

type BuildMemorialDataOptions = {
  slug: string;
  form: MemorialFormData;
  fullName: string;
  ownerId: string | null;
  selectedPlan: string;
  requiresReview: boolean;
  usingBetaCode: boolean;
  featuredPhotoUrl: string;
  bannerPhotoUrl: string;
  bannerSourcePhotoUrl: string;
  headstonePhoto1Url: string;
  headstonePhoto2Url: string;
obituaryImageUrl: string;
galleryPhotoUrls: string[];
galleryPhotoCaptions: string[];
newspaperArticleUrls: string[];
favoriteSongUrl: string;
favoriteSongUrls: string[];
favoriteSongNotes: string[];
videoLinkThumbnailUrls: string[];
uploadedVideos: Array<{
  playbackId: string;
  note: string;
}>;
isDraft?: boolean;
guidedCurrentChapter?: string | null;
existingIsPublished?: boolean | null;
};
function normalizeObituaryUrl(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();

  if (!trimmed) return "";

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);

    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      !parsed.hostname ||
      !parsed.hostname.includes(".")
    ) {
      return "";
    }

    return candidate;
  } catch {
    return "";
  }
}
export class PersistenceEngine {
  static buildMemorialData({
  slug,
  form,
  fullName,
  ownerId,
  selectedPlan,
  requiresReview,
  usingBetaCode,
  featuredPhotoUrl,
  bannerPhotoUrl,
  bannerSourcePhotoUrl,
  headstonePhoto1Url,
headstonePhoto2Url,
obituaryImageUrl,
galleryPhotoUrls,
galleryPhotoCaptions,
newspaperArticleUrls,
favoriteSongUrl,
favoriteSongUrls,
favoriteSongNotes,
videoLinkThumbnailUrls,
uploadedVideos,
isDraft = false,
guidedCurrentChapter = null,
existingIsPublished = null,
}: BuildMemorialDataOptions): MemorialInsertData {
  return {
    slug,
    full_name: fullName,
    first_name: form.firstName,
    middle_name: form.middleName,
    last_name: form.lastName,
    owner_id: ownerId,
    backup_email: form.backupEmail,
    backup_password: form.backupPassword,
    backup_street: form.backupStreet,
    backup_city: form.backupCity,
    backup_state: form.backupState,
    backup_zip: form.backupZip,
    creator_street: form.creatorStreet,
    creator_city: form.creatorCity,
    creator_state: form.creatorState,
    creator_zip: form.creatorZip,
    maiden_name: form.maidenName,
    nickname: form.nickname,
    gender: form.gender,
    plan: selectedPlan,
    is_living_preplan: form.isLivingPreplan,
    funeral_presentation_music_source:
      form.funeralPresentationMusicSource === "funeral_home"
        ? "funeral_home"
        : "favorite_songs",
    is_draft: existingIsPublished === true ? false : isDraft,
guided_current_chapter: guidedCurrentChapter,
    is_published:
      existingIsPublished === true
        ? true
        : isDraft || requiresReview
          ? false
          : true,
    needs_review: requiresReview,
    birth_date: form.birthDate || null,
    death_date: form.deathDate || null,
    obituary: form.obituary,
obituary_url: normalizeObituaryUrl(form.obituaryUrl),
obituary_image_url: obituaryImageUrl,
life_story: form.lifeStory,
  military_service: form.militaryService || "",
  military_branch: form.militaryService === "yes" ? (form.militaryBranch || "").trim() : "",
  military_years: form.militaryService === "yes" ? (form.militaryYears || "").trim() : "",
  military_rank: form.militaryService === "yes" ? (form.militaryRank || "").trim() : "",
  military_deployments: form.militaryService === "yes" ? (form.militaryDeployments || "").trim() : "",

    great_grandparents_names: form.greatGrandparentsNames,
    grandparents_father_side: form.grandparentsFatherSide,
    grandparents_mother_side: form.grandparentsMotherSide,
   parents_names: form.parentsNames,
siblings_names: form.siblingsNames,
spouse_names: form.spouseNames,
children_names: form.childrenNames,
grandchildren_names: form.grandchildrenNames,
great_grandchildren_names: form.greatGrandchildrenNames,
cemetery_name:
  form.finalRestingType === "buried"
    ? form.cemeteryName
    : "",
grave_section:
  form.finalRestingType === "buried"
    ? form.graveSection
    : "",
grave_row:
  form.finalRestingType === "buried"
    ? form.graveRow
    : "",
grave_plot:
  form.finalRestingType === "buried"
    ? form.gravePlot
    : "",
grave_lat: form.graveLat ? Number(form.graveLat) : null,
grave_lng: form.graveLng ? Number(form.graveLng) : null,
grave_directions: form.graveDirections,
    map_street: form.mapStreet,
    map_city: form.mapCity,
    map_state: form.mapState,
    map_zip: form.mapZip,
    map_country: form.mapCountry,
    places_lived: form.placesLived,
    places_worked: form.placesWorked,
    schools_attended: form.schoolsAttended,
    awards_won: form.awardsWon,
    social_link_1: form.socialLink1,
    social_link_2: form.socialLink2,
    social_link_3: form.socialLink3,
    social_link_4: form.socialLink4,
    social_link_5: form.socialLink5,
video_link_urls: form.videoLinkUrls,
video_link_notes: form.videoLinkNotes,
video_link_thumbnail_urls: videoLinkThumbnailUrls,
featured_photo_url: featuredPhotoUrl,
banner_photo_url: bannerPhotoUrl || null,
banner_source_photo_url: bannerSourcePhotoUrl || bannerPhotoUrl || null,
banner_needs_extension: Boolean(form.bannerNeedsExtension),
banner_position_x: Math.min(100, Math.max(0, Math.round(Number(form.bannerPositionX) || 50))),
banner_position_y: Math.min(100, Math.max(0, Math.round(Number(form.bannerPositionY) || 50))),
    headstone_photo_1: headstonePhoto1Url,
    headstone_photo_2: headstonePhoto2Url,
    gallery_photos: galleryPhotoUrls.join(","),
gallery_photo_captions: galleryPhotoCaptions,
newspaper_articles: newspaperArticleUrls.join(","),
favorite_song_url: favoriteSongUrls[0] || favoriteSongUrl || "",
favorite_song_urls: favoriteSongUrls,
favorite_song_notes: favoriteSongNotes,
video_urls: uploadedVideos.map((video) => video.playbackId),
    video_notes: uploadedVideos.map((video) => video.note),
    final_resting_type: form.finalRestingType || null,
ashes_location_description:
  form.finalRestingType === "cremated"
    ? form.ashesLocationDescription
    : "",
    backup_person_name: form.backupPersonName,
    payment_status: usingBetaCode
  ? "free_beta"
  : form.plan === "free"
    ? "free"
    : "paid",

payment_source: usingBetaCode
  ? "beta_code"
  : form.plan === "free"
    ? "free_plan"
    : "stripe",

beta_code_used: usingBetaCode
  ? form.betaCode.trim().toUpperCase()
  : null,

promotion_category: usingBetaCode
  ? form.promotionCategory
  : null,
  };
}
  static async createMemorial({
  slug,
  memorialData,
  giftToken = null,
  sessionId = null,
  promoCode = null,
  presentationPublicId = null,
}: CreateMemorialOptions): Promise<MemorialCreationResult> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      return {
        success: false,
        slug,
        error: "You must be signed in to create a memorial.",
      };
    }

    const response = await fetch("/api/memorials/create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
  slug,
  memorialData,
  giftToken,
  sessionId,
  promoCode,
  presentationPublicId,
}),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error(
        "MEMORIAL CREATE API ERROR:",
        result
      );

      return {
        success: false,
        slug,
        error:
          result.error ||
          "The memorial could not be created.",
      };
    }

    if (!result.memorialId) {
      return {
        success: false,
        slug,
        error: "The memorial was not created.",
      };
    }

    return {
      success: true,
      slug,
      memorialId: result.memorialId,
    };
  } catch (error) {
    console.error(
      "MEMORIAL CREATE REQUEST ERROR:",
      error
    );

    return {
      success: false,
      slug,
      error:
        error instanceof Error
          ? error.message
          : "The memorial could not be created.",
    };
  }
}
  static async updateMemorial({
  memorialId,
  memorialData,
}: {
  memorialId: number;
  memorialData: MemorialInsertData;
}): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Please sign in before saving.");
  }

  const response = await fetch("/api/memorials/update", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`
    },
    body: JSON.stringify({
      memorialId,
      updatePayload: memorialData
    })
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Unable to save memorial.");
  }
}
  static async createMemorialVideos({
  memorialId,
  videos,
}: {
  memorialId: number;
  videos: MemorialVideoInsert[];
}): Promise<void> {
  if (videos.length === 0) {
    return;
  }

  const { error } = await supabase
    .from("memorial_videos")
    .insert(
      videos.map((video, index) => ({
        memorial_id: memorialId,
        playback_id: video.playbackId,
        duration_seconds: video.durationSeconds,
        note: video.note,
        sort_order: index,
        original_filename: video.originalFilename,
        file_size: video.fileSize,
        processing_status: "ready",
      }))
    );

  if (error) {
    console.error("VIDEO INSERT ERROR:", error);
    throw new Error(error.message);
  }
}static async incrementPromoCodeUsage(code: string):Promise<void> {
  const normalizedCode = code.trim().toUpperCase();

  if (!normalizedCode) {
    return;
  }

  const { data: promoCode, error: promoLookupError }= await supabase
    .from("promo_codes")
    .select("id, uses_count")
    .eq("code", normalizedCode)
    .maybeSingle();

  if (promoLookupError) {
    console.error("PROMO CODE LOOKUP ERROR:", promoLookupError);
    throw new Error(promoLookupError.message);
  }

  if (!promoCode) {
    return;
  }

  const { error: promoUpdateError } = await supabase
    .from("promo_codes")
    .update({
      uses_count: Number(promoCode.uses_count || 0) + 1,
    })
    .eq("id", promoCode.id);

  if (promoUpdateError) {
    console.error("PROMO CODE UPDATE ERROR:", promoUpdateError);
    throw new Error(promoUpdateError.message);
  }
}
}
