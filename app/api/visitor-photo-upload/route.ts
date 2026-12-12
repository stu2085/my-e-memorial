import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { releaseScreenedPhotograph } from "../../../lib/release-screened-photograph";

export const runtime = "nodejs";

const attempts = new Map<string, {
  count: number;
  until: number;
}>();

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const memorialId = Number(body.memorialId);

    if (!Number.isSafeInteger(memorialId) || memorialId <= 0) {
      return fail("Invalid memorial.");
    }

    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    const { data: memorial, error } = await db
      .from("memorials")
      .select("id, owner_id, is_published, is_draft, moderation_removed_at")
      .eq("id", memorialId)
      .maybeSingle();

    if (
      error ||
      !memorial?.owner_id ||
      !memorial.is_published ||
      memorial.is_draft !== false ||
      memorial.moderation_removed_at
    ) {
      return fail("This memorial cannot accept photographs.", 404);
    }

    const now = Date.now();
    const ip = req.headers.get("x-forwarded-for")
      ?.split(",")[0]?.trim() || "unknown";

    if (attempts.size > 1000) {
      for (const [key, value] of attempts) {
        if (value.until <= now) attempts.delete(key);
      }
    }

    const rateKey = `${ip}:${memorialId}`;
    const previous = attempts.get(rateKey);
    const attempt = previous && previous.until > now
      ? previous
      : { count: 0, until: now + 15 * 60 * 1000 };

    if (attempt.count >= 60) {
      return fail("Too many photograph requests. Please try again later.", 429);
    }

    attempt.count++;
    attempts.set(rateKey, attempt);

    const prefix = `visitor/${memorialId}/`;

    if (body.action === "release") {
      const path = String(body.path || "");

      if (
        !path.startsWith(prefix) ||
        !/^[0-9a-f-]{36}$/i.test(path.slice(prefix.length))
      ) {
        return fail("Invalid photograph reference.", 403);
      }

      const result = await releaseScreenedPhotograph(
        memorial.owner_id,
        `visitor-${memorialId}`,
        path
      );

      return NextResponse.json(result, { status: result.status });
    }

    if (
      body.contentType !== "image/jpeg" ||
      !Number.isSafeInteger(body.fileSize) ||
      body.fileSize <= 0 ||
      body.fileSize > 25 * 1024 * 1024
    ) {
      return fail("Please select a supported photograph.");
    }

    const path = `${prefix}${randomUUID()}`;

    const { data, error: ticketError } = await db.storage
      .from("memorial-photo-review")
      .createSignedUploadUrl(path);

    if (ticketError || !data?.token) {
      return fail("Unable to prepare photograph upload.", 503);
    }

    return NextResponse.json({
      path,
      token: data.token
    });

  } catch {
    return fail("Photograph upload unavailable.", 503);
  }
}
