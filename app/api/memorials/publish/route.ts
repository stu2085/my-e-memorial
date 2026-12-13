import { checkMemorialName } from "../../../../lib/memorial-moderation";
import { createModerationReviewSession } from "../../../../lib/memorial-moderation-reviews";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    const token = authHeader?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json({ error: "Invalid user session." }, { status: 401 });
    }

    const { data: account, error: accountError } =
      await supabaseAdmin.auth.admin.getUserById(user.id);

    if (accountError || !account.user) {
      return NextResponse.json(
        { error: "Account status could not be verified." },
        { status: 503 }
      );
    }

    if (account.user.banned_until &&
        Date.parse(account.user.banned_until) > Date.now()) {
      return NextResponse.json(
        { error: "Your account has been banned from MyEMemorial." },
        { status: 403 }
      );
    }

    const { memorialId } = await req.json();

    if (!memorialId) {
      return NextResponse.json({ error: "Missing memorial ID." }, { status: 400 });
    }

    const { data: memorial, error: memorialError } = await supabaseAdmin
      .from("memorials")
      .select("id, owner_id, is_draft, moderation_removed_at, full_name, first_name, middle_name, last_name, maiden_name, nickname")
      .eq("id", memorialId)
      .single();

    if (memorialError || !memorial) {
      return NextResponse.json({ error: "Memorial not found." }, { status: 404 });
    }

    if (memorial.moderation_removed_at) {
      return NextResponse.json(
        { error: "This memorial has been administratively removed." },
        { status: 403 }
      );
    }

    if (memorial.owner_id !== user.id) {
      return NextResponse.json(
        { error: "You do not have permission to publish this memorial." },
        { status: 403 }
      );
    }

    if (memorial.is_draft !== false) {
      return NextResponse.json(
        { error: "Please complete Finish Review before publishing this memorial." },
        { status: 400 }
      );
    }

    const firstName = user.user_metadata?.first_name;
    const lastName = user.user_metadata?.last_name;
    if (typeof firstName !== "string" || !firstName.trim() || typeof lastName !== "string" || !lastName.trim()) {
      return NextResponse.json({ error: "Please save your first and last name in Basic Information before publishing." }, { status: 400 });
    }

    const rejection = await checkMemorialName(memorial, () =>
      createModerationReviewSession(memorial.owner_id, `memorial:${memorial.id}`)
    );
    if (rejection) {
      return NextResponse.json({ error: rejection.error }, { status: rejection.status });
    }

    const { error: updateError } = await supabaseAdmin
  .from("memorials")
  .update({
    is_published: true,
    is_draft: false,
    updated_at: new Date().toISOString(),
  })
  .eq("id", memorialId)
  .eq("owner_id", user.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PUBLISH MEMORIAL API ERROR:", err);
    return NextResponse.json({ error: "Server error." }, { status: 500 });
  }
}
