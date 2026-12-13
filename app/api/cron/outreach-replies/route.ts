import { createClient } from "@supabase/supabase-js";
import { getOutreachGraphToken } from "../../../../lib/outreach/graph-auth";
import { classifyReply } from "../../../../lib/outreach/replies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const base = "https://graph.microsoft.com/v1.0/users/info@myememorial.com";
type Header = { name: string; value: string };
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401 });
  if (process.env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!endpoint || !key) return new Response(null, { status: 503 });
  const db = createClient(endpoint, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const until = new Date().toISOString();
  try {
    const { data: settings, error } = await db
      .from("outreach_settings")
      .select("reply_checked_at")
      .eq("id", 1)
      .single();
    if (error || !settings) throw Error();
    const contacts = new Map<string, number>();
    for (let i = 0; ; i += 500) {
      const page = await db
        .from("outreach_correspondence")
        .select("to_email,sent_at")
        .eq("direction", "outgoing")
        .eq("email_type", "initial")
        .eq("status", "accepted")
        .not("sent_at", "is", null)
        .order("id")
        .range(i, i + 499);
      if (page.error) throw Error();
      for (const row of page.data) {
        const email = row.to_email.trim().toLowerCase();
        contacts.set(
          email,
          Math.min(contacts.get(email) ?? Infinity, Date.parse(row.sent_at)),
        );
      }
      if (page.data.length < 500) break;
    }
    const token = await getOutreachGraphToken();
    async function read(url: string) {
      if (!url.startsWith("https://graph.microsoft.com/v1.0/")) throw Error();
      const res = await fetch(url, {
        headers: {
          Authorization: "Bearer " + token,
          Prefer: 'IdType="ImmutableId", outlook.body-content-type="text"',
        },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw Error();
      return res.json();
    }
    let recorded = 0;
    if (!contacts.size) {
      await read(base + "/mailFolders/inbox/messages?$select=id&$top=1");
    } else {
      const since = new Date(
        Math.max(
          Math.min(...contacts.values()),
          settings.reply_checked_at
            ? Date.parse(settings.reply_checked_at) - 86400000
            : 0,
        ),
      ).toISOString();
      const params = new URLSearchParams({
        $select: "id,from,receivedDateTime,isDraft",
        $filter:
          "receivedDateTime ge " + since + " and receivedDateTime lt " + until,
        $top: "100",
      });
      let next = base + "/messages?" + params;
      while (next) {
        const page = await read(next);
        if (!Array.isArray(page.value)) throw Error();
        for (const m of page.value) {
          const address = m.from?.emailAddress?.address?.trim().toLowerCase();
          if (
            m.isDraft ||
            !contacts.has(address) ||
            Date.parse(m.receivedDateTime) < contacts.get(address)!
          )
            continue;
          const detail = await read(
            base +
              "/messages/" +
              encodeURIComponent(m.id) +
              "?$select=subject,uniqueBody,internetMessageHeaders",
          );
          const title = String(detail.subject ?? "").replaceAll("\0", "");
          const automatic =
            (detail.internetMessageHeaders ?? []).some(
              (h: Header) =>
                h.name.toLowerCase() === "auto-submitted" &&
                !/^no\b/i.test(h.value),
            ) ||
            /^(automatic reply|out of office|auto[- ]?reply)\b/i.test(title);
          const unique =
            detail.uniqueBody?.contentType?.toLowerCase() === "text"
              ? detail.uniqueBody.content
              : "";
          const result = await db.rpc("outreach_receive_reply", {
            mid: m.id,
            address,
            arrived: m.receivedDateTime,
            title,
            ...classifyReply(title, unique || "", automatic),
          });
          if (result.error) throw Error();
          if (result.data) recorded++;
        }
        next = page["@odata.nextLink"] || "";
      }
    }
    const saved = await db
      .from("outreach_settings")
      .update({ reply_checked_at: until })
      .eq("id", 1);
    if (saved.error) throw Error();
    return Response.json({ recorded });
  } catch {
    await db
      .from("outreach_settings")
      .update({ reply_check_failed_at: new Date().toISOString() })
      .eq("id", 1);
    return Response.json({ error: "Reply check incomplete" }, { status: 503 });
  }
}
