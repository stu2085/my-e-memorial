"use client";

import { purchaseCheckout } from "../components/purchaseCheckout";
import { openIncludedPresentation } from "../components/confirmPresentation";

import { funnelContext, trackFunnel, trackPaidCheckoutStart } from "../../lib/funnel-tracking";
import { rememberVerifiedPurchase } from "../../lib/purchase-tracking";
import { readNameEntry } from "../../lib/name-entry";
import MuxPlayer from "@mux/mux-player-react";

import { SlugEngine } from "../../lib/memorial-engine/SlugEngine";
import { ValidationEngine } from "../../lib/memorial-engine/ValidationEngine";
import { PersistenceEngine } from "../../lib/memorial-engine/PersistenceEngine";
import { MediaEngine } from "../../lib/memorial-engine/MediaEngine";
import PlacesLivedSection from "../components/PlacesLivedSection";

import type { UploadProgress } from "../../lib/photo-engine/uploadProgress";
import type { GalleryPhoto } from "../../lib/photo-engine/GalleryPhoto";

import CreateVideoMemoriesSection from "../components/CreateVideoMemoriesSection";
import CreateGallerySection from "../components/CreateGallerySection";
import NewspaperArticlesSection from "../components/NewspaperArticlesSection";
import FavoriteSongsSection from "../components/FavoriteSongsSection";
import FinalRestingPlaceSection from "../components/FinalRestingPlaceSection";
import HeadstonePhotosSection from "../components/HeadstonePhotosSection";
import BackupPersonSection from "../components/BackupPersonSection";
import BasicInformationSection from "../components/BasicInformationSection";
import OwnerNameSection, { type OwnerNameHandle } from "../components/OwnerNameSection";
import GuidedMemoryBuilder from "../components/guided/GuidedMemoryBuilder";
import MemorialBuilderHero from "../components/memorial-builder/MemorialBuilderHero";
import MemorialBannerPhotoSection from "../components/memorial-builder/MemorialBannerPhotoSection";
import MemorialBuilderPageFrame from "../components/memorial-builder/MemorialBuilderPageFrame";
import {
  getGuidedChapters,
  type GuidedChapter,
} from "../components/guided/ChapterConfig";
import LifeStorySection from "../components/LifeStorySection";
import ObituarySection from "../components/ObituarySection";
import FamilyHistorySection from "../components/FamilyHistorySection";
import SocialMediaSection from "../components/SocialMediaSection";
import PlanLockedSection from "../components/PlanLockedSection";
import PlacesWorkedSection from "../components/PlacesWorkedSection";
import SchoolsAndAwardsSection from "../components/SchoolsAndAwardsSection";


import { ChangeEvent, FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import SideAd from "../components/SideAd";
import PremiumVideoPack from "../components/PremiumVideoPack";
import { supabase } from "../lib/supabase";

import { famousNames } from "../lib/famousNames";


const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut",
  "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa",
  "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan",
  "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
  "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina",
  "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island",
  "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont",
  "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
];

const BACKUP_ACCESS_WORKFLOW_FIELDS = new Set([
  "backupEmail",
  "backupPassword",
  "secondaryBackupEmail",
  "secondaryBackupPassword",
]);

// Every editable field shown in the Backup Person chapter.  This is broader
// than the credential/access fields above because ordinary changes (for
// example a Secondary Backup Person phone number) also need a visible
// "Changes saved" acknowledgement before the owner leaves the chapter.
const BACKUP_PERSON_CHAPTER_FIELDS = new Set([
  "backupPersonName",
  "backupEmail",
  "backupPhone",
  "backupPassword",
  "secondaryBackupName",
  "secondaryBackupEmail",
  "secondaryBackupPhone",
  "secondaryBackupPassword",
  "hasWill",
  "willLocation",
  "willAttorneyOffice",
  "hasExecutor",
  "primaryBackupIsExecutor",
  "hasFuneralDecisionDesignee",
  "funeralDecisionPersonName",
  "funeralDecisionPersonRelationship",
  "primaryBackupIsFuneralDesignee",
  "funeralAuthorityDocumentLocation",
  "hasLifeInsurance",
  "lifeInsuranceLocation",
  "primaryFuneralHomeName",
  "primaryFuneralHomeCity",
  "primaryFuneralHomeState",
  "primaryFuneralHomeEmail",
  "primaryFuneralHomeWebsite",
  "primaryFuneralHomeNotifyAuthorized",
  "alternateFuneralHomeName",
  "alternateFuneralHomeCity",
  "alternateFuneralHomeState",
  "alternateFuneralHomeEmail",
  "alternateFuneralHomeWebsite",
  "alternateFuneralHomeNotifyAuthorized",
  "legacyInstructions",
  "privateOwnerMessage",
  "creatorStreet",
  "creatorCity",
  "creatorState",
  "creatorZip",
]);

type FormState = {
  nameEntryToken?: string;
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
obituaryImageUrl: string;
funeralDate: string;
funeralTime: string;
funeralVenueName: string;
funeralAddress: string;
newspaperArticles: string;
  lifeStory: string;
  militaryService: string;
  militaryBranch: string;
  militaryYears: string;
  militaryRank: string;
  militaryDeployments: string;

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
  mapStreet: string;
  mapCity: string;
  mapState: string;
  mapZip: string;
  mapCountry: string;
  graveDirections: string;
    placesLived: string;
    placesWorked: string;
  schoolsAttended: string;
  awardsWon: string;
  socialLink1: string;
socialLink2: string;
socialLink3: string;
socialLink4: string;
socialLink5: string;
  videoUrls: string[];
videoLinkUrls: string[];
videoLinkNotes: string[];
videoLinkThumbnailUrls: string[];
featuredPhotoUrl: string;
bannerPhotoUrl: string;
bannerSourcePhotoUrl: string;
bannerNeedsExtension: boolean;
bannerPositionX: number;
bannerPositionY: number;
  finalRestingType: string;
  ashesLocationDescription: string;
  plan: "free" | "basic" | "plus" | "premium";
  isLivingPreplan: boolean;
  funeralPresentationMusicSource: "favorite_songs" | "funeral_home";
backupPersonName: string;
backupPersonEmail: string;
backupPersonUsername: string;
backupEmail: string;
backupPhone: string;
backupPassword: string;
backupStreet: string;
backupCity: string;
backupState: string;
backupZip: string;
secondaryBackupName: string;
secondaryBackupEmail: string;
secondaryBackupPhone: string;
secondaryBackupPassword: string;
secondaryBackupActivatedAt: string;
secondaryBackupActivatedBy: string;
primaryBackupRevokedAt: string;
secondaryBackupRevokedAt: string;

hasWill: string;
willLocation: string;
willAttorneyOffice: string;
hasLifeInsurance: string;
lifeInsuranceLocation: string;
hasExecutor: string;
primaryBackupIsExecutor: string;

hasFuneralDecisionDesignee: string;
primaryBackupIsFuneralDesignee: string;
funeralDecisionPersonName: string;
funeralDecisionPersonRelationship: string;
funeralAuthorityDocumentLocation: string;

primaryFuneralHomeName: string;
primaryFuneralHomeCity: string;
primaryFuneralHomeState: string;
primaryFuneralHomeWebsite: string;
primaryFuneralHomeEmail: string;
primaryFuneralHomeEmailVerified: string;
primaryFuneralHomeNotifyAuthorized: string;
primaryFuneralHomeNotifiedAt: string;
primaryFuneralHomeAcknowledgedAt: string;
primaryFuneralHomeUnavailableAt: string;
primaryFuneralHomeUnavailableReason: string;
alternateFuneralHomeActivatedAt: string;
alternateFuneralHomeName: string;
alternateFuneralHomeCity: string;
alternateFuneralHomeState: string;
alternateFuneralHomeWebsite: string;
alternateFuneralHomeEmail: string;
alternateFuneralHomeEmailVerified: string;
alternateFuneralHomeNotifyAuthorized: string;
alternateFuneralHomeNotifiedAt: string;
alternateFuneralHomeAcknowledgedAt: string;
legacyInstructions: string;
privateOwnerMessage: string;
creatorStreet: string;
creatorCity: string;
creatorState: string;
creatorZip: string;
betaCode: string;
promotionCategory: string;
};

type ApprovedContribution = {
  id: number;
  submitter_name: string | null;
  submitter_email: string | null;
  message: string | null;
  photo_urls?: string[] | string | null;
  video_urls?: string[] | string | null;
  status: string;
  created_at: string | null;
};

const initialForm: FormState = {
  firstName: "",
  middleName: "",
  lastName: "",
  maidenName: "",
  nickname: "",
  gender: "",
  birthDate: "",
  deathDate: "",
 obituary: "",
obituaryUrl: "",
obituaryImageUrl: "",
funeralDate: "",
funeralTime: "",
funeralVenueName: "",
funeralAddress: "",
newspaperArticles: "",
  lifeStory: "",
  militaryService: "",
  militaryBranch: "",
  militaryYears: "",
  militaryRank: "",
  militaryDeployments: "",

  greatGrandparentsNames: "",
grandparentsFatherSide: "",
grandparentsMotherSide: "",
parentsNames: "",
siblingsNames: "",
spouseNames: "",
childrenNames: "",
grandchildrenNames: "",
greatGrandchildrenNames: "",
  cemeteryName: "",
  graveDirections: "",
  graveSection: "",
  graveRow: "",
  gravePlot: "",
  graveLat: "",
  graveLng: "",
  mapStreet: "",
  mapCity: "",
  mapState: "",
  mapZip: "",
  mapCountry: "USA",
  placesLived: "",
  placesWorked: "",
  schoolsAttended: "",
  awardsWon: "",
  socialLink1: "",
socialLink2: "",
socialLink3: "",
socialLink4: "",
socialLink5: "",
  videoUrls: [],
videoLinkUrls: [],
videoLinkNotes: [],
videoLinkThumbnailUrls: [],
featuredPhotoUrl: "",
bannerPhotoUrl: "",
bannerSourcePhotoUrl: "",
bannerNeedsExtension: false,
bannerPositionX: 50,
bannerPositionY: 50,
  finalRestingType: "",
  ashesLocationDescription: "",
  plan: "basic",
  isLivingPreplan: false,
  funeralPresentationMusicSource: "favorite_songs",
backupPersonName: "",
backupPersonEmail: "",
backupPersonUsername: "",
backupEmail: "",
backupPhone: "",
backupPassword: "",
backupStreet: "",
backupCity: "",
backupState: "",
backupZip: "",
secondaryBackupName: "",
secondaryBackupEmail: "",
secondaryBackupPhone: "",
secondaryBackupPassword: "",
secondaryBackupActivatedAt: "",
secondaryBackupActivatedBy: "",
primaryBackupRevokedAt: "",
secondaryBackupRevokedAt: "",

hasWill: "",
willLocation: "",
willAttorneyOffice: "",
hasLifeInsurance: "",
lifeInsuranceLocation: "",
hasExecutor: "",
primaryBackupIsExecutor: "",

hasFuneralDecisionDesignee: "",
primaryBackupIsFuneralDesignee: "",
funeralDecisionPersonName: "",
funeralDecisionPersonRelationship: "",
funeralAuthorityDocumentLocation: "",

primaryFuneralHomeName: "",
primaryFuneralHomeCity: "",
primaryFuneralHomeState: "",
primaryFuneralHomeWebsite: "",
primaryFuneralHomeEmail: "",
primaryFuneralHomeEmailVerified: "",
primaryFuneralHomeNotifyAuthorized: "",
primaryFuneralHomeNotifiedAt: "",
primaryFuneralHomeAcknowledgedAt: "",
primaryFuneralHomeUnavailableAt: "",
primaryFuneralHomeUnavailableReason: "",
alternateFuneralHomeActivatedAt: "",
alternateFuneralHomeName: "",
alternateFuneralHomeCity: "",
alternateFuneralHomeState: "",
alternateFuneralHomeWebsite: "",
alternateFuneralHomeEmail: "",
alternateFuneralHomeEmailVerified: "",
alternateFuneralHomeNotifyAuthorized: "",
alternateFuneralHomeNotifiedAt: "",
alternateFuneralHomeAcknowledgedAt: "",
legacyInstructions: "",
privateOwnerMessage: "",
creatorStreet: "",
creatorCity: "",
creatorState: "",
creatorZip: "",
betaCode: "",
promotionCategory: "personal",
};

const PLAN_LIMITS = {
  free: {
    label: "Free Memorial",
    galleryPhotos: 5,
    videoMinutes: 0,
  },
  basic: {
    label: "Basic Memorial",
    galleryPhotos: 50,
    videoMinutes: 15,
  },
  plus: {
    label: "Plus Memorial",
    galleryPhotos: 150,
    videoMinutes: 30,
  },
  premium: {
    label: "Premium Memorial",
    galleryPhotos: Infinity,
    videoMinutes: 60,
  },
};



type PlanKey = keyof typeof PLAN_LIMITS;

const POST_DEATH_BACKUP_OWNER_LOCKED_CHAPTERS =
  new Set<GuidedChapter["id"]>([
    "basic-information",
    "family-history",
    "life-story",
    "places-lived",
    "places-worked",
    "schools-and-awards",
    "social-media",
    "newspaper-articles",
    "favorite-songs",
  ]);


const FREE_LIVING_GUIDED_CHAPTER_IDS: readonly GuidedChapter["id"][] = [
  "basic-information",
  "life-story",
  "photo-gallery",
  "review",
];

const FREE_DEPARTED_GUIDED_CHAPTER_IDS: readonly GuidedChapter["id"][] = [
  "basic-information",
  "life-story",
  "photo-gallery",
  "obituary",
  "final-resting-place",
  "review",
];



function getApiWarningMessage(result: unknown) {
  if (!result || typeof result !== "object") {
    return "";
  }

  const responseResult =
    result as Record<string, unknown>;

  const warnings: string[] = [];

  if (
    typeof responseResult.warning === "string" &&
    responseResult.warning.trim()
  ) {
    warnings.push(responseResult.warning.trim());
  }

  if (Array.isArray(responseResult.warnings)) {
    for (const warning of responseResult.warnings) {
      if (
        typeof warning === "string" &&
        warning.trim()
      ) {
        warnings.push(warning.trim());
      }
    }
  }

  return Array.from(new Set(warnings)).join("\n");
}


async function withBuilderTimeout<T>(operation: PromiseLike<T>, waitMs = 10000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(operation),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("The account check timed out. Please try signing in again.")), waitMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function CreatePageContent() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");

const isPersonalMode =
  mode === "personal" || mode === "preplan";
  const isGiftFlow = Boolean(searchParams.get("gift"));
  const giftStorageScope = useRef<string | null>(null);

  function builderStorageKey(key: string) {
    return giftStorageScope.current
      ? `giftDraft:${giftStorageScope.current}:${key}`
      : key;
  }
  const isExistingMemorialEdit =
  Number(searchParams.get("edit") || 0) > 0;
  const selectedEntryPlan = searchParams.get("plan");
  const isNewPaidPlanEntry =
    (selectedEntryPlan === "basic" ||
      selectedEntryPlan === "plus" ||
      selectedEntryPlan === "premium") &&
    !["draft", "edit", "resume", "gift", "promo", "presentation", "session_id", "success"]
      .some((key) => searchParams.has(key));
  const isNewFreePlanEntry =
    (selectedEntryPlan === "free" || (isPersonalMode && !selectedEntryPlan)) &&
    !["draft", "edit", "resume", "gift", "promo", "presentation", "session_id"]
      .some((key) => searchParams.has(key));
  const [freeEntryAuthStatus, setFreeEntryAuthStatus] =
    useState<"checking" | "ready" | "error">("checking");
  const [showMemberSignIn, setShowMemberSignIn] = useState(false);
  const [memberSignInMessage, setMemberSignInMessage] = useState("");
  const [isCheckingMemberSignIn, setIsCheckingMemberSignIn] = useState(false);
  const builderErrorRef = useRef<HTMLElement | null>(null);
  const [entryCheckoutError, setEntryCheckoutError] = useState("");
  const entryCheckoutRequestRef = useRef<{
    key: string;
    promise: Promise<string>;
  } | null>(null);
  const [isPaid, setIsPaid] = useState(false);
  const [isStartingPlanCheckout, setIsStartingPlanCheckout] = useState(false);

  useEffect(() => {
    const handlePageShow = () => {
      setIsStartingPlanCheckout(false);
    };

    window.addEventListener("pageshow", handlePageShow);

    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const MAX_VIDEO_SIZE_BYTES = 1000 * 1000 * 1000; // 1 GB
  const [mapSearchStatus, setMapSearchStatus] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const [form, setForm] = useState<FormState>(() => ({
    ...initialForm,
    plan: isPersonalMode ? "free" : initialForm.plan,
    isLivingPreplan: isPersonalMode,
    promotionCategory: isPersonalMode
      ? "personal"
      : initialForm.promotionCategory,
  }));
const [paidExtraVideos, setPaidExtraVideos] = useState(0);
const [featuredPhoto, setFeaturedPhoto] = useState<File | null>(null);
const [bannerPhoto, setBannerPhoto] = useState<File | null>(null);
const [bannerSourcePhotoFile, setBannerSourcePhotoFile] =
  useState<File | null>(null);
const [isExtendingBanner, setIsExtendingBanner] = useState(false);
const [bannerPhotoPreviewUrl, setBannerPhotoPreviewUrl] =
  useState<string | null>(null);
const [bannerPhotoFitStatus, setBannerPhotoFitStatus] =
  useState<"wide" | "needs-extension" | null>(null);
  const [headstonePhoto1, setHeadstonePhoto1] = useState<File | null>(null);
  const [headstonePhoto2, setHeadstonePhoto2] = useState<File | null>(null);
  const [obituaryImageFile, setObituaryImageFile] =
  useState<File | null>(null);
  const [showAfterDeathSaveModal, setShowAfterDeathSaveModal] =
  useState(false);
  function handleBannerPhotoSelected(file: File) {
    if (!file.type.startsWith("image/")) {
      alert("Please choose a JPEG, PNG, or WebP image for the memorial banner.");
      return;
    }

    const allowedTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);

    if (!allowedTypes.has(file.type)) {
      alert("Please choose a JPEG, PNG, or WebP image for the memorial banner.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      alert("Please choose a banner photo smaller than 20 MB.");
      return;
    }

    const nextPreviewUrl = URL.createObjectURL(file);

    setBannerPhoto(file);
    setBannerSourcePhotoFile(file);
    setBannerPhotoPreviewUrl((previousPreviewUrl) => {
      if (previousPreviewUrl) {
        URL.revokeObjectURL(previousPreviewUrl);
      }
      return nextPreviewUrl;
    });

    setForm((previousForm) => ({
      ...previousForm,
      bannerPositionX: 50,
      bannerPositionY: 50,
    }));

    const image = new window.Image();

    image.onload = () => {
      const aspectRatio =
        image.naturalHeight > 0
          ? image.naturalWidth / image.naturalHeight
          : 0;

      const needsExtension = aspectRatio < 2.4;

      setBannerPhotoFitStatus(
        needsExtension ? "needs-extension" : "wide"
      );

      setForm((previousForm) => ({
        ...previousForm,
        bannerNeedsExtension: needsExtension,
      }));
    };

    image.onerror = () => {
      setBannerPhotoFitStatus(null);
    };

    image.src = nextPreviewUrl;
  }

  function selectStockBanner(imageUrl: string) {
    setBannerPhoto(null);
    setBannerSourcePhotoFile(null);
    setBannerPhotoFitStatus("wide");

    setBannerPhotoPreviewUrl((previousPreviewUrl) => {
      if (previousPreviewUrl) {
        URL.revokeObjectURL(previousPreviewUrl);
      }
      return null;
    });

    setForm((previousForm) => ({
      ...previousForm,
      bannerPhotoUrl: imageUrl,
      bannerSourcePhotoUrl: imageUrl,
      bannerNeedsExtension: false,
      bannerPositionX: 50,
      bannerPositionY: 50,
    }));
  }

  function canvasToBlob(
    canvas: HTMLCanvasElement,
    type: string,
    quality?: number
  ) {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("The banner image could not be prepared."));
            return;
          }

          resolve(blob);
        },
        type,
        quality
      );
    });
  }

  async function loadImageFromBlob(blob: Blob) {
    const objectUrl = URL.createObjectURL(blob);

    try {
      const image = new window.Image();

      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () =>
          reject(new Error("The banner photo could not be read."));
        image.src = objectUrl;
      });

      return image;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function loadImageFromDataUrl(dataUrl: string) {
    const image = new window.Image();

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new Error("The extended banner could not be read."));
      image.src = dataUrl;
    });

    return image;
  }

  async function getBannerSourceBlob() {
    if (bannerSourcePhotoFile) {
      return bannerSourcePhotoFile;
    }

    const sourceUrl =
      form.bannerSourcePhotoUrl || form.bannerPhotoUrl;

    if (!sourceUrl) {
      throw new Error("Please choose a banner photo first.");
    }

    const response = await fetch(sourceUrl, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        "The original banner photo could not be loaded. Please choose the photo again."
      );
    }

    return await response.blob();
  }

  async function createFullWidthBanner() {
    if (isExtendingBanner) return;

    setIsExtendingBanner(true);

    try {
      const sourceBlob = await getBannerSourceBlob();
      const sourceImage = await loadImageFromBlob(sourceBlob);

      /*
       * GPT Image currently allows a maximum 3:1 aspect ratio.
       * 1536 x 512 gives us a clean 3:1 master that the website
       * can crop very slightly to the approved 16:5 banner frame.
       */
      const targetWidth = 1536;
      const targetHeight = 512;

      const scale = Math.min(
        targetHeight / sourceImage.naturalHeight,
        targetWidth / sourceImage.naturalWidth
      );

      const sourceWidth = Math.max(
        1,
        Math.round(sourceImage.naturalWidth * scale)
      );
      const sourceHeight = Math.max(
        1,
        Math.round(sourceImage.naturalHeight * scale)
      );

      const sourceX = Math.round(
        (targetWidth - sourceWidth) / 2
      );
      const sourceY = Math.round(
        (targetHeight - sourceHeight) / 2
      );

      const inputCanvas = document.createElement("canvas");
      inputCanvas.width = targetWidth;
      inputCanvas.height = targetHeight;

      const inputContext = inputCanvas.getContext("2d");

      if (!inputContext) {
        throw new Error("The banner photo could not be prepared.");
      }

      inputContext.clearRect(
        0,
        0,
        targetWidth,
        targetHeight
      );
      inputContext.drawImage(
        sourceImage,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight
      );

      /*
       * Transparent mask areas are the portions the image model
       * may extend. The opaque rectangle protects the source-photo
       * footprint. After generation we also place the original pixels
       * back over that footprint as a second safeguard.
       */
      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = targetWidth;
      maskCanvas.height = targetHeight;

      const maskContext = maskCanvas.getContext("2d");

      if (!maskContext) {
        throw new Error("The banner mask could not be prepared.");
      }

      maskContext.clearRect(
        0,
        0,
        targetWidth,
        targetHeight
      );
      maskContext.fillStyle = "rgba(255,255,255,1)";
      maskContext.fillRect(
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight
      );

      const inputBlob = await canvasToBlob(
        inputCanvas,
        "image/png"
      );
      const maskBlob = await canvasToBlob(
        maskCanvas,
        "image/png"
      );

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(
          "Please sign in again before creating a full-width banner."
        );
      }

      const requestBody = new FormData();
      requestBody.append(
        "image",
        new File(
          [inputBlob],
          "memorial-banner-source.png",
          { type: "image/png" }
        )
      );
      requestBody.append(
        "mask",
        new File(
          [maskBlob],
          "memorial-banner-mask.png",
          { type: "image/png" }
        )
      );

      const response = await fetch(
        "/api/memorial-banner/extend",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: requestBody,
        }
      );

      const result = await response.json();

      if (!response.ok || !result.imageBase64) {
        throw new Error(
          result.error ||
            "The full-width banner could not be created."
        );
      }

      const generatedImage = await loadImageFromDataUrl(
        `data:image/png;base64,${result.imageBase64}`
      );

      const finalCanvas = document.createElement("canvas");
      finalCanvas.width = targetWidth;
      finalCanvas.height = targetHeight;

      const finalContext = finalCanvas.getContext("2d");

      if (!finalContext) {
        throw new Error(
          "The finished banner could not be prepared."
        );
      }

      /*
       * First draw the generated wide scene, then restore the exact
       * original-photo pixels over their original footprint.
       */
      finalContext.drawImage(
        generatedImage,
        0,
        0,
        targetWidth,
        targetHeight
      );

      finalContext.drawImage(
        sourceImage,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight
      );

      const finalBlob = await canvasToBlob(
        finalCanvas,
        "image/webp",
        0.92
      );

      const extendedFile = new File(
        [finalBlob],
        `memorial-banner-extended-${Date.now()}.webp`,
        { type: "image/webp" }
      );

      const nextPreviewUrl =
        URL.createObjectURL(extendedFile);

      setBannerPhoto(extendedFile);
      setBannerPhotoPreviewUrl(
        (previousPreviewUrl) => {
          if (previousPreviewUrl) {
            URL.revokeObjectURL(previousPreviewUrl);
          }

          return nextPreviewUrl;
        }
      );

      setBannerPhotoFitStatus("wide");

      setForm((previousForm) => ({
        ...previousForm,
        bannerNeedsExtension: false,
        bannerPositionX: 50,
        bannerPositionY: 50,
      }));
    } catch (error) {
      console.error(
        "MEMORIAL BANNER EXTENSION ERROR:",
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : "The full-width banner could not be created."
      );
    } finally {
      setIsExtendingBanner(false);
    }
  }

  function removeBannerPhoto() {
    setBannerPhoto(null);
    setBannerSourcePhotoFile(null);
    setBannerPhotoFitStatus(null);

    setBannerPhotoPreviewUrl((previousPreviewUrl) => {
      if (previousPreviewUrl) {
        URL.revokeObjectURL(previousPreviewUrl);
      }
      return null;
    });

    setForm((previousForm) => ({
      ...previousForm,
      bannerPhotoUrl: "",
      bannerSourcePhotoUrl: "",
      bannerNeedsExtension: false,
      bannerPositionX: 50,
      bannerPositionY: 50,
    }));
  }

  const galleryPhotosRef = useRef<GalleryPhoto[]>([]);
  const [galleryPhotos, setGalleryPhotosState] = useState<GalleryPhoto[]>([]);

  function setGalleryPhotos(
    action:
      | GalleryPhoto[]
      | ((previous: GalleryPhoto[]) => GalleryPhoto[])
  ) {
    const next =
      typeof action === "function"
        ? action(galleryPhotosRef.current)
        : action;

    galleryPhotosRef.current = next;
    setGalleryPhotosState(next);
  }
  const [newspaperArticleFiles, setNewspaperArticleFiles] =
  useState<File[]>([]);
  const [galleryUploadProgress, setGalleryUploadProgress] =
  useState<UploadProgress | null>(null);
  const [isGalleryUploading, setIsGalleryUploading] = useState(false);



