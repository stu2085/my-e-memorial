import { published } from "../../../../lib/published-partners";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { data, error } = await published().limit(1);
    if (error) throw Error();
    return Response.json(
      { available: data.length > 0 },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } },
    );
  } catch {
    return Response.json(
      { available: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
