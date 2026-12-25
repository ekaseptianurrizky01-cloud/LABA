import { NextResponse } from "next/server";
import { requireUser } from "../../../../server/auth-service.ts";
import {
  loadSampleReceiptBuffer,
  loadSavedReceiptFile,
  scanReceiptImage,
} from "../../../../server/ocr-service.ts";
import { apiError, appError } from "../../../../server/api-error.ts";
import { verifySameOrigin } from "../../../../server/auth.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const url = new URL(request.url);
    const fileParam = url.searchParams.get("file") || "";
    const found = loadSavedReceiptFile({
      fileParam,
      businessId: user.businessId,
      isAdmin: user.role === "super_admin",
    });
    if (!found) {
      return NextResponse.json(
        { error: "Bukti foto nota tidak ditemukan" },
        { status: 404 },
      );
    }
    return new NextResponse(new Uint8Array(found.buffer), {
      headers: {
        "Content-Type": found.mimeType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    const result = apiError(error);
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "Origin ditolak" }, { status: 403 });
    }
    const user = await requireUser(request);
    if (!user.businessId && user.role !== "super_admin") {
      throw appError("FORBIDDEN", "Akun tidak terhubung ke ruang usaha");
    }

    const contentType = request.headers.get("content-type") || "";
    let businessId = user.businessId;
    let buffer: Buffer;
    let mimeType = "image/jpeg";
    let isSampleDemo = false;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("receipt");
      if (user.role === "super_admin" && form.get("businessId")) {
        businessId = Number(form.get("businessId"));
      }
      if (!(file instanceof File)) {
        throw Error("Pilih foto nota terlebih dahulu");
      }
      if (file.size > 6 * 1024 * 1024) {
        throw Error("Ukuran foto maksimal 6 MB");
      }
      mimeType = file.type || "image/jpeg";
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = await request.json();
      if (user.role === "super_admin" && body?.businessId) {
        businessId = Number(body.businessId);
      }
      if (body?.useSample) {
        isSampleDemo = true;
        buffer = loadSampleReceiptBuffer();
        mimeType = "image/jpeg";
      } else if (
        typeof body?.imageBase64 === "string" &&
        body.imageBase64.trim()
      ) {
        mimeType = String(body.mimeType || "image/jpeg");
        const cleanBase64 = body.imageBase64.replace(
          /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
          "",
        );
        buffer = Buffer.from(cleanBase64, "base64");
      } else {
        throw Error("Foto nota wajib dikirim");
      }
    }

    if (!businessId)
      throw appError("NOT_FOUND", "Ruang usaha tujuan tidak valid");
    const result = await scanReceiptImage({
      businessId,
      buffer,
      mimeType,
      isSampleDemo,
      isAdminOverride: user.role === "super_admin",
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const result = apiError(error);
    if (result.status >= 500) {
      console.error("LABA OCR API: gagal", { code: result.code });
    }
    return NextResponse.json(
      { error: result.error, code: result.code || undefined },
      { status: result.status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