const [favoriteSongFiles, setFavoriteSongFiles] = useState<File[]>([]);
const [selectedFavoriteSongNotes, setSelectedFavoriteSongNotes] =
  useState<string[]>([]);

const savedFavoriteSongUrlsRef = useRef<string[]>([]);
const [savedFavoriteSongUrls, setSavedFavoriteSongUrlsState] =
  useState<string[]>([]);

function setSavedFavoriteSongUrls(
  action: string[] | ((previous: string[]) => string[])
) {
  const next =
    typeof action === "function"
      ? action(savedFavoriteSongUrlsRef.current)
      : action;

  savedFavoriteSongUrlsRef.current = next;
  setSavedFavoriteSongUrlsState(next);
}

const savedFavoriteSongNotesRef = useRef<string[]>([]);
const [savedFavoriteSongNotes, setSavedFavoriteSongNotesState] =
  useState<string[]>([]);

function setSavedFavoriteSongNotes(
  action: string[] | ((previous: string[]) => string[])
) {
  const next =
    typeof action === "function"
      ? action(savedFavoriteSongNotesRef.current)
      : action;

  savedFavoriteSongNotesRef.current = next;
  setSavedFavoriteSongNotesState(next);
}
const [savedHeadstonePhoto1Url, setSavedHeadstonePhoto1Url] = useState("");
const [savedHeadstonePhoto2Url, setSavedHeadstonePhoto2Url] = useState("");
const [savedObituaryImageUrl, setSavedObituaryImageUrl] = useState("");
const savedGalleryPhotoUrlsRef = useRef<string[]>([]);
const [
  savedGalleryPhotoUrls,
  setSavedGalleryPhotoUrlsState,
] = useState<string[]>([]);

function setSavedGalleryPhotoUrls(
  action:
    | string[]
    | ((previous: string[]) => string[])
) {
  const next =
    typeof action === "function"
      ? action(savedGalleryPhotoUrlsRef.current)
      : action;

  savedGalleryPhotoUrlsRef.current = next;
  setSavedGalleryPhotoUrlsState(next);
}

const savedGalleryPhotoCaptionsRef = useRef<string[]>([]);
const [
  savedGalleryPhotoCaptions,
  setSavedGalleryPhotoCaptionsState,
] = useState<string[]>([]);

function setSavedGalleryPhotoCaptions(
  action:
    | string[]
    | ((previous: string[]) => string[])
) {
  const next =
    typeof action === "function"
      ? action(savedGalleryPhotoCaptionsRef.current)
      : action;

  savedGalleryPhotoCaptionsRef.current = next;
  setSavedGalleryPhotoCaptionsState(next);
}
const [savedNewspaperArticleUrls, setSavedNewspaperArticleUrls] = useState<string[]>([]);
const [approvedContributions, setApprovedContributions] =
  useState<ApprovedContribution[]>([]);
const [approvedContributionsMessage, setApprovedContributionsMessage] =
  useState("");
const [removingContributionId, setRemovingContributionId] =
  useState<number | null>(null);
const [draftReady, setDraftReady] = useState(false);
const [draftMemorialId, setDraftMemorialId] = useState<number | null>(null);
const [draftMemorialSlug, setDraftMemorialSlug] = useState("");
const [presentationClaimedInThisSession, setPresentationClaimedInThisSession] = useState(false);
const [linkedPresentationLookup, setLinkedPresentationLookup] = useState<{
  memorialId: number;
  status: "paid" | "unlinked" | "unavailable";
  publicId: string | null;
} | null>(null);
const [isOpeningLinkedPresentation, setIsOpeningLinkedPresentation] =
  useState(false);
const [isCreatingIncludedPresentation, setIsCreatingIncludedPresentation] =
  useState(false);
const [linkedPresentationMessage, setLinkedPresentationMessage] =
  useState("");
const [isSavingForCelebrationPresentation, setIsSavingForCelebrationPresentation] =
  useState(false);

const [isBackupAccess, setIsBackupAccess] = useState(false);

useEffect(() => {
  if (!draftReady || !draftMemorialId || form.isLivingPreplan || isBackupAccess) {
    return;
  }

  let cancelled = false;
  const memorialId = draftMemorialId;

  async function checkLinkedPresentation() {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("Sign-in is required to check the connected Presentation.");
      }

      const response = await fetch(
        `/api/celebration-presentations/linked?memorialId=${encodeURIComponent(String(memorialId))}`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }
      );

      if (!response.ok) {
        throw new Error("Could not check the connected Presentation.");
      }

      const result = await response.json();

      if (!cancelled) {
        setLinkedPresentationLookup({
          memorialId,
          status: result?.presentation?.paymentStatus === "paid"
            ? "paid"
            : "unlinked",
          publicId:
            typeof result?.presentation?.publicId === "string" &&
            result.presentation.publicId.trim()
              ? result.presentation.publicId.trim()
              : null,
        });
        setLinkedPresentationMessage("");
      }
    } catch (error) {
      console.error("LINKED PRESENTATION LOOKUP ERROR:", error);

      if (!cancelled) {
        setLinkedPresentationLookup({
          memorialId,
          status: "unavailable",
          publicId: null,
        });
      }
    }
  }

  void checkLinkedPresentation();

  return () => {
    cancelled = true;
  };
}, [draftReady, draftMemorialId, form.isLivingPreplan, isBackupAccess]);

async function handleCreateIncludedCelebrationPresentation() {
  if (!draftMemorialId) {
    setLinkedPresentationMessage(
      "Save this MyEMemorial before creating its Celebration of Life Presentation."
    );
    return;
  }

  try {
    setIsCreatingIncludedPresentation(true);
    setLinkedPresentationMessage("");

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error(
        "Please sign in again before creating the Presentation."
      );
    }

    if (!await openIncludedPresentation(draftMemorialId, session.access_token)) {
      setIsCreatingIncludedPresentation(false);
    }
  } catch (error) {
    console.error(
      "CREATE INCLUDED CELEBRATION PRESENTATION ERROR:",
      error
    );

    setLinkedPresentationMessage(
      error instanceof Error
        ? error.message
        : "The Celebration of Life Presentation could not be created."
    );
    setIsCreatingIncludedPresentation(false);
  }
}

async function handleOpenLinkedCelebrationPresentation() {
  const publicId = linkedPresentationLookup?.publicId;

  if (
    linkedPresentationLookup?.status !== "paid" ||
    !publicId
  ) {
    setLinkedPresentationMessage(
      "The connected Celebration Presentation is not available right now."
    );
    return;
  }

  try {
    setIsOpeningLinkedPresentation(true);
    setLinkedPresentationMessage("");

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error(
        "Please sign in again before opening the Presentation Builder."
      );
    }

    const response = await fetch(
      `/celebration-of-life-slideshow/access/${encodeURIComponent(publicId)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        credentials: "include",
        cache: "no-store",
      }
    );

    const result = await response.json();

    if (!response.ok || !result?.url) {
      throw new Error(
        result?.error ||
          "The Presentation Builder could not be opened."
      );
    }

    window.location.assign(result.url);
  } catch (error) {
    console.error(
      "OPEN LINKED CELEBRATION PRESENTATION ERROR:",
      error
    );

    setLinkedPresentationMessage(
      error instanceof Error
        ? error.message
        : "The Presentation Builder could not be opened."
    );
    setIsOpeningLinkedPresentation(false);
  }
}

/*
 * When Stripe returns a brand-new paid memorial with a session_id, keep the
 * Guided Memory Builder hidden until payment verification decides whether the
 * purchaser can continue here or must first choose/sign in to an account.
 * This prevents Chapter 1 from flashing briefly before the account-choice page.
 */
const [isResolvingPaymentReturn, setIsResolvingPaymentReturn] = useState(
  () => Boolean(searchParams.get("session_id"))
);

const [isPostDeathUnlocked, setIsPostDeathUnlocked] =
  useState(false);
const creatorCreditEditedRef = useRef(false);
const ownerNameRef = useRef<OwnerNameHandle>(null);
const [creatorCredit, setCreatorCredit] = useState("");
const [showCreatorCredit, setShowCreatorCredit] = useState(false);
const [existingMemorialOwnerId, setExistingMemorialOwnerId] =
  useState<string | null>(null);

const [existingMemorialIsPublished, setExistingMemorialIsPublished] =
  useState<boolean | null>(null);
  const [existingMemorialIsDraft, setExistingMemorialIsDraft] =
  useState<boolean | null>(null);
const [guidedInitialChapterId, setGuidedInitialChapterId] =
  useState<string | null>(null);
const [backupAccessWorkflowDirty, setBackupAccessWorkflowDirty] =
  useState(false);
const [backupPersonChapterDirty, setBackupPersonChapterDirty] =
  useState(false);
const [showBackupSetupCompleteMessage, setShowBackupSetupCompleteMessage] =
  useState(false);
const [showBackupSaveConfirmationMessage, setShowBackupSaveConfirmationMessage] =
  useState(false);
const [secondaryFreshPasswordRequired, setSecondaryFreshPasswordRequired] =
  useState(false);
const [videoFiles, setVideoFiles] = useState<File[]>([]);

const videoNotesRef = useRef<string[]>([]);
const [videoNotes, setVideoNotesState] = useState<string[]>([]);

function setVideoNotes(
  action:
    | string[]
    | ((previous: string[]) => string[])
) {
  const next =
    typeof action === "function"
      ? action(videoNotesRef.current)
      : action;

  videoNotesRef.current = next;
  setVideoNotesState(next);
}

const [savedVideoUrls, setSavedVideoUrls] = useState<string[]>([]);
const [savedVideoDurationSecondsById, setSavedVideoDurationSecondsById] =
  useState<Record<string, number>>({});
const [selectedVideoDurationSecondsByKey, setSelectedVideoDurationSecondsByKey] =
  useState<Record<string, number>>({});

function getVideoFileKey(file: File) {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

const savedVideoSecondsUsed = savedVideoUrls.reduce(
  (total, playbackId) =>
    total + Number(savedVideoDurationSecondsById[playbackId] || 0),
  0
);

const selectedVideoSecondsUsed = videoFiles.reduce(
  (total, file) =>
    total + Number(selectedVideoDurationSecondsByKey[getVideoFileKey(file)] || 0),
  0
);

const totalAllowedVideoMinutes =
  (PLAN_LIMITS[form.plan as PlanKey]?.videoMinutes || 0) +
  paidExtraVideos * 10;
const totalVideoMinutesUsed =
  (savedVideoSecondsUsed + selectedVideoSecondsUsed) / 60;

const savedVideoNotesRef = useRef<string[]>([]);
const [savedVideoNotes, setSavedVideoNotesState] =
  useState<string[]>([]);

function setSavedVideoNotes(
  action:
    | string[]
    | ((previous: string[]) => string[])
) {
  const next =
    typeof action === "function"
      ? action(savedVideoNotesRef.current)
      : action;

  savedVideoNotesRef.current = next;
  setSavedVideoNotesState(next);
}

const [videoLinkThumbnailFiles, setVideoLinkThumbnailFiles] =
  useState<(File | null)[]>([]);

const [videoError, setVideoError] = useState("");
const paymentSuccessBoxRef = useRef<HTMLDivElement | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (!isNewFreePlanEntry || (freeEntryAuthStatus === "ready" && draftReady)) return;
    const timer = setTimeout(() => setFreeEntryAuthStatus("error"), 15000);
    return () => clearTimeout(timer);
  }, [isNewFreePlanEntry, freeEntryAuthStatus, draftReady]);

  useEffect(() => {
    if (errorMessage) {
      builderErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      builderErrorRef.current?.focus({ preventScroll: true });
    }
  }, [errorMessage]);

  function requestMemberSignIn() {
    // Keep selected Files in this mounted page; never navigate it away to log in.
    try {
      const { backupPassword: _backupPassword, secondaryBackupPassword: _secondaryBackupPassword, ...safeDraft } = form;
      localStorage.setItem(builderStorageKey("memorialDraft"), JSON.stringify(safeDraft));
    } catch {
      // The mounted form and selected media remain available even if storage is full.
    }
    setMemberSignInMessage("");
    setShowMemberSignIn(true);
  }

  async function requireMemberForSave() {
    if (isBackupAccess) return;
    const { data: { user } } = await withBuilderTimeout(supabase.auth.getUser());
    if (!user) {
      requestMemberSignIn();
      throw new Error("MEMORIAL_SIGN_IN_REQUIRED");
    }
  }

  async function continueAfterMemberSignIn() {
    setIsCheckingMemberSignIn(true);
    try {
      const { data: { user }, error } = await withBuilderTimeout(supabase.auth.getUser());
      if (error || !user) {
        setMemberSignInMessage("Please finish signing in in the other tab, then try Continue again.");
        return;
      }
      setShowMemberSignIn(false);
      setErrorMessage("");
      setSuccessMessage("You are signed in. Your work is still here. Please save or publish again.");
    } catch {
      setMemberSignInMessage("We could not check your sign-in. Please try again.");
    } finally {
      setIsCheckingMemberSignIn(false);
    }
  }

 const builderEntryTracked = useRef(false);
 const [adCategoryPair, setAdCategoryPair] = useState<[string, string]>([
  "attorney",
  "estate_planner",
]);

useEffect(() => {
  const pairs: [string, string][] = [
    ["attorney", "estate_planner"],
    ["attorney", "funeral_home"],
    ["attorney", "monument_company"],
    ["estate_planner", "funeral_home"],
    ["estate_planner", "monument_company"],
    ["funeral_home", "monument_company"],
  ];

  const randomPair = pairs[Math.floor(Math.random() * pairs.length)];

  setAdCategoryPair(randomPair);
}, [searchParams]);

const leftAdCategory = adCategoryPair[0];
const rightAdCategory = adCategoryPair[1];

useEffect(() => {
  async function verifyPayment() {
    const params = searchParams;

    const incomingGift = params.get("gift");
    if (incomingGift) {
      setDraftReady(false);
      setIsPaid(false);
      setErrorMessage("");

      try {
        const { data: { session } } = await supabase.auth.getSession();

        if (!session?.access_token) {
          const returnPath = `/create?${params.toString()}`;
          window.location.replace(
            `/login?mode=choice&redirect=${encodeURIComponent(returnPath)}`
          );
          return;
        }

        const response = await fetch(
          `/api/gift-claim/${encodeURIComponent(incomingGift)}/access`,
          {
            headers: {
              Authorization: `Bearer ${session.access_token}`,
            },
            cache: "no-store",
          }
        );

        const gift = await response.json();

        if (
          !response.ok ||
          gift.valid !== true ||
          !gift.giftId ||
          !["basic", "plus", "premium"].includes(gift.plan)
        ) {
          throw new Error(gift.error || "Your gift could not be verified.");
        }

        const living = gift.giftType === "personal";

        giftStorageScope.current = String(gift.giftId);

        if (gift.memorialId) {
          const resumeParams = new URLSearchParams({
            gift: incomingGift,
            mode: living ? "personal" : "memorial",
            edit: String(gift.memorialId),
          });

          if (params.toString() !== resumeParams.toString()) {
            window.location.replace(`/create?${resumeParams.toString()}`);
            return;
          }
        } else {

        const nameParts = String(gift.honoreeName || "")
          .trim()
          .split(/\s+/)
          .filter(Boolean);

        const firstName = nameParts[0] || "";
        const lastName = nameParts.length > 1
          ? nameParts[nameParts.length - 1]
          : "";
        const middleName = nameParts.slice(1, -1).join(" ");

        let savedGiftDraft = {};
        try {
          savedGiftDraft = JSON.parse(
            localStorage.getItem(builderStorageKey("memorialDraft")) || "{}"
          ) || {};
        } catch {
          savedGiftDraft = {};
        }

        setForm({
          ...initialForm,
          firstName,
          middleName,
          lastName,
          ...savedGiftDraft,
          plan: gift.plan,
          isLivingPreplan: living,
          betaCode: "",
        });

        setDraftMemorialId(null);
        setDraftMemorialSlug("");
        setPaidExtraVideos(0);
        setAgreedToTerms(false);
        setGuidedInitialChapterId("basic-information");
        setIsPaid(true);
        setDraftReady(true);
        setIsResolvingPaymentReturn(false);
        return;
        }
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Your gift could not be verified."
        );
        setIsResolvingPaymentReturn(false);
        return;
      }
    }

    if (isNewFreePlanEntry) {
      try {
        const { data: { user }, error } = await withBuilderTimeout(supabase.auth.getUser());
        if (!user) {
          const returnPath = `/create?${searchParams.toString()}`;
          window.location.replace(
            `/login?mode=${searchParams.has("name_entry") ? "signup" : "choice"}&redirect=${encodeURIComponent(returnPath)}`
          );
          return;
        }
        if (error) throw error;
        if (!builderEntryTracked.current) {
          builderEntryTracked.current = true;
          trackFunnel("builder_opened", funnelContext(window.location.href));
        }
        setFreeEntryAuthStatus("ready");
      } catch {
        setFreeEntryAuthStatus("error");
        return;
      }
    }


    // Start a new paid purchase before restoring or displaying a Builder draft.
    if (isNewPaidPlanEntry) {
      const plan = selectedEntryPlan as "basic" | "plus" | "premium";
      const prices = { basic: 4995, plus: 6995, premium: 8995 };
      const entryMode = isPersonalMode ? "personal" : "memorial";
      const requestKey = `${entryMode}:${plan}`;
      setEntryCheckoutError("");

      // Reuse the request during React effect replay to avoid duplicate sessions.
      if (entryCheckoutRequestRef.current?.key !== requestKey) {
        entryCheckoutRequestRef.current = {
          key: requestKey,
          promise: (async () => {
            const response = await purchaseCheckout("/api/checkout", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                plan,
                amount: prices[plan],
                returnUrl: `${window.location.origin}/create?mode=${entryMode}&plan=${plan}`,
                cancelUrl: `${window.location.origin}/${isPersonalMode ? "personal-e-memorials" : "memorials"}?checkout=cancelled#pricing`,
              }),
            });
            if (!response) return entryMode === "personal" ? "/personal-e-memorials#pricing" : "/memorials#pricing";
            const result = await response.json();
            if (!response.ok || typeof result.url !== "string" || !result.url) {
              throw new Error(result.error || "Checkout could not be started. Please try again.");
            }
            await trackPaidCheckoutStart({
              plan,
              memorial_type: entryMode === "personal" ? "living" : "departed",
            }, result.ga4CheckoutOwner);
            return result.url;
          })(),
        };
      }

      try {
        const request = entryCheckoutRequestRef.current;
        if (!request) throw new Error("Checkout could not be started. Please try again.");
        const checkoutUrl = await request.promise;
        window.location.assign(checkoutUrl);
      } catch (error) {
        setEntryCheckoutError(
          error instanceof Error
            ? error.message
            : "Checkout could not be started. Please try again."
        );
      }
      return;
    }
const mode = params.get("mode");
const draftId = Number(params.get("draft") || 0);
const editId = Number(params.get("edit") || 0);
const memorialId = draftId || editId;
const isEditingExistingMemorial = editId > 0;

const isPersonalModeFromUrl =
  mode === "personal" || mode === "preplan";
const isMemorialModeFromUrl =
  mode === "memorial" || mode === "deceased";
const builderModeQuery = isPersonalModeFromUrl
  ? "mode=personal&"
  : isMemorialModeFromUrl
    ? "mode=memorial&"
    : "";
const paymentSessionId = params.get("session_id");
const presentationPublicId = String(
  params.get("presentation") || ""
).trim();
const isUpgradePaymentReturn =
  isEditingExistingMemorial &&
  params.get("upgrade_success") === "true" &&
  params.get("success") === "true" &&
  Boolean(paymentSessionId);
let verifiedExistingUpgrade = false;
if (params.get("success") === "false") {
  setErrorMessage(
    "Payment was not completed. Your MyEMemorial has been saved and you have not been charged. You can try again below or use a different card. If your bank declined the payment, you may also want to contact your card issuer."
  );
}

      if (memorialId > 0) {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const user = session?.user ?? null;

  let hasBackupAccess = false;

  if (isEditingExistingMemorial && !user) {
    try {
      const backupAccessResponse = await fetch(
        `/api/backup-access?memorialId=${memorialId}`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      if (backupAccessResponse.ok) {
        const backupAccessResult =
          await backupAccessResponse.json();

        hasBackupAccess =
          backupAccessResult?.valid === true;
      }
    } catch (error) {
      console.error(
        "BACKUP ACCESS CHECK ERROR:",
        error
      );
    }
  }

  if (!user && !hasBackupAccess) {
    setErrorMessage(
      "Please sign in or use authorized backup-person access to continue."
    );
    setDraftReady(true);
    setIsResolvingPaymentReturn(false);
    return;
  }

  /*
   * Existing-memorial upgrades return with edit=<id>, upgrade_success=true,
   * success=true, and a Stripe session_id. Verify and apply that upgrade on
   * the server BEFORE loading the memorial so the builder receives the new
   * plan/payment state on its first database read.
   */
  if (isUpgradePaymentReturn && !hasBackupAccess && user && paymentSessionId) {
    try {
      const verifyResponse = await fetch("/api/verify-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          sessionId: paymentSessionId,
        }),
      });

      const verifyResult = await verifyResponse.json();

      if (
        !verifyResponse.ok ||
        verifyResult?.paid !== true ||
        verifyResult?.checkoutType !== "upgrade" ||
        Number(verifyResult?.memorialId || 0) !== memorialId
      ) {
        throw new Error(
          verifyResult?.error ||
            "The plan upgrade payment could not be applied to this MyEMemorial."
        );
      }

      try {
        rememberVerifiedPurchase(
          verifyResult,
          verifyResult.memorialType === "living" ? "living" : "departed"
        );
      } catch {
        // Analytics must never interrupt a successful plan upgrade.
      }

      verifiedExistingUpgrade = true;
      setIsPaid(true);
      setSuccessMessage("Payment Successful");
    } catch (error) {
      console.error(
        "EXISTING MEMORIAL UPGRADE VERIFICATION ERROR:",
        error
      );
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The plan upgrade payment could not be confirmed."
      );
      setDraftReady(true);
      setIsResolvingPaymentReturn(false);
      return;
    }
  }

  let draftData: any = null;
let draftError: any = null;

if (hasBackupAccess) {
  try {
    const backupEditResponse = await fetch(
      `/api/backup-memorial/edit?memorialId=${memorialId}`,
      {
        method: "GET",
        credentials: "include",
      }
    );

    const backupEditResult =
  await backupEditResponse.json();



if (!backupEditResponse.ok) {
      draftError = new Error(
        backupEditResult.error ||
          "Could not load this Living MyEMemorial."
      );
    } else {
      draftData = backupEditResult.memorial;
    }
  } catch (error) {
    draftError = error;
  }
} else {
  let memorialQuery = supabase
    .from("memorials")
    .select("*")
    .eq("id", memorialId);

  if (user) {
    memorialQuery = memorialQuery.eq(
      "owner_id",
      user.id
    );
  }

  if (!isEditingExistingMemorial) {
    memorialQuery = memorialQuery.eq(
      "is_draft",
      true
    );
  }

  const directResult =
    await memorialQuery.maybeSingle();

  draftData = directResult.data;
  draftError = directResult.error;
}

  /*
   * A published former Living MyEMemorial has
   * is_living_preplan=false by design. Do not reject it here.
   * The central /api/backup-access validator already requires
   * independently verified + unlocked post-death authority
   * before it will validate Backup Person access to that state.
   */

  if (draftData?.moderation_removed_at) {
    window.location.replace("/my-memorials");
    return;
  }

  if (hasBackupAccess) {
    setIsBackupAccess(true);
  }

  if (draftError) {
    console.error("LOAD GUIDED DRAFT ERROR:", draftError);
    setErrorMessage("Could not load this draft memorial.");
    setDraftReady(!isGiftFlow);
    setIsResolvingPaymentReturn(false);
    return;
  }

  if (!draftData) {
    setErrorMessage("This draft memorial could not be found.");
    setDraftReady(!isGiftFlow);
    setIsResolvingPaymentReturn(false);
    return;
  }

  setDraftMemorialId(draftData.id);
setDraftMemorialSlug(draftData.slug || "");
if (!creatorCreditEditedRef.current) {
  setCreatorCredit(typeof draftData.public_creator_credit === "string" ? draftData.public_creator_credit : "");
  setShowCreatorCredit(Boolean(draftData.public_creator_credit));
}
setExistingMemorialOwnerId(draftData.owner_id ?? null);

if (isEditingExistingMemorial && !hasBackupAccess) {
  await loadApprovedContributions(draftData.id);
} else {
  setApprovedContributions([]);
  setApprovedContributionsMessage("");
}

setExistingMemorialIsPublished(
  typeof draftData.is_published === "boolean"
    ? draftData.is_published
    : false
);
setExistingMemorialIsDraft(
  typeof draftData.is_draft === "boolean"
    ? draftData.is_draft
    : true
);
setSavedVideoUrls(
  Array.isArray(draftData.video_urls)
    ? draftData.video_urls
    : []
);

setSavedVideoNotes(
  Array.isArray(draftData.video_notes)
    ? draftData.video_notes
    : []
);

/*
 * Video capacity is minute-based. extra_video_minutes stores actual minutes,
 * while paidExtraVideos is retained as the historical count of 10-minute packs.
 */
setPaidExtraVideos(
  Math.max(0, Number(draftData.extra_video_minutes || 0) / 10)
);

/*
 * The memorial row stores playback IDs, but the authoritative duration for each
 * uploaded video is stored in memorial_videos.duration_seconds. Load those
 * durations so the Guided Memory Builder can show used and remaining minutes
 * and can include already-saved videos in upload validation.
 */
