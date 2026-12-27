import { NextResponse } from "next/server";
import {
  requestTrackingDecision
} from "../../../lib/privacy-preferences";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const preferences = requestTrackingDecision(req);

  return NextResponse.json(preferences, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0"
    }
  });
}
