import { NextRequest, NextResponse } from "next/server";
import { indexNowKeyResponse } from "./lib/memorial-indexnow";
import { removalResponse } from "./lib/memorial-removal";

export async function proxy(request: NextRequest) {
  const keyResponse = indexNowKeyResponse(request.nextUrl.pathname, request.method, process.env.INDEXNOW_KEY);
  if (keyResponse) return keyResponse;
  const response = await removalResponse(
    request.nextUrl.pathname,
    request.method,
    {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
  );
  return response ?? NextResponse.next();
}

export const config = {
  matcher: ["/memorial/:slug", "/memorial/:slug/share-image"],
};
