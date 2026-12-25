import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeReceiptDraft, type ReceiptDraft } from "../domain/receipt.ts";
import { hasFeature, isPlanId, type PlanId } from "../domain/plans.ts";
import type { Product } from "../domain/sale.ts";
import { readDatabase, writeDatabase } from "./database.ts";
import { appError } from "./api-error.ts";

export type OcrScanResult = {
  draft: ReceiptDraft;
  imageHash: string;
  receiptImagePath: string;
  duplicate: { id: number; supplier_name: string; invoice_date: string } | null;
  warning?: string;
  modelUsed?: string;
  ocrUsed: number;
  ocrQuota: number;
};

function getEffectivePlan(rawPlan: unknown, expiresAt: unknown): PlanId {
  const plan: PlanId = isPlanId(rawPlan) ? rawPlan : "basic";
  if (plan === "basic") return "basic";
  if (expiresAt && typeof expiresAt === "string") {
    const ms = Date.parse(expiresAt);
    if (Number.isFinite(ms) && ms < Date.now()) return "basic";
  }
  return plan;
}

export function isGeminiConfigured(): boolean {
  return Boolean((process.env.GEMINI_API_KEY || "").trim());
}

export function maskedGeminiKeyHint(): string {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) return "Belum dipasang";
  if (key.length <= 10) return "Terpasang";
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

const RECEIPT_PROMPT = `Anda adalah sistem OCR & ekstraksi nota belanja grosir/supplier Indonesia untuk aplikasi POS UMKM bernama LABA.
Baca gambar nota/faktur/struk belanja ini secara teliti.
Kembalikan HANYA JSON valid (tanpa markdown code fence) dengan struktur tepat:
{
  "supplierName": "nama toko/supplier",
  "invoiceNumber": "nomor nota/faktur jika ada, atau string kosong",
  "invoiceDate": "YYYY-MM-DD jika terbaca, atau kosong",
  "subtotal": 0,
  "discount": 0,
  "tax": 0,
  "total": 0,
  "notes": "catatan singkat jika ada bagian kurang jelas",
  "items": [
    {
      "name": "nama barang bersih tanpa nomor urut",
      "quantity": 1,
      "unit": "pcs | kg | btl | dus | pak | box | liter | lusin | dll",
      "conversionFactor": 1,
      "unitCost": 0,
      "lineTotal": 0,
      "confidence": "high | medium | low"
    }
  ]
}
Aturan penting:
- Semua nominal rupiah dalam bilangan bulat (integer), contoh: "Rp 120.000" -> 120000.
- unitCost adalah harga beli per 1 unit sesuai satuan nota (bukan total baris).
- Jika satuan tertulis "lusin", set conversionFactor = 12; jika "kodi" = 20; selain itu 1 kecuali isi paket tertulis eksplisit (misal "1 dus isi 24" -> conversionFactor = 24).
- Pastikan tidak memasukkan baris TOTAL, Tunai, atau Kembalian sebagai item barang.`;

function parseJsonFromModelText(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw Error("Respon AI tidak berisi JSON terstruktur");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

async function callGeminiVision(params: {
  apiKey: string;
  mimeType: string;
  base64Data: string;
}): Promise<{ json: Record<string, unknown>; modelUsed: string }> {
  const preferredModel = (
    process.env.GEMINI_MODEL || "gemini-2.5-flash"
  ).trim();
  const models = [
    ...new Set([
      preferredModel,
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-2.5-flash-lite",
    ]),
  ];
  const explicitBase = (process.env.GEMINI_BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");

  // Per Google AI Studio AQ.-key routing fix: always use native Gemini REST endpoint with x-goog-api-key header (never Bearer).
  const bases = explicitBase
    ? [
        {
          urlBase: explicitBase,
          isVertex: explicitBase.includes("aiplatform.googleapis.com"),
        },
      ]
    : [
        {
          urlBase: "https://generativelanguage.googleapis.com/v1beta",
          isVertex: false,
        },
        {
          urlBase:
            "https://aiplatform.googleapis.com/v1beta1/publishers/google",
          isVertex: true,
        },
      ];

  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [
          { text: RECEIPT_PROMPT },
          {
            inline_data: {
              mime_type: params.mimeType,
              data: params.base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  });

  let lastError = "Gagal menghubungi layanan AI Gemini";
  for (const base of bases) {
    for (const model of models) {
      const endpoint = base.isVertex
        ? `${base.urlBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`
        : `${base.urlBase}/models/${encodeURIComponent(model)}:generateContent`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (!base.isVertex) headers["x-goog-api-key"] = params.apiKey;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers,
          body,
          signal: controller.signal,
        });
        if (!res.ok) {
          const textBody = await res.text().catch(() => "");
          lastError = `AI HTTP ${res.status}: ${textBody.slice(0, 180)}`;
          // If 404 model unavailable, try next model on same host.
          if (res.status === 404) continue;
          // If 401/403 on Studio host, break out to try fallback host if available.
          if (res.status === 401 || res.status === 403) break;
          continue;
        }
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const outText =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("\n") || "";
        if (!outText.trim()) {
          lastError = "AI tidak mengembalikan teks hasil pembacaan nota";
          continue;
        }
        return { json: parseJsonFromModelText(outText), modelUsed: model };
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Koneksi AI gagal";
      } finally {
        clearTimeout(timeout);
      }
    }
  }
  throw Error(lastError);
}

