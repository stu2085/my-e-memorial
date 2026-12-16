import type { SupabaseClient } from "@supabase/supabase-js";
import { transporter } from "../app/lib/email";
import { certificatePdf } from "./gift-pdf";
import { deliveryNote, heading, subtitle } from "./gift-options";

const html = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const from = '"MyEMemorial" <help@myememorial.com>';
const wrap = (
  content: string,
) => `<div style="background:#faf8f4;padding:22px"><div style="max-width:580px;margin:auto;border:1px solid #bc984d;background:white;padding:28px;font:17px/1.6 Arial;color:#082454;text-align:center">
<img width="204" alt="MyEMemorial" src="https://www.myememorial.com/Images/myememorial-logo.png">
${content}<hr style="margin-top:32px;border:0;border-top:1px solid #bc984d"><small>MyEMemorial — Where Life’s Stories Are Told.</small></div></div>`;

export async function deliverGift(db: SupabaseClient, id: string) {
  const now = new Date().toISOString();
  // The webhook and cron can race. Only one can acquire this lease.
  const lease = new Date(Date.now() + 15 * 60000).toISOString();
  const { data: g, error } = await db
    .from("memorial_gifts")
    .update({ delivery_retry_at: lease })
    .eq("id", id)
    .eq("status", "purchased")
    .lte("delivery_retry_at", now)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!g) return;
  async function save(fields: Record<string, unknown>) {
    const result = await db
      .from("memorial_gifts")
      .update(fields)
      .eq("id", id)
      .eq("status", "purchased")
      .eq("delivery_retry_at", lease)
      .select("id")
      .maybeSingle();
    if (result.error || !result.data)
      throw new Error("Gift delivery lease lost");
  }
  const url =
    (process.env.NEXT_PUBLIC_SITE_URL || "https://www.myememorial.com").replace(
      /\/$/,
      "",
    ) +
    "/gift/claim/" +
    g.claim_token;
  const living = g.gift_type === "personal";
  const plan =
    g.plan[0].toUpperCase() +
    g.plan.slice(1) +
    (living ? " Living MyEMemorial" : " MyEMemorial");
  const printed = g.delivery_mode === "print";
  try {
    if (!g.purchaser_email_sent_at) {
      const note = printed
        ? "Your printable certificate is attached. Print it in landscape orientation and give it to the recipient. We won’t email them an invitation."
        : deliveryNote(g.delivery_mode, g.delivery_at);
      const details = `${plan} for ${g.recipient_name} (${g.recipient_email})`;
      const amount = "$" + (g.amount_paid / 100).toFixed(2);
      await transporter.sendMail({
        from,
        to: g.purchaser_email,
        subject: "Your MyEMemorial Gift Purchase Confirmation",
        text: `Thank you, ${g.purchaser_name}!\n${details}\nPaid ${amount}\n${note}\nThis gift certificate never expires.`,
        html: wrap(
          `<h2>Thank you, ${html(g.purchaser_name)}!</h2><p>${html(details)}<br>Paid ${amount}</p><p>${html(note)}</p><p>This gift certificate never expires.</p>`,
        ),
        attachments: printed
          ? [
              {
                filename: "MyEMemorial-Gift-Certificate.pdf",
                content: await certificatePdf(g, url),
                contentType: "application/pdf",
              },
            ]
          : [],
      });
      await save({
        purchaser_email_sent_at: new Date().toISOString(),
        delivery_attempts: 0,
      });
      g.delivery_attempts = 0;
    }
    if (printed || g.recipient_email_sent_at) {
      await save({ delivery_retry_at: null });
      return;
    }
    if (
      g.delivery_mode === "scheduled" &&
      (!g.delivery_at || Date.parse(g.delivery_at) > Date.now())
    ) {
      await save({ delivery_retry_at: g.delivery_at });
      return;
    }
    const card = g.certificate;
    const greeting = card ? heading(card, living) : "Hello " + g.recipient_name;
    const gift = card
      ? subtitle(g.plan, living, card, g.recipient_name)
      : g.purchaser_name + " gave you a " + plan;
    const sign = card ? "With love, " + card.from : g.purchaser_name;
    const instruction = `Your gift is paid for. Sign in or create an account using ${g.recipient_email} to claim it. This gift certificate never expires.`;
    await transporter.sendMail({
      from,
      to: g.recipient_email,
      subject: "You’ve received a MyEMemorial gift",
      text: [greeting, gift, g.personal_message, sign, instruction, url].join(
        "\n\n",
      ),
      html: wrap(
        `<h2>${html(greeting)}</h2><strong>${html(gift)}</strong><p style="white-space:pre-line;font:italic 20px Georgia">${html(g.personal_message || "")}</p><p>${html(sign)}</p><p>${html(instruction)}</p><table role="presentation" align="center" cellspacing="0" cellpadding="0"><tr><td bgcolor="#082454" style="background-color:#082454;border-radius:6px;mso-padding-alt:14px 26px"><a href="${html(url)}" style="display:inline-block;padding:14px 26px;background-color:#082454;color:#ffffff !important;font:bold 18px Arial,sans-serif;text-decoration:none;border-radius:6px"><span style="color:#ffffff !important">Claim your gift</span></a></td></tr></table>`,
      ),
    });
    await save({
      recipient_email_sent_at: new Date().toISOString(),
      delivery_retry_at: null,
      delivery_attempts: 0,
    });
  } catch (err) {
    const attempts = g.delivery_attempts + 1;
    await save({
      delivery_attempts: attempts,
      delivery_retry_at:
        attempts >= 8
          ? null
          : new Date(
              Date.now() + Math.min(180, 5 * 2 ** attempts) * 60000,
            ).toISOString(),
    });
    throw err;
  }
}
