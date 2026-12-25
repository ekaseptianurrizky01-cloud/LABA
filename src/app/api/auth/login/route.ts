import { NextResponse } from "next/server";
import { loginUser } from "../../../../server/auth-service.ts";
import { buildSessionCookieHeader, verifySameOrigin } from "../../../../server/auth.ts";
import { apiError } from "../../../../server/api-error.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { error: "Origin ditolak", code: "ORIGIN_MISMATCH" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    const body = await request.json();
    const { sessionToken, user } = await loginUser({
      username: body?.username,
      password: body?.password,
    });
    const res = NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.headers.append("Set-Cookie", buildSessionCookieHeader(sessionToken, request));
    return res;
  } catch (error) {
    const result = apiError(error);
    return NextResponse.json(
      { error: result.error, code: result.code || undefined },
      { status: result.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