try {
  const { data: savedVideoRows, error: savedVideoRowsError } =
    await supabase
      .from("memorial_videos")
      .select("playback_id, duration_seconds")
      .eq("memorial_id", draftData.id);

  if (savedVideoRowsError) {
    console.error(
      "LOAD SAVED VIDEO DURATIONS ERROR:",
      savedVideoRowsError
    );
  } else {
    const durationMap = Object.fromEntries(
      (savedVideoRows || [])
        .filter((video) => Boolean(video.playback_id))
        .map((video) => [
          String(video.playback_id),
          Number(video.duration_seconds || 0),
        ])
    );

    setSavedVideoDurationSecondsById(durationMap);
  }
} catch (error) {
  console.error("LOAD SAVED VIDEO DURATIONS ERROR:", error);
}

const loadedFavoriteSongUrls =
  Array.isArray(draftData.favorite_song_urls) &&
  draftData.favorite_song_urls.length > 0
    ? draftData.favorite_song_urls
    : draftData.favorite_song_url
      ? [draftData.favorite_song_url]
      : [];

const loadedFavoriteSongNotes =
  Array.isArray(draftData.favorite_song_notes)
    ? draftData.favorite_song_notes
    : [];

setSavedFavoriteSongUrls(loadedFavoriteSongUrls);
setSavedFavoriteSongNotes(loadedFavoriteSongNotes);
setSavedHeadstonePhoto1Url(
  draftData.headstone_photo_1 ?? ""
);

setSavedHeadstonePhoto2Url(
  draftData.headstone_photo_2 ?? ""
);

setSavedObituaryImageUrl(
  draftData.obituary_image_url ?? ""
);

setSavedGalleryPhotoUrls(
  typeof draftData.gallery_photos === "string" &&
  draftData.gallery_photos.trim()
    ? draftData.gallery_photos
        .split(",")
        .map((url: string) => url.trim())
        .filter(Boolean)
    : []
);
setSavedGalleryPhotoCaptions(
  Array.isArray(draftData.gallery_photo_captions)
    ? draftData.gallery_photo_captions
    : []
);
setSavedNewspaperArticleUrls(
  typeof draftData.newspaper_articles === "string" &&
  draftData.newspaper_articles.trim()
    ? draftData.newspaper_articles
        .split(",")
        .map((url: string) => url.trim())
        .filter(Boolean)
    : []
);
setForm({
    ...initialForm,
    firstName: draftData.first_name ?? "",
    middleName: draftData.middle_name ?? "",
    lastName: draftData.last_name ?? "",
    maidenName: draftData.maiden_name ?? "",
    nickname: draftData.nickname ?? "",
    gender: draftData.gender ?? "",
    birthDate: draftData.birth_date ?? "",
    deathDate: draftData.death_date ?? "",
    obituary: draftData.obituary ?? "",
obituaryUrl: draftData.obituary_url ?? "",
obituaryImageUrl: draftData.obituary_image_url ?? "",
funeralDate: draftData.funeral_date ?? "",
funeralTime: draftData.funeral_time?.slice(0, 5) ?? "",
funeralVenueName: draftData.funeral_venue_name ?? "",
funeralAddress: draftData.funeral_address ?? "",
newspaperArticles: draftData.newspaper_articles ?? "",
    lifeStory: draftData.life_story ?? "",
    militaryService: draftData.military_service ?? "",
    militaryBranch: draftData.military_branch ?? "",
    militaryYears: draftData.military_years ?? "",
    militaryRank: draftData.military_rank ?? "",
    militaryDeployments: draftData.military_deployments ?? "",

    greatGrandparentsNames:
      draftData.great_grandparents_names ?? "",
    grandparentsFatherSide:
      draftData.grandparents_father_side ?? "",
    grandparentsMotherSide:
      draftData.grandparents_mother_side ?? "",
    parentsNames: draftData.parents_names ?? "",
siblingsNames: draftData.siblings_names ?? "",
spouseNames: draftData.spouse_names ?? "",
childrenNames: draftData.children_names ?? "",
    grandchildrenNames:
      draftData.grandchildren_names ?? "",
    greatGrandchildrenNames:
      draftData.great_grandchildren_names ?? "",
    cemeteryName: draftData.cemetery_name ?? "",
    graveSection: draftData.grave_section ?? "",
    graveRow: draftData.grave_row ?? "",
    gravePlot: draftData.grave_plot ?? "",
    graveLat:
      draftData.grave_lat != null
        ? String(draftData.grave_lat)
        : "",
    graveLng:
      draftData.grave_lng != null
        ? String(draftData.grave_lng)
        : "",
    mapStreet: draftData.map_street ?? "",
    mapCity: draftData.map_city ?? "",
    mapState: draftData.map_state ?? "",
    mapZip: draftData.map_zip ?? "",
    mapCountry: draftData.map_country ?? "USA",
    graveDirections: draftData.grave_directions ?? "",
    placesLived: draftData.places_lived ?? "",
    placesWorked: draftData.places_worked ?? "",
    schoolsAttended: draftData.schools_attended ?? "",
    awardsWon: draftData.awards_won ?? "",
    socialLink1: draftData.social_link_1 ?? "",
    socialLink2: draftData.social_link_2 ?? "",
    socialLink3: draftData.social_link_3 ?? "",
    socialLink4: draftData.social_link_4 ?? "",
    socialLink5: draftData.social_link_5 ?? "",
    videoUrls: Array.isArray(draftData.video_urls)
  ? draftData.video_urls
  : [],
videoLinkUrls: Array.isArray(draftData.video_link_urls)
  ? draftData.video_link_urls
  : [],
videoLinkNotes: Array.isArray(draftData.video_link_notes)
  ? draftData.video_link_notes
  : [],
videoLinkThumbnailUrls: Array.isArray(
  draftData.video_link_thumbnail_urls
)
  ? draftData.video_link_thumbnail_urls
  : [],
featuredPhotoUrl:
  draftData.featured_photo_url ?? "",
bannerPhotoUrl:
  draftData.banner_photo_url ?? "",
bannerSourcePhotoUrl:
  draftData.banner_source_photo_url ?? draftData.banner_photo_url ?? "",
bannerNeedsExtension:
  Boolean(draftData.banner_needs_extension),
bannerPositionX:
  Number.isFinite(Number(draftData.banner_position_x))
    ? Number(draftData.banner_position_x)
    : 50,
bannerPositionY:
  Number.isFinite(Number(draftData.banner_position_y))
    ? Number(draftData.banner_position_y)
    : 50,
    finalRestingType:
      draftData.final_resting_type ?? "",
    ashesLocationDescription:
      draftData.ashes_location_description ?? "",
    plan: draftData.plan ?? "basic",
    /*
     * Keep the Guided Memory Builder in Personal/after-death mode
     * for an authorized Backup Person even after publication changes
     * the stored memorial to is_living_preplan=false.
     *
     * The server update route protects is_living_preplan, so this is
     * a UI/workflow classification only and cannot change the DB flag.
     */
    isLivingPreplan:
      hasBackupAccess
        ? true
        : Boolean(draftData.is_living_preplan),
    funeralPresentationMusicSource:
      draftData.funeral_presentation_music_source === "funeral_home"
        ? "funeral_home"
        : "favorite_songs",
    backupPersonName:
      draftData.backup_person_name ?? "",
    backupPersonEmail: "",
    backupPersonUsername: "",
    backupEmail: draftData.backup_email ?? "",
    backupPassword: "",
    backupStreet: draftData.backup_street ?? "",
    backupCity: draftData.backup_city ?? "",
    backupState: draftData.backup_state ?? "",
    backupZip: draftData.backup_zip ?? "",
    creatorStreet: draftData.creator_street ?? "",
    creatorCity: draftData.creator_city ?? "",
    creatorState: draftData.creator_state ?? "",
    creatorZip: draftData.creator_zip ?? "",
    betaCode: "",
    promotionCategory:
      draftData.promotion_category ?? "personal",
  });
  if (
  draftData.is_living_preplan === true &&
  !hasBackupAccess &&
  user?.id === draftData.owner_id
) {
  try {
    const backupSettingsResponse = await fetch(
      `/api/backup-settings?memorialId=${draftData.id}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session?.access_token || ""}`,
        },
      }
    );

    const backupSettingsResult =
      await backupSettingsResponse.json();



    if (
      backupSettingsResponse.ok &&
      backupSettingsResult?.settings
    ) {
      const savedBackupSettings =
        backupSettingsResult.settings;

      setForm((previousForm) => ({
        ...previousForm,
        ...savedBackupSettings,
      }));
    }
  } catch (error) {
    console.error(
      "BACKUP SETTINGS LOAD ERROR:",
      error
    );
  }
}
if (hasBackupAccess) {
  /*
   * For a published former Living MyEMemorial, the hardened
   * /api/backup-access validator only returns valid after independent
   * death verification and post-death activation. That means the
   * post-death editing mode can be restored safely even though
   * is_living_preplan is now false in the memorial row.
   */
  if (draftData.is_living_preplan !== true) {
    setIsPostDeathUnlocked(true);
  } else {
    try {
      const backupSettingsResponse = await fetch(
        `/api/backup-settings/access?memorialId=${draftData.id}`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      const backupSettingsResult =
        await backupSettingsResponse.json();

      setIsPostDeathUnlocked(
        backupSettingsResult?.postDeathUnlocked === true ||
          backupSettingsResult?.settings?.postDeathUnlocked === true
      );

      if (
        backupSettingsResponse.ok &&
        backupSettingsResult?.settings
      ) {
        const savedBackupSettings =
          backupSettingsResult.settings;

        setForm((previousForm) => ({
          ...previousForm,
          ...savedBackupSettings,

          // Never populate or expose the stored backup password.
          backupPassword: "",
        }));
      }
    } catch (error) {
      console.error(
        "BACKUP PERSON SETTINGS LOAD ERROR:",
        error
      );
    }
  }
}
/*
 * Restore any unsaved owner edits that survived an unexpected
 * browser reload. Supabase values are loaded first; the browser
 * recovery copy is then applied on top.
 */
if (

  memorialId > 0 &&
  !hasBackupAccess &&
  typeof window !== "undefined"
) {
  const recoveryKey =
    `memorialUnsavedEdit:${draftData.id}`;

  const recoveryJson =
    localStorage.getItem(recoveryKey);

  if (recoveryJson) {
    try {
      const recoveredForm =
        JSON.parse(recoveryJson) as Partial<FormState>;

      /*
       * Never restore security-sensitive or server-controlled
       * funeral-home status fields from browser storage.
       */
      delete recoveredForm.backupPassword;

      // The paid plan is server-controlled. Never let an older browser
      // recovery copy overwrite a Stripe/Supabase plan change.
      delete recoveredForm.plan;

      delete recoveredForm.primaryFuneralHomeEmailVerified;
      delete recoveredForm.primaryFuneralHomeNotifiedAt;
      delete recoveredForm.primaryFuneralHomeAcknowledgedAt;
      delete recoveredForm.primaryFuneralHomeUnavailableAt;
      delete recoveredForm.primaryFuneralHomeUnavailableReason;

      delete recoveredForm.alternateFuneralHomeActivatedAt;
      delete recoveredForm.alternateFuneralHomeEmailVerified;
      delete recoveredForm.alternateFuneralHomeNotifiedAt;
      delete recoveredForm.alternateFuneralHomeAcknowledgedAt;

      setForm((previousForm) => ({
        ...previousForm,
        ...recoveredForm,

        // Never restore Backup Person passwords.
        backupPassword: "",
        secondaryBackupPassword: "",
      }));
    } catch (error) {
      console.error(
        "UNSAVED MEMORIAL RECOVERY ERROR:",
        error
      );

      localStorage.removeItem(recoveryKey);
    }
  }
}
  setIsPaid(
    draftData.payment_status === "paid" ||
      draftData.payment_status === "free_beta"
  );

  const savedChapterId =
    searchParams.get("video_pack") === "complete" || searchParams.get("video_pack") === "cancelled"
      ? "video-memories"
      : draftData.guided_current_chapter || "basic-information";

localStorage.setItem(
  builderStorageKey("guidedDraftCurrentChapter"),
  savedChapterId
);

setGuidedInitialChapterId(savedChapterId);
setDraftReady(true);

if (verifiedExistingUpgrade && typeof window !== "undefined") {
  const cleanedUrl = new URL(window.location.href);
  cleanedUrl.searchParams.delete("upgrade_success");
  cleanedUrl.searchParams.delete("success");
  cleanedUrl.searchParams.delete("session_id");

  const cleanedSearch = cleanedUrl.searchParams.toString();
  window.history.replaceState(
    {},
    "",
    `${cleanedUrl.pathname}${cleanedSearch ? `?${cleanedSearch}` : ""}`
  );
}

setIsResolvingPaymentReturn(false);
return;
}

if (presentationPublicId) {
  if (isPersonalModeFromUrl) {
    setErrorMessage(
      "A Celebration of Life Presentation can only be linked to a MyEMemorial."
    );
    setDraftReady(true);
    setIsResolvingPaymentReturn(false);
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    const presentationBuilderPath =
      `/create?mode=memorial&plan=free&presentation=${encodeURIComponent(
        presentationPublicId
      )}`;

    window.location.replace(
      `/login?mode=choice&redirect=${encodeURIComponent(
        presentationBuilderPath
      )}`
    );
    return;
  }

  try {
    const claimResponse = await fetch(
      `/api/celebration-presentations/${encodeURIComponent(
        presentationPublicId
      )}/claim`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      }
    );

    const claimResult = await claimResponse.json();

    if (!claimResponse.ok) {
      setErrorMessage(
        claimResult.error ||
          "This Celebration Presentation could not be claimed."
      );
      setDraftReady(true);
      setIsResolvingPaymentReturn(false);
      return;
    }

    const linkedMemorialId = Number(
      claimResult?.memorialId || 0
    );

    if (
      Number.isFinite(linkedMemorialId) &&
      linkedMemorialId > 0
    ) {
      window.location.replace(
        `/create?mode=memorial&edit=${encodeURIComponent(
          String(linkedMemorialId)
        )}`
      );
      return;
    }

    /*
     * A newly claimed Presentation must start a new MyEMemorial.
     * Never reuse a browser draft that may belong to another person.
     */
    localStorage.removeItem(builderStorageKey("memorialDraft"));
    localStorage.removeItem(builderStorageKey("guidedDraftMemorialId"));
    localStorage.removeItem(builderStorageKey("guidedDraftMemorialSlug"));
    localStorage.removeItem(builderStorageKey("guidedDraftCurrentChapter"));
    localStorage.removeItem(builderStorageKey("guidedDraftGalleryPhotoUrls"));
    localStorage.removeItem(builderStorageKey("guidedDraftGalleryPhotoCaptions"));
    localStorage.removeItem(builderStorageKey("paidExtraVideos"));

    setDraftMemorialId(null);
    setDraftMemorialSlug("");
    setPresentationClaimedInThisSession(true);

    setForm((previousForm) => ({
      ...previousForm,
      plan: "free",
      isLivingPreplan: false,
    }));

    setSuccessMessage(
      "Your Celebration of Life Presentation is connected. Complete your included Free MyEMemorial below."
    );
  } catch (error) {
    console.error(
      "CELEBRATION PRESENTATION CLAIM ERROR:",
      error
    );

    setErrorMessage(
      "This Celebration Presentation could not be claimed. Please try again."
    );
    setDraftReady(true);
    setIsResolvingPaymentReturn(false);
    return;
  }
}

    let rawSavedDraft = localStorage.getItem(builderStorageKey("memorialDraft"));
    const nameEntryToken = params.get("name_entry");
    const enteredName = isNewFreePlanEntry && !isPersonalMode
      ? readNameEntry(nameEntryToken) : null;
    if (enteredName && nameEntryToken) {
      const currentDraft = rawSavedDraft ? JSON.parse(rawSavedDraft) : null;
      const appliedKey = `myememorialNameEntryApplied:${nameEntryToken}`;
      if (!localStorage.getItem(appliedKey) && currentDraft?.nameEntryToken !== nameEntryToken) {
        // Keep the previous browser draft recoverable; never rename or edit it.
        const pointerKeys = ["memorialDraft", "guidedDraftMemorialId", "guidedDraftMemorialSlug", "guidedDraftCurrentChapter", "guidedDraftGalleryPhotoUrls", "guidedDraftGalleryPhotoCaptions", "paidExtraVideos", "agreedToTerms"];
        const previous = Object.fromEntries(pointerKeys.map(key => [key, localStorage.getItem(key)]));
        localStorage.setItem(`myememorialBeforeNameEntry:${nameEntryToken}`, JSON.stringify(previous));
        rawSavedDraft = JSON.stringify({ ...initialForm, ...enteredName, nameEntryToken, plan: "free", isLivingPreplan: false });
        localStorage.setItem(builderStorageKey("memorialDraft"), rawSavedDraft);
        for (const key of pointerKeys) if (key !== "memorialDraft") localStorage.removeItem(key);
        setDraftMemorialId(null);
        setDraftMemorialSlug("");
        setAgreedToTerms(false);
      }
      localStorage.setItem(appliedKey, "true");
    }
    const extraVideosPaid = Number(params.get("extra_videos_paid") || 0);
    const promoFromUrl = params.get("promo");
const planFromUrl = params.get("plan");
const sessionId = params.get("session_id");
    const autoCheckout = params.get("autocheckout");
    const giftToken = params.get("gift");

    const rawParsedDraft = rawSavedDraft ? JSON.parse(rawSavedDraft) : null;
    const savedDraftIsPersonal = rawParsedDraft?.isLivingPreplan === true;
    const hasExplicitExperienceMode =
      isPersonalModeFromUrl || isMemorialModeFromUrl;
    const savedDraftMatchesExperienceMode =
      !hasExplicitExperienceMode ||
      (isPersonalModeFromUrl && savedDraftIsPersonal) ||
      (isMemorialModeFromUrl && !savedDraftIsPersonal);
    const savedDraft =
      savedDraftMatchesExperienceMode ? rawSavedDraft : null;
    const parsedDraft =
      savedDraftMatchesExperienceMode ? rawParsedDraft : null;

    if (rawSavedDraft && !savedDraftMatchesExperienceMode) {
      localStorage.removeItem(builderStorageKey("memorialDraft"));
      localStorage.removeItem(builderStorageKey("guidedDraftMemorialId"));
      localStorage.removeItem(builderStorageKey("guidedDraftMemorialSlug"));
      localStorage.removeItem(builderStorageKey("guidedDraftCurrentChapter"));
      localStorage.removeItem(builderStorageKey("guidedDraftGalleryPhotoUrls"));
      localStorage.removeItem(builderStorageKey("guidedDraftGalleryPhotoCaptions"));
      localStorage.removeItem(builderStorageKey("paidExtraVideos"));
    }

    const resumeMemorialId = Number(params.get("resume") || 0);
    const storedGuidedDraftId =
      resumeMemorialId > 0
        ? resumeMemorialId
        : Number(
            localStorage.getItem(builderStorageKey("guidedDraftMemorialId")) || 0
          );

const storedGuidedDraftSlug =
  localStorage.getItem(builderStorageKey("guidedDraftMemorialSlug")) || "";

if (
  memorialId <= 0 &&
  storedGuidedDraftId > 0
) {
  setDraftMemorialId(storedGuidedDraftId);
  setDraftMemorialSlug(storedGuidedDraftSlug);

  /*
   * Gallery photos are stored outside the main `form` object, so a Stripe
   * round trip cannot restore them from `memorialDraft` alone. Rehydrate
   * the saved gallery directly from the existing draft before the builder
   * becomes interactive. A browser copy made immediately before checkout
   * is retained as a fallback if the database read is temporarily unavailable.
   */
  let restoredGalleryFromDatabase = false;

  try {
    const { data: storedDraftMedia, error: storedDraftMediaError } =
      await supabase
        .from("memorials")
        .select("gallery_photos, gallery_photo_captions")
        .eq("id", storedGuidedDraftId)
        .maybeSingle();

    if (!storedDraftMediaError && storedDraftMedia) {
      const restoredGalleryPhotoUrls =
        typeof storedDraftMedia.gallery_photos === "string" &&
        storedDraftMedia.gallery_photos.trim()
          ? storedDraftMedia.gallery_photos
              .split(",")
              .map((url: string) => url.trim())
              .filter(Boolean)
          : [];

      const restoredGalleryPhotoCaptions =
        Array.isArray(storedDraftMedia.gallery_photo_captions)
          ? storedDraftMedia.gallery_photo_captions
          : [];

      setSavedGalleryPhotoUrls(restoredGalleryPhotoUrls);
      setSavedGalleryPhotoCaptions(restoredGalleryPhotoCaptions);
      restoredGalleryFromDatabase = true;
    }
  } catch (error) {
    console.error(
      "STRIPE RETURN GALLERY RESTORE ERROR:",
      error
    );
  }

  if (!restoredGalleryFromDatabase) {
    try {
      const savedGalleryUrlsJson =
        localStorage.getItem(builderStorageKey("guidedDraftGalleryPhotoUrls"));
      const savedGalleryCaptionsJson =
        localStorage.getItem(builderStorageKey("guidedDraftGalleryPhotoCaptions"));

      const fallbackGalleryUrls = savedGalleryUrlsJson
        ? JSON.parse(savedGalleryUrlsJson)
        : [];
      const fallbackGalleryCaptions = savedGalleryCaptionsJson
        ? JSON.parse(savedGalleryCaptionsJson)
        : [];

      if (Array.isArray(fallbackGalleryUrls)) {
        setSavedGalleryPhotoUrls(
          fallbackGalleryUrls.filter(
            (value): value is string =>
              typeof value === "string" && Boolean(value.trim())
          )
        );
      }

      if (Array.isArray(fallbackGalleryCaptions)) {
        setSavedGalleryPhotoCaptions(
          fallbackGalleryCaptions.map((value) =>
            typeof value === "string" ? value : ""
          )
        );
      }
    } catch (error) {
      console.error(
        "STRIPE RETURN GALLERY FALLBACK RESTORE ERROR:",
        error
      );
    }
  }
}
    const selectedPlan =
  presentationPublicId
    ? "free"
    : planFromUrl === "free" ||
        planFromUrl === "basic" ||
        planFromUrl === "plus" ||
        planFromUrl === "premium"
      ? planFromUrl
      : parsedDraft?.plan ||
        (isPersonalModeFromUrl ? "free" : form.plan || "basic");
setForm((prev) => ({
  ...prev,
  plan: selectedPlan,
}));
    const planPrices = {
      basic: 4995,
      plus: 6995,
      premium: 8995,
    };

    if (savedDraft) {
  setForm({
    ...initialForm,
    ...parsedDraft,
    plan: selectedPlan,
    betaCode:
      planFromUrl === "free" && !promoFromUrl
        ? ""
        : parsedDraft?.betaCode || "",
    isLivingPreplan: isPersonalModeFromUrl
      ? true
      : isMemorialModeFromUrl
        ? false
        : parsedDraft?.isLivingPreplan === true,

promotionCategory:
  isPersonalModeFromUrl ||
  parsedDraft?.isLivingPreplan === true
    ? "personal"
    : parsedDraft?.promotionCategory || initialForm.promotionCategory,
  });

      if (localStorage.getItem(builderStorageKey("agreedToTerms")) === "true") {
        setAgreedToTerms(true);
      }
    } else {
      setForm((prev) => ({
        ...prev,
        isLivingPreplan: isPersonalModeFromUrl,
        promotionCategory: isPersonalModeFromUrl
          ? "personal"
          : prev.promotionCategory || "personal",
      }));
    }

    setDraftReady(true);

    if (promoFromUrl) {
      setForm((prev) => ({
        ...prev,
        betaCode: promoFromUrl.toUpperCase(),
        isLivingPreplan: isPersonalModeFromUrl || prev.isLivingPreplan,
      }));

      setSuccessMessage(
        "Your free memorial access is ready. Review the Terms of Service and click Activate Free Premium Access below."
      );

      setTimeout(() => {
        document
          .getElementById("promo-access")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 750);
    }

    if (extraVideosPaid > 0) {
      const savedExtraVideos = Number(
        localStorage.getItem(builderStorageKey("paidExtraVideos")) || 0
      );
      const newTotal = savedExtraVideos + extraVideosPaid;

      localStorage.setItem(builderStorageKey("paidExtraVideos"), String(newTotal));
      setPaidExtraVideos(newTotal);

      window.history.replaceState(
        {},
        "",
        isPersonalModeFromUrl
          ? "/create?mode=personal"
          : isMemorialModeFromUrl
            ? "/create?mode=memorial"
            : "/create"
      );
    } else {
      setPaidExtraVideos(Number(localStorage.getItem(builderStorageKey("paidExtraVideos")) || 0));
    }

   if (!sessionId && autoCheckout !== "1" && !giftToken) {
  setIsPaid(false);
  return;
}
if (giftToken) {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    setIsPaid(false);
    setSuccessMessage(
      "Please sign in with the email address that received this Gift."
    );
    return;
  }

  try {
    const giftResponse = await fetch(
      `/api/gift-claim/${encodeURIComponent(giftToken)}/access`,
      {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      }
    );

    const giftResult = await giftResponse.json();

    if (!giftResponse.ok || giftResult.valid !== true) {
      setIsPaid(false);
      setSuccessMessage(
        giftResult.error || "This Gift could not be verified."
      );
      return;
    }

    setForm((prev) => ({
      ...prev,
      plan: giftResult.plan,
    }));

    setIsPaid(true);
    setSuccessMessage(
      `Your gifted ${
        giftResult.plan === "premium"
          ? "Premium"
          : giftResult.plan === "plus"
            ? "Plus"
            : "Basic"
      } Memorial is ready to create.`
    );

    return;
  } catch (error) {
    console.error("Gift access error:", error);

    setIsPaid(false);
    setSuccessMessage("This Gift could not be verified.");
    return;
  }
}
    if (
      autoCheckout === "1" &&
      selectedPlan !== "free"
    ) {
      const res = await purchaseCheckout("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          plan: selectedPlan,
          amount: planPrices[selectedPlan as keyof typeof planPrices],
          returnUrl:
            `${window.location.origin}/create?` +
            `${builderModeQuery}` +
            `plan=${encodeURIComponent(selectedPlan)}`,
        }),
      });
      if (!res) { window.location.replace(isPersonalModeFromUrl ? "/personal-e-memorials#pricing" : "/memorials#pricing"); return; }

      const data = await res.json();

      if (data.url) {
        if (
          typeof window !== "undefined" &&
          typeof (window as any).fbq === "function"
        ) {
          (window as any).fbq("track", "InitiateCheckout", {
            value: planPrices[selectedPlan as keyof typeof planPrices] / 100,
            currency: "USD",
            content_name: selectedPlan,
          });
        }

        setTimeout(() => {
          window.location.href = data.url;
        }, 2000);

        return;
      }

      setSuccessMessage(
        data?.error ||
          "Checkout could not be started. Please try again."
      );
      setIsPaid(false);
      return;
    }

    if (!sessionId) {
      return;
    }

    try {
      const res = await fetch("/api/verify-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sessionId }),
      });

      const data = await res.json();

      if (data.paid === true) {
        rememberVerifiedPurchase(data, isPersonalModeFromUrl ? "living" : "departed");

  const {
    data: { user },
  } = await supabase.auth.getUser();

        if (!user) {
          const paidBuilderPath =
            `/create?${builderModeQuery}` +
            `plan=${encodeURIComponent(selectedPlan)}` +
            `&success=true&session_id=${encodeURIComponent(sessionId)}`;

          window.location.replace(
            `/login?mode=choice&redirect=${encodeURIComponent(paidBuilderPath)}`
          );
          return;
        }

        if (!builderEntryTracked.current) {
          builderEntryTracked.current = true;
          trackFunnel("builder_opened", funnelContext(window.location.href));
        }
        setIsPaid(true);
        setSuccessMessage("Payment Successful");
        setIsResolvingPaymentReturn(false);

        setTimeout(() => {
          paymentSuccessBoxRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }, 300);
      } else {
        setIsPaid(false);
        setIsResolvingPaymentReturn(false);
      }
    } catch (error) {
      console.error("PAYMENT VERIFICATION ERROR:", error);
      setIsPaid(false);
      setIsResolvingPaymentReturn(false);
      setErrorMessage(
        "We could not confirm this payment yet. Please refresh the page or return to MyEMemorials and try again."
      );
    }
  }

  verifyPayment();
}, [searchParams]);
useEffect(() => {
  if (!draftReady) return;

  const isPersonalModeFromUrl =
  searchParams.get("mode") === "personal" ||
  searchParams.get("mode") === "preplan";

const shouldBePersonal =
  form.isLivingPreplan || isPersonalModeFromUrl;

const {
  backupPassword: _backupPassword,
  secondaryBackupPassword: _secondaryBackupPassword,
  ...browserSafeForm
} = form;

localStorage.setItem(
  builderStorageKey("memorialDraft"),
  JSON.stringify({
    ...browserSafeForm,
    isLivingPreplan: shouldBePersonal,
    promotionCategory: shouldBePersonal
      ? "personal"
      : form.promotionCategory,
  })
);
}, [draftReady, form, searchParams]);
  function saveExistingEditRecovery(nextForm: FormState) {
  if (
    isBackupAccess ||
    !draftMemorialId ||
    typeof window === "undefined"
  ) {
    return;
  }

  /*
   * Keep a browser-side safety copy of unsaved edits.
   * Do NOT store the Backup Person password or server-controlled
   * funeral-home status fields in the recovery copy.
   */
  const recoveryForm: Partial<FormState> = {
    ...nextForm,
  };

  delete recoveryForm.backupPassword;
  delete recoveryForm.secondaryBackupPassword;

  // Plan changes come only from the server/Stripe flow. Do not persist
  // plan in the emergency browser recovery copy.
  delete recoveryForm.plan;
  delete recoveryForm.secondaryBackupActivatedAt;
  delete recoveryForm.secondaryBackupActivatedBy;

  delete recoveryForm.primaryFuneralHomeEmailVerified;
  delete recoveryForm.primaryFuneralHomeNotifiedAt;
  delete recoveryForm.primaryFuneralHomeAcknowledgedAt;
  delete recoveryForm.primaryFuneralHomeUnavailableAt;
  delete recoveryForm.primaryFuneralHomeUnavailableReason;

  delete recoveryForm.alternateFuneralHomeActivatedAt;
  delete recoveryForm.alternateFuneralHomeEmailVerified;
  delete recoveryForm.alternateFuneralHomeNotifiedAt;
  delete recoveryForm.alternateFuneralHomeAcknowledgedAt;

  localStorage.setItem(
    `memorialUnsavedEdit:${draftMemorialId}`,
    JSON.stringify(recoveryForm)
  );
}

