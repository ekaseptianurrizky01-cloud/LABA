import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildLabaSystemPrompt,
  buildOfflineAssistantReply,
} from "../src/domain/laba-knowledge.ts";
import {
  askLabaChatbot,
  sanitizeChatMessages,
} from "../src/server/chat-service.ts";

const platform = {
  pro_price: 79000,
  business_price: 199000,
  pro_ocr_quota: 150,
  business_ocr_quota: 500,
  saweria_pro_url: "https://saweria.co/contoh-laba",
  saweria_business_url: "https://saweria.co/contoh-laba",
  payment_instructions: "Tulis username pada pesan Saweria.",
};

test("system prompt publik memuat fakta BMC v3.0 & harga dinamis tanpa bocorkan rahasia", () => {
  const prompt = buildLabaSystemPrompt({ platform, tenant: null });
  assert.match(prompt, /79\.000/);
  assert.match(prompt, /199\.000/);
  assert.match(prompt, /150 foto nota/);
  assert.match(prompt, /500 foto nota/);
  assert.match(prompt, /saweria\.co\/contoh-laba/);
  assert.match(prompt, /Osterwalder & Pigneur/);
  assert.match(prompt, /Saweria-Callback-Signature/);
  assert.match(prompt, /ANTI-HALUSINASI/);
  assert.doesNotMatch(prompt, /admin123/);
  assert.doesNotMatch(prompt, /AQ\.Ab8RN/);
});

test("system prompt tenant menyertakan data aktual usaha secara terisolasi", () => {
  const prompt = buildLabaSystemPrompt({
    platform,
    tenant: {
      businessName: "Kopi Senja",
      businessType: "Kuliner",
      plan: "pro",
      planExpiresAt: "2027-01-22T00:00:00.000Z",
      ocrUsed: 12,
      ocrQuota: 150,
      productCount: 8,
      lowStockNames: [{ name: "Sirup Aren", stock: 3, unit: "btl" }],
      todaySalesCount: 5,
      todayRevenue: 250000,
      todayProfit: 125000,
      todayExpenses: 25000,
      marginPercent: 50,
      topProducts: [{ name: "Es Kopi Susu", qty: 10, revenue: 180000 }],
      openTicketsCount: 1,
      pendingUpgradePlan: null,
    },
  });
  assert.match(prompt, /Kopi Senja/);
  assert.match(prompt, /250\.000/);
  assert.match(prompt, /125\.000/);
  assert.match(prompt, /50\.0%/);
  assert.match(prompt, /Sirup Aren \(3 btl\)/);
  assert.match(prompt, /12 \/ 150/);
});

test("sanitizeChatMessages memvalidasi urutan pesan dan batas panjang", () => {
  assert.throws(() => sanitizeChatMessages([]), /Tulis pertanyaan/);
  assert.throws(
    () => sanitizeChatMessages([{ role: "assistant", content: "Halo" }]),
    /terakhir harus/,
  );
  assert.throws(
    () => sanitizeChatMessages([{ role: "user", content: "a".repeat(900) }]),
    /terlalu panjang/,
  );
  const ok = sanitizeChatMessages([
    { role: "user", content: "Halo" },
    { role: "assistant", content: "Halo juga" },
    { role: "user", content: "Apa itu LABA?" },
  ]);
  assert.equal(ok.length, 3);
  assert.equal(ok[2].content, "Apa itu LABA?");
});

test("mode asisten lokal bekerja deterministik saat API Gemini tidak dikonfigurasi", async () => {
  const oldChatKey = process.env.GEMINI_CHAT_API_KEY;
  const oldApiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_CHAT_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const localReply = buildOfflineAssistantReply({
      question: "Berapa omzet dan laba hari ini?",
      platform,
      tenant: {
        businessName: "Kopi Senja",
        businessType: "Kuliner",
        plan: "pro",
        planExpiresAt: null,
        ocrUsed: 2,
        ocrQuota: 150,
        productCount: 5,
        lowStockNames: [],
        todaySalesCount: 3,
        todayRevenue: 150000,
        todayProfit: 60000,
        todayExpenses: 10000,
        marginPercent: 40,
        topProducts: [{ name: "Es Kopi Susu", qty: 5, revenue: 90000 }],
        openTicketsCount: 0,
        pendingUpgradePlan: null,
      },
    });
    assert.match(localReply, /150\.000/);
    assert.match(localReply, /60\.000/);
    assert.match(localReply, /Mode Pengetahuan Lokal/);

    const res = await askLabaChatbot({
      rateKey: "test-offline-chat",
      messages: [
        { role: "user", content: "Bagaimana cara upgrade lewat Saweria?" },
      ],
      platform,
      tenant: null,
    });
    assert.equal(res.modelUsed, "local-knowledge");
    assert.match(res.reply, /saweria\.co\/contoh-laba/);
  } finally {
    if (oldChatKey !== undefined) process.env.GEMINI_CHAT_API_KEY = oldChatKey;
    if (oldApiKey !== undefined) process.env.GEMINI_API_KEY = oldApiKey;
  }
});
