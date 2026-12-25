import { NextResponse } from "next/server";
import { getState, command } from "../../server/pos-service.ts";
import { apiError } from "../../server/api-error.ts";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function failure(error: unknown, reading = false) {
  const result = apiError(error, reading);
  if (result.status >= 500)
    console.error("LABA API: database gagal", { code: result.code });
  return NextResponse.json(
    { error: result.error },
    { status: result.status, headers: { "Cache-Control": "no-store" } },
  );
}
export async function GET() {
  try {
    return NextResponse.json(await getState(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failure(error, true);
  }
}
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    const rawHost =
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      "";
    const host = rawHost.split(",")[0].trim();
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        return NextResponse.json({ error: "Origin ditolak" }, { status: 403 });
      }
      if (originHost !== host)
        return NextResponse.json({ error: "Origin ditolak" }, { status: 403 });
    }
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json(
        { error: "Format perintah tidak valid" },
        { status: 400 },
      );
    const result = await command(body);
    return NextResponse.json(
      { result, state: await getState() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