function handleChange(
  e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
) {
  const { name, value } = e.target;

  if (BACKUP_PERSON_CHAPTER_FIELDS.has(name)) {
    setBackupPersonChapterDirty(true);
    setShowBackupSetupCompleteMessage(false);
    setShowBackupSaveConfirmationMessage(false);
  }

  if (BACKUP_ACCESS_WORKFLOW_FIELDS.has(name)) {
    setBackupAccessWorkflowDirty(true);
  }

  setForm((previousForm) => {
    const nextForm = {
      ...previousForm,
      [name]: value,
    };

    saveExistingEditRecovery(nextForm);

    return nextForm;
  });
}

  async function handleCenterMap() {
  try {
    const street = String(form.mapStreet ?? "").trim();
    const city = String(form.mapCity ?? "").trim();
    const state = String(form.mapState ?? "").trim();
    const zip = String(form.mapZip ?? "").trim();
    const country = String(form.mapCountry ?? "").trim() || "USA";

    if (!street && !city && !state && !zip) {
      setMapSearchStatus(
        "Enter at least a city and state, or a full address."
      );
      return;
    }

    setMapSearchStatus("Searching for location...");

    const res = await fetch("/api/geocode", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        street,
        city,
        state,
        zip,
        country,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      setMapSearchStatus(
        data.error || "No matching location found."
      );
      return;
    }

    const nextLat = Number(data.lat);
    const nextLng = Number(data.lng);

    if (
      !Number.isFinite(nextLat) ||
      !Number.isFinite(nextLng)
    ) {
      setMapSearchStatus(
        "The location service returned invalid coordinates."
      );
      return;
    }

    setForm((prev) => ({
      ...prev,
      graveLat: nextLat.toFixed(6),
      graveLng: nextLng.toFixed(6),
    }));

    setMapSearchStatus(
      "Map centered on the address. You can now zoom in and place the pin."
    );
  } catch (error) {
    console.error("Geocoding failed:", error);

    setMapSearchStatus(
      error instanceof Error
        ? `Could not search that location: ${error.message}`
        : "Could not search that location."
    );
  }
}
function handleUseCurrentLocation() {
  if (!navigator.geolocation) {
    setLocationStatus(
      "Current location is not supported by this browser."
    );
    return;
  }

  setLocationStatus("Finding your current location...");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;

      setForm((prev) => ({
        ...prev,
        graveLat: latitude.toFixed(6),
        graveLng: longitude.toFixed(6),
      }));

      setLocationStatus(
        "Current location found. The map pin has been updated."
      );
    },
    (error) => {
      console.error("CURRENT LOCATION ERROR:", error);

      if (error.code === error.PERMISSION_DENIED) {
        setLocationStatus(
          "Location permission was denied. Please allow location access in your browser and try again."
        );
        return;
      }

      if (error.code === error.POSITION_UNAVAILABLE) {
        setLocationStatus(
          "Your current location could not be determined."
        );
        return;
      }

      if (error.code === error.TIMEOUT) {
        setLocationStatus(
          "Finding your location took too long. Please try again."
        );
        return;
      }

      setLocationStatus(
        "Your current location could not be determined."
      );
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    }
  );
}






async function loadApprovedContributions(
  currentMemorialId: number
) {
  setApprovedContributionsMessage("");

  const { data, error } = await supabase
    .from("memorial_submissions")
    .select(
      "id, submitter_name, submitter_email, message, photo_urls, video_urls, status, created_at"
    )
    .eq("memorial_id", currentMemorialId)
    .eq("status", "approved")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(
      "LOAD APPROVED FAMILY AND FRIENDS CONTRIBUTIONS ERROR:",
      error
    );
    setApprovedContributionsMessage(
      "Approved Family & Friends contributions could not be loaded."
    );
    return;
  }

  setApprovedContributions(
    (data as ApprovedContribution[]) || []
  );
}

async function removeApprovedContribution(
  submissionId: number
) {
  const confirmed = window.confirm(
    "Remove this Family & Friends contribution from the public MyEMemorial?"
  );

  if (!confirmed) {
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    setApprovedContributionsMessage(
      "Please sign in again before removing this contribution."
    );
    return;
  }

  setRemovingContributionId(submissionId);
  setApprovedContributionsMessage("");

  try {
    const response = await fetch(
      "/api/memorial-submissions/status",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        credentials: "include",
        body: JSON.stringify({
          submissionId,
          status: "rejected",
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "This contribution could not be removed."
      );
    }

    setApprovedContributions((previous) =>
      previous.filter(
        (submission) => submission.id !== submissionId
      )
    );

    setApprovedContributionsMessage(
      "Contribution removed from the public MyEMemorial."
    );
  } catch (error) {
    console.error(
      "REMOVE APPROVED FAMILY AND FRIENDS CONTRIBUTION ERROR:",
      error
    );

    setApprovedContributionsMessage(
      error instanceof Error
        ? error.message
        : "This contribution could not be removed."
    );
  } finally {
    setRemovingContributionId(null);
  }
}

async function getVideoDurationWithRetry(
  file: File,
  maxAttempts = 2
): Promise<number> {
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await MediaEngine.getVideoDuration(file);
    } catch (error) {
      lastError = error;

      console.warn(
        `VIDEO METADATA READ ATTEMPT ${attempt} FAILED FOR "${file.name}":`,
        error
      );

      if (attempt < maxAttempts) {
        /*
         * Some browsers can briefly fail to expose metadata immediately
         * after the file picker closes. Give the browser a short moment,
         * then retry once before reporting a visible error.
         */
        await new Promise((resolve) =>
          setTimeout(resolve, 300)
        );
      }
    }
  }

  throw (
    lastError instanceof Error
      ? lastError
      : new Error(
          `Could not read video duration for ${file.name}`
        )
  );
}

async function addVideoFiles(
  files: File[]
): Promise<boolean> {
  const selectedPlan = form.plan as PlanKey;

  if (files.length === 0) {
    return false;
  }

  setVideoError("");

  const limits = PLAN_LIMITS[selectedPlan];

  if (!limits) {
    setVideoError(
      "Please choose a memorial plan before adding videos."
    );
    return false;
  }

  const oversizedFile = files.find(
    (file) => file.size > MAX_VIDEO_SIZE_BYTES
  );

  if (oversizedFile) {
    setVideoError(
      `"${oversizedFile.name}" is too large. Maximum video size is 1 GB.`
    );
    return false;
  }

  const existingNames = new Set(
    videoFiles.map((file) => file.name)
  );

  const newUniqueFiles = files.filter(
    (file) => !existingNames.has(file.name)
  );

  if (newUniqueFiles.length === 0) {
    setVideoError(
      "That video has already been added."
    );
    return false;
  }

  const allowedVideoMinutes =
    limits.videoMinutes + paidExtraVideos * 10;

  const maxTotalVideoSeconds =
    allowedVideoMinutes * 60;

  try {
    let existingSelectedVideoSeconds = 0;

    for (const file of videoFiles) {
      const fileKey = getVideoFileKey(file);
      const knownDuration =
        selectedVideoDurationSecondsByKey[fileKey];

      existingSelectedVideoSeconds +=
        knownDuration ?? await getVideoDurationWithRetry(file);
    }

    let newVideoSeconds = 0;
    const newDurationEntries: Array<[string, number]> = [];

    for (const file of newUniqueFiles) {
      const duration =
        await getVideoDurationWithRetry(file);

      newVideoSeconds += duration;
      newDurationEntries.push([getVideoFileKey(file), duration]);
    }

    if (
      savedVideoSecondsUsed +
        existingSelectedVideoSeconds +
        newVideoSeconds >
      maxTotalVideoSeconds
    ) {
      setVideoError(
        `${limits.label} currently allows up to ${allowedVideoMinutes} minutes of Video Memories, including purchased extra video time.`
      );
      return false;
    }

    if (newDurationEntries.length > 0) {
      setSelectedVideoDurationSecondsByKey((previous) => ({
        ...previous,
        ...Object.fromEntries(newDurationEntries),
      }));
    }
  } catch (error) {
    console.error(
      "VIDEO FILE VALIDATION ERROR:",
      error
    );

    setVideoError(
      error instanceof Error
        ? `Could not read the selected video. ${error.message}. Please try selecting the file again or use a different video file.`
        : "Could not read the selected video. Please try selecting the file again or use a different video file."
    );

    return false;
  }

  setVideoFiles((previousFiles) => [
    ...previousFiles,
    ...newUniqueFiles,
  ]);

  setVideoNotes((previousNotes) => [
    ...previousNotes,
    ...newUniqueFiles.map(() => ""),
  ]);

  setVideoError("");
  return true;
}

