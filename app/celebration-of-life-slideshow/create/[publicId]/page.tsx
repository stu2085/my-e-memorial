"use client";

import { purchaseCheckout } from "../../../components/purchaseCheckout";
import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useParams } from "next/navigation";
import MuxPlayer from "@mux/mux-player-react";
import { supabase } from "../../../lib/supabase";
import { rememberVerifiedPurchase } from "../../../../lib/purchase-tracking";
import CameraPhotoCapture from "../../../components/celebration-presentation/CameraPhotoCapture";
import CelebrationVideoRecorder from "../../../components/celebration-presentation/CelebrationVideoRecorder";
import ArrangePresentationSection from "../../../components/celebration-presentation/ArrangePresentationSection";
import BuilderMediaAccordion from "../../../components/celebration-presentation/BuilderMediaAccordion";
import { celebrationFonts, isCelebrationFont, type CelebrationFont } from "../../../lib/celebration-fonts";
import { presentationFontFamilies } from "../../../components/celebration-presentation/presentation-fonts";
import OfflineVideoSection from "../../../components/celebration-presentation/OfflineVideoSection";

type Presentation = {
  publicId: string;
  personName: string;
  customerEmail: string;
  birthDate: string | null;
  deathDate: string | null;
  featuredPhotoUrl: string | null;
  introTitle?: string;
  introMessage?: string;
  introFont?: CelebrationFont;
  introColor?: string;
  theme: string;
  status: string;
  paymentStatus: string;
  convertedMemorialId?: number | null;
};

type PresentationMusic = {
  id: number;
  source_type: "uploaded" | "youtube" | "library";
  source_url: string;
  storage_path?: string | null;
  title?: string | null;
  artist?: string | null;
  sort_order: number;
};

type PresentationItem = {
  id: number;
  item_type: "photo" | "video";
  photo_url: string | null;
  mux_asset_id?: string | null;
  mux_playback_id: string | null;
  caption: string;
  attribution: string;
  source: "creator" | "contributor";
  approval_status:
    | "pending"
    | "approved"
    | "rejected";
  sort_order: number;
  duration_seconds?: number | null;
};

const MAX_VIDEO_SIZE_BYTES =
  1000 * 1000 * 1000;

const MAX_VIDEO_SECONDS = 300;

