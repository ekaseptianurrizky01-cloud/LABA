import {
  buildLabaSystemPrompt,
  buildOfflineAssistantReply,
  type KnowledgePlatformInfo,
  type TenantChatContext,
} from "../domain/laba-knowledge.ts";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;

const rateState = globalThis as unknown as {
  labaChatRate?: Map<string, number[]>;
};

function checkRateLimit(key: string) {
  if (!rateState.labaChatRate) rateState.labaChatRate = new Map();
  const map = rateState.labaChatRate;
  const now = Date.now();
  const hits = (map.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX_REQUESTS) {
    throw Error(
      "Terlalu banyak pesan dalam 1 menit. Tunggu sebentar lalu coba lagi.",
    );
  }
  hits.push(now);
  if (map.size > 1000) map.clear();
  map.set(key, hits);
}

function getChatApiKey(): string {
  return (
    process.env.GEMINI_CHAT_API_KEY ||
    process.env.GEMINI_API_KEY ||
    ""
  ).trim();
}

export function isGeminiChatConfigured(): boolean {
  return Boolean(getChatApiKey());
}

export function maskedGeminiChatKeyHint(): string {
  const key = getChatApiKey();
  if (!key) return "Mode Lokal";
  if (key.length <= 10) return "Terpasang";
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

export function sanitizeChatMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw Error("Tulis pertanyaan Anda terlebih dahulu");
  }
  const trimmed = raw.slice(-12);
  const messages: ChatMessage[] = [];
  for (const entry of trimmed) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as { role?: unknown; content?: unknown };
    const role = obj.role === "assistant" ? "assistant" : "user";
    const content = String(obj.content || "").trim();
    if (!content) continue;
    if (content.length > 800) {
      throw Error("Pertanyaan terlalu panjang (maks. 800 karakter)");
    }
    messages.push({ role, content });
  }
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    throw Error("Pesan terakhir harus berupa pertanyaan pengguna");
  }
  return messages;
}

export async function askLabaChatbot(params: {
  rateKey: string;
  messages: unknown;
  platform: KnowledgePlatformInfo;
  tenant?: TenantChatContext | null;
}): Promise<{ reply: string; modelUsed: string }> {
  checkRateLimit(params.rateKey);
  const messages = sanitizeChatMessages(params.messages);
  const lastQuestion = messages[messages.length - 1].content;
  const apiKey = getChatApiKey();
  if (!apiKey) {
    return {
      reply: buildOfflineAssistantReply({
        question: lastQuestion,
        platform: params.platform,
        tenant: params.tenant,
      }),
      modelUsed: "local-knowledge",
    };
  }

  const systemPrompt = buildLabaSystemPrompt({
    platform: params.platform,
    tenant: params.tenant,
  });

  const preferredModel = (
    process.env.GEMINI_CHAT_MODEL ||
    process.env.GEMINI_MODEL ||
    "gemini-2.5-flash"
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

  const payload = JSON.stringify({
    system_instruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    generationConfig: {
      temperature: 0.1,
      topP: 0.8,
      maxOutputTokens: 700,
    },
  });

  let lastError = "Gagal menghubungi Asisten AI LABA";
  for (const base of bases) {
    for (const model of models) {
      const endpoint = base.isVertex
        ? `${base.urlBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
        : `${base.urlBase}/models/${encodeURIComponent(model)}:generateContent`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (!base.isVertex) headers["x-goog-api-key"] = apiKey;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: payload,
          signal: controller.signal,
        });
        if (!res.ok) {
          const textBody = await res.text().catch(() => "");
          lastError = `AI HTTP ${res.status}: ${textBody.slice(0, 160)}`;
          if (res.status === 404) continue;
          if (res.status === 401 || res.status === 403) break;
          continue;
        }
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const reply =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("")
            .trim() || "";
        if (!reply) {
          lastError = "AI tidak mengembalikan jawaban";
          continue;
        }
        return { reply, modelUsed: model };
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Koneksi AI terputus";
      } finally {
        clearTimeout(timeout);
      }
    }
  }
  console.warn("LABA Chat API fallback lokal:", lastError);
  return {
    reply: buildOfflineAssistantReply({
      question: lastQuestion,
      platform: params.platform,
      tenant: params.tenant,
    }),
    modelUsed: "local-knowledge",
  };
}
