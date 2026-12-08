import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const country = req.headers.get("x-vercel-ip-country");
  const postalCode = req.headers.get("x-vercel-ip-postal-code");

  const match = postalCode?.trim().match(/^(\d{5})(?:-\d{4})?$/);

  const zip = country === "US" && match ? match[1] : null;

  return NextResponse.json(
    { zip },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}
