import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { UserRole, PlanId } from "../domain/plans.ts";

export const SESSION_COOKIE_NAME = "laba_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 hari

export type SessionUser = {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  businessId: number | null;
  businessName: string | null;
  businessType: string | null;
  plan: PlanId;
  planSelected: boolean;
  planExpiresAt: string | null;
  ocrQuota: number;
  ocrUsed: number;
  isActive: boolean;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function createSessionToken(): {
  raw: string;
  hash: string;
  expiresAt: string;
} {
  const raw = randomBytes(32).toString("base64url");
  const hash = hashToken(raw);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  return { raw, hash, expiresAt };
}

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

export function normalizeUsername(value: unknown): string {
  const cleaned = String(value || "")
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned.length < 3 || cleaned.length > 80) {
    throw Error("Username atau email harus 3–80 karakter");
  }
  if (!/^[a-z0-9._@+-]+$/.test(cleaned)) {
    throw Error(
      "Username/email hanya boleh huruf, angka, titik, @, _, +, atau -",
    );
  }
  return cleaned;
}

export function readCookieFromHeader(
  cookieHeader: string | null,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function isHttpsRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function buildSessionCookieHeader(
  token: string,
  request: Request,
  maxAgeSeconds = 60 * 60 * 24 * 14,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(request)) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(request: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttpsRequest(request)) parts.push("Secure");
  return parts.join("; ");
}

function normalizeOriginHost(raw: string | null): string {
  return (raw || "")
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/:(443|80)$/, "");
}

export function verifySameOrigin(request: Request): boolean {
  const fetchSite = (request.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (fetchSite === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = normalizeOriginHost(new URL(origin).host);
    const candidates = [
      normalizeOriginHost(request.headers.get("x-forwarded-host")),
      normalizeOriginHost(request.headers.get("x-original-host")),
      normalizeOriginHost(request.headers.get("host")),
    ].filter(Boolean);
    if (candidates.length === 0 || candidates.includes(originHost)) return true;
    // Browsers enforce Sec-Fetch-Site: same-origin unforgeably even when a tunnel rewrites Host to 127.0.0.1.
    if (fetchSite === "same-origin") return true;
    return false;
  } catch {
    return false;
  }
}
