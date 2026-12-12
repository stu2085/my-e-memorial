import { verifyScreenedPhotographs } from "../../../lib/memorial-photo-moderation";
import { screenMemorialText } from "../../../lib/memorial-moderation";
import { createModerationReviewSession } from "../../../lib/memorial-moderation-reviews";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { transporter } from "../../lib/email";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);
const submissionAttempts = new Map<
  string,
  { count: number; resetAt: number }
>();

function getClientIp(req: Request) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}
export async function POST(req: Request) {
  try {
    const {
  memorialId,
  memorialSlug,
  memorialName,
  submitterName,
  submitterEmail,
  message,
  photoUrls,
  videoUrls,
} = await req.json();
const ip = getClientIp(req);

const rateLimitKey = `${ip}:${memorialId || "unknown"}`;
const now = Date.now();

const existingAttempt = submissionAttempts.get(rateLimitKey);

if (existingAttempt && existingAttempt.resetAt > now) {
  if (existingAttempt.count >= 10) {
    return NextResponse.json(
      {
        error:
          "Too many memory submissions. Please try again later.",
      },
      { status: 429 }
    );
  }

  submissionAttempts.set(rateLimitKey, {
    count: existingAttempt.count + 1,
    resetAt: existingAttempt.resetAt,
  });
} else {
  submissionAttempts.set(rateLimitKey, {
    count: 1,
    resetAt: now + 15 * 60 * 1000,
  });
}

    if (
  !memorialId ||
  !memorialSlug ||
  (
    !message &&
    (!photoUrls || photoUrls.length === 0) &&
    (!videoUrls || videoUrls.length === 0)
  )
) {
      return NextResponse.json(
        { error: "Missing required submission information." },
        { status: 400 }
      );
    }

    const cleanPhotoUrls = Array.isArray(photoUrls)
      ? photoUrls.filter((url) => typeof url === "string" && url.trim() !== "")
      : [];
const cleanVideoUrls = Array.isArray(videoUrls)
  ? videoUrls.filter((url) => typeof url === "string" && url.trim() !== "")
  : [];
  if ((message || "").length > 5000) {
  return NextResponse.json(
    { error: "Message is too long." },
    { status: 400 }
  );
}

if (cleanPhotoUrls.length > 20) {
  return NextResponse.json(
    { error: "Too many photos submitted." },
    { status: 400 }
  );
}

if (cleanVideoUrls.length > 10) {
  return NextResponse.json(
    { error: "Too many videos submitted." },
    { status: 400 }
  );
}
    const { data: memorial, error: memorialError } = await supabaseAdmin
      .from("memorials")
      .select("id, slug, full_name, owner_id, backup_email, is_published, is_draft, moderation_removed_at")
      .eq("id", memorialId)
      .maybeSingle();

    if (memorialError || !memorial || !memorial.is_published || memorial.is_draft !== false || memorial.moderation_removed_at || memorial.slug !== memorialSlug || !memorial.owner_id) {
      return NextResponse.json(
        { error: "Memorial not found." },
        { status: 404 }
      );
    }

    const review = await createModerationReviewSession(
      memorial.owner_id,
      `submission:${memorial.id}`
    );

    const screening = await screenMemorialText(
      {
        full_name: String(submitterName || ""),
        life_story: String(message || "")
      },
      {},
      review
    );

    if (screening) {
      return NextResponse.json(
        { error: screening.error },
        { status: screening.status }
      );
    }

    const photoPrefix = new URL(
      `/storage/v1/object/public/memorial-photos/visitor-${memorial.id}/`,
      process.env.NEXT_PUBLIC_SUPABASE_URL!
    ).href;

    if (cleanPhotoUrls.some(url =>
      !url.startsWith(photoPrefix) ||
      !/^[0-9a-f-]{36}\.jpg$/i.test(url.slice(photoPrefix.length))
    )) {
      return NextResponse.json(
        { error: "Please upload your photographs through the memorial contribution form." },
        { status: 422 }
      );
    }

    const photoVerification = await verifyScreenedPhotographs(
      cleanPhotoUrls,
      memorial.owner_id,
      `visitor-${memorial.id}`,
      ["visitor"]
    );

    if (photoVerification) {
      return NextResponse.json(
        { error: photoVerification.error },
        { status: photoVerification.status }
      );
    }

    const { data: submission, error: insertError } = await supabaseAdmin
      .from("memorial_submissions")
      .insert({
        memorial_id: memorialId,
        memorial_slug: memorialSlug,
        submitter_name: submitterName || "",
        submitter_email: submitterEmail || "",
        message: message || "",
        photo_urls: cleanPhotoUrls,
video_urls: cleanVideoUrls,
status: "pending",
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("SUBMISSION INSERT ERROR:", insertError);
      return NextResponse.json(
        { error: insertError.message },
        { status: 500 }
      );
    }

    let ownerEmail = memorial.backup_email || "";

    if (memorial.owner_id) {
      const { data: ownerData, error: ownerError } =
        await supabaseAdmin.auth.admin.getUserById(memorial.owner_id);

      if (!ownerError && ownerData?.user?.email) {
        ownerEmail = ownerData.user.email;
      }
      console.log("OWNER EMAIL FOUND:", ownerEmail);
console.log("OWNER ERROR:", ownerError);
    }
console.log("MEMORY SUBMISSION OWNER ID:", memorial.owner_id);
console.log("MEMORY SUBMISSION OWNER EMAIL:", ownerEmail);
console.log("MEMORY SUBMISSION BACKUP EMAIL:", memorial.backup_email);
    if (ownerEmail) {
      const baseUrl =
        process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

      
const videoListHtml =
  cleanVideoUrls.length > 0
    ? `
      <p><strong>Submitted Videos:</strong></p>
      <ul>
        ${cleanVideoUrls
          .map(
            (playbackId) => `
              <li>
                Mux playback ID: ${playbackId}
              </li>
            `
          )
          .join("")}
      </ul>
    `
    : "";
    console.log("SENDING MEMORY SUBMISSION EMAIL TO:", ownerEmail);

try {
  const info = await transporter.sendMail({
  from: `"MyEMemorial" <${process.env.EMAIL_USER}>`,
  to: ownerEmail,
  replyTo: submitterEmail || process.env.EMAIL_USER,
  subject: `New memory submitted for ${
          memorialName || memorial.full_name || "a memorial"
        }`,
        html: `
          <p>Hello,</p>

          <p>
            A visitor shared a new memory for
            <strong>${memorialName || memorial.full_name || "this memorial"}</strong>.
          </p>

          <p><strong>Submitted by:</strong> ${submitterName || "Not provided"}</p>
          <p><strong>Email:</strong> ${submitterEmail || "Not provided"}</p>

          <p><strong>Message:</strong></p>
          <p style="white-space: pre-line;">${message || "No message provided."}</p>

          
          <p>
            This memory submission is pending review and has not been published.
          </p>

         <p>
  Review this memory:<br />
  <a href="${baseUrl}/login?mode=login&redirect=${encodeURIComponent(
    `/memorial/${memorialSlug}/review-submission/${submission.id}`
  )}">
  Review Memory
</a>
</p>

          <p>
            Submission ID: ${submission.id}
          </p>
        `,
      });
        console.log("MEMORY SUBMISSION EMAIL SENT:", info.messageId);
} catch (emailError) {
  console.error("MEMORY SUBMISSION EMAIL ERROR:", emailError);
}
    }

    return NextResponse.json({
      success: true,
      submissionId: submission.id,
    });
  } catch (error) {
    console.error("MEMORIAL SUBMISSION ERROR:", error);

    return NextResponse.json(
      { error: "Could not submit memory." },
      { status: 500 }
    );
  }
}