export function getSampleReceiptLocalFallback(): Record<string, unknown> {
  return {
    supplierName: "GROSIR MAJU JAYA",
    invoiceNumber: "04223/TRX",
    invoiceDate: "2026-12-23",
    subtotal: 1231000,
    discount: 0,
    tax: 0,
    total: 1231000,
    notes:
      "Hasil pembacaan cadangan dari nota contoh bawaan LABA karena server tidak terhubung ke API AI saat ini.",
    items: [
      {
        name: "Kopi Arabika Gayo",
        quantity: 5,
        unit: "kg",
        conversionFactor: 1,
        unitCost: 120000,
        lineTotal: 600000,
        confidence: "high",
      },
      {
        name: "Susu UHT Full Cream",
        quantity: 12,
        unit: "pcs",
        conversionFactor: 1,
        unitCost: 18000,
        lineTotal: 216000,
        confidence: "high",
      },
      {
        name: "Sirup Gula Aren",
        quantity: 6,
        unit: "btl",
        conversionFactor: 1,
        unitCost: 35000,
        lineTotal: 210000,
        confidence: "high",
      },
      {
        name: "Cup Kertas 12oz",
        quantity: 100,
        unit: "pcs",
        conversionFactor: 1,
        unitCost: 850,
        lineTotal: 85000,
        confidence: "high",
      },
      {
        name: "Buku Catatan A5",
        quantity: 10,
        unit: "pcs",
        conversionFactor: 1,
        unitCost: 12000,
        lineTotal: 120000,
        confidence: "high",
      },
    ],
  };
}

function saveReceiptImageLocal(
  businessId: number,
  buffer: Buffer,
  mimeType: string,
): string {
  if (process.env.VERCEL || process.env.DATABASE_URL) {
    // On serverless Postgres deployments, avoid relying on ephemeral local disk paths.
    return "";
  }
  const ext =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";
  const folder = path.join(
    process.env.LABA_DATA_DIR || path.join(process.cwd(), "data"),
    "receipts",
    String(businessId),
  );
  mkdirSync(folder, { recursive: true });
  const fileName = `${randomUUID()}.${ext}`;
  writeFileSync(path.join(folder, fileName), buffer);
  return `${businessId}/${fileName}`;
}

