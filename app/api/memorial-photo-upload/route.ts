import { releaseScreenedPhotograph } from "../../../lib/release-screened-photograph";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const BUCKET = "memorial-photo-review";
const MAX_SIZE = 25 * 1024 * 1024;

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return fail("Photo uploads are temporarily unavailable.", 503);
    }

    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const authorization = req.headers.get("authorization") || "";

    if (!authorization.startsWith("Bearer ")) {
      return fail("Please sign in before uploading photographs.", 401);
    }

    const { data: auth, error: authError } =
      await db.auth.getUser(authorization.slice(7));

    if (
      authError ||
      !auth.user ||
      (auth.user.banned_until &&
        Date.parse(auth.user.banned_until) > Date.now())
    ) {
      return fail("Your account cannot upload photographs.", 403);
    }

    const body = await req.json();

    const folder = String(body.folder || "").trim();
    const contentType = String(body.contentType || "").toLowerCase();
    const fileSize = Number(body.fileSize);

    if (
      !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(folder) ||
      folder.length > 240
    ) {
      return fail("Invalid photograph folder.");
    }

    if (!contentType.startsWith("image/")) {
      return fail("Please select a valid photograph.");
    }

    if (
      !Number.isSafeInteger(fileSize) ||
      fileSize <= 0 ||
      fileSize > MAX_SIZE
    ) {
      return fail("Please select a photograph no larger than 25 MB.");
    }

    const prefix = `owner/${auth.user.id}/${folder}/`;

    if (body.action === "release") {
      const path = String(body.path || "");

      if (
        !path.startsWith(prefix) ||
        !/^[0-9a-f-]{36}$/i.test(path.slice(prefix.length))
      ) {
        return fail("Invalid private photograph reference.", 403);
      }

      const result = await releaseScreenedPhotograph(
        auth.user.id,
        folder.split("/")[0],
        path
      );

      return NextResponse.json(result, {
        status: result.status
      });
    }

    const path = `${prefix}${randomUUID()}`;

    const { data, error } = await db.storage
      .from(BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data?.token) {
      return fail("Unable to prepare the secure photograph upload.", 503);
    }

    const reference = new URL(
      `/storage/v1/object/authenticated/${BUCKET}/${path}`,
      url
    ).href;

    return NextResponse.json({
      bucket: BUCKET,
      path,
      token: data.token,
      reference
    });

  } catch {
    return fail("Unable to prepare the photograph upload.", 500);
  }
}