async function handleVideoChange(
  e: ChangeEvent<HTMLInputElement>
) {
  const files = Array.from(
    e.target.files || []
  );

  try {
    await addVideoFiles(files);
  } catch (error) {
    /*
     * Final UI safety net. addVideoFiles handles expected validation
     * failures itself, but no unexpected browser/file error should ever
     * leave the user with a silent first-attempt failure.
     */
    console.error(
      "VIDEO FILE SELECTION ERROR:",
      error
    );

    setVideoError(
      error instanceof Error
        ? `Could not add the selected video. ${error.message}`
        : "Could not add the selected video. Please try again."
    );
  } finally {
    e.target.value = "";
  }
}


  async function postMemorialUpdate(
    body: Record<string, unknown>
  ) {
    const sendRequest = (
      accessToken?: string
    ) => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      if (accessToken) {
        headers.Authorization =
          `Bearer ${accessToken}`;
      }

      return fetch(
        "/api/memorials/update",
        {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify(body),
        }
      );
    };

    /*
     * Backup Person authority is verified exclusively by the
     * protected Backup Person cookie.
     */
    if (isBackupAccess) {
      return sendRequest();
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error(
        "Please sign in again before saving this memorial."
      );
    }

    let response =
      await sendRequest(
        session.access_token
      );

    /*
     * If the server says the owner token has just expired,
     * refresh the Supabase session once and retry the same save.
     */
    if (response.status === 401) {
      const {
        data: refreshedData,
        error: refreshError,
      } = await supabase.auth.refreshSession();

      const refreshedToken =
        refreshedData.session?.access_token;

      if (
        !refreshError &&
        refreshedToken
      ) {
        response =
          await sendRequest(
            refreshedToken
          );
      }
    }

    return response;
  }

  // Analytics must never interrupt saving or send private memorial content.
  function trackBuilderOutcome(
    event: string,
    chapterId: string,
    outcome: string
  ) {
    try {
      trackFunnel(event, {
        chapter_id: chapterId,
        outcome,
        plan: ["free", "basic", "plus", "premium"].includes(form.plan || "")
          ? form.plan! : "unspecified",
        memorial_type: form.isLivingPreplan ? "living" : "departed",
        access_role: isBackupAccess ? "designated_person" : "member",
      });
    } catch {
      // A tracking failure must not affect the member's work.
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    trackBuilderOutcome("builder_review_submitted", "review", "attempted");

    setIsSubmitting(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      await requireMemberForSave();
      // Existing published memorials remain published. Drafts can be saved,
      // but an owner must save their name before publishing a departed memorial.
      if (!isBackupAccess && !form.isLivingPreplan && !existingMemorialIsPublished) {
        const { data: ownerData, error: ownerError } = await supabase.auth.getUser();
        const first = ownerData.user?.user_metadata?.first_name;
        const last = ownerData.user?.user_metadata?.last_name;
        if (ownerError || typeof first !== "string" || !first.trim() || typeof last !== "string" || !last.trim()) {
          throw new Error("Please return to Basic Information, enter your first and last name under ‘Who is creating this memorial?’, and select Save My Name before publishing.");
        }
      }
      const galleryPhotosForSave = galleryPhotosRef.current;
      const savedGalleryPhotoCaptionsForSave =
        savedGalleryPhotoCaptionsRef.current;
      const videoNotesForSave = videoNotesRef.current;
      const savedVideoNotesForSave =
        savedVideoNotesRef.current;

      const baseSlug = SlugEngine.createBaseSlug({
  firstName: form.firstName,
  middleName: form.middleName,
  lastName: form.lastName,
});

      let selectedPlan = form.plan as PlanKey;
const limits = PLAN_LIMITS[selectedPlan];

ValidationEngine.validateBasicMemorial({
  firstName: form.firstName,
  lastName: form.lastName,
  selectedPlan: form.plan,
  planLimits: limits,
  isPaid: isPaid || selectedPlan === "free",
  galleryPhotos: galleryPhotosForSave,
});

      const allowedVideoMinutes =
  limits.videoMinutes + paidExtraVideos * 10;

await ValidationEngine.validateVideos({
  videoFiles,
  getVideoDuration: MediaEngine.getVideoDuration,
  maximumVideoMinutes: Math.max(
    allowedVideoMinutes - savedVideoSecondsUsed / 60,
    0
  ),
  planLabel: limits.label,
});



    const slug =
  draftMemorialId && draftMemorialSlug
    ? draftMemorialSlug
    : await SlugEngine.createUniqueSlug(baseSlug);

const folder = slug;

/*
 * Start with anything that was already saved in the Guided draft.
 * If this is a brand-new memorial, these values will simply be empty.
 */
let featuredPhotoUrl = form.featuredPhotoUrl || "";
let bannerPhotoUrl = form.bannerPhotoUrl || "";
let bannerSourcePhotoUrl = form.bannerSourcePhotoUrl || bannerPhotoUrl;
let headstonePhoto1Url = savedHeadstonePhoto1Url;
let headstonePhoto2Url = savedHeadstonePhoto2Url;
let obituaryImageUrl =
  form.obituaryImageUrl || savedObituaryImageUrl;

let galleryPhotoUrls = [...savedGalleryPhotoUrls];

let newspaperArticleUrls =
  savedNewspaperArticleUrls.length > 0
    ? [...savedNewspaperArticleUrls]
    : splitGalleryPhotos(form.newspaperArticles);

let videoLinkThumbnailUrls = [
  ...(form.videoLinkThumbnailUrls ?? []),
];

let combinedUploadedVideos = savedVideoUrls.map(
  (playbackId, index) => ({
    playbackId,
    durationSeconds: 0,
    note: savedVideoNotesForSave[index] || "",
    originalFilename: "",
    fileSize: 0,
  })
);

/*
 * Upload any new media selected since the last draft save.
 */

if (featuredPhoto) {
  const uploadedFeaturedPhotoUrl =
    await MediaEngine.uploadOptionalFile(
      featuredPhoto,
      folder,
      "memorial-photos"
    );

  if (uploadedFeaturedPhotoUrl) {
    featuredPhotoUrl = uploadedFeaturedPhotoUrl;
  }
}

if (bannerPhoto) {
  /*
   * Preserve the owner's original narrow source separately when
   * an AI-extended banner was created from it.
   */
  if (
    bannerSourcePhotoFile &&
    bannerSourcePhotoFile !== bannerPhoto
  ) {
    const uploadedSourcePhotoUrl =
      await MediaEngine.uploadOptionalFile(
        bannerSourcePhotoFile,
        folder,
        "memorial-photos"
      );

    if (uploadedSourcePhotoUrl) {
      bannerSourcePhotoUrl =
        uploadedSourcePhotoUrl;
    }
  }

  const uploadedBannerPhotoUrl =
    await MediaEngine.uploadOptionalFile(
      bannerPhoto,
      folder,
      "memorial-photos"
    );

  if (uploadedBannerPhotoUrl) {
    bannerPhotoUrl = uploadedBannerPhotoUrl;

    if (
      !bannerSourcePhotoFile ||
      bannerSourcePhotoFile === bannerPhoto
    ) {
      bannerSourcePhotoUrl =
        uploadedBannerPhotoUrl;
    }
  }
}

if (headstonePhoto1) {
  const uploadedHeadstonePhoto1Url =
    await MediaEngine.uploadOptionalFile(
      headstonePhoto1,
      folder,
      "memorial-photos"
    );

  if (uploadedHeadstonePhoto1Url) {
    headstonePhoto1Url = uploadedHeadstonePhoto1Url;
  }
}

if (headstonePhoto2) {
  const uploadedHeadstonePhoto2Url =
    await MediaEngine.uploadOptionalFile(
      headstonePhoto2,
      folder,
      "memorial-photos"
    );

  if (uploadedHeadstonePhoto2Url) {
    headstonePhoto2Url = uploadedHeadstonePhoto2Url;
  }
}

if (obituaryImageFile) {
  const uploadedObituaryImageUrl =
    await MediaEngine.uploadOptionalFile(
      obituaryImageFile,
      folder,
      "memorial-photos"
    );

  if (uploadedObituaryImageUrl) {
    obituaryImageUrl = uploadedObituaryImageUrl;
  }
}

if (videoLinkThumbnailFiles.length > 0) {
  for (
    let index = 0;
    index < videoLinkThumbnailFiles.length;
    index++
  ) {
    const file = videoLinkThumbnailFiles[index];

    if (!file) {
      continue;
    }

    const uploadedThumbnailUrl =
      await MediaEngine.uploadOptionalFile(
        file,
        folder,
        "memorial-photos"
      );

    if (uploadedThumbnailUrl) {
      videoLinkThumbnailUrls[index] =
        uploadedThumbnailUrl;
    }
  }

  setForm((previousForm) => ({
    ...previousForm,
    videoLinkThumbnailUrls,
  }));
}
if (galleryPhotosForSave.length > 0) {
  const newlyUploadedGalleryPhotoUrls =
    await MediaEngine.uploadSelectedGalleryPhotos({
      photos: galleryPhotosForSave,
      slug,
      setGalleryPhotos,
      setGalleryUploadProgress,
      setIsGalleryUploading,
    });

  galleryPhotoUrls = [
    ...galleryPhotoUrls,
    ...newlyUploadedGalleryPhotoUrls,
  ];
}
const galleryPhotoCaptions = [
  ...savedGalleryPhotoCaptionsForSave,
  ...galleryPhotosForSave.map((photo) => photo.caption || ""),
].slice(0, galleryPhotoUrls.length);

setSavedGalleryPhotoCaptions(galleryPhotoCaptions);

if (newspaperArticleFiles.length > 0) {
  const newlyUploadedNewspaperArticleUrls =
    await Promise.all(
      newspaperArticleFiles.map((file) =>
        MediaEngine.uploadOptionalFile(
          file,
          folder,
          "memorial-articles"
        )
      )
    );

  newspaperArticleUrls = [
    ...newspaperArticleUrls,
    ...newlyUploadedNewspaperArticleUrls.filter(
      (url): url is string => Boolean(url)
    ),
  ];
}

const normalizedExistingFavoriteSongs = normalizeFavoriteSongEntries(
  savedFavoriteSongUrlsRef.current,
  savedFavoriteSongNotesRef.current
);

let favoriteSongUrls = normalizedExistingFavoriteSongs.urls;
let favoriteSongNotes = normalizedExistingFavoriteSongs.notes;

setSavedFavoriteSongUrls(favoriteSongUrls);
setSavedFavoriteSongNotes(favoriteSongNotes);

if (favoriteSongFiles.length > 0) {
  const uploadedFavoriteSongUrls =
    await Promise.all(
      favoriteSongFiles.map((file) =>
        MediaEngine.uploadOptionalFile(
          file,
          slug,
          "memorial-audio"
        )
      )
    );

  const validUploadedFavoriteSongUrls =
    uploadedFavoriteSongUrls.filter(
      (url): url is string => Boolean(url)
    );

  favoriteSongUrls = [
    ...savedFavoriteSongUrlsRef.current,
    ...validUploadedFavoriteSongUrls,
  ].slice(0, 5);

  favoriteSongNotes = [
    ...savedFavoriteSongNotesRef.current,
    ...selectedFavoriteSongNotes,
  ].slice(0, 5);

  setSavedFavoriteSongUrls(favoriteSongUrls);
  setSavedFavoriteSongNotes(favoriteSongNotes);

  setFavoriteSongFiles([]);
  setSelectedFavoriteSongNotes([]);
}

if (videoFiles.length > 0) {
  const newlyUploadedVideos =
    await MediaEngine.uploadVideos({
      videoFiles,
      videoNotes: videoNotesForSave,
      maxVideoDurationSeconds: null,
    });

  combinedUploadedVideos = [
    ...combinedUploadedVideos,
    ...newlyUploadedVideos,
  ];

  setSavedVideoDurationSecondsById((previous) => ({
    ...previous,
    ...Object.fromEntries(
      newlyUploadedVideos.map((video) => [
        video.playbackId,
        Number(video.durationSeconds || 0),
      ])
    ),
  }));
}
const fullName = [
  form.firstName,
  form.middleName,
  form.lastName,
  form.maidenName ? `(${form.maidenName})` : "",
]
  .filter(Boolean)
  .join(" ")
  .replace(/\s+/g, " ")
  .trim();

const normalizedName = `${form.firstName} ${form.lastName}`
  .trim()
  .toLowerCase();

const requiresReview = famousNames.includes(normalizedName);

const {
  data: { user: authUser },
  error: authError,
} = await supabase.auth.getUser();

if (authError) {
  console.error("Auth error:", authError);
}

let usingBetaCode = false;

if (form.betaCode.trim()) {
  const enteredCode = form.betaCode.trim().toUpperCase();

  const res = await fetch("/api/validate-promo-code", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      code: enteredCode,
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      data.error || "Invalid or inactive promo code."
    );
  }

  const promoCode = data.promoCode;

  usingBetaCode = true;

  if (promoCode.allowed_plan) {
    selectedPlan = promoCode.allowed_plan as PlanKey;
  }
}

const memorialData = {
  ...PersistenceEngine.buildMemorialData({
  slug,
  form,
  fullName,
  ownerId:
  existingMemorialOwnerId ??
  authUser?.id ??
  null,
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
favoriteSongUrl: favoriteSongUrls[0] ?? "",
favoriteSongUrls,
favoriteSongNotes,
videoLinkThumbnailUrls,
uploadedVideos: combinedUploadedVideos,
  isDraft: false,
guidedCurrentChapter: null,
existingIsPublished: isExistingMemorialEdit
  ? true
  : null,
  }),
  ...(!isBackupAccess ? { public_creator_credit: showCreatorCredit ? creatorCredit.trim() || null : null } : {}),
  funeral_date: (form.funeralDate ?? "").trim() || null,
  funeral_time: (form.funeralTime ?? "").trim() || null,
  funeral_venue_name: (form.funeralVenueName ?? "").trim() || null,
  funeral_address: (form.funeralAddress ?? "").trim() || null,
};

let completedMemorialId: number;

if (draftMemorialId) {
  const updateResponse =
    await postMemorialUpdate({
      memorialId: draftMemorialId,
      updatePayload: memorialData,
      ...(isBackupAccess
        ? {}
        : {
            giftToken:
              searchParams.get("gift"),
            sessionId:
              searchParams.get("session_id"),
            promoCode:
              form.betaCode.trim() || null,
          }),
    });

  const updateResult =
    await updateResponse.json();

  if (!updateResponse.ok) {
    throw new Error(
      updateResult.error ||
        "The memorial could not be saved."
    );
  }

  const updateWarning =
    getApiWarningMessage(updateResult);

  if (updateWarning) {
    alert(updateWarning);
  }

  completedMemorialId = draftMemorialId;
} else {
  const createResult =
  await PersistenceEngine.createMemorial({
    slug,
    memorialData,
    giftToken:
      searchParams.get("gift"),
    sessionId:
      searchParams.get("session_id"),
    promoCode:
      form.betaCode.trim() || null,
    presentationPublicId:
      searchParams.get("presentation"),
  });

  if (!createResult.success || !createResult.memorialId) {
    throw new Error(
      createResult.error ||
        "The memorial could not be created."
    );
  }

  // Count only confirmed new database records, never subsequent edits.
  // Send enumerated plan/type values only; no memorial IDs or form contents.
  trackFunnel("memorial_first_saved", {
    plan: ["free", "basic", "plus", "premium"].includes(form.plan || "")
      ? form.plan! : "unspecified",
    memorial_type: form.isLivingPreplan ? "living" : "departed",
  });

  completedMemorialId = createResult.memorialId;
}
if (form.isLivingPreplan && !isBackupAccess) {
  await saveBackupSettings(completedMemorialId);
}
if (usingBetaCode && form.betaCode.trim()) {
  await PersistenceEngine.incrementPromoCodeUsage(
    form.betaCode
  );
}
      localStorage.removeItem(builderStorageKey("memorialDraft"));
localStorage.removeItem(builderStorageKey("paidExtraVideos"));
localStorage.removeItem(builderStorageKey("guidedDraftMemorialId"));
localStorage.removeItem(builderStorageKey("guidedDraftMemorialSlug"));
localStorage.removeItem(builderStorageKey("guidedDraftCurrentChapter"));
localStorage.removeItem(
  `memorialUnsavedEdit:${completedMemorialId}`
);
/*
 * Do not reset React form/media state before navigating away. Resetting here
 * briefly repaints Chapter 1 after Finish Review, which makes the completed
 * memorial appear to jump backward before MyEMemorials opens. The browser
 * storage above is already cleared, so navigation can happen immediately.
 */

trackBuilderOutcome(
  "builder_review_completed",
  "review",
  requiresReview ? "pending_moderation" : "saved"
);

if (requiresReview) {
  alert(
    "This memorial requires review before publication."
  );
}

if (isBackupAccess) {
  window.location.assign(
    `/memorial/${slug}/manage`
  );
} else {
  window.location.assign("/my-memorials");
}

return;
    } catch (error) {
      trackBuilderOutcome(
        "builder_review_failed",
        "review",
        error instanceof Error && error.message === "MEMORIAL_SIGN_IN_REQUIRED"
          ? "sign_in_required" : "save_failed"
      );
      console.error("CREATE MEMORIAL ERROR:", error);
      const message =
        error instanceof Error ? error.message : "Unknown error";
      if (message === "MEMORIAL_SIGN_IN_REQUIRED") {
        setIsSubmitting(false);
        return;
      }
      if (!isBackupAccess && /sign(?:ed)? in|sign-in|not authenticated|jwt expired/i.test(message)) {
        requestMemberSignIn();
      } else {
        setErrorMessage(`Problem: ${message}`);
      }
      setIsSubmitting(false);
    }
  }
  async function saveBackupSettings(memorialId: number) {
  /*
   * Legacy Instructions are a paid Living MyEMemorial feature.
   * Normal Free-plan Guided Flow saves must skip this private
   * Backup Person/settings API entirely.
   */
  if (
    !form.isLivingPreplan ||
    isBackupAccess ||
    form.plan === "free" ||
    !isPaid
  ) {
    return null;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error(
      "Please sign in again before saving your Backup Person information."
    );
  }

  const primaryPasswordWasSubmitted =
    Boolean(form.backupPassword.trim());
  const secondaryPasswordWasSubmitted =
    Boolean(form.secondaryBackupPassword.trim());

  /*
   * Capture the saved Secondary identity before writing the new form.
   * A standby Secondary email replacement clears the old password but does
   * not use a revoked marker, so the client must remember that a fresh
   * password is still required before declaring setup complete.
   */
  const beforeAuthorityResponse = await fetch(
    `/api/backup-settings?memorialId=${encodeURIComponent(String(memorialId))}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      cache: "no-store",
    }
  );

  const beforeAuthorityResult = await beforeAuthorityResponse.json();

  if (!beforeAuthorityResponse.ok) {
    throw new Error(
      beforeAuthorityResult.error ||
        "The current Backup Person access state could not be checked."
    );
  }

  const savedSecondaryEmail = String(
    beforeAuthorityResult?.settings?.secondaryBackupEmail || ""
  )
    .trim()
    .toLowerCase();

  const nextSecondaryEmail = String(form.secondaryBackupEmail || "")
    .trim()
    .toLowerCase();

  const secondaryIdentityChanged =
    savedSecondaryEmail !== nextSecondaryEmail;

  const response = await fetch("/api/backup-settings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      memorialId,

      backupPhone: form.backupPhone,

      secondaryBackupName: form.secondaryBackupName,
      secondaryBackupEmail: form.secondaryBackupEmail,
      secondaryBackupPhone: form.secondaryBackupPhone,

      hasWill: form.hasWill,
      willLocation: form.willLocation,
willAttorneyOffice: form.willAttorneyOffice,
hasLifeInsurance: form.hasLifeInsurance,
lifeInsuranceLocation: form.lifeInsuranceLocation,
      hasExecutor: form.hasExecutor,
      primaryBackupIsExecutor: form.primaryBackupIsExecutor,

      hasFuneralDecisionDesignee:
        form.hasFuneralDecisionDesignee,

      primaryBackupIsFuneralDesignee:
        form.primaryBackupIsFuneralDesignee,

      funeralDecisionPersonName:
        form.funeralDecisionPersonName,

      funeralDecisionPersonRelationship:
        form.funeralDecisionPersonRelationship,

      funeralAuthorityDocumentLocation:
        form.funeralAuthorityDocumentLocation,

      primaryFuneralHomeName:
        form.primaryFuneralHomeName,

      primaryFuneralHomeCity:
        form.primaryFuneralHomeCity,

      primaryFuneralHomeState:
        form.primaryFuneralHomeState,

      primaryFuneralHomeWebsite:
  form.primaryFuneralHomeWebsite,

primaryFuneralHomeEmail:
  form.primaryFuneralHomeEmail,



primaryFuneralHomeNotifyAuthorized:
  form.primaryFuneralHomeNotifyAuthorized,

alternateFuneralHomeName:
  form.alternateFuneralHomeName,

alternateFuneralHomeCity:
  form.alternateFuneralHomeCity,

alternateFuneralHomeState:
  form.alternateFuneralHomeState,

alternateFuneralHomeWebsite:
  form.alternateFuneralHomeWebsite,

alternateFuneralHomeEmail:
  form.alternateFuneralHomeEmail,



alternateFuneralHomeNotifyAuthorized:
  form.alternateFuneralHomeNotifyAuthorized,

      legacyInstructions:
  form.legacyInstructions,

privateOwnerMessage:
  form.privateOwnerMessage,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.error ||
        "Backup Person information could not be saved."
    );
  }
 if (form.backupPassword.trim()) {
  const passwordResponse = await fetch(
    "/api/backup-person/set-password",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        memorialId,
        password: form.backupPassword,
        backupRole: "primary",
      }),
    }
  );

  const passwordResult =
    await passwordResponse.json();

  if (!passwordResponse.ok) {
    throw new Error(
      passwordResult.error ||
        "The Backup Person password could not be saved."
    );
  }

  setForm((previousForm) => ({
    ...previousForm,
    primaryBackupRevokedAt: "",
  }));
}

if (form.secondaryBackupPassword.trim()) {
  const secondaryPasswordResponse = await fetch(
    "/api/backup-person/set-password",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        memorialId,
        password: form.secondaryBackupPassword,
        backupRole: "secondary",
      }),
    }
  );

  const secondaryPasswordResult =
    await secondaryPasswordResponse.json();

  if (!secondaryPasswordResponse.ok) {
    throw new Error(
      secondaryPasswordResult.error ||
        "The Secondary Backup Person password could not be saved."
    );
  }
}

/*
 * Re-read the authoritative access state after every owner save.
 * Identity replacement can revoke a role on the server, so the
 * chapter must know that result before deciding whether it may
 * advance to Review.
 */
const authorityResponse = await fetch(
  `/api/backup-settings?memorialId=${encodeURIComponent(String(memorialId))}`,
  {
    method: "GET",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
    cache: "no-store",
  }
);

const authorityResult = await authorityResponse.json();

if (!authorityResponse.ok) {
  throw new Error(
    authorityResult.error ||
      "The Backup Person access state could not be refreshed."
  );
}

const authoritySettings = authorityResult?.settings || {};

const authorityState = {
  secondaryBackupActivatedAt:
    String(authoritySettings.secondaryBackupActivatedAt || ""),
  secondaryBackupActivatedBy:
    String(authoritySettings.secondaryBackupActivatedBy || ""),
  primaryBackupRevokedAt:
    String(authoritySettings.primaryBackupRevokedAt || ""),
  secondaryBackupRevokedAt:
    String(authoritySettings.secondaryBackupRevokedAt || ""),
};

const nextSecondaryFreshPasswordRequired =
  Boolean(nextSecondaryEmail) &&
  (
    (secondaryIdentityChanged && !secondaryPasswordWasSubmitted) ||
    (secondaryFreshPasswordRequired && !secondaryPasswordWasSubmitted)
  );

setSecondaryFreshPasswordRequired(
  nextSecondaryFreshPasswordRequired
);

setForm((previousForm) => ({
  ...previousForm,
  ...authorityState,
  ...(primaryPasswordWasSubmitted
    ? { backupPassword: "" }
    : {}),
  ...(secondaryPasswordWasSubmitted
    ? { secondaryBackupPassword: "" }
    : {}),
}));

return {
  authorityState,
  secondaryFreshPasswordRequired:
    nextSecondaryFreshPasswordRequired,
  accessWorkflowWasSaved:
    backupAccessWorkflowDirty ||
    primaryPasswordWasSubmitted ||
    secondaryPasswordWasSubmitted ||
    secondaryIdentityChanged ||
    secondaryFreshPasswordRequired,
};
}

async function activateSecondaryBackupPerson() {
  if (!draftMemorialId) {
    alert(
      "Please save this Living MyEMemorial before activating the Secondary Backup Person."
    );
    return;
  }

  const confirmed = window.confirm(
    "Activate the Secondary Backup Person now? Only do this if the Primary Backup Person is unable or no longer willing to serve."
  );

  if (!confirmed) {
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (session?.access_token) {
    headers.Authorization =
      `Bearer ${session.access_token}`;
  }

  try {
    const response = await fetch(
      "/api/backup-person/activate-secondary",
      {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          memorialId: draftMemorialId,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "The Secondary Backup Person could not be activated."
      );
    }

    setForm((previousForm) => ({
      ...previousForm,
      secondaryBackupActivatedAt:
        result.activatedAt ||
        previousForm.secondaryBackupActivatedAt ||
        "",
      secondaryBackupActivatedBy:
        result.activatedBy ||
        previousForm.secondaryBackupActivatedBy ||
        "",
      secondaryBackupRevokedAt: "",
    }));

    setBackupAccessWorkflowDirty(false);
    setSecondaryFreshPasswordRequired(false);
    setShowBackupSetupCompleteMessage(true);

    alert(
      result.alreadyActivated
        ? "The Secondary Backup Person is already active."
        : "The Secondary Backup Person has been activated."
    );
  } catch (error) {
    console.error(
      "SECONDARY BACKUP ACTIVATION ERROR:",
      error
    );

    alert(
      error instanceof Error
        ? error.message
        : "The Secondary Backup Person could not be activated."
    );
  }
}

async function revokeBackupPerson(
  backupRole: "primary" | "secondary"
) {
  if (!draftMemorialId) {
    alert(
      "Please save this Living MyEMemorial before changing Backup Person access."
    );
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    alert(
      "Please sign in again before changing Backup Person access."
    );
    return;
  }

  const roleLabel =
    backupRole === "secondary"
      ? "Secondary Backup Person"
      : "Primary Backup Person";

  const warning =
    backupRole === "secondary"
      ? "End Secondary Backup Person access now?\n\nThis immediately revokes their access and removes their stored Backup Person password. If the Secondary is currently active, MyEMemorial will NOT automatically restore the Primary Backup Person."
      : "End Primary Backup Person access now?\n\nThis immediately revokes their access and removes their stored Backup Person password. MyEMemorial will NOT automatically activate the Secondary Backup Person.";

  if (!window.confirm(warning)) {
    return;
  }

  try {
    const response = await fetch(
      "/api/backup-person/revoke",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:
            `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          memorialId: draftMemorialId,
          backupRole,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          `${roleLabel} access could not be ended.`
      );
    }

    setForm((previousForm) => ({
      ...previousForm,
      ...(backupRole === "secondary"
        ? {
            secondaryBackupPassword: "",
            secondaryBackupRevokedAt:
              result.revokedAt ||
              previousForm.secondaryBackupRevokedAt ||
              new Date().toISOString(),
          }
        : {
            backupPassword: "",
            primaryBackupRevokedAt:
              result.revokedAt ||
              previousForm.primaryBackupRevokedAt ||
              new Date().toISOString(),
          }),
    }));

    setBackupAccessWorkflowDirty(false);
    setShowBackupSetupCompleteMessage(false);

    if (backupRole === "secondary") {
      setSecondaryFreshPasswordRequired(false);
    }

    alert(
      `${roleLabel} access has been ended immediately.`
    );
  } catch (error) {
    console.error(
      "BACKUP PERSON OWNER REVOCATION ERROR:",
      error
    );

    alert(
      error instanceof Error
        ? error.message
        : `${roleLabel} access could not be ended.`
    );
  }
}

