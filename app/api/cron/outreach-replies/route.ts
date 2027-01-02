import { createClient } from "@supabase/supabase-js";
import { getOutreachGraphToken } from "../../../../lib/outreach/graph-auth";
import { classifyReply, referencedOutreach, normalizeReplySubject, type OutreachReference } from "../../../../lib/outreach/replies";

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
      .select("reply_checked_at,alias_reply_checked_at")
      .eq("id", 1)
      .single();
    if (error || !settings) throw Error();
    const contacts = new Map<string, number>();
    const sent = new Map<string, OutreachReference>();
    const subjects = new Set<string>();
    for (let i = 0; ; i += 500) {
      const page = await db
        .from("outreach_correspondence")
        .select("id,organization_id,to_email,sent_at,email_type,subject")
        .eq("direction", "outgoing")
        .in("email_type", ["initial", "followup"])
        .eq("status", "accepted")
        .not("sent_at", "is", null)
        .order("id")
        .range(i, i + 499);
      if (page.error) throw Error();
      for (const row of page.data) {
        sent.set(row.id.toLowerCase(), { organization_id: row.organization_id, sent_at: row.sent_at });
        subjects.add(normalizeReplySubject(row.subject || ""));
        if (row.email_type !== "initial") continue;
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
    if (!sent.size) {
      await read(base + "/mailFolders/inbox/messages?$select=id&$top=1");
    } else {
      const since = new Date(
        Math.max(
          Math.min(...[...sent.values()].map(row=>Date.parse(row.sent_at))),
          Math.min(
            settings.reply_checked_at ? Date.parse(settings.reply_checked_at) - 86400000 : 0,
            settings.alias_reply_checked_at ? Date.parse(settings.alias_reply_checked_at) - 86400000 : Date.parse(until) - 7 * 86400000,
          ),
        ),
      ).toISOString();
      const params = new URLSearchParams({
        $select: "id,from,receivedDateTime,isDraft,subject,internetMessageHeaders",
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
          const received = Date.parse(m.receivedDateTime);
          if (m.isDraft || !address || !Number.isFinite(received)) continue;
          const exactSender = contacts.has(address) && received >= contacts.get(address)!;
          const listedReference = referencedOutreach(m.internetMessageHeaders ?? [], sent, received);
          // Subject is a fetch hint only, never proof of which organization replied.
          if (!exactSender && !listedReference && !subjects.has(normalizeReplySubject(String(m.subject ?? "")))) continue;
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
          const classified = classifyReply(title, unique || "", automatic);
          const reference = referencedOutreach(detail.internetMessageHeaders ?? m.internetMessageHeaders ?? [], sent, received);
          const common = { mid: m.id, address, arrived: m.receivedDateTime, title };
          // A validated reference supports a different replying address, but
          // only for an explicit opt-out. Non-opt-out behavior is unchanged.
          if (!exactSender && !(reference && classified.category === "unsubscribe")) continue;
          const result = reference && classified.category === "unsubscribe"
            ? await db.rpc("outreach_receive_referenced_optout", {
                ...common, excerpt: classified.excerpt, referenced_id: reference,
              })
            : await db.rpc("outreach_receive_reply", { ...common, ...classified });
          if (result.error) throw Error();
          if (result.data) recorded++;
        }
        next = page["@odata.nextLink"] || "";
      }
    }
    const saved = await db
      .from("outreach_settings")
      .update({ reply_checked_at: until, alias_reply_checked_at: until })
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
