export const prices: Record<string, number> = {
  basic: 4995,
  plus: 6995,
  premium: 8995,
};
export const occasions = [
  "General",
  "Christmas",
  "Birthday",
  "Mother’s Day",
  "Father’s Day",
  "Anniversary",
  "Easter",
  "Hanukkah",
  "Valentine’s Day",
];
export const modes = ["immediate", "scheduled", "print"] as const;
export type Mode = (typeof modes)[number];
export type Certificate = {
  from: string;
  to: string;
  honor: string;
  occasion: string;
};
export const emptyCertificate: Certificate = {
  from: "",
  to: "",
  honor: "",
  occasion: "General",
};

export function suggested(living: boolean, c: Certificate) {
  const name = c.honor.trim() || "your loved one";
  if (!living)
    return `With this gift, you can tell the life story of ${name} in your own words. Bring together photos, videos, and memories of the big moments and the little things, so future generations never forget what made ${name} special.`;
  return (
    "Over the years, you’ve shared so many stories about your life. Now future generations can hear you tell those stories in your own voice. Let’s sit down together" +
    (c.occasion === "Christmas" ? " after Christmas" : "") +
    " and record the first one."
  );
}

export function heading(c: Certificate, living: boolean) {
  if (c.occasion === "General") return "For " + c.to;
  if (c.occasion === "Christmas" && !living)
    return "For " + c.to + " this Christmas";
  return (
    (c.occasion === "Christmas" ? "Merry " : "Happy ") +
    c.occasion +
    ", " +
    c.to
  );
}

const zone = "America/New_York";
export function dateRange(now = new Date()) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
    now,
  );
  const end = new Date(today);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  if (end.getUTCDate() !== Number(today.slice(-2))) end.setUTCDate(0);
  return {
    min: new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10),
    max: end.toISOString().slice(0, 10),
  };
}

export function scheduledTime(date: string, now = new Date()) {
  const { min, max } = dateRange(now);
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date < min ||
    date > max
  )
    return null;
  const probe = new Date(date + "T14:00:00Z");
  if (
    !Number.isFinite(probe.getTime()) ||
    probe.toISOString().slice(0, 10) !== date
  )
    return null;
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hour: "numeric",
      hourCycle: "h23",
    }).format(probe),
  );
  return new Date(probe.getTime() + (9 - hour) * 3600000).toISOString();
}

export function deliveryNote(mode: string | undefined, date?: string) {
  if (mode === "print")
    return "We’ll email the printable certificate only to you. Give it to the recipient in person. We won’t email them an invitation.";
  if (mode === "scheduled")
    return (
      "We’ll email the invitation at 9 a.m. Eastern on " +
      (date
        ? new Date(date.slice(0, 10) + "T12:00:00Z").toLocaleDateString(
            "en-US",
            { dateStyle: "long", timeZone: zone },
          )
        : "your chosen date") +
      "."
    );
  return "We’ll email the invitation to the recipient as soon as payment is confirmed.";
}

export function subtitle(
  plan: string,
  living: boolean,
  c: Certificate,
  recipient: string,
) {
  return (
    "A " +
    plan.charAt(0).toUpperCase() +
    plan.slice(1) +
    (living
      ? " Living MyEMemorial for " + recipient
      : " MyEMemorial in Memory of " + c.honor)
  );
}