async function restorePrimaryBackupPerson() {
  if (!draftMemorialId) {
    alert(
      "Please save this Living MyEMemorial before restoring the Primary Backup Person."
    );
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    alert(
      "Please sign in again before restoring the Primary Backup Person."
    );
    return;
  }

  const confirmed = window.confirm(
    "Restore the Primary Backup Person as the active Backup Person?\n\nThis is an explicit role switch. The Secondary Backup Person will no longer be the active Backup Person, and existing Backup Person sessions will be invalidated."
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch(
      "/api/backup-person/activate-primary",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:
            `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          memorialId: draftMemorialId,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "Primary Backup Person authority could not be restored."
      );
    }

    setForm((previousForm) => ({
      ...previousForm,
      secondaryBackupActivatedAt: "",
      secondaryBackupActivatedBy: "",
    }));

    setBackupAccessWorkflowDirty(false);
    setShowBackupSetupCompleteMessage(
      !secondaryFreshPasswordRequired
    );

    alert(
      result.alreadyActive
        ? "The Primary Backup Person is already active."
        : "The Primary Backup Person has been restored as the active Backup Person."
    );
  } catch (error) {
    console.error(
      "PRIMARY BACKUP RESTORE ERROR:",
      error
    );

    alert(
      error instanceof Error
        ? error.message
        : "Primary Backup Person authority could not be restored."
    );
  }
}

async function notifyPrimaryFuneralHome() {
  if (!draftMemorialId) {
    alert(
      "Please save this Living MyEMemorial before notifying the funeral home."
    );
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    alert(
      "Please sign in again before notifying the funeral home."
    );
    return;
  }

  try {
    /*
 * Save the ENTIRE current Living MyEMemorial before notifying
 * the funeral home. This preserves unsaved memorial information
 * such as the owner's name as well as Backup Person, legal,
 * and funeral-home information.
 */
const backupPersonChapter = getGuidedChapters("personal").find(
  (chapter) => chapter.id === "backup-person"
);

if (!backupPersonChapter) {
  throw new Error(
    "The Backup Person chapter could not be found."
  );
}

await saveGuidedDraft(
  backupPersonChapter,
  false,
  true
);

const response = await fetch(
      "/api/funeral-home/notify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          memorialId: draftMemorialId,
          funeralHomeType: "primary",
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "The funeral home could not be notified."
      );
    }

    setForm((previousForm) => ({
      ...previousForm,
      primaryFuneralHomeNotifiedAt:
        new Date().toISOString(),
    }));

    const notificationWarning =
      getApiWarningMessage(result);

    alert(
      notificationWarning
        ? `The funeral home preference notification was sent.\n\nImportant:\n${notificationWarning}`
        : "The funeral home preference notification was sent."
    );
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "The funeral home could not be notified."
    );
  }
}
async function notifyAlternateFuneralHome() {
  if (!draftMemorialId) {
    alert(
      "Please save this Living MyEMemorial before notifying the alternate funeral home."
    );
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  /*
   * Owners authenticate with their Supabase session.
   * Backup Persons authenticate with the protected
   * Backup Person cookie instead.
   */
  if (
    !isBackupAccess &&
    !session?.access_token
  ) {
    alert(
      "Please sign in again before notifying the alternate funeral home."
    );
    return;
  }

  try {
    const requestHeaders:
      Record<string, string> = {
        "Content-Type": "application/json",
      };

    /*
     * Only owners send the Supabase bearer token.
     * Backup Person access is verified server-side
     * using the HTTP-only Backup Person cookie.
     */
    if (
      !isBackupAccess &&
      session?.access_token
    ) {
      requestHeaders.Authorization =
        `Bearer ${session.access_token}`;
    }

    const response = await fetch(
      "/api/funeral-home/notify",
      {
        method: "POST",
        headers: requestHeaders,
        credentials: "include",
        body: JSON.stringify({
          memorialId: draftMemorialId,
          funeralHomeType: "alternate",
        }),
      }
    );

    const result =
      await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "The alternate funeral home could not be notified."
      );
    }

    setForm((previousForm) => ({
      ...previousForm,
      alternateFuneralHomeNotifiedAt:
        new Date().toISOString(),
    }));

    const notificationWarning =
      getApiWarningMessage(result);

    alert(
      notificationWarning
        ? `The alternate funeral home preference notification was sent.\n\nImportant:\n${notificationWarning}`
        : "The alternate funeral home preference notification was sent."
    );
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "The alternate funeral home could not be notified."
    );
  }
}
async function activateAlternateFuneralHome() {
  if (!draftMemorialId) {
    alert(
      "Please save this Living MyEMemorial before activating the alternate funeral home."
    );
    return;
  }

  const reason = window.prompt(
    "Why is the Primary Funeral Home unavailable?"
  );

  if (!reason?.trim()) {
    return;
  }

  const {
  data: { session },
} = await supabase.auth.getSession();

if (!isBackupAccess && !session?.access_token) {
  alert(
    "Please sign in again before activating the alternate funeral home."
  );
  return;
}

try {
  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (!isBackupAccess && session?.access_token) {
    requestHeaders.Authorization =
      `Bearer ${session.access_token}`;
  }

  const response = await fetch(
    "/api/funeral-home/activate-alternate",
    {
      method: "POST",
      headers: requestHeaders,
      credentials: "include",
      body: JSON.stringify({
        memorialId: draftMemorialId,
        reason: reason.trim(),
      }),
    }
  );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "The alternate funeral home could not be activated."
      );
    }

    setForm((previousForm) => ({
      ...previousForm,
      primaryFuneralHomeUnavailableAt:
        result.primaryFuneralHomeUnavailableAt || "",
      primaryFuneralHomeUnavailableReason:
        result.primaryFuneralHomeUnavailableReason || "",
      alternateFuneralHomeActivatedAt:
        result.alternateFuneralHomeActivatedAt || "",
    }));

    alert(
      "The Primary Funeral Home has been marked unavailable and the Alternate Funeral Home is now active."
    );
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "The alternate funeral home could not be activated."
    );
  }
}
async function reportDeath() {
  if (!draftMemorialId) {
    alert(
      "This Living MyEMemorial must be saved before a death can be reported."
    );
    return;
  }

  const note = window.prompt(
    "Optional: Add any information that may help MyEMemorial verify the death."
  );

  if (note === null) {
    return;
  }

  const confirmed = window.confirm(
    "Are you sure you want to report that this person has died?\n\nSubmitting this report will begin the verification process. It will NOT immediately unlock post-death access."
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch(
      "/api/backup-person/report-death",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          memorialId: draftMemorialId,
          deathReportNote: note.trim(),
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "The death report could not be submitted."
      );
    }

    if (result.alreadyReported) {
      alert(
        "A death report has already been submitted for this Living MyEMemorial and is awaiting verification."
      );
      return;
    }

    const reportWarning =
      getApiWarningMessage(result);

    alert(
      reportWarning
        ? `The death report has been submitted. Post-death access remains locked until the death is independently verified.\n\nImportant:\n${reportWarning}`
        : "The death report has been submitted. Post-death access remains locked until the death is independently verified."
    );
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "The death report could not be submitted."
    );
  }
}
async function unlockPostDeathAccess() {
  if (!draftMemorialId) {
    alert(
      "This Living MyEMemorial must be saved before post-death access can be activated."
    );
    return;
  }

  const confirmed = window.confirm(
    "The death must already have been independently verified.\n\nActivate post-death access for this Living MyEMemorial?"
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch(
      "/api/backup-person/unlock-post-death",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          memorialId: draftMemorialId,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error ||
          "Post-death access could not be activated."
      );
    }

    if (result.alreadyUnlocked) {
      alert(
        "Post-death access has already been activated for this Living MyEMemorial."
      );
    } else {
      alert(
        "Post-death access has been activated. The memorial will now reload in after-death mode."
      );
    }

    window.location.reload();
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Post-death access could not be activated."
    );
  }
}
// Upgrade from a Free builder chapter without sending the owner to Manage.
// Save the chapter in place first so uploaded files and the return chapter survive Stripe.
async function handleFreeBuilderUpgrade(
  toPlan: "basic" | "plus" | "premium",
  chapterId: "photo-gallery" | "obituary"
) {
  if (isStartingPlanCheckout || isBackupAccess) return;
  if (form.plan !== "free" || isPaid || form.isLivingPreplan) return;

  const chapter = getGuidedChapters("memorial").find(
    (item) => item.id === chapterId
  );
  if (!chapter) {
    setErrorMessage("This builder chapter could not be found.");
    return;
  }

  setIsStartingPlanCheckout(true);
  try {
    // This also creates a memorial record if this is the owner's first save.
    // The third argument preserves the current chapter instead of advancing.
    await saveGuidedDraft(chapter, false, true);

    const savedId = Number(
      window.localStorage.getItem(builderStorageKey("guidedDraftMemorialId")) || 0
    );
    const memorialId = draftMemorialId || savedId;
    if (!memorialId) {
      throw new Error("Your memorial could not be saved for the upgrade. Please try again.");
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error("Please sign in again before upgrading your memorial.");
    }

    const planPrices = { basic: 4995, plus: 6995, premium: 8995 } as const;
    const returnUrl = new URL("/create", window.location.origin);
    returnUrl.searchParams.set("mode", "memorial");
    returnUrl.searchParams.set("edit", String(memorialId));
    returnUrl.searchParams.set("upgrade_success", "true");

    const response = await purchaseCheckout("/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        plan: toPlan,
        amount: planPrices[toPlan],
        memorialId,
        checkoutType: "upgrade",
        fromPlan: "free",
        toPlan,
        returnUrl: returnUrl.toString(),
      }),
    });
    if (!response) { setIsStartingPlanCheckout(false); return; }
    const result = await response.json();
    if (!response.ok || !result?.url) {
      throw new Error(result?.error || "Upgrade checkout could not be started.");
    }

    window.location.assign(result.url);
  } catch (error) {
    if (error instanceof Error && error.message === "MEMORIAL_SIGN_IN_REQUIRED") return;
    setErrorMessage(
      error instanceof Error ? error.message : "Upgrade checkout could not be started."
    );
    setIsStartingPlanCheckout(false);
  }
}

async function handleCompletePlanPayment() {
  const selectedPlan = form.plan;

  if (
    selectedPlan !== "basic" &&
    selectedPlan !== "plus" &&
    selectedPlan !== "premium"
  ) {
    return;
  }

  const planPrices = {
    basic: 4995,
    plus: 6995,
    premium: 8995,
  } as const;

  localStorage.setItem(
    builderStorageKey("memorialDraft"),
    JSON.stringify({
      ...form,
      plan: selectedPlan,
    })
  );

  /*
   * The gallery is intentionally kept outside `form`. Preserve its current
   * server-backed URLs/captions before leaving for Stripe so the same draft
   * can be reconstructed even if the return-page database read is delayed.
   */
  localStorage.setItem(
    builderStorageKey("guidedDraftGalleryPhotoUrls"),
    JSON.stringify(savedGalleryPhotoUrlsRef.current)
  );
  localStorage.setItem(
    builderStorageKey("guidedDraftGalleryPhotoCaptions"),
    JSON.stringify(savedGalleryPhotoCaptionsRef.current)
  );

  if (draftMemorialId) {
    localStorage.setItem(
      builderStorageKey("guidedDraftMemorialId"),
      String(draftMemorialId)
    );

    if (draftMemorialSlug) {
      localStorage.setItem(
        builderStorageKey("guidedDraftMemorialSlug"),
        draftMemorialSlug
      );
    }
  }

  const resumeMemorialQuery = draftMemorialId
    ? `&resume=${encodeURIComponent(String(draftMemorialId))}`
    : "";

  setIsStartingPlanCheckout(true);

  try {
    const res = await purchaseCheckout("/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        plan: selectedPlan,
        amount: planPrices[selectedPlan],
        memorialId: draftMemorialId,
        returnUrl:
          `${window.location.origin}/create?` +
          `${form.isLivingPreplan ? "mode=personal&" : "mode=memorial&"}` +
          `plan=${encodeURIComponent(selectedPlan)}` +
          resumeMemorialQuery,
      }),
    });
    if (!res) { setIsStartingPlanCheckout(false); return; }

    const data = await res.json();

    if (!res.ok || !data.url) {
      throw new Error(
        data?.error ||
          "Checkout could not be started. Please try again."
      );
    }

    if (
      typeof window !== "undefined" &&
      typeof (window as any).fbq === "function"
    ) {
      (window as any).fbq("track", "InitiateCheckout", {
        value: planPrices[selectedPlan] / 100,
        currency: "USD",
        content_name: selectedPlan,
      });
    }

    window.location.href = data.url;
  } catch (error) {
    setIsStartingPlanCheckout(false);
    alert(
      error instanceof Error
        ? error.message
        : "Checkout could not be started. Please try again."
    );
  }
}

async function handleBuyExtraVideos(extraCount: number) {
  const selectedPlan = form.plan || "basic";

  localStorage.setItem(
    builderStorageKey("memorialDraft"),
    JSON.stringify({
      ...form,
      plan: selectedPlan,
    })
  );

  const amount = extraCount * 995;

  const res = await purchaseCheckout("/api/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      plan: "extra_videos",
      amount,
      quantity: extraCount,
      returnUrl: `${window.location.origin}/create?extra_videos_paid=${extraCount}`,
    }),
  });
  if (!res) return;

  const data = await res.json();

  if (data.url) {
    window.location.href = data.url;
  } else {
    alert("Error starting extra video checkout");
  }
}
  function clearForm() {
    localStorage.removeItem(builderStorageKey("memorialDraft"));
    localStorage.removeItem(builderStorageKey("memorialPaid"));
    localStorage.removeItem(builderStorageKey("paidExtraVideos"));
    localStorage.removeItem(builderStorageKey("agreedToTerms"));

    setForm(initialForm);
    setFeaturedPhoto(null);
    setBannerPhoto(null);
    setBannerSourcePhotoFile(null);
    setBannerPhotoFitStatus(null);
    setBannerPhotoPreviewUrl((previousPreviewUrl) => {
      if (previousPreviewUrl) {
        URL.revokeObjectURL(previousPreviewUrl);
      }
      return null;
    });
    setHeadstonePhoto1(null);
    setHeadstonePhoto2(null);
    setGalleryPhotos([]);
    setFavoriteSongFiles([]);
setSelectedFavoriteSongNotes([]);
setSavedFavoriteSongUrls([]);
setSavedFavoriteSongNotes([]);
    setVideoFiles([]);
    setVideoError("");
    setErrorMessage("");
    setSuccessMessage("");
  }
async function saveGuidedDraft(
  chapter: GuidedChapter,
  exitAfterSave: boolean,
  stayOnCurrentChapter = false
) {
  setErrorMessage("");
  try {
    /*
     * A Backup Person may view a Living MyEMemorial, but must not
     * save or upload changes until independent post-death access has been
     * activated. Guided Memory Builder navigation still calls this function,
     * so treat those calls as navigation-only while access is view-only.
     */
    const isLivingBackupReadOnly =
      form.isLivingPreplan &&
      isBackupAccess &&
      !isPostDeathUnlocked;

    if (isLivingBackupReadOnly) {
      if (exitAfterSave && draftMemorialSlug) {
        window.location.assign(
          `/memorial/${draftMemorialSlug}/manage`
        );
      }

      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const user = session?.user ?? null;

    if (!user && !isBackupAccess) {
      requestMemberSignIn();
      throw new Error("MEMORIAL_SIGN_IN_REQUIRED");
    }
    await requireMemberForSave();

    const galleryPhotosForSave = galleryPhotosRef.current;
    const savedGalleryPhotoCaptionsForSave =
      savedGalleryPhotoCaptionsRef.current;
    const videoNotesForSave = videoNotesRef.current;
    const savedVideoNotesForSave =
      savedVideoNotesRef.current;

    localStorage.setItem(
      builderStorageKey("memorialDraft"),
      JSON.stringify({
        ...form,
        plan: form.plan || "basic",
      })
    );

    let slug = draftMemorialSlug;

    if (!slug) {
      const baseSlug =
        SlugEngine.createBaseSlug({
          firstName: form.firstName,
          middleName: form.middleName,
          lastName: form.lastName,
        }) || `draft-${Date.now()}`;

      slug = await SlugEngine.createUniqueSlug(baseSlug);
    }

    let featuredPhotoUrl = form.featuredPhotoUrl || "";
let bannerPhotoUrl = form.bannerPhotoUrl || "";
let bannerSourcePhotoUrl = form.bannerSourcePhotoUrl || bannerPhotoUrl;
let headstonePhoto1Url = savedHeadstonePhoto1Url;
let headstonePhoto2Url = savedHeadstonePhoto2Url;
let obituaryImageUrl = savedObituaryImageUrl;

let galleryPhotoUrls = savedGalleryPhotoUrlsRef.current;
let newspaperArticleUrls =
  splitGalleryPhotos(form.newspaperArticles);

let videoLinkThumbnailUrls = [
  ...(form.videoLinkThumbnailUrls ?? []),
];

const normalizedExistingFavoriteSongs = normalizeFavoriteSongEntries(
  savedFavoriteSongUrlsRef.current,
  savedFavoriteSongNotesRef.current
);

let favoriteSongUrls = normalizedExistingFavoriteSongs.urls;
let favoriteSongNotes = normalizedExistingFavoriteSongs.notes;

setSavedFavoriteSongUrls(favoriteSongUrls);
setSavedFavoriteSongNotes(favoriteSongNotes);

let combinedUploadedVideos = savedVideoUrls.map(
  (playbackId, index) => ({
    playbackId,
    durationSeconds: 0,
    note: savedVideoNotesForSave[index] || "",
    originalFilename: "",
    fileSize: 0,
  })
);

if (featuredPhoto) {
  const uploadedFeaturedPhotoUrl =
    await MediaEngine.uploadOptionalFile(
      featuredPhoto,
      slug,
      "memorial-photos"
    );

  if (uploadedFeaturedPhotoUrl) {
  featuredPhotoUrl = uploadedFeaturedPhotoUrl;

  setForm((previousForm) => ({
    ...previousForm,
    featuredPhotoUrl: uploadedFeaturedPhotoUrl,
  }));

  setFeaturedPhoto(null);
}
}

if (bannerPhoto) {
  if (
    bannerSourcePhotoFile &&
    bannerSourcePhotoFile !== bannerPhoto
  ) {
    const uploadedSourcePhotoUrl =
      await MediaEngine.uploadOptionalFile(
        bannerSourcePhotoFile,
        slug,
        "memorial-photos"
      );

    if (uploadedSourcePhotoUrl) {
      bannerSourcePhotoUrl =
        uploadedSourcePhotoUrl;
    }
  }

  const uploadedBannerPhotoUrl =
    await MediaEngine.uploadOptionalFile(
      bannerPhoto,
      slug,
      "memorial-photos"
    );

  if (uploadedBannerPhotoUrl) {
    bannerPhotoUrl = uploadedBannerPhotoUrl;

    if (
      !bannerSourcePhotoFile ||
      bannerSourcePhotoFile === bannerPhoto
    ) {
      bannerSourcePhotoUrl =
        uploadedBannerPhotoUrl;
    }

    setForm((previousForm) => ({
      ...previousForm,
      bannerPhotoUrl: uploadedBannerPhotoUrl,
      bannerSourcePhotoUrl,
      bannerNeedsExtension: false,
    }));

    setBannerPhoto(null);
    setBannerSourcePhotoFile(null);

    setBannerPhotoPreviewUrl((previousPreviewUrl) => {
      if (previousPreviewUrl) {
        URL.revokeObjectURL(previousPreviewUrl);
      }
      return null;
    });
  }
}

if (headstonePhoto1) {
  const uploadedHeadstonePhoto1Url =
    await MediaEngine.uploadOptionalFile(
      headstonePhoto1,
      slug,
      "memorial-photos"
    );

  if (uploadedHeadstonePhoto1Url) {
  headstonePhoto1Url = uploadedHeadstonePhoto1Url;
  setSavedHeadstonePhoto1Url(uploadedHeadstonePhoto1Url);

  setHeadstonePhoto1(null);
}
}

if (headstonePhoto2) {
  const uploadedHeadstonePhoto2Url =
    await MediaEngine.uploadOptionalFile(
      headstonePhoto2,
      slug,
      "memorial-photos"
    );

  if (uploadedHeadstonePhoto2Url) {
  headstonePhoto2Url = uploadedHeadstonePhoto2Url;
  setSavedHeadstonePhoto2Url(uploadedHeadstonePhoto2Url);

  setHeadstonePhoto2(null);
}
}

if (obituaryImageFile) {
  const uploadedObituaryImageUrl =
    await MediaEngine.uploadOptionalFile(
      obituaryImageFile,
      slug,
      "memorial-photos"
    );

 if (uploadedObituaryImageUrl) {
  obituaryImageUrl = uploadedObituaryImageUrl;
  setSavedObituaryImageUrl(uploadedObituaryImageUrl);

  setForm((previousForm) => ({
    ...previousForm,
    obituaryImageUrl: uploadedObituaryImageUrl,
  }));

  setObituaryImageFile(null);
}
}

if (videoLinkThumbnailFiles.length > 0) {
  for (
    let index = 0;
    index < videoLinkThumbnailFiles.length;
    index++
  ) {
    const file = videoLinkThumbnailFiles[index];

    if (!file) {
      continue;
    }

    const uploadedThumbnailUrl =
      await MediaEngine.uploadOptionalFile(
        file,
        slug,
        "memorial-photos"
      );

    if (uploadedThumbnailUrl) {
      videoLinkThumbnailUrls[index] =
        uploadedThumbnailUrl;
    }
  }

  setForm((previousForm) => ({
    ...previousForm,
    videoLinkThumbnailUrls,
  }));

  setVideoLinkThumbnailFiles([]);
}

if (galleryPhotosForSave.length > 0) {
  const uploadedGalleryPhotoUrls =
    await MediaEngine.uploadSelectedGalleryPhotos({
      photos: galleryPhotosForSave,
      slug,
      setGalleryPhotos,
      setGalleryUploadProgress,
      setIsGalleryUploading,
    });

  galleryPhotoUrls = [
    ...savedGalleryPhotoUrlsRef.current,
    ...uploadedGalleryPhotoUrls,
  ];
}


const galleryPhotoCaptions = [
  ...savedGalleryPhotoCaptionsForSave,
  ...galleryPhotosForSave.map((photo) => photo.caption || ""),
].slice(0, galleryPhotoUrls.length);

if (newspaperArticleFiles.length > 0) {
  const uploadedNewspaperArticleUrls =
    await Promise.all(
      newspaperArticleFiles.map((file) =>
        MediaEngine.uploadOptionalFile(
          file,
          slug,
          "memorial-articles"
        )
      )
    );

  newspaperArticleUrls = [
  ...newspaperArticleUrls,
  ...uploadedNewspaperArticleUrls.filter(
    (url): url is string => Boolean(url)
  ),
];

  setSavedNewspaperArticleUrls(newspaperArticleUrls);

setNewspaperArticleFiles([]);

setForm((previousForm) => ({
  ...previousForm,
  newspaperArticles: newspaperArticleUrls.join(","),
}));
}

if (favoriteSongFiles.length > 0) {
  const uploadedFavoriteSongUrls =
    await Promise.all(
      favoriteSongFiles.map((file) =>
        MediaEngine.uploadOptionalFile(
          file,
          slug,
          "memorial-audio"
        )
      )
    );

  const validUploadedFavoriteSongUrls =
    uploadedFavoriteSongUrls.filter(
      (url): url is string => Boolean(url)
    );

  favoriteSongUrls = [
    ...savedFavoriteSongUrlsRef.current,
    ...validUploadedFavoriteSongUrls,
  ].slice(0, 5);

  favoriteSongNotes = [
    ...savedFavoriteSongNotesRef.current,
    ...selectedFavoriteSongNotes,
  ].slice(0, 5);

  setSavedFavoriteSongUrls(favoriteSongUrls);
  setSavedFavoriteSongNotes(favoriteSongNotes);

  setFavoriteSongFiles([]);
  setSelectedFavoriteSongNotes([]);
}

if (videoFiles.length > 0) {
  const newlyUploadedVideos =
    await MediaEngine.uploadVideos({
      videoFiles,
      videoNotes: videoNotesForSave,
      maxVideoDurationSeconds: null,
    });

  combinedUploadedVideos = [
    ...combinedUploadedVideos,
    ...newlyUploadedVideos,
  ];

  setSavedVideoUrls(
    combinedUploadedVideos.map(
      (video) => video.playbackId
    )
  );

  setSavedVideoNotes(
    combinedUploadedVideos.map(
      (video) => video.note
    )
  );

  setSavedVideoDurationSecondsById((previous) => ({
    ...previous,
    ...Object.fromEntries(
      newlyUploadedVideos.map((video) => [
        video.playbackId,
        Number(video.durationSeconds || 0),
      ])
    ),
  }));

  setForm((previousForm) => ({
    ...previousForm,
    videoUrls: combinedUploadedVideos.map(
      (video) => video.playbackId
    ),
  }));

  setVideoFiles([]);
  setVideoNotes([]);
}

const fullName = [
  form.firstName,
  form.middleName,
  form.lastName,
  form.maidenName ? `(${form.maidenName})` : "",
]
  .filter(Boolean)
  .join(" ")
  .replace(/\s+/g, " ")
  .trim();

const normalizedName = `${form.firstName} ${form.lastName}`
  .trim()
  .toLowerCase();
const guidedExperienceType =
  form.isLivingPreplan &&
  isBackupAccess &&
  isPostDeathUnlocked
    ? "after-death"
    : form.isLivingPreplan
      ? "personal"
      : "memorial";

const guidedChapters = getGuidedChapters(
  guidedExperienceType,
  form.plan === "free" || !isPaid
    ? form.isLivingPreplan
      ? FREE_LIVING_GUIDED_CHAPTER_IDS
      : FREE_DEPARTED_GUIDED_CHAPTER_IDS
    : undefined
);

const currentGuidedChapterIndex = guidedChapters.findIndex(
  (guidedChapter) => guidedChapter.id === chapter.id
);

const nextGuidedChapterId =
  currentGuidedChapterIndex >= 0 &&
  currentGuidedChapterIndex < guidedChapters.length - 1
    ? guidedChapters[currentGuidedChapterIndex + 1].id
    : chapter.id;
const memorialData = {
  ...PersistenceEngine.buildMemorialData({
  slug,
  form,
  fullName,
  ownerId:
    existingMemorialOwnerId ??
    user?.id ??
    null,
  selectedPlan: form.plan || "basic",
  requiresReview: false,
  usingBetaCode: false,
  featuredPhotoUrl,
  bannerPhotoUrl,
  bannerSourcePhotoUrl,
  headstonePhoto1Url,
  headstonePhoto2Url,
  obituaryImageUrl,
  galleryPhotoUrls,
  galleryPhotoCaptions,
  newspaperArticleUrls,
  favoriteSongUrl: favoriteSongUrls[0] ?? "",
  favoriteSongUrls,
  favoriteSongNotes,
  videoLinkThumbnailUrls,
  uploadedVideos: combinedUploadedVideos,
  isDraft: isExistingMemorialEdit
  ? (existingMemorialIsDraft ?? true)
  : true,
  guidedCurrentChapter: stayOnCurrentChapter
  ? chapter.id
  : nextGuidedChapterId,
  existingIsPublished: isExistingMemorialEdit
    ? existingMemorialIsPublished
    : null,
  }),
  ...(!isBackupAccess ? { public_creator_credit: showCreatorCredit ? creatorCredit.trim() || null : null } : {}),
  funeral_date: (form.funeralDate ?? "").trim() || null,
  funeral_time: (form.funeralTime ?? "").trim() || null,
  funeral_venue_name: (form.funeralVenueName ?? "").trim() || null,
  funeral_address: (form.funeralAddress ?? "").trim() || null,
};
let savedMemorialId = draftMemorialId;
if (draftMemorialId) {
  const updateResponse =
    await postMemorialUpdate({
      memorialId: draftMemorialId,
      updatePayload: memorialData,
      ...(isBackupAccess
        ? {}
        : {
            giftToken: searchParams.get("gift"),
            sessionId: searchParams.get("session_id"),
            promoCode: form.betaCode.trim() || null,
          }),
    });

  const updateResult =
    await updateResponse.json();

  if (!updateResponse.ok) {
    throw new Error(
      updateResult.error ||
        "The memorial could not be saved."
    );
  }

  const updateWarning =
    getApiWarningMessage(updateResult);

  if (updateWarning) {
    alert(updateWarning);
  }
} else {
  const createResult =
    await PersistenceEngine.createMemorial({
      slug,
      memorialData,
      giftToken: searchParams.get("gift"),
      sessionId: searchParams.get("session_id"),
      promoCode: form.betaCode.trim() || null,
      presentationPublicId:
        searchParams.get("presentation"),
    });

  if (
    !createResult.success ||
    !createResult.memorialId
  ) {
    throw new Error(
      createResult.error ||
        "The draft memorial could not be saved."
    );
  }

  // Count only confirmed new database records, never subsequent edits.
  // Send enumerated plan/type values only; no memorial IDs or form contents.
  trackFunnel("memorial_first_saved", {
    plan: ["free", "basic", "plus", "premium"].includes(form.plan || "")
      ? form.plan! : "unspecified",
    memorial_type: form.isLivingPreplan ? "living" : "departed",
  });

  setDraftMemorialId(
    createResult.memorialId
  );
savedMemorialId = createResult.memorialId;
  setDraftMemorialSlug(slug);

  localStorage.setItem(
    builderStorageKey("guidedDraftMemorialId"),
    String(createResult.memorialId)
  );

  localStorage.setItem(
    builderStorageKey("guidedDraftMemorialSlug"),
    slug
  );
}

/*
 * Only convert selected gallery previews into saved-gallery state after the
 * memorial row has been written successfully. If the database update fails,
 * the selected photos remain visible/retryable instead of disappearing.
 */
setSavedGalleryPhotoUrls(galleryPhotoUrls);
setSavedGalleryPhotoCaptions(galleryPhotoCaptions);

if (galleryPhotosForSave.length > 0) {
  setGalleryPhotos([]);
}

localStorage.setItem(
  builderStorageKey("guidedDraftGalleryPhotoUrls"),
  JSON.stringify(galleryPhotoUrls)
);
localStorage.setItem(
  builderStorageKey("guidedDraftGalleryPhotoCaptions"),
  JSON.stringify(galleryPhotoCaptions)
);

let backupSettingsSaveResult: Awaited<
  ReturnType<typeof saveBackupSettings>
> = null;

if (
  savedMemorialId &&
  form.isLivingPreplan &&
  !isBackupAccess
) {
  backupSettingsSaveResult =
    await saveBackupSettings(savedMemorialId);
}

/*
 * The current edits are now safely stored in Supabase,
 * so the emergency browser recovery copy is no longer needed.
 */
if (
  !isBackupAccess &&
  savedMemorialId &&
  typeof window !== "undefined"
) {
  localStorage.removeItem(
    `memorialUnsavedEdit:${savedMemorialId}`
  );
}

trackBuilderOutcome(
  "builder_chapter_saved",
  chapter.id,
  exitAfterSave ? "save_and_exit" : stayOnCurrentChapter ? "saved_in_place" : "save_and_continue"
);

if (exitAfterSave) {
  if (isBackupAccess) {
    window.location.assign(
      `/memorial/${slug}/manage`
    );
  } else {
    window.location.assign(
      "/my-memorials"
    );
  }
}

return backupSettingsSaveResult;
  } catch (error) {
    trackBuilderOutcome(
      "builder_chapter_save_failed",
      chapter.id,
      error instanceof Error && error.message === "MEMORIAL_SIGN_IN_REQUIRED"
        ? "sign_in_required" : "save_failed"
    );
    console.error("SAVE GUIDED DRAFT ERROR:", error);

    const message = error instanceof Error ? error.message : "Could not save your draft.";
    if (message !== "MEMORIAL_SIGN_IN_REQUIRED") {
      if (!isBackupAccess && /sign(?:ed)? in|sign-in|not authenticated|jwt expired/i.test(message)) {
        requestMemberSignIn();
      } else {
        setErrorMessage(`Could not save your draft: ${message}`);
      }
    }
    throw error;
  }
}
const guidedExperienceType =
  form.isLivingPreplan &&
  isBackupAccess &&
  isPostDeathUnlocked
    ? "after-death"
    : form.isLivingPreplan
      ? "personal"
      : "memorial";


async function handleObituaryCelebrationPresentation() {
  const obituaryChapter = getGuidedChapters(guidedExperienceType).find(
    (guidedChapter) => guidedChapter.id === "obituary"
  );

  if (!obituaryChapter) {
    setLinkedPresentationMessage(
      "The Obituary and Service Information chapter could not be found."
    );
    return;
  }

  try {
    setIsSavingForCelebrationPresentation(true);
    setLinkedPresentationMessage("");

    // Always save the current chapter before leaving for the Presentation.
    await saveGuidedDraft(obituaryChapter, false, true);

    const storedMemorialId =
      typeof window !== "undefined"
        ? Number(localStorage.getItem(builderStorageKey("guidedDraftMemorialId")) || 0)
        : 0;

    const memorialId = draftMemorialId || storedMemorialId;

    if (!memorialId) {
      throw new Error(
        "Your MyEMemorial was saved, but the Presentation could not be opened yet. Please click the button again."
      );
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error(
        "Please sign in again before opening the Celebration of Life Presentation."
      );
    }

    // Check for an already-connected paid Presentation first.
    const linkedResponse = await fetch(
      `/api/celebration-presentations/linked?memorialId=${encodeURIComponent(
        String(memorialId)
      )}`,
      {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      }
    );

    if (!linkedResponse.ok) {
      throw new Error(
        "Your MyEMemorial was saved, but Presentation status could not be checked. Please try again."
      );
    }

    const linkedResult = await linkedResponse.json();

    const linkedPublicId =
      typeof linkedResult?.presentation?.publicId === "string"
        ? linkedResult.presentation.publicId.trim()
        : "";

    if (
      linkedResult?.presentation?.paymentStatus === "paid" &&
      linkedPublicId
    ) {
      const accessResponse = await fetch(
        `/celebration-of-life-slideshow/access/${encodeURIComponent(
          linkedPublicId
        )}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          credentials: "include",
          cache: "no-store",
        }
      );

      const accessResult = await accessResponse.json();

      if (!accessResponse.ok || !accessResult?.url) {
        throw new Error(
          accessResult?.error ||
            "The Presentation Builder could not be opened."
        );
      }

      window.location.assign(accessResult.url);
      return;
    }

    // Paid MyEMemorials include the Presentation.
    if (form.plan !== "free" && isPaid) {
      if (!await openIncludedPresentation(memorialId, session.access_token)) {
        setIsSavingForCelebrationPresentation(false);
      }
      return;
    }

    // Free MyEMemorial: standalone Presentation purchase.
    window.location.assign("/celebration-of-life-presentation");
  } catch (error) {
    console.error(
      "OBITUARY CELEBRATION PRESENTATION ERROR:",
      error
    );

    setLinkedPresentationMessage(
      error instanceof Error
        ? error.message
        : "The Celebration of Life Presentation could not be opened."
    );

    setIsSavingForCelebrationPresentation(false);
  }
}
const memorialBuilderDisplayName = [
  form.firstName,
  form.middleName,
  form.lastName,
]
  .filter(Boolean)
  .join(" ")
  .replace(/\s+/g, " ")
  .trim();

