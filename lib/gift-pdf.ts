import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { Certificate, heading, subtitle } from "./gift-options";

export type PrintableGift = {
  certificate: Certificate;
  gift_type: string;
  recipient_name: string;
  recipient_email: string;
  personal_message: string;
  plan: string;
  redemption_code: string;
  expires_at: string;
};

const navy = rgb(0.04, 0.15, 0.31),
  green = rgb(0.06, 0.34, 0.26),
  gold = rgb(0.66, 0.48, 0.19),
  red = rgb(0.59, 0.12, 0.16);

export async function certificatePdf(g: PrintableGift, claimUrl: string) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const page = doc.addPage([792, 612]);
  const [regular, bold, title, italic] = await Promise.all(
    [
      "lato/files/lato-latin-400-normal.woff",
      "lato/files/lato-latin-700-normal.woff",
      "playfair-display/files/playfair-display-latin-700-normal.woff",
      "playfair-display/files/playfair-display-latin-400-italic.woff",
    ].map(async (path) =>
      doc.embedFont(
        await readFile(join(process.cwd(), "node_modules/@fontsource", path)),
        { subset: true },
      ),
    ),
  );
  const logo = await doc.embedPng(
    await readFile(join(process.cwd(), "public/Images/myememorial-logo.png")),
  );
  const c = g.certificate,
    living = g.gift_type === "personal";
  const text = (
    value: string,
    y: number,
    font: PDFFont,
    size: number,
    color = navy,
    width = 660,
    x?: number,
  ) => {
    const str = value.replace(/\s+/g, " ").trim();
    if (!str) return;
    const actual = Math.min(size, width / font.widthOfTextAtSize(str, 1));
    page.drawText(str, {
      x: x ?? 396 - font.widthOfTextAtSize(str, actual) / 2,
      y,
      font,
      size: actual,
      color,
    });
  };
  const line = (
    x: number,
    y: number,
    endX: number,
    endY: number,
    color = gold,
    thickness = 0.85,
  ) =>
    page.drawLine({
      start: { x, y },
      end: { x: endX, y: endY },
      thickness,
      color,
    });
  for (const m of [24, 29])
    page.drawRectangle({
      x: m,
      y: m,
      width: 792 - 2 * m,
      height: 612 - 2 * m,
      borderColor: m === 24 ? navy : gold,
      borderWidth: m === 24 ? 2 : 0.8,
    });
  for (const side of [1, -1]) {
    const X = (n: number) => (side === 1 ? 42 + n : 750 - n);
    for (const angle of [0.14, 0.7, 1.42]) {
      const length = angle < 0.2 ? 140 : 91;
      const point = (n: number, d = 0) => ({
        x: X(n * Math.cos(angle) - d * Math.sin(angle)),
        y: 570 - n * Math.sin(angle) - d * Math.cos(angle),
      });
      page.drawLine({
        start: point(0),
        end: point(length),
        color: green,
        thickness: 1,
      });
      for (
        let i = 4;
        i < length - 4;
        i += c.occasion === "Christmas" ? 3 : 12
      ) {
        for (const sign of [-1, 1])
          page.drawLine({
            start: point(i),
            end: point(i + Math.min(13, length - i), sign * 7),
            color: i % 2 ? green : gold,
            thickness: 1,
          });
      }
    }
    if (c.occasion === "Christmas") {
      for (const [x, y, r] of [
        [53, 464, 15],
        [104, 488, 10],
        [139, 468, 13],
      ]) {
        line(X(x), 570 - x * 0.14, X(x), y + r);
        page.drawCircle({ x: X(x), y, size: r, color: r === 10 ? red : navy });
        for (let i = 0; i < 8; i++)
          line(
            X(x),
            y,
            X(x + r * 0.7 * Math.cos((i * Math.PI) / 4)),
            y + r * 0.7 * Math.sin((i * Math.PI) / 4),
            rgb(1, 0.84, 0.54),
          );
      }
      for (const n of [25, 54, 80])
        page.drawCircle({ x: X(n), y: 566 - n * 0.4, size: 4, color: red });
    }
  }
  page.drawImage(logo, { x: 279, y: 491, width: 234, height: 90.6 });
  text(
    (c.occasion === "General" ? "" : c.occasion.toUpperCase() + "    •    ") +
      "GIFT CERTIFICATE",
    468,
    bold,
    12,
    gold,
    330,
  );
  text(heading(c, living), 407, title, 40);
  text(subtitle(g.plan, living, c, g.recipient_name), 368, bold, 18, green);
  line(265, 345, 388, 345);
  line(404, 345, 527, 345);
  page.drawCircle({ x: 396, y: 345, size: 3, color: gold });
  const message = (g.personal_message || "").trim().replace(/\s+/g, " ");
  for (let size = 16; size >= 8; size--) {
    const lines: string[] = [];
    let current = "";
    for (const word of message.split(" ")) {
      if (
        italic.widthOfTextAtSize(current + " " + word, size) > 647 &&
        current
      ) {
        lines.push(current);
        current = "";
      }
      for (const ch of (current ? " " : "") + word) {
        if (italic.widthOfTextAtSize(current + ch, size) > 647) {
          lines.push(current);
          current = "";
        }
        current += ch;
      }
    }
    lines.push(current);
    if (lines.length * size * 1.34 <= 98 || size === 8) {
      lines.forEach((str, i) =>
        text(
          str,
          284 + ((lines.length - 1) / 2 - i) * size * 1.34,
          italic,
          size,
        ),
      );
      break;
    }
  }
  text("With love, " + c.from, 216, title, 18, red);
  line(78, 195, 714, 195);
  const qr = QRCode.create(claimUrl, { errorCorrectionLevel: "M" }).modules;
  const unit = 112 / (qr.size + 8);
  for (let i = 0; i < qr.size; i++)
    for (let j = 0; j < qr.size; j++)
      if (qr.get(i, j))
        page.drawRectangle({
          x: 70 + (j + 4) * unit,
          y: 187 - (i + 5) * unit,
          width: unit + 0.08,
          height: unit + 0.08,
          color: navy,
        });
  const [user, domain] = g.recipient_email.split("@");
  text("How to claim your gift", 158, bold, 16, navy, 500, 197);
  text(
    "Scan the QR code or visit www.myememorial.com/redeem and enter your code.",
    134,
    regular,
    12,
    navy,
    514,
    197,
  );
  text(
    "Sign in or create an account using " + user[0] + "••••@" + domain + ".",
    114,
    regular,
    12,
    navy,
    514,
    197,
  );
  text(
    "GIFT CODE    " + g.redemption_code.match(/.{4}/g)?.join("-"),
    86,
    bold,
    11,
    green,
    285,
    197,
  );
  text(
    "Claim by " +
      new Date(g.expires_at).toLocaleDateString("en-US", {
        dateStyle: "long",
        timeZone: "America/New_York",
      }),
    86,
    bold,
    11,
    green,
    200,
    504,
  );
  return Buffer.from(await doc.save());
}
