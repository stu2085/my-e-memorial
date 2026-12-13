import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { dispatchOne } from "../../../../lib/outreach/dispatch";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: Request) {
  const env = process.env;
  if (
    !env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  if (env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  if (env.OUTREACH_SMTP_ENABLED !== "true")
    return Response.json({ status: "disabled" });
  const user = env.OUTREACH_SMTP_USER,
    pass = env.OUTREACH_SMTP_PASSWORD,
    host = env.OUTREACH_SMTP_HOST;
  if (
    !user ||
    !pass ||
    !host ||
    !env.NEXT_PUBLIC_SUPABASE_URL ||
    !env.SUPABASE_SERVICE_ROLE_KEY
  )
    return new Response(null, { status: 503 });
  const db = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const claim = async (reservation: string | null) => {
    const { data, error } = await db.rpc("outreach_dispatch", { reservation });
    if (error) throw Error();
    return data;
  };
  try {
    const status = await dispatchOne(
      {
        reserve: () => claim(null),
        confirm: claim,
        finish: async (mid, outcome) => {
          const { data, error } = await db.rpc("outreach_finish_dispatch", {
            mid,
            outcome,
          });
          if (error || (!data && outcome !== "cancelled")) throw Error();
        },
      },
      async (mail) => {
        const smtp = nodemailer.createTransport({
          host,
          port: 587,
          secure: false,
          requireTLS: true,
          tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
          auth: { user, pass },
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 15000,
          disableFileAccess: true,
          disableUrlAccess: true,
        });
        const info = await smtp.sendMail({
          from: "MyEMemorial <info@outreach.myememorial.com>",
          replyTo: "info@myememorial.com",
          to: [{ name: "", address: mail.to }],
          subject: mail.subject,
          text: mail.text,
          messageId: "<" + mail.id + "@outreach.myememorial.com>",
          headers: {
            "List-Unsubscribe":
              "<mailto:info@myememorial.com?subject=Unsubscribe>",
          },
        });
        return info.accepted.length === 1;
      },
    );
    return Response.json(
      { status },
      { status: ["failed", "uncertain"].includes(status) ? 503 : 200 },
    );
  } catch {
    await db
      .from("outreach_settings")
      .update({ enabled: false, updated_at: new Date().toISOString() })
      .eq("id", 1);
    return Response.json({ status: "review required" }, { status: 503 });
  }
}