const isBackupChapterReadOnly = (
  chapterId: GuidedChapter["id"]
) => {
  if (!isBackupAccess) {
    return false;
  }

  if (!isPostDeathUnlocked) {
    return (
      chapterId !== "backup-person" &&
      chapterId !== "review"
    );
  }

  return POST_DEATH_BACKUP_OWNER_LOCKED_CHAPTERS.has(
    chapterId
  );
};

  if (isNewFreePlanEntry && (freeEntryAuthStatus !== "ready" || !draftReady)) {
    return (
      <main data-clarity-mask="true" className="flex min-h-screen items-center justify-center bg-stone-100 px-4 py-10">
        <section className="w-full max-w-xl rounded-3xl bg-white p-8 text-center shadow-sm">
          <h1 data-clarity-unmask="true" className="text-2xl font-bold text-stone-900">
            {freeEntryAuthStatus === "error" ? "Please Sign In to Continue" : "Preparing Your Free MyEMemorial"}
          </h1>
          <p data-clarity-unmask="true" className="mt-4 text-base leading-7 text-stone-700" role="status">
            {freeEntryAuthStatus === "error"
              ? "Opening your Free MyEMemorial is taking longer than expected. Please sign in or try again."
              : "Checking your account so you can save your story and photos as you go."}
          </p>
          <a data-clarity-unmask="true"
              href={`/login?mode=choice&redirect=${encodeURIComponent(`/create?${searchParams.toString()}`)}`}
              className="mt-6 inline-flex min-h-12 items-center rounded-full bg-stone-900 px-6 py-3 text-base font-bold text-white"
            >
              Sign In or Create Account
            </a>
          {freeEntryAuthStatus === "error" && (
            <button data-clarity-unmask="true" type="button" onClick={() => window.location.reload()}
              className="mt-4 block min-h-12 w-full text-base font-semibold text-blue-900 underline">
              Try Opening the Builder Again
            </button>
          )}
        </section>
      </main>
    );
  }

  if (isNewPaidPlanEntry) {
    return (
      <main data-clarity-mask="true" className="min-h-screen bg-stone-100 px-4 py-10 md:px-8">
        <div className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center">
          <section className="w-full rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
            <h1 data-clarity-unmask="true" className="text-2xl font-bold text-stone-900">
              {entryCheckoutError ? "Checkout Could Not Be Opened" : "Review Your Purchase"}
            </h1>
            <p className="mt-4 text-base leading-7 text-stone-700" role={entryCheckoutError ? "alert" : "status"}>
              {entryCheckoutError || "Confirm your selection before continuing to secure payment."}
            </p>
            {entryCheckoutError && (
              <button data-clarity-unmask="true"
                type="button"
                onClick={() => window.location.reload()}
                className="mt-6 min-h-12 rounded-full bg-blue-950 px-6 py-3 text-base font-bold text-white"
              >
                Try Again
              </button>
            )}
            <a data-clarity-unmask="true"
              href={isPersonalMode ? "/personal-e-memorials#pricing" : "/memorials#pricing"}
              className="mt-6 block text-base font-semibold text-blue-900 underline underline-offset-4"
            >
              Back to Plan Choices
            </a>
          </section>
        </div>
      </main>
    );
  }

  if (isGiftFlow && !draftReady) {
    return (
      <main className="min-h-screen bg-stone-100 px-4 py-16">
        <section className="mx-auto max-w-xl rounded-3xl bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-stone-900">
            {errorMessage ? "Unable to Open Your Gift" : "Preparing Your Gifted MyEMemorial"}
          </h1>
          <p className="mt-4 text-stone-700">
            {errorMessage || "Verifying your gift and preparing your memorial."}
          </p>
          {errorMessage && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-full bg-stone-900 px-6 py-3 font-semibold text-white"
            >
              Try Again
            </button>
          )}
        </section>
      </main>
    );
  }

  if (isResolvingPaymentReturn) {
    return (
      <main data-clarity-mask="true" className="min-h-screen bg-stone-100 px-4 py-10 md:px-8">
        <div className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center">
          <section className="w-full rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
            <h1 data-clarity-unmask="true" className="text-2xl font-bold text-stone-900">
              Confirming Your Payment
            </h1>
            <p data-clarity-unmask="true" className="mt-4 text-base leading-7 text-stone-700">
              Please wait while MyEMemorial confirms your payment and prepares the next step.
            </p>
          </section>
        </div>
      </main>
    );
  }

  const linkedPresentationStatus =
    draftMemorialId && linkedPresentationLookup?.memorialId === draftMemorialId
      ? linkedPresentationLookup.status
      : null;

  return (
    <main data-clarity-mask="true" className="min-h-screen bg-stone-100 px-4 py-10 md:px-8">
      {showMemberSignIn && (
        <MemberSignInRecovery
          message={memberSignInMessage}
          checking={isCheckingMemberSignIn}
          onContinue={continueAfterMemberSignIn}
          onClose={() => setShowMemberSignIn(false)}
        />
      )}
      <MemorialBuilderPageFrame
        navigationHostId="memorial-builder-chapter-nav"
        hero={
          <MemorialBuilderHero
            fullName={memorialBuilderDisplayName}
            birthDate={form.birthDate}
            deathDate={form.deathDate}
            isLivingPreplan={form.isLivingPreplan}
            featuredPhotoUrl={form.featuredPhotoUrl || null}
            bannerUrl={
              bannerPhotoPreviewUrl ||
              form.bannerPhotoUrl ||
              "/memorial-banners/sample-sunset-lake-banner.jpg"
            }
            bannerPositionX={form.bannerPositionX}
            bannerPositionY={form.bannerPositionY}
          />
        }
        leftRail={
          <SideAd
            pageType={form.isLivingPreplan ? "personal" : "create"}
            memorialZip={
              form.isLivingPreplan
                ? form.creatorZip
                : form.backupZip
            }
            categorySlot={leftAdCategory}
          />
        }
        rightRail={
          <SideAd
            pageType={form.isLivingPreplan ? "personal" : "create"}
            memorialZip={
              form.isLivingPreplan
                ? form.creatorZip
                : form.backupZip
            }
            categorySlot={rightAdCategory}
          />
        }
      >
        <div className="mx-auto max-w-6xl">

          {isPaid && ["basic", "plus", "premium"].includes(form.plan) && (
            <p className="mx-auto my-3 w-fit rounded-full bg-blue-950 px-5 py-2 text-base font-semibold text-white">
              {form.plan === "premium" ? "Premium" : form.plan === "plus" ? "Plus" : "Basic"} Plan
            </p>
          )}

            {successMessage === "Payment Successful" && (
              <section
                ref={paymentSuccessBoxRef}
                className="mx-auto mt-6 max-w-3xl rounded-xl border border-green-300 bg-green-50 p-5 text-center shadow-sm"
              >
                <h2 data-clarity-unmask="true" className="text-xl font-bold text-green-800">
                  &#10003; Payment Successful
                </h2>

                <p data-clarity-unmask="true" className="mt-2 text-base text-green-700">
                  Your payment has been confirmed. Continue below to complete your MyEMemorial.
                </p>
              </section>
            )}

            {errorMessage && (
              <section ref={builderErrorRef} tabIndex={-1} role="alert" className="mt-6 rounded-3xl border border-red-200 bg-red-50 p-4 shadow-sm">
                <p className="text-base text-red-700">{errorMessage}</p>
              </section>
            )}

            {successMessage &&
  !isGiftFlow &&
  successMessage !== "Payment Successful" && (
    <section className="mt-6 rounded-3xl border border-green-200 bg-green-50 p-4 shadow-sm">
      <p className="text-sm text-green-700">{successMessage}</p>
    </section>
  )}

            <form
  id="create-memorial-form"
  onSubmit={handleSubmit}

  autoComplete="off"
  className="mt-8 space-y-8"
>
  {!isGiftFlow && (
<section
  id="plan-selection"
  className="rounded-3xl bg-white p-6 shadow-sm"
>
  <div>
    <p data-clarity-unmask="true" className="text-sm font-semibold uppercase tracking-[0.16em] text-stone-500">
      Current Plan
    </p>

    <p data-clarity-unmask="true" className="mt-1 text-xl font-bold text-stone-900">
      {form.isLivingPreplan
        ? form.plan === "free"
          ? "Free Living MyEMemorial"
          : form.plan === "basic"
            ? "Basic Living MyEMemorial"
            : form.plan === "plus"
              ? "Plus Living MyEMemorial"
              : "Premium Living MyEMemorial"
        : form.plan === "free"
          ? "Free MyEMemorial"
          : form.plan === "basic"
            ? "Basic MyEMemorial"
            : form.plan === "plus"
              ? "Plus MyEMemorial"
              : "Premium MyEMemorial"}
    </p>

    {!isPaid && form.plan !== "free" && (
      <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
        <p data-clarity-unmask="true" className="text-lg font-bold text-amber-900">
          Payment Pending
        </p>

        <p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-amber-900">
          Your selected plan has not been paid for yet. Until Stripe confirms
          payment, this MyEMemorial keeps Free access only.
        </p>

        <button data-clarity-unmask="true"
          type="button"
          onClick={handleCompletePlanPayment}
          disabled={isStartingPlanCheckout}
          className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-stone-900 px-6 py-3 text-base font-bold text-white transition hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isStartingPlanCheckout
            ? "Opening Payment..."
            : "Complete Payment"}
        </button>
      </div>
    )}

    {linkedPresentationStatus === "unlinked" &&
      !form.isLivingPreplan &&
      form.plan !== "free" &&
      isPaid &&
      draftMemorialId && (
        <div className="mt-5 rounded-2xl border-2 border-blue-200 bg-blue-50 p-5">
          <p data-clarity-unmask="true" className="text-sm font-bold uppercase tracking-[0.14em] text-blue-800">
            Included With Your Paid Plan
          </p>

          <p data-clarity-unmask="true" className="mt-2 text-lg font-bold text-stone-900">
            Celebration of Life Presentation
          </p>

          <p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-stone-700">
            Your paid MyEMemorial includes the full Presentation
            Builder at no additional charge. Create it from the photos,
            videos, captions, approved family contributions, and favorite
            music already saved in this MyEMemorial.
          </p>

          <button data-clarity-unmask="true"
            type="button"
            onClick={handleCreateIncludedCelebrationPresentation}
            disabled={isCreatingIncludedPresentation}
            className="mt-4 inline-flex items-center justify-center rounded-full bg-blue-800 px-6 py-3 text-base font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCreatingIncludedPresentation
              ? "Creating Presentation..."
              : "Create Celebration Presentation"}
          </button>

          {linkedPresentationMessage && (
            <p className="mt-4 rounded-xl border border-blue-200 bg-white px-4 py-3 text-base font-semibold leading-7 text-stone-700">
              {linkedPresentationMessage}
            </p>
          )}
        </div>
      )}

    {linkedPresentationStatus === "paid" && !form.isLivingPreplan && (
      <div className="mt-5 rounded-2xl border-2 border-blue-200 bg-blue-50 p-5">
        <p data-clarity-unmask="true" className="text-sm font-bold uppercase tracking-[0.14em] text-blue-800">
          Connected Paid Presentation
        </p>

        <p data-clarity-unmask="true" className="mt-2 text-lg font-bold text-stone-900">
          Celebration of Life Presentation
        </p>

        <p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-stone-700">
          Your paid Celebration of Life Presentation is connected to this
          MyEMemorial. You can return to the Presentation Builder at any time.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button data-clarity-unmask="true"
            type="button"
            onClick={handleOpenLinkedCelebrationPresentation}
            disabled={isOpeningLinkedPresentation}
            className="inline-flex items-center justify-center rounded-full bg-blue-800 px-6 py-3 text-base font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isOpeningLinkedPresentation
              ? "Opening Presentation..."
              : "Open Presentation Builder"}
          </button>

          {draftMemorialSlug && (
            <a data-clarity-unmask="true"
              href={`/memorial/${encodeURIComponent(draftMemorialSlug)}/manage`}
              className="inline-flex items-center justify-center rounded-full border border-blue-300 bg-white px-6 py-3 text-base font-bold text-blue-900 transition hover:bg-blue-100"
            >
              Manage MyEMemorial
            </a>
          )}
        </div>

        {linkedPresentationMessage && (
          <p className="mt-4 rounded-xl border border-blue-200 bg-white px-4 py-3 text-base font-semibold leading-7 text-stone-700">
            {linkedPresentationMessage}
          </p>
        )}
      </div>
    )}

    {(form.plan === "free" || !isPaid) && (
      <div className="mt-4">
        <p className="text-base font-semibold text-stone-800">
          {form.plan === "free"
            ? `Included with your ${
                form.isLivingPreplan
                  ? "Free Living MyEMemorial"
                  : "Free MyEMemorial"
              }:`
            : "Available while payment is pending:"}
        </p>

        <ul className="mt-2 grid gap-2 text-sm text-stone-600 md:grid-cols-2">
          <li>✓ Basic Information</li>
          <li>✓ Life Story</li>
          <li>✓ Featured Photo</li>
          <li>✓ Up to 5 Gallery Photos</li>
          <li>✓ Contributors</li>

          {!form.isLivingPreplan && (
            <>
              <li>✓ Obituary and Service Information</li>
              <li>✓ Final Resting Place</li>

            </>
          )}
        </ul>

        {form.plan === "free" && (
          <div className="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-5">
            <p data-clarity-unmask="true" className="text-base font-semibold text-stone-800">
              More ways to preserve the story
            </p>

            <p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-stone-600">
              If you decide later that you want to preserve more, paid
              MyEMemorial plans make these additional sections and features available:
            </p>

            <ul className="mt-3 grid gap-x-6 gap-y-2 text-base text-stone-600 md:grid-cols-2">
              <li>• Family Roots</li>
              <li>• Places Lived</li>
              <li>• Places Worked</li>
              <li>• Schools &amp; Awards</li>
              <li>• Social Media Links</li>
              <li>• Newspaper Articles</li>
              <li>• Favorite Songs</li>
              <li>• More than 5 Gallery Photos</li>
              <li>• Video Memories</li>
              {(form.isLivingPreplan || (!draftMemorialId && !presentationClaimedInThisSession) ||
                linkedPresentationStatus === "unlinked") && (
                <li>• Celebration of Life Presentation</li>
              )}
              {form.isLivingPreplan && (
                <li>• Designated Person &amp; Future Instructions</li>
              )}
            </ul>

            {!draftMemorialId &&
              presentationClaimedInThisSession &&
              !form.isLivingPreplan && (
                <p data-clarity-unmask="true" className="mt-4 text-base leading-7 text-stone-700">
                  Your paid Celebration of Life Presentation is ready to
                  connect. Save this MyEMemorial, then you can open the
                  Presentation Builder directly from this page.
                </p>
              )}

            {linkedPresentationStatus === "unavailable" && !form.isLivingPreplan && (
              <p className="mt-4 text-base leading-7 text-stone-700">
                Presentation status is temporarily unavailable.
                {draftMemorialSlug && (
                  <>
                    {' '}Check your{' '}
                    <a data-clarity-unmask="true"
                      href={`/memorial/${encodeURIComponent(draftMemorialSlug)}/manage`}
                      className="font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950"
                    >
                      Manage MyEMemorial
                    </a>
                    {' '}page.
                  </>
                )}
              </p>
            )}

            <p data-clarity-unmask="true" className="mt-4 text-base leading-7 text-stone-500">
              You can upgrade later if you decide you want these additional
              ways to preserve the story.
            </p>
          </div>
        )}
      </div>
    )}
  </div>