export default function CelebrationPresentationBuilderPage() {
  const params =
    useParams<{
      publicId: string;
    }>();

  const publicId =
    params?.publicId || "";

  const photoInputRef =
    useRef<HTMLInputElement | null>(
      null
    );

  const videoInputRef =
    useRef<HTMLInputElement | null>(
      null
    );

  const musicInputRef =
    useRef<HTMLInputElement | null>(
      null
    );

  const [
    presentation,
    setPresentation,
  ] =
    useState<Presentation | null>(
      null
    );

  const [items, setItems] =
    useState<PresentationItem[]>(
      []
    );

  const [music, setMusic] =
    useState<PresentationMusic[]>(
      []
    );

  const [introTitle, setIntroTitle] = useState("Celebration of Life");
  const [introMessage, setIntroMessage] = useState("");
  const [openingScreenOpen, setOpeningScreenOpen] = useState(false);
  const [arrangePresentationOpen, setArrangePresentationOpen] = useState(false);
  const [introFont, setIntroFont] = useState<CelebrationFont>("classic");
  const [introColor, setIntroColor] = useState("#FDE68A");
  const [introSaving, setIntroSaving] = useState(false);
  const [introFeedback, setIntroFeedback] = useState("");
  const [introError, setIntroError] = useState("");
  const introInitializedRef = useRef(false);

  const [loading, setLoading] =
    useState(true);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState("");

  const [uploadingPhoto, setUploadingPhoto] =
    useState(false);

  const [uploadingVideo, setUploadingVideo] =
    useState(false);

  const [uploadingMusic, setUploadingMusic] =
    useState(false);

  // File-count progress is based on photos saved successfully, not estimated bytes.
  const [photoUploadProgress, setPhotoUploadProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [photoUploadResult, setPhotoUploadResult] = useState("");
  const [photoUploadError, setPhotoUploadError] = useState("");
  const [videoUploadStage, setVideoUploadStage] = useState<
    "uploading" | "processing" | null
  >(null);
  const [videoUploadResult, setVideoUploadResult] = useState("");
  const [videoUploadError, setVideoUploadError] = useState("");
  const [musicUploadProgress, setMusicUploadProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [musicUploadResult, setMusicUploadResult] = useState("");
  const [musicUploadError, setMusicUploadError] = useState("");

  const [movingItemId, setMovingItemId] =
    useState<number | null>(null);

  const [syncingFromMemorial, setSyncingFromMemorial] =
    useState(false);

  const [syncResultMessage, setSyncResultMessage] =
    useState("");

  const [syncResultIsError, setSyncResultIsError] =
    useState(false);

  const [photosOpen, setPhotosOpen] =
    useState(false);

  const [videosOpen, setVideosOpen] =
    useState(false);

  const [musicOpen, setMusicOpen] =
    useState(false);

  const accordionInitializedRef =
    useRef(false);

  const [
    cameraOpen,
    setCameraOpen,
  ] =
    useState(false);

  const [
    videoRecorderOpen,
    setVideoRecorderOpen,
  ] =
    useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] =
    useState("");

  const [
    statusMessage,
    setStatusMessage,
  ] =
    useState("");
const [showUpgradeOffer, setShowUpgradeOffer] =
  useState(false);
  const loadPresentation =
    useCallback(async () => {
      if (!publicId) {
        return;
      }

      try {
        setLoading(true);
        setErrorMessage("");

        const response =
          await fetch(
            `/api/celebration-presentations/${encodeURIComponent(
              publicId
            )}`,
            {
              method: "GET",
              credentials:
                "include",
              cache: "no-store",
            }
          );

        const result =
          await response.json();

        if (
          !response.ok ||
          !result?.presentation
        ) {
          throw new Error(
            result?.error ||
              "Your presentation could not be loaded."
          );
        }

        setPresentation(
          result.presentation as Presentation
        );
        if (!introInitializedRef.current) {
          const p = result.presentation as Presentation;
          setIntroTitle(p.introTitle || "Celebration of Life");
          setIntroMessage(p.introMessage || "");
          setIntroFont(isCelebrationFont(p.introFont) ? p.introFont : "classic");
          setIntroColor(p.introColor || "#FDE68A");
          introInitializedRef.current = true;
        }

        const loadedItems =
          (
            (result.items ||
              []) as PresentationItem[]
          )
            .filter(
              (item) =>
                item.approval_status ===
                "approved"
            )
            .sort(
              (a, b) =>
                (a.sort_order ?? 0) -
                (b.sort_order ?? 0)
            );

        const loadedMusic =
          (
            (result.music ||
              []) as PresentationMusic[]
          ).sort(
            (a, b) =>
              (a.sort_order ?? 0) -
              (b.sort_order ?? 0)
          );

        setItems(loadedItems);
        setMusic(loadedMusic);

        if (
          !accordionInitializedRef.current
        ) {
          const hasExistingMedia =
            loadedItems.length > 0 ||
            loadedMusic.length > 0;

          setPhotosOpen(
            !hasExistingMedia
          );
          setVideosOpen(false);
          setMusicOpen(false);

          accordionInitializedRef.current =
            true;
        }
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Your presentation could not be loaded."
        );
      } finally {
        setLoading(false);
      }
    }, [publicId]);

  useEffect(() => {
    void loadPresentation();
  }, [loadPresentation]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const sessionId = params.get("session_id");

    if (payment === "cancelled") {
      setStatusMessage("Payment was cancelled. You can continue editing your presentation.");
    }
    if (payment !== "success") return;

    setStatusMessage("Your payment is being confirmed. Your presentation will become active shortly.");

    if (sessionId) {
  void (async () => {
    try {
      const confirmationResponse = await fetch(
        `/api/celebration-presentations/${encodeURIComponent(publicId)}/confirm-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ sessionId }),
        }
      );

      const confirmationResult =
        await confirmationResponse.json();

      if (
        confirmationResponse.ok &&
        confirmationResult?.ok === true &&
        confirmationResult?.paymentStatus === "paid"
      ) {
        rememberVerifiedPurchase(confirmationResult, "departed");
      }
    } catch (confirmationError) {
      console.error(
        "CELEBRATION GOOGLE PURCHASE TRACKING ERROR:",
        confirmationError
      );
    }
  })();
}

    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      try {
        const response = await fetch(`/api/celebration-presentations/${encodeURIComponent(publicId)}`, { credentials: "include", cache: "no-store" });
        const result = await response.json();
        if (response.ok && result?.presentation?.paymentStatus === "paid") {
          setPresentation(result.presentation as Presentation);
          setStatusMessage(
  "Payment confirmed. Your presentation is active. Your private edit link is being emailed to you."
);

setShowUpgradeOffer(true);

window.clearInterval(timer);
        }
      } catch { /* Stripe webhook may still be processing. */ }
      if (attempts >= 15) window.clearInterval(timer);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [publicId]);

  async function startCheckout() {
    try {
      setStartingCheckout(true);
      setErrorMessage("");
      const response = await purchaseCheckout(`/api/celebration-presentations/${encodeURIComponent(publicId)}/checkout`, {
        method: "POST", credentials: "include",
      });
      if (!response) { setStartingCheckout(false); return; }
      const result = await response.json();
      if (!response.ok || !result?.url) throw new Error(result?.error || "Checkout could not be started.");
      window.location.assign(result.url);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Checkout could not be started.");
      setStartingCheckout(false);
    }
  }

  async function requestAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const response = await fetch(`/api/celebration-presentations/${encodeURIComponent(publicId)}/access-request`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: recoveryEmail }),
      });
      const result = await response.json();
      setRecoveryMessage(result?.message || "If this is the purchaser email, a private access link will arrive shortly.");
    } catch {
      setRecoveryMessage("The access request could not be sent. Please try again.");
    }
  }

  async function saveOpeningScreen() {
    if (introSaving || !publicId) return;
    setIntroSaving(true);
    setIntroFeedback("");
    setIntroError("");
    try {
      const response = await fetch(
        `/api/celebration-presentations/${encodeURIComponent(publicId)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ introTitle, introMessage, introFont, introColor }),
        }
      );
      const result = await response.json();
      if (!response.ok || !result?.presentation) {
        throw new Error(result?.error || "The opening screen could not be saved.");
      }
      setPresentation(result.presentation as Presentation);
      setIntroFeedback("Opening screen saved. A new Offline Copy will include these changes.");
    } catch (error) {
      setIntroError(error instanceof Error ? error.message : "The opening screen could not be saved.");
    } finally {
      setIntroSaving(false);
    }
  }

  const photoItems = items.filter(
    (item) =>
      item.item_type === "photo"
  );

  const videoItems = items.filter(
    (item) =>
      item.item_type === "video"
  );

  async function uploadOnePhoto(
    file: File
  ): Promise<string> {
    const ticketResponse =
      await fetch(
        `/api/celebration-presentations/${encodeURIComponent(
          publicId
        )}/photo-upload`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          credentials:
            "include",
          body: JSON.stringify({
            fileName: file.name,
            contentType:
              file.type ||
              "image/jpeg",
            fileSize:
              file.size,
          }),
        }
      );

    const ticket =
      await ticketResponse.json();

    if (
      !ticketResponse.ok ||
      !ticket?.path ||
      !ticket?.token
    ) {
      throw new Error(
        ticket?.error ||
          "This photo could not be uploaded."
      );
    }

    const {
      error: uploadError,
    } =
      await supabase.storage
        .from(
          ticket.bucket ||
            "memorial-photos"
        )
        .uploadToSignedUrl(
          ticket.path,
          ticket.token,
          file,
          {
            contentType:
              file.type ||
              "image/jpeg",
            cacheControl:
              "3600",
          }
        );

    if (uploadError) {
      throw uploadError;
    }

    const itemResponse =
      await fetch(
        `/api/celebration-presentations/${encodeURIComponent(
          publicId
        )}/items`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          credentials:
            "include",
          body: JSON.stringify({
            storagePath:
              ticket.path,
          }),
        }
      );

    const itemResult =
      await itemResponse.json();

    if (!itemResponse.ok) {
      throw new Error(
        itemResult?.error ||
          "The photo could not be added."
      );
    }

    const photoUrl = String(
      itemResult?.item?.photo_url || ""
    ).trim();

    if (!photoUrl) {
      throw new Error(
        "The uploaded photo could not be prepared for the presentation."
      );
    }

    return photoUrl;
  }

  async function saveFeaturedPhoto(
    featuredPhotoUrl: string
  ) {
    const response = await fetch(
      `/api/celebration-presentations/${encodeURIComponent(
        publicId
      )}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          featuredPhotoUrl,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result?.error ||
          "The featured photo could not be saved."
      );
    }

    setPresentation((current) =>
      current
        ? {
            ...current,
            featuredPhotoUrl:
              featuredPhotoUrl || null,
          }
        : current
    );
  }

  async function selectFeaturedPhoto(
    featuredPhotoUrl: string
  ) {
    try {
      setErrorMessage("");
      setStatusMessage("");

      await saveFeaturedPhoto(
        featuredPhotoUrl
      );

      setStatusMessage(
        "Featured photo selected."
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The featured photo could not be saved."
      );
    }
  }

  async function handlePhotos(
    files: File[]
  ) {
    if (!publicId || files.length === 0) return;

    let uploadedCount = 0;
    setUploadingPhoto(true);
    setPhotoUploadProgress({ completed: 0, total: files.length });
    setPhotoUploadResult("");
    setPhotoUploadError("");
    setErrorMessage("");
    setStatusMessage("");

    try {
      let firstUploadedPhotoUrl = "";

      for (const file of files) {
        const photoUrl = await uploadOnePhoto(file);
        uploadedCount += 1;
        setPhotoUploadProgress({ completed: uploadedCount, total: files.length });

        if (!firstUploadedPhotoUrl) {
          firstUploadedPhotoUrl = photoUrl;
        }
      }

      if (!presentation?.featuredPhotoUrl && firstUploadedPhotoUrl) {
        await saveFeaturedPhoto(firstUploadedPhotoUrl);
      }

      await loadPresentation();
      const message = files.length === 1
        ? "Upload complete! Your photo has been saved."
        : `Upload complete! All ${files.length} photos have been saved.`;
      setPhotoUploadResult(message);
      setStatusMessage(message);
    } catch (error) {
      const detail = error instanceof Error
        ? error.message
        : "The photo could not be uploaded.";
      const partial = uploadedCount > 0
        ? `${uploadedCount} of ${files.length} photos were uploaded. `
        : "";
      const message = `${partial}${detail} Please check your photos before trying again to avoid duplicates.`;
      setPhotoUploadError(message);
      setErrorMessage(message);
      throw error;
    } finally {
      setUploadingPhoto(false);
      setPhotoUploadProgress(null);
    }
  }

  function handlePhotoChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selected =
      Array.from(
        event.target.files || []
      );

    event.target.value = "";

    void handlePhotos(
      selected
    ).catch(() => {
      // Error is already displayed.
    });
  }

  async function getVideoDuration(
    file: File
  ) {
    return await new Promise<number>(
      (resolve, reject) => {
        const video =
          document.createElement(
            "video"
          );

        const url =
          URL.createObjectURL(file);

        video.preload = "metadata";

        video.onloadedmetadata =
          () => {
            URL.revokeObjectURL(
              url
            );

            if (
              !Number.isFinite(
                video.duration
              ) ||
              video.duration <= 0
            ) {
              reject(
                new Error(
                  "Could not read the video length."
                )
              );
              return;
            }

            resolve(video.duration);
          };

        video.onerror = () => {
          URL.revokeObjectURL(
            url
          );

          reject(
            new Error(
              "Could not read the video."
            )
          );
        };

        video.src = url;
        video.load();
      }
    );
  }

  async function uploadVideo(
    file: File,
    knownDuration?: number
  ) {
    if (
      file.size >
      MAX_VIDEO_SIZE_BYTES
    ) {
      throw new Error(
        "Videos must be 1 GB or smaller."
      );
    }

    const durationSeconds =
      knownDuration &&
      knownDuration > 0
        ? knownDuration
        : await getVideoDuration(
            file
          );

    if (
      durationSeconds >
      MAX_VIDEO_SECONDS
    ) {
      throw new Error(
        "Videos must be 5 minutes or less."
      );
    }

    const uploadResponse =
      await fetch(
        `/api/celebration-presentations/${encodeURIComponent(
          publicId
        )}/video-upload`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          credentials:
            "include",
          body: JSON.stringify({
            fileName: file.name,
            contentType:
              file.type ||
              "video/mp4",
            fileSize:
              file.size,
            durationSeconds,
          }),
        }
      );

    const uploadResult =
      await uploadResponse.json();

    if (
      !uploadResponse.ok ||
      !uploadResult?.uploadUrl ||
      !uploadResult?.uploadId
    ) {
      throw new Error(
        uploadResult?.error ||
          "The video upload could not be started."
      );
    }

    const muxResponse =
      await fetch(
        uploadResult.uploadUrl,
        {
          method: "PUT",
          headers: {
            "Content-Type":
              file.type ||
              "application/octet-stream",
          },
          body: file,
        }
      );

    if (!muxResponse.ok) {
      throw new Error(
        "The video upload failed."
      );
    }

    // The file has reached Mux; encoding/registration can still take time.
    setVideoUploadStage("processing");

    for (
      let attempt = 0;
      attempt < 60;
      attempt += 1
    ) {
      await new Promise(
        (resolve) =>
          setTimeout(
            resolve,
            2000
          )
      );

      const playbackResponse =
        await fetch(
          `/api/celebration-presentations/${encodeURIComponent(
            publicId
          )}/video-playback`,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            credentials:
              "include",
            body:
              JSON.stringify({
                uploadId:
                  uploadResult.uploadId,
              }),
          }
        );

      const playbackResult =
        await playbackResponse.json();

      if (
        playbackResponse.ok &&
        playbackResult?.item
      ) {
        return;
      }

      if (
        playbackResponse.status !==
        202
      ) {
        throw new Error(
          playbackResult?.error ||
            "The video could not be prepared for playback."
        );
      }
    }

    throw new Error(
      "Video processing is taking longer than expected. Please try again in a few minutes."
    );
  }

  async function handleVideo(
    file: File,
    knownDuration?: number
  ) {
    setUploadingVideo(true);
    setVideoUploadStage("uploading");
    setVideoUploadResult("");
    setVideoUploadError("");
    setErrorMessage("");
    setStatusMessage("");

    try {
      await uploadVideo(file, knownDuration);
      await loadPresentation();
      setVideoUploadResult("Upload complete! Your video is ready and saved.");
      setStatusMessage("Video added.");
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : "The video could not be uploaded.";
      setVideoUploadError(message);
      setErrorMessage(message);
      throw error;
    } finally {
      setUploadingVideo(false);
      setVideoUploadStage(null);
    }
  }

  function handleVideoChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file =
      event.target.files?.[0];

    event.target.value = "";

    if (!file) {
      return;
    }

    void handleVideo(
      file
    ).catch(() => {
      // Error is already displayed.
    });
  }

  async function uploadMusic(
    file: File
  ) {
    const allowedExtensions =
      ["mp3", "m4a", "aac", "wav"];

    const extension =
      file.name
        .split(".")
        .pop()
        ?.toLowerCase() || "";

    if (
      !file.type.startsWith("audio/") &&
      !allowedExtensions.includes(
        extension
      )
    ) {
      throw new Error(
        "Please choose an MP3, M4A, AAC, or WAV audio file."
      );
    }

    const ticketResponse =
      await fetch(
        `/api/celebration-presentations/${encodeURIComponent(
          publicId
        )}/music-upload`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          credentials:
            "include",
          body: JSON.stringify({
            fileName: file.name,
            contentType:
              file.type ||
              "audio/mpeg",
            fileSize:
              file.size,
          }),
        }
      );

    const ticket =
      await ticketResponse.json();

    if (
      !ticketResponse.ok ||
      !ticket?.path ||
      !ticket?.token
    ) {
      throw new Error(
        ticket?.error ||
          "The music upload could not be started."
      );
    }

    const {
      error: uploadError,
    } =
      await supabase.storage
        .from(
          ticket.bucket ||
            "memorial-audio"
        )
        .uploadToSignedUrl(
          ticket.path,
          ticket.token,
          file,
          {
            contentType:
              file.type ||
              "audio/mpeg",
            cacheControl:
              "3600",
          }
        );

    if (uploadError) {
      throw uploadError;
    }

    const title =
      file.name.replace(
        /\.[^.]+$/,
        ""
      );

    const finalizeResponse =
      await fetch(
        `/api/celebration-presentations/${encodeURIComponent(
          publicId
        )}/music`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          credentials:
            "include",
          body: JSON.stringify({
            storagePath:
              ticket.path,
            title,
          }),
        }
      );

    const finalizeResult =
      await finalizeResponse.json();

    if (!finalizeResponse.ok) {
      throw new Error(
        finalizeResult?.error ||
          "The music could not be added."
      );
    }
  }

  function handleMusicChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (selected.length === 0) return;

    void (async () => {
      let completed = 0;
      setUploadingMusic(true);
      setMusicUploadProgress({ completed: 0, total: selected.length });
      setMusicUploadResult("");
      setMusicUploadError("");
      setErrorMessage("");
      setStatusMessage("");

      try {
        for (const file of selected) {
          await uploadMusic(file);
          completed += 1;
          setMusicUploadProgress({ completed, total: selected.length });
        }

        await loadPresentation();
        const message = selected.length === 1
          ? "Upload complete! Your music has been saved."
          : `Upload complete! All ${selected.length} music files have been saved.`;
        setMusicUploadResult(message);
        setStatusMessage(message);
      } catch (error) {
        const detail = error instanceof Error
          ? error.message
          : "The music could not be uploaded.";
        const partial = completed > 0
          ? `${completed} of ${selected.length} music files were saved. `
          : "";
        const message = `${partial}${detail} Check your music list before trying again to avoid duplicates.`;
        setMusicUploadError(message);
        setErrorMessage(message);
        // The previously successful tracks remain saved even when a later one fails.
        await loadPresentation();
      } finally {
        setUploadingMusic(false);
        setMusicUploadProgress(null);
      }
    })();
  }

  async function removeMusic(
    musicId: number
  ) {
    const confirmed =
      window.confirm(
        "Remove this music from the presentation?"
      );

    if (!confirmed) {
      return;
    }

    try {
      setErrorMessage("");
      setStatusMessage("");

      const response =
        await fetch(
          `/api/celebration-presentations/${encodeURIComponent(
            publicId
          )}/music`,
          {
            method:
              "DELETE",
            headers: {
              "Content-Type":
                "application/json",
            },
            credentials:
              "include",
            body:
              JSON.stringify({
                musicId,
              }),
          }
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "The music could not be removed."
        );
      }

      setMusic(
        (previous) =>
          previous.filter(
            (item) =>
              item.id !==
              musicId
          )
      );

      setStatusMessage(
        "Music removed."
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The music could not be removed."
      );
    }
  }

  async function saveCaption(
    itemId: number,
    caption: string
  ) {
    try {
      setErrorMessage("");

      const response =
        await fetch(
          `/api/celebration-presentations/${encodeURIComponent(
            publicId
          )}/items`,
          {
            method:
              "PATCH",
            headers: {
              "Content-Type":
                "application/json",
            },
            credentials:
              "include",
            body:
              JSON.stringify({
                itemId,
                caption,
              }),
          }
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "The caption could not be saved."
        );
      }

      setItems((previous) =>
        previous.map((item) =>
          item.id === itemId
            ? {
                ...item,
                caption: String(caption).trim().slice(0, 35),
              }
            : item
        )
      );

      setStatusMessage(
        "Caption saved."
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The caption could not be saved."
      );
    }
  }

  function applySavedOrder(orderedItemIds: number[]) {
    const positionMap = new Map(orderedItemIds.map((id, index) => [id, index]));
    setItems((previous) =>
      previous.length === orderedItemIds.length &&
      previous.every((item) => positionMap.has(item.id))
        ? [...previous]
            .sort((a, b) => (positionMap.get(a.id) ?? 0) - (positionMap.get(b.id) ?? 0))
            .map((item, index) => ({ ...item, sort_order: index }))
        : previous
    );
  }

  async function saveOrderChange(
    action: { action: "move"; itemId: number; direction: "earlier" | "later" } |
            { action: "reorder"; orderedItemIds: number[]; itemId: number }
  ) {
    if (movingItemId !== null) return;
    try {
      setMovingItemId(action.itemId);
      setErrorMessage("");
      setStatusMessage("");
      const response = await fetch(
        `/api/celebration-presentations/${encodeURIComponent(publicId)}/items`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(action),
        }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result?.error || "The presentation order could not be saved.");
      }
      const orderedItemIds = Array.isArray(result?.orderedItemIds)
        ? result.orderedItemIds.map((value: unknown) => Number(value))
        : [];
      if (
        orderedItemIds.length !== items.length ||
        new Set(orderedItemIds).size !== items.length ||
        !items.every((item) => orderedItemIds.includes(item.id))
      ) {
        await loadPresentation();
      } else {
        applySavedOrder(orderedItemIds);
      }
      setStatusMessage("Presentation order saved.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "The presentation order could not be saved."
      );
      // Refresh from the database so a failed request cannot show a misleading order.
      await loadPresentation();
    } finally {
      setMovingItemId(null);
    }
  }

  async function moveItem(itemId: number, direction: "earlier" | "later") {
    await saveOrderChange({ action: "move", itemId, direction });
  }

  async function reorderItems(orderedItemIds: number[], movedItemId: number) {
    await saveOrderChange({ action: "reorder", itemId: movedItemId, orderedItemIds });
  }

  async function removeItem(
    itemId: number,
    itemType: "photo" | "video"
  ) {
    const confirmed =
      window.confirm(
        `Remove this ${itemType} from the presentation?`
      );

    if (!confirmed) {
      return;
    }

    try {
      setErrorMessage("");
      setStatusMessage("");

      const response =
        await fetch(
          `/api/celebration-presentations/${encodeURIComponent(
            publicId
          )}/items`,
          {
            method:
              "DELETE",
            headers: {
              "Content-Type":
                "application/json",
            },
            credentials:
              "include",
            body:
              JSON.stringify({
                itemId,
              }),
          }
        );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
            `The ${itemType} could not be removed.`
        );
      }

      setItems(
        (previous) =>
          previous.filter(
            (item) =>
              item.id !==
              itemId
          )
      );

      setStatusMessage(
        `${
          itemType === "photo"
            ? "Photo"
            : "Video"
        } removed.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The item could not be removed."
      );
    }
  }


  async function updateFromMyEMemorial() {
    if (
      syncingFromMemorial ||
      !presentation?.convertedMemorialId
    ) {
      return;
    }

    try {
      setSyncingFromMemorial(true);
      setErrorMessage("");
      setStatusMessage("");
      setSyncResultMessage("");
      setSyncResultIsError(false);

      const response = await fetch(
        `/api/celebration-presentations/${encodeURIComponent(
          publicId
        )}/sync-from-memorial`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
            "The Presentation could not be updated from MyEMemorial."
        );
      }

      await loadPresentation();

      setSyncResultIsError(false);
      setSyncResultMessage(
        result?.message ||
          "Celebration of Life Presentation update complete."
      );
    } catch (error) {
      setSyncResultIsError(true);
      setSyncResultMessage(
        error instanceof Error
          ? error.message
          : "The Celebration of Life Presentation could not be updated from MyEMemorial."
      );
    } finally {
      setSyncingFromMemorial(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-stone-50 px-4 py-10">
        <p className="text-center text-base font-semibold text-stone-700">
          Loading...
        </p>
      </main>
    );
  }

  if (
    errorMessage &&
    !presentation
  ) {
    return (
      <main className="min-h-screen bg-stone-50 px-4 py-10">
        <div className="mx-auto max-w-xl rounded-3xl bg-white p-7 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-stone-900">
            Celebration of Life Presentation
          </h1>

          <p className="mt-4 text-base text-red-700">
            {errorMessage}
          </p>
          <form onSubmit={(event) => void requestAccess(event)} className="mt-6 text-left">
            <label htmlFor="recovery-email" className="block text-base font-semibold text-stone-900">Purchased this presentation? Request a private edit link</label>
            <input id="recovery-email" type="email" required value={recoveryEmail}
              onChange={(event) => setRecoveryEmail(event.target.value)} placeholder="Purchaser email"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 text-base" />
            <button type="submit" className="mt-3 min-h-12 rounded-full bg-[#244f40] px-5 py-2 text-base font-bold text-white">Email My Edit Link</button>
            {recoveryMessage && <p role="status" className="mt-3 text-base text-stone-700">{recoveryMessage}</p>}
          </form>
        </div>
      </main>
    );
  }

  return (
    <>
      <main
        className="min-h-screen px-4 py-8 sm:py-12"
        style={{
          backgroundImage:
            "linear-gradient(rgba(250,247,238,0.22), rgba(250,247,238,0.30)), url('/Images/celebration-builder-background.png')",
          backgroundSize: "cover",
          backgroundPosition: "center top",
          backgroundAttachment: "fixed",
        }}
      >
        <div className="mx-auto w-full max-w-5xl">
          <div className="text-center">
            <p className="text-base font-semibold uppercase tracking-[0.22em] text-[#294b3f]">
              Celebration of Life Presentation
            </p>

            <div
              aria-hidden="true"
              className="mx-auto mt-3 flex w-40 items-center justify-center gap-3 text-[#9b7943]"
            >
              <span className="h-px flex-1 bg-[#b99a68]" />
              <span className="text-lg">♥</span>
              <span className="h-px flex-1 bg-[#b99a68]" />
            </div>

            <h1 className="mt-3 font-serif text-4xl font-bold text-[#173a31] drop-shadow-[0_1px_0_rgba(255,255,255,0.7)] sm:text-5xl">
              {presentation?.personName}
            </h1>

            <p className="mt-2 font-serif text-xl italic text-[#8d6c3f] sm:text-2xl">
              A Life Well Remembered
            </p>

            <p className="mt-3 text-base font-semibold text-[#587667]">
              Media and order changes save as you work. Use Save Opening Screen for title and dedication edits.
            </p>
          </div>

          {presentation?.paymentStatus !== "paid" ? (
            <div className="mt-7 rounded-2xl border border-[#d6c29b] bg-white/90 p-5 text-center shadow-sm">
              <p className="text-base font-semibold text-[#173a31]">One-time purchase: $29.95 · Hosted for 60 days</p>
              <p className="mt-2 text-base text-stone-700">You can create and preview your presentation now. Purchase to activate the shareable presentation.</p>
              <p className="mt-2 text-base text-stone-700">You will receive a single-use $29.95 code to credit this purchase toward a new Basic, Plus, or Premium MyEMemorial.</p>
              <button type="button" onClick={() => void startCheckout()} disabled={startingCheckout}
                className="mt-4 min-h-14 rounded-full bg-[#244f40] px-7 py-3 text-lg font-bold text-white disabled:opacity-60">
                {startingCheckout ? "Opening checkout..." : "Purchase Presentation"}
              </button>
            </div>
          ) : (
            <div className="mt-7 rounded-2xl border border-[#b5ccba] bg-[#f4faf2] px-5 py-5 text-center">
              <p className="text-base font-semibold text-[#173a31]">
                {presentation.convertedMemorialId
                  ? "Purchased · Preserved with your paid MyEMemorial."
                  : "Purchased · Your shareable presentation is active for 60 days."}
              </p>
            </div>
          )}



          <nav aria-label="Presentation builder sections" className="mt-5 flex flex-wrap justify-center gap-2">
            <a className="rounded-full border border-[#cdbf9f] bg-white px-4 py-2 font-semibold text-[#173a31] hover:bg-[#f6f3ea]" href="#opening-screen" onClick={() => setOpeningScreenOpen(true)}>Opening Screen</a>
            <a className="rounded-full border border-[#cdbf9f] bg-white px-4 py-2 font-semibold text-[#173a31] hover:bg-[#f6f3ea]" href="#presentation-media">Photos, Videos, and Music</a>
            <a className="rounded-full border border-[#cdbf9f] bg-white px-4 py-2 font-semibold text-[#173a31] hover:bg-[#f6f3ea]" href="#arrange-presentation" onClick={() => setArrangePresentationOpen(true)}>Arrange Presentation</a>
            {presentation?.paymentStatus === "paid" && presentation.status === "active" && (
              <a className="rounded-full border border-[#cdbf9f] bg-white px-4 py-2 font-semibold text-[#173a31] hover:bg-[#f6f3ea]" href="#watch-save-share">Watch, Save, or Share</a>
            )}
          </nav>

          {presentation?.convertedMemorialId && (
            <div className="mt-7 rounded-2xl border border-[#b7c8c0] bg-white/90 px-5 py-5 text-center shadow-sm">
              <h2 className="font-serif text-2xl font-bold text-[#173a31]">
                Update Celebration of Life Presentation Video
              </h2>
              <p className="mx-auto mt-2 max-w-3xl text-base leading-7 text-stone-700">
                Bring in new photos, videos, revised captions, approved family
                contributions, and favorite music from this MyEMemorial. Your
                current Presentation order stays the same, and new items are
                added to the end so you can arrange them where you want.
              </p>
              <button
                type="button"
                onClick={() => void updateFromMyEMemorial()}
                disabled={
                  syncingFromMemorial ||
                  uploadingPhoto ||
                  uploadingVideo ||
                  uploadingMusic
                }
                className="mt-4 min-h-12 rounded-full bg-[#244f40] px-6 py-3 text-base font-bold text-white transition hover:bg-[#193b30] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {syncingFromMemorial
                  ? "Updating Celebration of Life Presentation Video..."
                  : "Update Celebration of Life Presentation Video"}
              </button>

              {syncResultMessage && (
                <p
                  className={`mt-4 rounded-xl px-4 py-3 text-base font-semibold ${
                    syncResultIsError
                      ? "bg-red-50 text-red-700"
                      : "bg-green-50 text-green-800"
                  }`}
                  role={syncResultIsError ? "alert" : "status"}
                  aria-live="polite"
                >
                  {syncResultMessage}
                </p>
              )}
            </div>
          )}

          <div id="opening-screen" className="mt-8">
            <BuilderMediaAccordion
              title="Opening Screen"
              open={openingScreenOpen}
              onToggle={() => setOpeningScreenOpen((open) => !open)}
            >
              <p className="mt-2 text-base text-stone-700">Personalize the first five seconds of your presentation. Storybook, Typewriter, and Bold also style the closing screen.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block text-base font-semibold text-stone-800">
                  Opening title
                  <input type="text" maxLength={60} value={introTitle} onChange={(event) => { setIntroTitle(event.target.value); setIntroFeedback(""); }}
                    className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 font-normal text-stone-900" />
                </label>
                <label className="block text-base font-semibold text-stone-800">
                  Title and dedication font
                  <select value={introFont} onChange={(event) => { setIntroFont(event.target.value as CelebrationFont); setIntroFeedback(""); }}
                    className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 font-normal text-stone-900">
                    {Object.entries(celebrationFonts).map(([value, font]) => (
                      <option key={value} value={value}>{font.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-base font-semibold text-stone-800 sm:col-span-2">
                  Personal dedication or message (optional, maximum 140 characters)
                  <textarea value={introMessage} maxLength={140} rows={2}
                    onChange={(event) => { setIntroMessage(event.target.value); setIntroFeedback(""); }}
                    className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 font-normal text-stone-900"
                    placeholder="Forever in our hearts" />
                </label>
                <label className="block text-base font-semibold text-stone-800">
                  Text color
                  <select value={introColor} onChange={(event) => { setIntroColor(event.target.value); setIntroFeedback(""); }}
                    className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 font-normal text-stone-900">
                    <option value="#FDE68A">Soft gold</option>
                    <option value="#FFFFFF">White</option>
                    <option value="#BAE6FD">Pale blue</option>
                    <option value="#FBCFE8">Soft pink</option>
                  </select>
                </label>
              </div>
              <div className="mx-auto mt-5 flex min-h-64 max-w-xl flex-col items-center justify-center gap-3 rounded-xl bg-black px-6 py-8 text-center">
                <p className="text-xl font-bold uppercase tracking-wide sm:text-2xl" style={{ color: introColor, fontFamily: presentationFontFamilies[introFont] }}>{introTitle || "Celebration of Life"}</p>
                {presentation?.featuredPhotoUrl && <img src={presentation.featuredPhotoUrl} alt="Featured photo preview" className="h-28 w-24 rounded-lg object-cover" />}
                <p className="text-2xl font-semibold text-white">{presentation?.personName}</p>
                {(presentation?.birthDate || presentation?.deathDate) && <p className="text-sm text-amber-100">{[presentation?.birthDate?.slice(0, 4), presentation?.deathDate?.slice(0, 4)].filter(Boolean).join(" – ")}</p>}
                {introMessage && <p className="whitespace-pre-line text-base" style={{ color: introColor, fontFamily: presentationFontFamilies[introFont] }}>{introMessage}</p>}
              </div>
              <p className="mt-2 text-center text-sm text-stone-600">Preview of your opening screen</p>
              <button type="button" onClick={() => void saveOpeningScreen()} disabled={introSaving}
                className="mt-5 min-h-12 rounded-full bg-[#244f40] px-6 py-3 text-base font-bold text-white disabled:opacity-60">
                {introSaving ? "Saving opening screen…" : "Save Opening Screen"}
              </button>
              {introFeedback && <p role="status" className="mt-3 text-base font-semibold text-green-800">{introFeedback}</p>}
              {introError && <p role="alert" className="mt-3 text-base font-semibold text-red-700">{introError}</p>}
            </BuilderMediaAccordion>
          </div>

          <section id="presentation-media" className="mt-4 space-y-3">
            <h2 className="font-serif text-2xl font-bold text-[#173a31]">Photos, Videos, and Music</h2>
            <BuilderMediaAccordion
              title="Photos"
              icon="photo"
              count={photoItems.length}
              open={photosOpen}
              onToggle={() =>
                setPhotosOpen(
                  (current) => !current
                )
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    photoInputRef.current?.click()
                  }
                  disabled={
                    uploadingPhoto ||
                    uploadingVideo ||
                    uploadingMusic
                  }
                  className="min-h-16 rounded-2xl bg-[#244f40] px-5 py-4 text-lg font-bold text-white shadow-sm transition hover:bg-[#193b30] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploadingPhoto ? "Uploading Photos…" : "Add Photos"}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCameraOpen(true)
                  }
                  disabled={
                    uploadingPhoto ||
                    uploadingVideo ||
                    uploadingMusic
                  }
                  className="min-h-16 rounded-2xl border-2 border-[#cfc9bd] bg-white px-5 py-4 text-lg font-bold text-[#173a31] transition hover:bg-[#f8f6ef] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Take a Photo
                </button>
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoChange}
                className="hidden"
              />

              {(uploadingPhoto || photoUploadResult || photoUploadError) && (
                <div
                  role={photoUploadError ? "alert" : "status"}
                  aria-live="polite"
                  aria-atomic="true"
                  className={`mt-4 rounded-xl border px-4 py-3 text-base font-semibold ${
                    photoUploadError
                      ? "border-red-200 bg-red-50 text-red-800"
                      : uploadingPhoto
                        ? "border-sky-200 bg-sky-50 text-sky-900"
                        : "border-green-200 bg-green-50 text-green-800"
                  }`}
                >
                  {uploadingPhoto && photoUploadProgress ? (
                    <>
                      <p>Uploading your photos… {photoUploadProgress.completed} of {photoUploadProgress.total} saved.</p>
                      <div
                        role="progressbar"
                        aria-label="Photo uploads saved"
                        aria-valuemin={0}
                        aria-valuemax={photoUploadProgress.total}
                        aria-valuenow={photoUploadProgress.completed}
                        className="mt-2 h-2 overflow-hidden rounded-full bg-sky-100"
                      >
                        <div
                          className="h-full rounded-full bg-[#244f40] transition-all duration-200"
                          style={{ width: `${(photoUploadProgress.completed / photoUploadProgress.total) * 100}%` }}
                        />
                      </div>
                      <p className="mt-2 text-sm font-normal">Please keep this page open until the upload finishes. The bar shows files saved, not bytes transferred.</p>
                    </>
                  ) : (
                    <p>{photoUploadError || photoUploadResult}</p>
                  )}
                </div>
              )}

              {photoItems.length === 0 ? (
                <p className="mt-6 text-center text-base text-stone-500">
                  No photos yet.
                </p>
              ) : (
                <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {photoItems.map(
                    (item, index) => (
                      <div
                        key={item.id}
                        className="overflow-hidden rounded-2xl border border-[#dfdad0] bg-white shadow-sm"
                      >
                        {item.photo_url && (
                          <div className="relative">
                            <img
                              src={item.photo_url}
                              alt={`Photo ${
                                index + 1
                              }`}
                              className="aspect-square w-full object-cover"
                            />

                            {presentation?.featuredPhotoUrl ===
                              item.photo_url && (
                              <span className="absolute left-2 top-2 rounded-full bg-[#244f40] px-3 py-1 text-sm font-bold text-white shadow-md">
                                Featured Photo
                              </span>
                            )}
                          </div>
                        )}

                        <div className="p-3">
                          {item.photo_url &&
                            presentation?.featuredPhotoUrl !==
                              item.photo_url && (
                              <button
                                type="button"
                                onClick={() =>
                                  void selectFeaturedPhoto(
                                    item.photo_url || ""
                                  )
                                }
                                className="mb-3 min-h-11 w-full rounded-xl border-2 border-[#587667] bg-[#eef4f0] px-3 py-2 text-base font-bold text-[#173a31] transition hover:bg-[#dfe8e2]"
                              >
                                Make Featured Photo
                              </button>
                            )}

                          <label className="block text-base font-semibold text-stone-800">
                            Caption{" "}
                            <span className="font-normal text-stone-500">
                              (optional)
                            </span>
                          </label>

                          <input
                            type="text"
                            maxLength={35}
                            defaultValue={
                              item.caption || ""
                            }
                            onBlur={(event) => {
                              void saveCaption(
                                item.id,
                                event.target.value
                              );
                            }}
                            className="mt-2 w-full rounded-xl border border-[#d2ccc1] bg-white px-3 py-2 text-base text-stone-900 outline-none focus:border-[#587667] focus:ring-2 focus:ring-[#dfe8e2]"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              void removeItem(
                                item.id,
                                "photo"
                              )
                            }
                            className="mt-3 min-h-11 w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-base font-bold text-red-700 transition hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </BuilderMediaAccordion>

            <BuilderMediaAccordion
              title="Videos"
              icon="video"
              count={videoItems.length}
              open={videosOpen}
              onToggle={() =>
                setVideosOpen(
                  (current) => !current
                )
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    videoInputRef.current?.click()
                  }
                  disabled={
                    uploadingPhoto ||
                    uploadingVideo ||
                    uploadingMusic
                  }
                  className="min-h-16 rounded-2xl bg-[#244f40] px-5 py-4 text-lg font-bold text-white shadow-sm transition hover:bg-[#193b30] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploadingVideo ? "Uploading Video…" : "Upload a Video"}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setVideoRecorderOpen(true)
                  }
                  disabled={
                    uploadingPhoto ||
                    uploadingVideo ||
                    uploadingMusic
                  }
                  className="min-h-16 rounded-2xl border-2 border-[#cfc9bd] bg-white px-5 py-4 text-lg font-bold text-[#173a31] transition hover:bg-[#f8f6ef] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Record a Video
                </button>
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={handleVideoChange}
                className="hidden"
              />

              {(uploadingVideo || videoUploadResult || videoUploadError) && (
                <div
                  role={videoUploadError ? "alert" : "status"}
                  aria-live="polite"
                  aria-atomic="true"
                  className={`mt-4 rounded-xl border px-4 py-3 text-base font-semibold ${
                    videoUploadError
                      ? "border-red-200 bg-red-50 text-red-800"
                      : uploadingVideo
                        ? "border-sky-200 bg-sky-50 text-sky-900"
                        : "border-green-200 bg-green-50 text-green-800"
                  }`}
                >
                  {uploadingVideo ? (
                    <>
                      <p>{videoUploadStage === "processing"
                        ? "Video uploaded. Processing your video for playback…"
                        : "Uploading your video…"}</p>
                      <p className="mt-2 text-sm font-normal">Please keep this page open until your video is ready. Processing may take a few minutes.</p>
                    </>
                  ) : (
                    <p>{videoUploadError || videoUploadResult}</p>
                  )}
                </div>
              )}

              {videoItems.length === 0 ? (
                <p className="mt-6 text-center text-base text-stone-500">
                  No videos yet.
                </p>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                  {videoItems.map(
                    (item, index) => (
                      <div
                        key={item.id}
                        className="overflow-hidden rounded-2xl border border-[#dfdad0] bg-white shadow-sm"
                      >
                        {item.mux_playback_id && (
                          <div className="aspect-video bg-black">
                            <MuxPlayer
                              playbackId={
                                item.mux_playback_id
                              }
                              metadata={{
                                video_title: `Video ${
                                  index + 1
                                }`,
                              }}
                              className="h-full w-full"
                            />
                          </div>
                        )}

                        <div className="p-4">
                          <label className="block text-base font-semibold text-stone-800">
                            Caption{" "}
                            <span className="font-normal text-stone-500">
                              (optional)
                            </span>
                          </label>

                          <input
                            type="text"
                            maxLength={35}
                            defaultValue={
                              item.caption || ""
                            }
                            onBlur={(event) => {
                              void saveCaption(
                                item.id,
                                event.target.value
                              );
                            }}
                            className="mt-2 w-full rounded-xl border border-[#d2ccc1] bg-white px-3 py-2 text-base text-stone-900 outline-none focus:border-[#587667] focus:ring-2 focus:ring-[#dfe8e2]"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              void removeItem(
                                item.id,
                                "video"
                              )
                            }
                            className="mt-3 min-h-11 w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-base font-bold text-red-700 transition hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </BuilderMediaAccordion>

            <BuilderMediaAccordion
              title="Music"
              icon="music"
              count={music.length}
              open={musicOpen}
              onToggle={() =>
                setMusicOpen(
                  (current) => !current
                )
              }
            >
              <button
                type="button"
                onClick={() =>
                  musicInputRef.current?.click()
                }
                disabled={
                  uploadingPhoto ||
                  uploadingVideo ||
                  uploadingMusic ||
                  music.length >= 5
                }
                className="min-h-16 w-full rounded-2xl bg-[#244f40] px-5 py-4 text-lg font-bold text-white shadow-sm transition hover:bg-[#193b30] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploadingMusic ? "Uploading Music…" : "Add Music"}
              </button>

              <input
                ref={musicInputRef}
                type="file"
                accept=".mp3,.m4a,.aac,.wav,audio/*"
                multiple
                onChange={handleMusicChange}
                className="hidden"
              />

              {(uploadingMusic || musicUploadResult || musicUploadError) && (
                <div
                  role={musicUploadError ? "alert" : "status"}
                  aria-live="polite"
                  aria-atomic="true"
                  className={`mt-4 rounded-xl border px-4 py-3 text-base font-semibold ${
                    musicUploadError
                      ? "border-red-200 bg-red-50 text-red-800"
                      : uploadingMusic
                        ? "border-sky-200 bg-sky-50 text-sky-900"
                        : "border-green-200 bg-green-50 text-green-800"
                  }`}
                >
                  {uploadingMusic && musicUploadProgress ? (
                    <>
                      <p>Uploading your music… {musicUploadProgress.completed} of {musicUploadProgress.total} saved.</p>
                      <div
                        role="progressbar"
                        aria-label="Music uploads saved"
                        aria-valuemin={0}
                        aria-valuemax={musicUploadProgress.total}
                        aria-valuenow={musicUploadProgress.completed}
                        className="mt-2 h-2 overflow-hidden rounded-full bg-sky-100"
                      >
                        <div
                          className="h-full rounded-full bg-[#244f40] transition-all duration-200"
                          style={{ width: `${(musicUploadProgress.completed / musicUploadProgress.total) * 100}%` }}
                        />
                      </div>
                      <p className="mt-2 text-sm font-normal">Please keep this page open until all music is saved. The bar shows completed files, not bytes transferred.</p>
                    </>
                  ) : (
                    <p>{musicUploadError || musicUploadResult}</p>
                  )}
                </div>
              )}

              {music.length === 0 ? (
                <p className="mt-6 text-center text-base text-stone-500">
                  No music yet.
                </p>
              ) : (
                <div className="mt-6 space-y-4">
                  {music.map(
                    (track, index) => (
                      <div
                        key={track.id}
                        className="rounded-2xl border border-[#dfdad0] bg-white p-4 shadow-sm"
                      >
                        <p className="text-base font-bold text-stone-900">
                          {track.title?.trim() ||
                            `Music ${
                              index + 1
                            }`}
                        </p>

                        <audio
                          controls
                          preload="metadata"
                          src={track.source_url}
                          className="mt-3 w-full"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            void removeMusic(
                              track.id
                            )
                          }
                          className="mt-3 min-h-11 w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-base font-bold text-red-700 transition hover:bg-red-50"
                        >
                          Remove
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}
            </BuilderMediaAccordion>
          </section>

          <div id="arrange-presentation" className="mt-4">
            <BuilderMediaAccordion
              title="Arrange Presentation"
              open={arrangePresentationOpen}
              onToggle={() => setArrangePresentationOpen((open) => !open)}
            >
              <ArrangePresentationSection
                items={items}
                movingItemId={movingItemId}
                onMove={moveItem}
                onReorder={reorderItems}
                onRemove={removeItem}
              />
            </BuilderMediaAccordion>
          </div>

          {presentation?.paymentStatus === "paid" && (
            <OfflineVideoSection
              publicId={publicId}
              personName={presentation.personName}
              paymentStatus={presentation.paymentStatus}
              status={presentation.status}
              music={music}
            />
          )}

          {(uploadingPhoto ||
            uploadingVideo ||
            uploadingMusic) && (
            <p className="mt-5 text-center text-base font-semibold text-stone-700">
              {uploadingMusic
                ? "Adding music..."
                : uploadingVideo
                  ? videoUploadStage === "processing"
                    ? "Processing video for playback..."
                    : "Uploading video..."
                  : photoUploadProgress
                    ? `Uploading photos: ${photoUploadProgress.completed} of ${photoUploadProgress.total} saved...`
                    : "Uploading photo..."}
            </p>
          )}

          {errorMessage && (
            <p
              className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-center text-base font-semibold text-red-700"
              role="alert"
            >
              {
                errorMessage
              }
            </p>
          )}

          {statusMessage && (
            <p
              className="mt-5 rounded-2xl bg-green-50 px-4 py-3 text-center text-base font-semibold text-green-800"
              aria-live="polite"
            >
              {
                statusMessage
              }
            </p>
          )}
        {showUpgradeOffer && (
  <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-5 text-center">
    <h2 className="font-serif text-2xl font-semibold text-stone-900">
      Your Purchase Includes a $29.95 MyEMemorial Credit
    </h2>

    <p className="mt-3 text-base text-stone-700">
      Apply your full $29.95 Celebration Presentation purchase toward a new
      Basic, Plus, or Premium MyEMemorial.
    </p>

    <p className="mt-2 text-base font-semibold text-stone-900">
      Basic is only $20 more before tax.
    </p>

    <p className="mt-2 text-base text-stone-700">
      Your single-use credit code has been sent to your email.
    </p>

    <a
      href="/memorials"
      className="mt-4 inline-flex rounded-full bg-[#244f40] px-6 py-3 text-base font-semibold text-white hover:bg-[#1c4034]"
    >
      Explore MyEMemorial Plans
    </a>
  </div>
)}  
        </div>
      </main>

      <CameraPhotoCapture
        open={cameraOpen}
        onClose={() =>
          setCameraOpen(false)
        }
        onUsePhoto={async (
          file
        ) => {
          await handlePhotos([
            file,
          ]);
        }}
      />

      <CelebrationVideoRecorder
        open={
          videoRecorderOpen
        }
        onClose={() =>
          setVideoRecorderOpen(
            false
          )
        }
        onUseVideo={async (
          file,
          durationSeconds
        ) => {
          await handleVideo(
            file,
            durationSeconds
          );
        }}
      />
    </>
  );
}