export async function scanReceiptImage(params: {
  businessId: number;
  buffer: Buffer;
  mimeType: string;
  isSampleDemo?: boolean;
  isAdminOverride?: boolean;
}): Promise<OcrScanResult> {
  const allowedMimes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedMimes.includes(params.mimeType)) {
    throw Error("Format foto harus JPG, PNG, atau WebP");
  }
  if (
    params.buffer.byteLength === 0 ||
    params.buffer.byteLength > 6 * 1024 * 1024
  ) {
    throw Error("Ukuran foto maksimal 6 MB");
  }

  const imageHash = createHash("sha256").update(params.buffer).digest("hex");

  const context = await readDatabase(async (db) => {
    const biz = await db.get("SELECT * FROM businesses WHERE id=?", [
      params.businessId,
    ]);
    if (!biz) throw appError("NOT_FOUND", "Ruang usaha tidak ditemukan");
    const plan = getEffectivePlan(biz.plan, biz.plan_expires_at);
    if (!params.isAdminOverride && !hasFeature(plan, "receipt_ocr")) {
      throw appError(
        "PLAN_REQUIRED",
        "Fitur Scan Nota AI hanya tersedia di paket Pro dan Business. Silakan berlangganan via Saweria.",
      );
    }
    const ocrQuota = Number(biz.ocr_quota ?? 0);
    const ocrUsed = Number(biz.ocr_used ?? 0);
    if (
      !params.isAdminOverride &&
      !params.isSampleDemo &&
      ocrQuota > 0 &&
      ocrUsed >= ocrQuota
    ) {
      throw appError(
        "PLAN_REQUIRED",
        `Kuota scan nota AI bulan ini sudah habis (${ocrUsed}/${ocrQuota}). Hubungi Admin Commander atau upgrade paket.`,
      );
    }
    const products = (await db.all(
      "SELECT * FROM products WHERE business_id=? ORDER BY id",
      [params.businessId],
    )) as unknown as Product[];
    const dup = await db.get(
      "SELECT id, supplier_name, invoice_date FROM purchase_invoices WHERE business_id=? AND image_hash=?",
      [params.businessId, imageHash],
    );
    return {
      products,
      businessType: String(biz.type || "Retail"),
      ocrQuota,
      ocrUsed,
      duplicate: dup
        ? {
            id: Number(dup.id),
            supplier_name: String(dup.supplier_name),
            invoice_date: String(dup.invoice_date),
          }
        : null,
    };
  });

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  let parsedJson: Record<string, unknown>;
  let source: "gemini" | "sample-local" = "gemini";
  let modelUsed: string | undefined;
  let warning: string | undefined;

  if (!apiKey) {
    if (params.isSampleDemo) {
      parsedJson = getSampleReceiptLocalFallback();
      source = "sample-local";
      warning =
        "GEMINI_API_KEY belum dipasang di server. Menampilkan ekstraksi contoh lokal agar Anda dapat mencoba alur review dan tambah stok.";
    } else {
      throw appError(
        "CONFIG_MISSING",
        "API Key AI (GEMINI_API_KEY) belum dikonfigurasi di server. Gunakan input manual atau hubungi Admin.",
      );
    }
  } else {
    try {
      const result = await callGeminiVision({
        apiKey,
        mimeType: params.mimeType,
        base64Data: params.buffer.toString("base64"),
      });
      parsedJson = result.json;
      modelUsed = result.modelUsed;
    } catch (err) {
      if (params.isSampleDemo) {
        parsedJson = getSampleReceiptLocalFallback();
        source = "sample-local";
        warning = `API AI tidak dapat dijangkau (${err instanceof Error ? err.message : "offline"}). Menampilkan hasil baca nota contoh lokal untuk simulasi alur.`;
      } else {
        throw Error(
          `Pembacaan foto nota AI gagal: ${err instanceof Error ? err.message : "Coba ulangi atau gunakan foto yang lebih terang"}`,
        );
      }
    }
  }

  const receiptImagePath =
    saveReceiptImageLocal(params.businessId, params.buffer, params.mimeType) ||
    (params.isSampleDemo ? "/images/sample-receipt.jpg" : "");

  let newOcrUsed = context.ocrUsed;
  if (source === "gemini") {
    newOcrUsed = await writeDatabase(async (db) => {
      await db.run("UPDATE businesses SET ocr_used=ocr_used+1 WHERE id=?", [
        params.businessId,
      ]);
      const row = await db.get("SELECT ocr_used FROM businesses WHERE id=?", [
        params.businessId,
      ]);
      return Number(row?.ocr_used ?? context.ocrUsed + 1);
    });
  }

  const draft = normalizeReceiptDraft(
    parsedJson,
    context.products,
    context.businessType,
    source,
  );
  return {
    draft,
    imageHash,
    receiptImagePath,
    duplicate: context.duplicate,
    warning,
    modelUsed,
    ocrUsed: newOcrUsed,
    ocrQuota: context.ocrQuota,
  };
}

export function loadSampleReceiptBuffer(): Buffer {
  const filePath = path.join(
    process.cwd(),
    "public",
    "images",
    "sample-receipt.jpg",
  );
  return readFileSync(filePath);
}

export function loadSavedReceiptFile(params: {
  fileParam: string;
  businessId: number | null;
  isAdmin: boolean;
}): { buffer: Buffer; mimeType: string } | null {
  const match = params.fileParam
    .trim()
    .match(/^(\d+)\/([a-f0-9-]+)\.(jpg|png|webp)$/);
  if (!match) return null;
  const ownerBizId = Number(match[1]);
  if (!params.isAdmin && ownerBizId !== params.businessId) {
    throw appError("FORBIDDEN", "Bukti nota ini milik usaha lain");
  }
  const baseDir = path.resolve(
    process.env.LABA_DATA_DIR || path.join(process.cwd(), "data"),
    "receipts",
  );
  const resolved = path.resolve(baseDir, params.fileParam.trim());
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  try {
    const buffer = readFileSync(resolved);
    const mimeType =
      match[3] === "png"
        ? "image/png"
        : match[3] === "webp"
          ? "image/webp"
          : "image/jpeg";
    return { buffer, mimeType };
  } catch {
    return null;
  }
}
