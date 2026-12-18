import nodemailer from "nodemailer";
import type { Envelope } from "./dispatch";

export function smtpConfigured(env = process.env) {
  return !!(env.OUTREACH_SMTP_HOST && env.OUTREACH_SMTP_USER && env.OUTREACH_SMTP_PASSWORD);
}

// Shared transport for campaign and explicitly requested internal test messages.
export async function submitOutreach(mail: Envelope, env = process.env) {
  if (!smtpConfigured(env)) throw Error("SMTP not configured");
  const smtp = nodemailer.createTransport({
    host: env.OUTREACH_SMTP_HOST!,
    port: 587,
    secure: false,
    requireTLS: true,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    auth: { user: env.OUTREACH_SMTP_USER!, pass: env.OUTREACH_SMTP_PASSWORD! },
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
    headers: { "List-Unsubscribe": "<mailto:info@myememorial.com?subject=Unsubscribe>" },
  });
  return info.accepted.length === 1;
}