</section>
              )}

             {isExistingMemorialEdit &&
               !isBackupAccess && (
                <section
                  id="family-friends-contributions"
                  className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p data-clarity-unmask="true" className="text-sm font-semibold uppercase tracking-[0.16em] text-amber-700">
                        Shared by Family & Friends
                      </p>

                      <h2 data-clarity-unmask="true" className="mt-1 text-2xl font-bold text-stone-900">
                        Approved Photos, Videos & Written Stories
                      </h2>

                      <p data-clarity-unmask="true" className="mt-3 max-w-3xl text-base leading-7 text-stone-600">
                        These contributions are currently approved and visible
                        on the public MyEMemorial. You can review them here and
                        remove any contribution that should no longer appear
                        publicly.
                      </p>
                    </div>

                    {approvedContributions.length > 0 && (
                      <span className="rounded-full bg-green-50 px-4 py-2 text-sm font-semibold text-green-700">
                        {approvedContributions.length} approved
                      </span>
                    )}
                  </div>

                  {approvedContributionsMessage && (
                    <div className="mt-5 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base text-stone-700">
                      {approvedContributionsMessage}
                    </div>
                  )}

                  {approvedContributions.length === 0 ? (
                    <p data-clarity-unmask="true" className="mt-5 text-base text-stone-500">
                      No approved Family & Friends contributions are currently
                      visible on this MyEMemorial.
                    </p>
                  ) : (
                    <div className="mt-6 space-y-5">
                      {approvedContributions.map((submission) => {
                        const submittedPhotos =
                          parseContributionUrls(
                            submission.photo_urls
                          );

                        const submittedVideos =
                          parseContributionUrls(
                            submission.video_urls
                          ).filter(
                            (videoId) => videoId.length > 15
                          );

                        return (
                          <div
                            key={submission.id}
                            className="rounded-2xl border border-stone-200 bg-stone-50 p-5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-base font-bold text-stone-900">
                                  {submission.submitter_name ||
                                    "Anonymous Visitor"}
                                </p>

                                {submission.submitter_email && (
                                  <p className="mt-1 text-sm text-stone-500">
                                    {submission.submitter_email}
                                  </p>
                                )}

                                <p data-clarity-unmask="true" className="mt-2 inline-flex rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">
                                  Visible on Public MyEMemorial
                                </p>
                              </div>

                              {submission.created_at && (
                                <p className="text-sm text-stone-500">
                                  {new Date(
                                    submission.created_at
                                  ).toLocaleDateString()}
                                </p>
                              )}
                            </div>

                            {submission.message?.trim() && (
                              <p className="mt-4 whitespace-pre-line text-base leading-7 text-stone-700">
                                {submission.message}
                              </p>
                            )}

                            {submittedPhotos.length > 0 && (
                              <div className="mt-5">
                                <p data-clarity-unmask="true" className="mb-3 text-base font-semibold text-stone-800">
                                  Shared Photo
                                  {submittedPhotos.length === 1
                                    ? ""
                                    : "s"}
                                </p>

                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                                  {submittedPhotos.map(
                                    (photoUrl, index) => (
                                      <a
                                        key={`${submission.id}-photo-${index}`}
                                        href={photoUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block overflow-hidden rounded-xl border border-stone-200 bg-white"
                                      >
                                        <img
                                          src={photoUrl}
                                          alt={`Family and Friends contribution photo ${index + 1}`}
                                          className="h-32 w-full object-cover transition hover:scale-105"
                                        />
                                      </a>
                                    )
                                  )}
                                </div>
                              </div>
                            )}

                            {submittedVideos.length > 0 && (
                              <div className="mt-5">
                                <p data-clarity-unmask="true" className="mb-3 text-base font-semibold text-stone-800">
                                  Shared Video
                                  {submittedVideos.length === 1
                                    ? ""
                                    : "s"}
                                </p>

                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                  {submittedVideos.map(
                                    (playbackId, index) => (
                                      <div
                                        key={`${submission.id}-video-${index}`}
                                        className="overflow-hidden rounded-2xl border border-stone-200 bg-white p-3"
                                      >
                                        <MuxPlayer
                                          playbackId={playbackId}
                                          streamType="on-demand"
                                          className="aspect-video w-full rounded-xl bg-black"
                                        />
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            )}

                            <div className="mt-5 border-t border-stone-200 pt-4">
                              <button data-clarity-unmask="true"
                                type="button"
                                disabled={
                                  removingContributionId ===
                                  submission.id
                                }
                                onClick={() =>
                                  void removeApprovedContribution(
                                    submission.id
                                  )
                                }
                                className="inline-flex items-center justify-center rounded-full border border-red-300 bg-white px-5 py-3 text-base font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {removingContributionId ===
                                submission.id
                                  ? "Removing..."
                                  : "Remove from Public MyEMemorial"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

             <GuidedMemoryBuilder
  chapterNavTargetId="memorial-builder-chapter-nav"
  experienceType={guidedExperienceType}
  includedChapterIds={
    form.plan === "free" || !isPaid
      ? form.isLivingPreplan
        ? FREE_LIVING_GUIDED_CHAPTER_IDS
        : FREE_DEPARTED_GUIDED_CHAPTER_IDS
      : undefined
  }
  isSaving={isSubmitting}
  publicationNotice={!form.isLivingPreplan && !isBackupAccess && existingMemorialIsPublished !== true
    ? "Your MyEMemorial is not yet published. It remains private until you select Publish MyEMemorial in the final Review chapter and publication succeeds."
    : undefined}
  initialChapterId={guidedInitialChapterId}
  isReady={draftReady}
    finalButtonLabel={
  form.isLivingPreplan &&
  isBackupAccess &&
  !isPostDeathUnlocked
    ? "Return to Manage Memorial"
    : guidedExperienceType === "after-death"
      ? "Save After-Death Updates"
      : "Publish MyEMemorial"
}
  onSaveAndContinue={async (chapter) => {
  try {
  const isLivingBackupReadOnly =
    form.isLivingPreplan &&
    isBackupAccess &&
    !isPostDeathUnlocked;

  if (isLivingBackupReadOnly) {
    if (chapter.id === "review" && draftMemorialSlug) {
      window.location.assign(
        `/memorial/${draftMemorialSlug}/manage`
      );
    }

    return;
  }

  if (
    isBackupAccess &&
    isPostDeathUnlocked &&
    POST_DEATH_BACKUP_OWNER_LOCKED_CHAPTERS.has(
      chapter.id
    )
  ) {
    return true;
  }

  if (chapter.id !== "review") {
    if (chapter.id === "basic-information" && !isBackupAccess && ownerNameRef.current && !(await ownerNameRef.current.save())) {
      return false;
    }
    const isOwnerBackupPersonChapter =
      chapter.id === "backup-person" &&
      form.isLivingPreplan &&
      !isBackupAccess &&
      form.plan !== "free" &&
      isPaid;

    if (!isOwnerBackupPersonChapter) {
      await saveGuidedDraft(chapter, false);
      return true;
    }

    /*
     * Once the final Backup Person command has completed, the next
     * Save & Continue is the owner's deliberate instruction to leave
     * this chapter and proceed to Review.
     */
    const currentActiveRoleHasPendingCommand =
      form.secondaryBackupActivatedAt
        ? Boolean(form.secondaryBackupRevokedAt)
        : Boolean(form.primaryBackupRevokedAt);

    if (
      showBackupSetupCompleteMessage &&
      !secondaryFreshPasswordRequired &&
      !currentActiveRoleHasPendingCommand
    ) {
      setShowBackupSetupCompleteMessage(false);
      setShowBackupSaveConfirmationMessage(false);
      setBackupAccessWorkflowDirty(false);
      setBackupPersonChapterDirty(false);
      await saveGuidedDraft(chapter, false);
      return true;
    }

    if (showBackupSetupCompleteMessage) {
      setShowBackupSetupCompleteMessage(false);
    }

    const chapterHadUnsavedChanges = backupPersonChapterDirty;

    const workflowMayNeedAnotherCommand =
      chapterHadUnsavedChanges ||
      backupAccessWorkflowDirty ||
      secondaryFreshPasswordRequired ||
      currentActiveRoleHasPendingCommand ||
      Boolean(form.backupPassword.trim()) ||
      Boolean(form.secondaryBackupPassword.trim());

    if (!workflowMayNeedAnotherCommand) {
      await saveGuidedDraft(chapter, false);
      return true;
    }

    const backupSaveResult =
      await saveGuidedDraft(chapter, false, true);

    // Always acknowledge an owner-initiated Backup Person save before
    // deciding whether another access command is still required.
    setShowBackupSaveConfirmationMessage(true);

    const authorityState =
      backupSaveResult?.authorityState;

    const secondaryIsActive = Boolean(
      authorityState?.secondaryBackupActivatedAt ??
        form.secondaryBackupActivatedAt
    );

    const activeRoleStillNeedsCommand =
      secondaryIsActive
        ? Boolean(
            authorityState?.secondaryBackupRevokedAt ??
              form.secondaryBackupRevokedAt
          )
        : Boolean(
            authorityState?.primaryBackupRevokedAt ??
              form.primaryBackupRevokedAt
          );

    const freshSecondaryPasswordStillRequired =
      Boolean(
        backupSaveResult?.secondaryFreshPasswordRequired ??
          secondaryFreshPasswordRequired
      );

    const accessWorkflowWasSaved =
      Boolean(backupSaveResult?.accessWorkflowWasSaved) ||
      backupAccessWorkflowDirty ||
      secondaryFreshPasswordRequired;

    setBackupAccessWorkflowDirty(false);
    setBackupPersonChapterDirty(false);

    if (
      activeRoleStillNeedsCommand ||
      freshSecondaryPasswordStillRequired
    ) {
      setShowBackupSetupCompleteMessage(false);
      return false;
    }

    if (accessWorkflowWasSaved || chapterHadUnsavedChanges) {
      setShowBackupSetupCompleteMessage(true);
      return false;
    }

    return true;
  }
  if (guidedExperienceType === "after-death") {
  await saveGuidedDraft(chapter, false);

  trackBuilderOutcome("builder_review_completed", "review", "after_death_updates_saved");
  setShowAfterDeathSaveModal(true);

  return;
}

  if (isPaid || form.plan === "free") {
    const createForm = document.getElementById(
      "create-memorial-form"
    ) as HTMLFormElement | null;

    createForm?.requestSubmit();

    return;
  }

  await saveGuidedDraft(chapter, false);

  trackBuilderOutcome("builder_review_blocked", "review", "payment_required");

  alert(
    "Payment has not been completed. Your draft is saved with Free access. Complete payment to unlock the selected plan and finish your MyEMemorial."
  );

  document
    .getElementById("plan-selection")
    ?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });

  return false;
  } catch (error) {
    if (error instanceof Error && error.message === "MEMORIAL_SIGN_IN_REQUIRED") {
      return false;
    }

    const reason = error instanceof Error
      ? error.message
      : "Please try again.";

    window.alert(
      "Your changes have not been saved.\n\n" + reason
    );

    return false;
  }
}}
onSaveAndExit={async (chapter) => {
  try {
  if (!form.isLivingPreplan && !isBackupAccess && existingMemorialIsPublished !== true &&
      !window.confirm("Save your progress and exit? Your MyEMemorial will remain private and unpublished. You can return through MyEMemorials and select Publish MyEMemorial in the final Review chapter when you are ready.")) {
    return;
  }
  if (chapter.id === "basic-information" && !isBackupAccess && ownerNameRef.current && !(await ownerNameRef.current.save())) {
    return;
  }
  if (
    isBackupAccess &&
    isPostDeathUnlocked &&
    POST_DEATH_BACKUP_OWNER_LOCKED_CHAPTERS.has(
      chapter.id
    )
  ) {
    if (draftMemorialSlug) {
      window.location.assign(
        `/memorial/${draftMemorialSlug}/manage`
      );
    }

    return;
  }

  await saveGuidedDraft(chapter, true, true);
  } catch (error) {
    if (error instanceof Error && error.message === "MEMORIAL_SIGN_IN_REQUIRED") {
      return;
    }

    const reason = error instanceof Error
      ? error.message
      : "Please try again.";

    window.alert(
      "Your changes have not been saved.\n\n" + reason
    );
  }
}}



  renderChapter={(chapter) => {
    const chapterContent = (() => {
 switch (chapter.id) {
  case "basic-information":
    return (
      <div
        className={
          form.isLivingPreplan
            ? "personal-basic-information"
            : undefined
        }
      >
        {!isBackupAccess && <>
          <OwnerNameSection ref={ownerNameRef} />
          <section className="mb-8 rounded-2xl border border-stone-200 bg-white p-5">
            <label className="flex items-start gap-3 text-base text-stone-800">
              <input data-clarity-mask="true" type="checkbox" checked={showCreatorCredit} onChange={(event) => { creatorCreditEditedRef.current = true; setShowCreatorCredit(event.target.checked); }} className="mt-1 h-5 w-5" />
              <span data-clarity-unmask="true">Display the creator’s name on this memorial</span>
            </label>
            {showCreatorCredit && <label className="mt-4 block text-base font-medium text-stone-800">Name to display publicly
              <input data-clarity-mask="true" type="text" value={creatorCredit} maxLength={150} onChange={(event) => { creatorCreditEditedRef.current = true; setCreatorCredit(event.target.value); }} className="mt-1 block w-full rounded-lg border border-stone-400 px-3 py-2 text-base" />
            </label>}
            <p data-clarity-unmask="true" className="mt-2 text-base text-stone-700">This choice applies only to this memorial. Save your changes to update it.</p>
          </section>
        </>}
        <BasicInformationSection
          form={form}
          handleChange={handleChange}
          setFeaturedPhotoFile={setFeaturedPhoto}
          isSaving={isSubmitting}
          isPublished={false}
          isPaid={isPaid}
          isFreePlan={form.plan === "free" || !isPaid}
        />

        {!isBackupAccess && (
          <MemorialBannerPhotoSection
            bannerUrl={
              bannerPhotoPreviewUrl ||
              form.bannerPhotoUrl ||
              null
            }
            positionX={form.bannerPositionX}
            positionY={form.bannerPositionY}
            fitStatus={
              bannerPhotoFitStatus ||
              (form.bannerNeedsExtension
                ? "needs-extension"
                : form.bannerPhotoUrl
                  ? "wide"
                  : null)
            }
            isSaving={isSubmitting}
            isExtending={isExtendingBanner}
            onPhotoSelected={handleBannerPhotoSelected}
            onStockBannerSelected={selectStockBanner}
            onExtendPhoto={createFullWidthBanner}
            onPositionChange={(positionX, positionY) => {
              setForm((previousForm) => ({
                ...previousForm,
                bannerPositionX: positionX,
                bannerPositionY: positionY,
              }));
            }}
            onRemove={removeBannerPhoto}
          />
        )}

        {form.isLivingPreplan && (
          <style>{`
            .personal-basic-information div:has(> input[name="deathDate"]),
            .personal-basic-information label:has(> input[name="deathDate"]),
            .personal-basic-information label:has(input[name="deathDate"]) {
              display: none !important;
            }
          `}</style>
        )}
      </div>
    );

  case "family-history":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Family History"
    >
      <FamilyHistorySection
        form={form}
        handleChange={handleChange}
        isSaving={isSubmitting}
        isPublished={false}
      />
    </PlanLockedSection>

    );

  case "life-story":
    return (
      <LifeStorySection
        form={form}
        handleChange={handleChange}
        isSaving={isSubmitting}
        isPublished={false}
      />
    );

  case "places-lived":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Places Lived"
    >
      <PlacesLivedSection
        placesLived={form.placesLived}
        handleChange={handleChange}
        isSaving={isSubmitting}
        isPublished={false}
      />
    </PlanLockedSection>
  );

  case "places-worked":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Places Worked"
    >
      <PlacesWorkedSection
        placesWorked={form.placesWorked}
        handleChange={handleChange}
        isSaving={isSubmitting}
        isPublished={false}
      />
    </PlanLockedSection>
  );

  case "schools-and-awards":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Schools & Awards"
    >
      <SchoolsAndAwardsSection
        schoolsAttended={form.schoolsAttended}
        awardsWon={form.awardsWon}
        handleChange={handleChange}
        isSaving={isSubmitting}
        isPublished={false}
      />
    </PlanLockedSection>
  );

  case "social-media":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Social Media"
    >
      <SocialMediaSection
        form={form}
        handleChange={handleChange}
        isSaving={isSubmitting}
        isPublished={false}
      />
    </PlanLockedSection>
  );

  case "newspaper-articles":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Newspaper Articles"
    >
      <NewspaperArticlesSection
        newspaperArticles={form.newspaperArticles}
        handleChange={handleChange}
        splitGalleryPhotos={splitGalleryPhotos}
        setNewspaperArticles={(value) => {
          setForm((previousForm) => ({
            ...previousForm,
            newspaperArticles: value,
          }));

          setSavedNewspaperArticleUrls(
            splitGalleryPhotos(value)
          );
        }}
        setNewspaperArticleFiles={setNewspaperArticleFiles}
        isSaving={isSubmitting}
        isPublished={false}
      />
    </PlanLockedSection>
  );

  case "favorite-songs":
  return (
   <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
  locked={form.plan === "free" || !isPaid}
  featureName="Favorite Songs"
>
  <FavoriteSongsSection
    firstName={form.firstName}
    nickname={form.nickname}
    favoriteSongUrl={savedFavoriteSongUrls[0] ?? ""}
    favoriteSongUrls={savedFavoriteSongUrls}
    favoriteSongNotes={savedFavoriteSongNotes}
    favoriteSongFiles={favoriteSongFiles}
    selectedFavoriteSongNotes={selectedFavoriteSongNotes}
    showFuneralPresentationPreference
    funeralPresentationMusicSource={form.funeralPresentationMusicSource}
    funeralPresentationPreferenceReadOnly={isBackupAccess}
    handleChange={handleChange}
    setForm={setForm}
    isPaid={isPaid}
    setFavoriteSongFiles={setFavoriteSongFiles}
    setSelectedFavoriteSongNotes={setSelectedFavoriteSongNotes}
    setFavoriteSongUrls={setSavedFavoriteSongUrls}
    setFavoriteSongNotes={setSavedFavoriteSongNotes}
  />
</PlanLockedSection>
  );

  case "photo-gallery":
    return (
      <Section title="Photo Gallery">
        <div className="-mx-4 sm:mx-0">
          <CreateGallerySection
  form={{
    plan: !isPaid ? "free" : form.plan,
  }}
  savedGalleryPhotoUrls={savedGalleryPhotoUrls}
  setSavedGalleryPhotoUrls={setSavedGalleryPhotoUrls}
  savedGalleryPhotoCaptions={savedGalleryPhotoCaptions}
setSavedGalleryPhotoCaptions={setSavedGalleryPhotoCaptions}
  galleryPhotos={galleryPhotos}
            setGalleryPhotos={setGalleryPhotos}
            galleryUploadProgress={galleryUploadProgress}
            isPaid={isPaid}
            onUpgradePlan={!form.isLivingPreplan && form.plan === "free" && !isPaid && !isBackupAccess
              ? (plan) => void handleFreeBuilderUpgrade(plan, "photo-gallery")
              : undefined}
            isUpgrading={isStartingPlanCheckout}
            PLAN_LIMITS={PLAN_LIMITS}
          />

          <p data-clarity-unmask="true" className="mt-2 text-base text-stone-500">
            You can select multiple gallery images at once.
          </p>
        </div>
      </Section>
    );

  case "video-memories":
    return (
      <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
  locked={form.plan === "free" || !isPaid}
  featureName="Video Memories"
>
  <CreateVideoMemoriesSection
    isPaid={isPaid}
    videoFiles={videoFiles}
    videoNotes={videoNotes}
    savedVideoUrls={savedVideoUrls}
    savedVideoNotes={savedVideoNotes}
    setSavedVideoUrls={setSavedVideoUrls}
    setSavedVideoNotes={setSavedVideoNotes}
    videoMinutesUsed={totalVideoMinutesUsed}
    videoMinutesAllowed={totalAllowedVideoMinutes}
    extraVideoMinutes={paidExtraVideos * 10}
    videoError={videoError}
    form={form}
    handleVideoChange={handleVideoChange}
    addVideoFiles={addVideoFiles}
    setVideoFiles={setVideoFiles}
    setVideoNotes={setVideoNotes}
    videoLinkThumbnailFiles={videoLinkThumbnailFiles}
    setVideoLinkThumbnailFiles={setVideoLinkThumbnailFiles}
    setForm={setForm}
  />
  {process.env.NEXT_PUBLIC_PREMIUM_VIDEO_PACK_ENABLED === "true" &&
    isPaid && form.plan === "premium" && draftMemorialId && !isBackupAccess && (
      <PremiumVideoPack
        key={draftMemorialId}
        memorialId={draftMemorialId}
        hasSelectedVideos={videoFiles.length > 0}
        returnedFromCheckout={searchParams.get("video_pack") === "complete"}
      />
    )}
</PlanLockedSection>
    );

  case "obituary":
  return (
    <ObituarySection
      form={form}
      handleChange={handleChange}
      setForm={setForm}
      setObituaryImageFile={setObituaryImageFile}
      isSaving={isSubmitting}
      isPublished={false}
      isPaid={isPaid}
      onUpgradePlan={!form.isLivingPreplan && form.plan === "free" && !isPaid && !isBackupAccess
        ? (plan) => void handleFreeBuilderUpgrade(plan, "obituary")
        : undefined}
      isUpgrading={isStartingPlanCheckout}
      onCelebrationPresentation={handleObituaryCelebrationPresentation}
      celebrationPresentationLabel={
        linkedPresentationStatus === "paid"
          ? "Open Celebration of Life Presentation"
          : form.plan !== "free" && isPaid
            ? "Create Celebration of Life Presentation"
            : "Create Celebration of Life Presentation — $29.95"
      }
      isCelebrationPresentationBusy={
        isSavingForCelebrationPresentation ||
        isCreatingIncludedPresentation ||
        isOpeningLinkedPresentation
      }
      celebrationPresentationMessage={linkedPresentationMessage}
    />
  );

  case "final-resting-place":
  return (
    <FinalRestingPlaceSection
      form={form}
      handleChange={handleChange}
      handleDispositionChange={handleChange}
      handleCenterMap={handleCenterMap}
      handleUseCurrentLocation={handleUseCurrentLocation}
      mapSearchStatus={mapSearchStatus}
      locationStatus={locationStatus}
      setForm={setForm}
    />
  );

  case "backup-person":
  return (
    <PlanLockedSection
      isPersonalMyEMemorial={form.isLivingPreplan}
      memorialId={draftMemorialId}
      paymentPending={form.plan !== "free" && !isPaid}
      onCompletePayment={handleCompletePlanPayment}
      isStartingPayment={isStartingPlanCheckout}
      locked={form.plan === "free" || !isPaid}
      featureName="Legacy Instructions"
    >
      <div className="space-y-6">
        <BackupPersonSection
          form={form}
          handleChange={handleChange}
          isSaving={isSubmitting}
          isPublished={false}
          onNotifyPrimaryFuneralHome={
            notifyPrimaryFuneralHome
          }
          onNotifyAlternateFuneralHome={
            notifyAlternateFuneralHome
          }
          onActivateAlternateFuneralHome={
            activateAlternateFuneralHome
          }
          onActivateSecondaryBackupPerson={
            activateSecondaryBackupPerson
          }
          onRevokePrimaryBackupPerson={
            !isBackupAccess && draftMemorialId
              ? () => revokeBackupPerson("primary")
              : undefined
          }
          onRevokeSecondaryBackupPerson={
            !isBackupAccess && draftMemorialId
              ? () => revokeBackupPerson("secondary")
              : undefined
          }
          onRestorePrimaryBackupPerson={
            !isBackupAccess && draftMemorialId
              ? restorePrimaryBackupPerson
              : undefined
          }
          showSetupCompleteMessage={
            showBackupSetupCompleteMessage
          }
          showSaveConfirmationMessage={
            showBackupSaveConfirmationMessage
          }
          secondaryFreshPasswordRequired={
            secondaryFreshPasswordRequired
          }
          accessWorkflowDirty={backupAccessWorkflowDirty}
          isBackupAccess={isBackupAccess}
          isPostDeathUnlocked={isPostDeathUnlocked}
          onReportDeath={reportDeath}
        />

        {isBackupAccess && !isPostDeathUnlocked && (
          <div className="rounded-2xl border border-green-300 bg-green-50 p-5">
            <h3 data-clarity-unmask="true" className="text-xl font-bold text-green-900">
              Post-Death Access
            </h3>

            <p data-clarity-unmask="true" className="mt-3 text-base leading-7 text-green-900">
              Once the death has been independently verified,
              you may activate post-death access to continue
              completing the memorial.
            </p>

            <button data-clarity-unmask="true"
              type="button"
              onClick={unlockPostDeathAccess}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-green-800 px-6 py-4 text-lg font-bold text-white transition hover:bg-green-700"
            >
              Activate Post-Death Access
            </button>
          </div>
        )}
      </div>
    </PlanLockedSection>
  );

  case "review": {
  const fullReviewName = [
    form.firstName,
    form.middleName,
    form.lastName,
    form.maidenName ? `(${form.maidenName})` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const socialLinks = [
    form.socialLink1,
    form.socialLink2,
    form.socialLink3,
    form.socialLink4,
    form.socialLink5,
  ].filter((value) => value?.trim());

  const photoCount =
    savedGalleryPhotoUrls.length + galleryPhotos.length;

  const songCount =
    savedFavoriteSongUrls.filter(Boolean).length +
    favoriteSongFiles.length;

  const videoCount =
    savedVideoUrls.length +
    videoFiles.length +
    (form.videoLinkUrls ?? []).filter(Boolean).length;

  const newspaperCount =
    savedNewspaperArticleUrls.length +
    newspaperArticleFiles.length;

  const hasPaidPlanAccess =
    isPaid && form.plan !== "free";

  const ReviewItem = ({
    label,
    value,
  }: {
    label: string;
    value: React.ReactNode;
  }) => (
    <div className="border-b border-stone-200 py-4 last:border-b-0">
      <p className="text-base font-semibold text-stone-900">
  {label}
</p>

<div className="mt-2 whitespace-pre-wrap text-base leading-7 text-stone-600">
        {value || (
          <span data-clarity-unmask="true" className="italic text-stone-400">
            Nothing added
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-amber-300 bg-amber-50 p-8 shadow-sm">
        <h2 data-clarity-unmask="true" className="text-2xl font-bold text-stone-900">
          {guidedExperienceType === "after-death"
  ? "Review the Memorial Before Publication"
  : form.isLivingPreplan
    ? "Review Your Living MyEMemorial"
    : "Review the Memorial"}
        </h2>

        <p data-clarity-unmask="true" className="mt-4 text-base leading-7 text-stone-700">
          Review the information below before finishing. If something needs
          to be changed, use the Back button to return to the appropriate
          chapter.
        </p>


      </div>

      {!hasPaidPlanAccess && form.plan !== "free" && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
          <p data-clarity-unmask="true" className="text-lg font-bold text-amber-900">
            Payment Pending — Free Access Only
          </p>
          <p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-amber-900">
            Paid-plan information already saved in this draft is preserved,
            but it stays locked until payment is completed.
          </p>
        </div>
      )}

      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
        <ReviewItem
          label="Basic Information"
          value={
            <>
              <div>{fullReviewName || "Name not entered"}</div>

              {form.nickname && (
                <div>Nickname: {form.nickname}</div>
              )}

              {form.birthDate && (
                <div>Born: {form.birthDate}</div>
              )}

              {form.deathDate && (
                <div>Died: {form.deathDate}</div>
              )}
            </>
          }
        />

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Family History"
            value={
             [
    form.greatGrandparentsNames &&
      `Great-Grandparents: ${form.greatGrandparentsNames}`,
    form.grandparentsFatherSide &&
      `Grandparents — Father's Side: ${form.grandparentsFatherSide}`,
    form.grandparentsMotherSide &&
      `Grandparents — Mother's Side: ${form.grandparentsMotherSide}`,
    form.parentsNames &&
      `Parents: ${form.parentsNames}`,
    form.siblingsNames &&
      `Siblings: ${form.siblingsNames}`,
    form.spouseNames &&
      `Spouse/Partner: ${form.spouseNames}`,
    form.childrenNames &&
      `Children: ${form.childrenNames}`,
    form.grandchildrenNames &&
      `Grandchildren: ${form.grandchildrenNames}`,
    form.greatGrandchildrenNames &&
      `Great-Grandchildren: ${form.greatGrandchildrenNames}`,
  ]
                .filter(Boolean)
                .join("\n")
            }
          />
        )}

        <ReviewItem
          label="Life Story"
          value={form.lifeStory}
        />

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Places Lived"
            value={form.placesLived}
          />
        )}

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Places Worked"
            value={form.placesWorked}
          />
        )}

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Schools & Awards"
            value={
              [
                form.schoolsAttended &&
                  `Schools:\n${form.schoolsAttended}`,
                form.awardsWon &&
                  `Awards:\n${form.awardsWon}`,
              ]
                .filter(Boolean)
                .join("\n\n")
            }
          />
        )}

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Social Media"
            value={
              socialLinks.length > 0
                ? `${socialLinks.length} link${
                    socialLinks.length === 1 ? "" : "s"
                  } added`
                : ""
            }
          />
        )}

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Newspaper Articles"
            value={
              newspaperCount > 0
                ? `${newspaperCount} article${
                    newspaperCount === 1 ? "" : "s"
                  } added`
                : ""
            }
          />
        )}

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Favorite Songs"
            value={
              songCount > 0
                ? `${songCount} song${
                    songCount === 1 ? "" : "s"
                  } added`
                : ""
            }
          />
        )}

        <ReviewItem
          label="Photo Gallery"
          value={
            photoCount > 0
              ? `${photoCount} photo${
                  photoCount === 1 ? "" : "s"
                } added`
              : ""
          }
        />

        {hasPaidPlanAccess && (
          <ReviewItem
            label="Video Memories"
            value={
              videoCount > 0
                ? `${videoCount} video${
                    videoCount === 1 ? "" : "s"
                  } added`
                : ""
            }
          />
        )}

        {(
  !form.isLivingPreplan ||
  guidedExperienceType === "after-death"
) && (
          <>
            <ReviewItem
              label="Obituary"
              value={
                form.obituary
                  ? form.obituary
                  : form.obituaryUrl
                    ? "Obituary link added"
                    : savedObituaryImageUrl ||
                        obituaryImageFile
                      ? "Obituary image added"
                      : ""
              }
            />

            <ReviewItem
              label="Funeral Information"
              value={[
                form.funeralDate && `Date: ${form.funeralDate}`,
                form.funeralTime && `Time: ${form.funeralTime} (venue local time)`,
                form.funeralVenueName,
                form.funeralAddress,
              ].filter(Boolean).join(" — ")}
            />

            <ReviewItem
              label="Final Resting Place"
              value={
                form.finalRestingType === "buried"
                  ? [
                      "Buried",
                      form.cemeteryName,
                      form.graveSection &&
                        `Section: ${form.graveSection}`,
                      form.graveRow &&
                        `Row: ${form.graveRow}`,
                      form.gravePlot &&
                        `Plot: ${form.gravePlot}`,
                        form.graveDirections &&
  `Directions: ${form.graveDirections}`,
                    ]
                      .filter(Boolean)
                      .join("\n")
                  : form.finalRestingType === "cremated"
                    ? [
                        "Cremated",
                        form.ashesLocationDescription,
                      ]
                        .filter(Boolean)
                        .join("\n")
                    : ""
              }
            />
          </>
        )}

        {form.isLivingPreplan &&
          !isBackupAccess &&
          hasPaidPlanAccess && (
          <>
            <ReviewItem
              label="Primary Backup Person"
              value={
                [
                  form.backupPersonName,
                  form.backupPhone,
                  form.backupEmail,
                ]
                  .filter(Boolean)
                  .join("\n")
              }
            />

            {(form.secondaryBackupName ||
              form.secondaryBackupPhone ||
              form.secondaryBackupEmail) && (
              <ReviewItem
                label="Secondary Backup Person"
                value={
                  [
                    form.secondaryBackupName,
                    form.secondaryBackupPhone,
                    form.secondaryBackupEmail,
                    form.secondaryBackupActivatedAt
                      ? "Status: Active"
                      : "Status: Fallback",
                  ]
                    .filter(Boolean)
                    .join("\n")
                }
              />
            )}
          </>
        )}
      </div>

{guidedExperienceType === "after-death" && (
  <div className="mt-6 rounded-2xl border-2 border-amber-300 bg-amber-50 p-6">
    <h3 data-clarity-unmask="true" className="text-xl font-bold text-stone-900">
      Private Legacy Instructions
    </h3>

    <p data-clarity-unmask="true" className="mt-2 text-base font-semibold leading-7 text-amber-900">
      These private instructions were released only after post-death access was verified.
    </p>

    <div className="mt-4 whitespace-pre-wrap text-lg leading-8 text-stone-800">
      {form.legacyInstructions?.trim()
        ? form.legacyInstructions
        : "No private legacy instructions were left."}
    </div>
  </div>
)}
      {guidedExperienceType === "after-death" && (
  <div className="mt-6 rounded-2xl border-2 border-blue-300 bg-blue-50 p-6">
    <h3 data-clarity-unmask="true" className="text-xl font-bold text-stone-900">
      Private Message from the Memorial Owner
    </h3>

    <p data-clarity-unmask="true" className="mt-2 text-base font-semibold leading-7 text-blue-900">
      This private message was released only after post-death access was verified.
    </p>

    <div className="mt-4 whitespace-pre-wrap text-lg leading-8 text-stone-800">
      {form.privateOwnerMessage?.trim()
        ? form.privateOwnerMessage
        : "No private message was left."}
    </div>
  </div>
)}
    </div>
  );
}

    default:
    return (
      <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center">
        <p data-clarity-unmask="true" className="text-stone-600">
          This chapter has not been connected yet.
        </p>
      </div>
    );
  }
    })();

    return (
      <BackupReadOnlyChapter
        locked={isBackupChapterReadOnly(chapter.id)}
        ownerLiving={!isPostDeathUnlocked}
      >
        {chapterContent}
      </BackupReadOnlyChapter>
    );
}}
/>
            </form>
          </div>
      </MemorialBuilderPageFrame>

      {showAfterDeathSaveModal && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
    <div className="w-full max-w-lg rounded-3xl bg-white p-8 text-center shadow-2xl">
      <h2 data-clarity-unmask="true" className="text-2xl font-bold text-stone-900">
        After-Death Updates Saved
      </h2>

      <p data-clarity-unmask="true" className="mt-4 text-lg leading-8 text-stone-700">
        Your updates have been saved successfully.
      </p>

      <p data-clarity-unmask="true" className="mt-3 text-base font-semibold leading-7 text-stone-700">
        The memorial is still private and has not been published.
      </p>

      <button data-clarity-unmask="true"
        type="button"
        onClick={() => setShowAfterDeathSaveModal(false)}
        className="mt-6 rounded-full bg-stone-900 px-8 py-3 text-base font-semibold text-white transition hover:bg-stone-700"
      >
        OK
      </button>
    </div>
  </div>
)}
    </main>
  );
}
export default function CreateClient() {
  return (
    <Suspense fallback={null}>
      <CreatePageContent />
    </Suspense>
  );
}
function normalizeFavoriteSongEntries(
  urls: string[],
  notes: string[]
): { urls: string[]; notes: string[] } {
  const entries = urls
    .slice(0, 5)
    .map((url, index) => ({
      url: url?.trim() ?? "",
      note: notes[index] ?? "",
    }))
    .filter((entry) => Boolean(entry.url));

  return {
    urls: entries.map((entry) => entry.url),
    notes: entries.map((entry) => entry.note),
  };
}

function parseContributionUrls(
  value: string[] | string | null | undefined
): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);

    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => String(item || "").trim())
        .filter(Boolean);
    }
  } catch {
    // Older rows may contain comma-separated values instead of JSON.
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitGalleryPhotos(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
function BackupReadOnlyChapter({
  locked,
  ownerLiving,
  children,
}: {
  locked: boolean;
  ownerLiving: boolean;
  children: React.ReactNode;
}) {
  if (!locked) {
    return <>{children}</>;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border-2 border-stone-300 bg-stone-100 p-5">
        <p data-clarity-unmask="true" className="text-lg font-bold text-stone-900">
          {ownerLiving
            ? "View Only — Memorial Owner Protected"
            : "Preserved by the Memorial Owner"}
        </p>

        <p data-clarity-unmask="true" className="mt-2 text-base font-semibold leading-7 text-stone-700">
          {ownerLiving
            ? "This chapter is read-only while the memorial owner is living."
            : "This chapter is locked after death so the memorial owner's story cannot be rewritten by a Backup Person."}
        </p>
      </div>

      <fieldset
        disabled
        aria-disabled="true"
        className="min-w-0 opacity-60 grayscale"
      >
        {children}
      </fieldset>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-white p-8 shadow-sm">
      <h2 className="text-2xl font-bold text-stone-900">{title}</h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-6 md:grid-cols-2">{children}</div>;
}

type ChangeHandler = (
  e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
) => void;

function Input({
  label,
  name,
  value,
  onChange,
  type = "text",
  required = false,
  autoComplete = "off",
}: {
  label: string;
  name: string;
  value: string;
  onChange: ChangeHandler;
  type?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-stone-800">
        {label}
      </label>

      <input data-clarity-mask="true"
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        autoComplete={autoComplete}
        className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition focus:border-stone-500"
      />
    </div>
  );
}

function TextArea({
  label,
  name,
  value,
  onChange,
  rows,
  placeholder,
}: {
  label: string;
  name: string;
  value: string;
  onChange: ChangeHandler;
  rows: number;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-stone-800">
        {label}
      </label>

      <textarea data-clarity-mask="true"
        name={name}
        value={value}
        onChange={onChange}
        rows={rows}
        placeholder={placeholder}
        className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition focus:border-stone-500"
      />
    </div>
  );
}

function Select({
  label,
  name,
  value,
  onChange,
  options,
}: {
  label: string;
  name: string;
  value: string;
  onChange: ChangeHandler;
  options: string[];
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-stone-800">
        {label}



      </label>

      <select
        name={name}
        value={value}
        onChange={onChange}
        className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition focus:border-stone-500"
      >
        <option value="">Select one</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}


function MemberSignInRecovery({ message, checking, onContinue, onClose }: {
  message: string;
  checking: boolean;
  onContinue: () => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      aria-labelledby="member-sign-in-heading"
      className="m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-3xl border-0 bg-white p-6 text-stone-900 shadow-xl backdrop:bg-black/50 md:p-8"
    >
      <h2 data-clarity-unmask="true" id="member-sign-in-heading" className="text-2xl font-bold">Sign In to Save Your MyEMemorial</h2>
      <p data-clarity-unmask="true" className="mt-4 text-base leading-7">
        Keep this Builder tab open. Sign in or create an account in the new tab, then return here. Your entered information and selected photos will stay on this page.
      </p>
      <a data-clarity-unmask="true"
        href={`/login?mode=choice&redirect=${encodeURIComponent("/login?mode=builder-return")}`}
        target="_blank"
        rel="noopener"
        autoFocus
        className="mt-6 block rounded-full bg-stone-900 px-5 py-3 text-center text-base font-bold text-white"
      >Sign In or Create Account — Opens New Tab</a>
      <button data-clarity-unmask="true" type="button" onClick={() => void onContinue()} disabled={checking}
        className="mt-4 min-h-12 w-full rounded-full border border-stone-300 px-5 py-3 text-base font-bold disabled:opacity-50">
        {checking ? "Checking Sign-In…" : "I Have Signed In — Continue"}
      </button>
      {message && <p role="alert" className="mt-4 text-base text-red-700">{message}</p>}
      <button data-clarity-unmask="true" type="button" onClick={onClose} className="mt-4 min-h-12 w-full text-base underline">Keep Editing</button>
    </dialog>
  );
}
