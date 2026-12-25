import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  registerUser,
  loginUser,
  getSessionUserByToken,
  logoutSession,
} from "../src/server/auth-service.ts";
import {
  commandForBusiness,
  getStateForBusiness,
} from "../src/server/pos-service.ts";
import {
  adminCommand,
  getAdminDashboard,
} from "../src/server/admin-service.ts";
import {
  processSaweriaWebhook,
  computeSaweriaSignature,
} from "../src/server/saweria.ts";
import { resetLocalDatabaseForTests } from "../src/server/sqlite.ts";

test("multi-tenant POS, transaksi atomik, Saweria upgrade, nota AI & Admin Commander", async () => {
  const beforeCwd = process.cwd();
  const folder = mkdtempSync(path.join(tmpdir(), "laba-saas-test-"));
  const oldDbUrl = process.env.DATABASE_URL;
  const oldVercel = process.env.VERCEL;
  const oldDataDir = process.env.LABA_DATA_DIR;
  const oldWebhookSecret = process.env.SAWERIA_WEBHOOK_SECRET;

  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  process.env.LABA_DATA_DIR = folder;
  process.env.SAWERIA_WEBHOOK_SECRET = "test-saweria-secret-123";
  resetLocalDatabaseForTests();

  try {
    // 1. Admin Commander seeded automatically with admin / admin123
    const adminLogin = await loginUser({
      username: "admin",
      password: "admin123",
    });
    assert.equal(adminLogin.user.role, "super_admin");
    assert.equal(adminLogin.user.businessId, null);

    // 2. Two independent customers register and get completely isolated POS workspaces
    const regA = await registerUser({
      username: "tokobudi",
      displayName: "Budi Santoso",
      password: "password123",
      businessName: "Toko Budi",
      businessType: "Retail",
      seedSamples: true,
    });
    const regB = await registerUser({
      username: "kopisari",
      displayName: "Sari Wijaya",
      password: "password123",
      businessName: "Kopi Sari",
      businessType: "Kuliner",
      seedSamples: true,
    });
    assert.ok(regA.user.businessId && regB.user.businessId);
    assert.notEqual(regA.user.businessId, regB.user.businessId);
    assert.equal(regA.user.plan, "basic");
    assert.equal(regA.user.planSelected, false);

    // Verify session lookup & logout
    const loadedA = await getSessionUserByToken(regA.sessionToken);
    assert.equal(loadedA?.username, "tokobudi");
    await logoutSession(regA.sessionToken);
    assert.equal(await getSessionUserByToken(regA.sessionToken), null);

    // 3. Checkout, idempotency, snapshot pricing, rollback, race condition & refund on Toko Budi
    const bizA = regA.user.businessId!;
    const bizB = regB.user.businessId!;
    const initialA = await getStateForBusiness(bizA);
    const initialB = await getStateForBusiness(bizB);
    assert.equal(initialA.sales.length, 0);
    assert.equal(initialB.sales.length, 0);
    const kaosA = initialA.products.find((p) => p.sku === "RT001")!;

    const order = {
      action: "checkout",
      requestKey: "test-001",
      items: [{ productId: kaosA.id, quantity: 2 }],
      discount: 8000,
      received: 200000,
      method: "Tunai",
    };
    const r = (await commandForBusiness(bizA, regA.user, order)) as {
      saleId: number;
    };
    assert.equal((await getStateForBusiness(bizA)).sales.length, 1);
    assert.equal((await getStateForBusiness(bizB)).sales.length, 0); // tenant isolation!
    assert.equal(
      (await getStateForBusiness(bizA)).products.find((p) => p.id === kaosA.id)!
        .stock,
      23,
    );

    // Idempotent duplicate request
    await commandForBusiness(bizA, regA.user, order);
    assert.equal((await getStateForBusiness(bizA)).sales.length, 1);

    // Same requestKey with altered payload fails
    await assert.rejects(
      commandForBusiness(bizA, regA.user, { ...order, received: 300000 }),
      /sudah digunakan/,
    );

    // Insufficient stock rolls back cleanly
    await assert.rejects(
      commandForBusiness(bizA, regA.user, {
        ...order,
        requestKey: "test-002",
        items: [{ productId: kaosA.id, quantity: 999 }],
      }),
      /Stok/,
    );

    // Editing product price does not mutate historical sale snapshot
    await commandForBusiness(bizA, regA.user, {
      action: "product",
      id: kaosA.id,
      sku: "RT001",
      name: "Kaos Baru",
      category: "Retail",
      unit: "pcs",
      price: 120000,
      cost: 60000,
      tracked: true,
    });
    assert.equal((await getStateForBusiness(bizA)).sales[0].total, 190000);
    assert.equal((await getStateForBusiness(bizA)).sales[0].profit, 80000);

    // Refund once succeeds, second refund fails
    await commandForBusiness(bizA, regA.user, {
      action: "refund",
      saleId: r.saleId,
    });
    assert.equal(
      (await getStateForBusiness(bizA)).products.find((p) => p.id === kaosA.id)!
        .stock,
      25,
    );
    await assert.rejects(
      commandForBusiness(bizA, regA.user, {
        action: "refund",
        saleId: r.saleId,
      }),
      /sudah direfund/,
    );

    // Concurrency race on last 1 unit
    await commandForBusiness(bizA, regA.user, {
      action: "product",
      sku: "RACE",
      name: "Sisa satu",
      category: "Retail",
      price: 10000,
      cost: 4000,
      initialStock: 1,
      tracked: true,
    });
    const raceProd = (await getStateForBusiness(bizA)).products.find(
      (p) => p.sku === "RACE",
    )!;
    const raceOrder = {
      action: "checkout",
      items: [{ productId: raceProd.id, quantity: 1 }],
      discount: 0,
      received: 10000,
      method: "Tunai",
    };
    const competing = await Promise.allSettled([
      commandForBusiness(bizA, regA.user, {
        ...raceOrder,
        requestKey: "race-a",
      }),
      commandForBusiness(bizA, regA.user, {
        ...raceOrder,
        requestKey: "race-b",
      }),
    ]);
    assert.equal(competing.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(competing.filter((x) => x.status === "rejected").length, 1);

    // 4. Plan gating: Basic user cannot commit receipt purchases or record expenses
    await assert.rejects(
      commandForBusiness(bizA, regA.user, {
        action: "expense",
        label: "Listrik",
        amount: 50000,
      }),
      /Pro \/ Business/,
    );
    await assert.rejects(
      commandForBusiness(bizA, regA.user, {
        action: "purchase_commit",
        supplierName: "Grosir",
        items: [],
      }),
      /Pro \/ Business/,
    );

    // Non-admin cannot access Admin Commander
    await assert.rejects(
      adminCommand(regA.user, {
        action: "update_business",
        businessId: bizA,
        plan: "pro",
      }),
      /Admin Commander/,
    );

    // 5. Saweria upgrade request -> Admin Commander approves -> Pro unlocked!
    const subReq = (await commandForBusiness(bizA, regA.user, {
      action: "subscription_request",
      requestedPlan: "pro",
      amount: 79000,
      saweriaSender: "Budi S.",
      saweriaReference: "SWR-123",
      note: "Upgrade tokobudi",
    })) as { requestId: number };

    await adminCommand(adminLogin.user, {
      action: "resolve_subscription",
      requestId: subReq.requestId,
      decision: "approve",
      durationDays: 30,
    });
    const upgradedA = await getStateForBusiness(bizA);
    assert.equal(upgradedA.settings.plan, "pro");
    assert.equal(upgradedA.settings.ocrQuota, 150);

    // 6. Pro user commits receipt with unit conversion (2 lusin × 12 = +24) & new product creation
    const purchaseRes = (await commandForBusiness(bizA, regA.user, {
      action: "purchase_commit",
      supplierName: "GROSIR MAJU JAYA",
      invoiceNumber: "04223/TRX",
      invoiceDate: "2026-12-23",
      imageHash: "abc123hash",
      source: "gemini",
      items: [
        {
          name: "Kaos Baru",
          quantity: 2,
          unit: "lusin",
          conversionFactor: 12,
          unitCost: 600000,
          include: true,
          mode: "match",
          matchedProductId: kaosA.id,
          updateCost: true,
        },
        {
          name: "Susu UHT Full Cream",
          quantity: 12,
          unit: "pcs",
          conversionFactor: 1,
          unitCost: 18000,
          include: true,
          mode: "create",
          suggestedSku: "SU-101",
          suggestedCategory: "Kuliner",
          suggestedSellPrice: 25000,
        },
      ],
    })) as {
      purchaseId: number;
      createdProducts: number;
      updatedProducts: number;
    };
    assert.equal(purchaseRes.createdProducts, 1);
    assert.equal(purchaseRes.updatedProducts, 1);

    const afterPurchase = await getStateForBusiness(bizA);
    const updatedKaos = afterPurchase.products.find((p) => p.id === kaosA.id)!;
    assert.equal(updatedKaos.stock, 49); // 25 + 24
    assert.equal(updatedKaos.cost, 50000); // 600000 / 12
    assert.equal(afterPurchase.purchases.length, 1);
    assert.equal(
      afterPurchase.products.find((p) => p.sku === "SU-101")?.stock,
      12,
    );

    // Duplicate invoice is blocked unless explicitly allowed
    await assert.rejects(
      commandForBusiness(bizA, regA.user, {
        action: "purchase_commit",
        supplierName: "GROSIR MAJU JAYA",
        invoiceNumber: "04223/TRX",
        invoiceDate: "2026-12-23",
        items: [
          {
            name: "Susu UHT Full Cream",
            quantity: 1,
            unit: "pcs",
            conversionFactor: 1,
            unitCost: 18000,
            include: true,
            mode: "create",
            suggestedSku: "SU-DUP",
            suggestedCategory: "Kuliner",
            suggestedSellPrice: 25000,
          },
        ],
      }),
      /Nota serupa sudah tercatat/,
    );

    // 7. Support ticket & Admin Commander reply + POS stock override fix
    const ticket = (await commandForBusiness(bizA, regA.user, {
      action: "support_ticket",
      subject: "Stok kurang 2",
      message: "Tolong bantu cek stok Kaos Baru",
    })) as { ticketId: number };
    await adminCommand(adminLogin.user, {
      action: "reply_ticket",
      ticketId: ticket.ticketId,
      adminReply: "Sudah kami sesuaikan +2 ya!",
      status: "resolved",
    });
    await adminCommand(adminLogin.user, {
      action: "pos_override",
      businessId: bizA,
      payload: {
        action: "stock",
        productId: kaosA.id,
        quantity: 2,
        reason: "Bantu koreksi tiket",
      },
    });
    const afterFix = await getStateForBusiness(bizA);
    assert.equal(afterFix.products.find((p) => p.id === kaosA.id)!.stock, 51);
    assert.equal(afterFix.supportTickets[0].status, "resolved");

    // 8. Saweria Webhook rejects wrong secret & verifies official HMAC Saweria-Callback-Signature
    await assert.rejects(
      processSaweriaWebhook({
        providedSecret: "wrong",
        payload: { amount_raw: 199000, donator_email: "kopisari" },
      }),
      /tidak valid/,
    );
    const saweriaPayload = {
      version: "2022.01",
      id: "saweria-evt-001",
      amount_raw: 199000,
      donator_name: "Sari",
      donator_email: "sari@example.com",
      message: "bayar business untuk kopisari",
    };
    const validSig = computeSaweriaSignature(
      "test-saweria-secret-123",
      saweriaPayload,
    );
    await assert.rejects(
      processSaweriaWebhook({
        callbackSignature: validSig,
        payload: { ...saweriaPayload, amount_raw: 999000 },
      }),
      /Saweria-Callback-Signature/,
    );
    const webhookRes = await processSaweriaWebhook({
      callbackSignature: validSig,
      payload: saweriaPayload,
    });
    assert.equal(webhookRes.matched, true);
    assert.equal((await getStateForBusiness(bizB)).settings.plan, "business");

    // 9. Opname stok fisik (stock_set), hapus produk aman, staf kasir & reset password
    await commandForBusiness(bizA, regA.user, {
      action: "stock_set",
      productId: kaosA.id,
      targetStock: 40,
      reason: "Opname rak bulanan",
    });
    assert.equal(
      (await getStateForBusiness(bizA)).products.find((p) => p.id === kaosA.id)!
        .stock,
      40,
    );

    // Unused product can be deleted; sold product cannot
    await commandForBusiness(bizA, regA.user, {
      action: "product",
      sku: "TMP-DEL",
      name: "Produk Sementara",
      category: "Retail",
      price: 5000,
      cost: 2000,
      initialStock: 3,
      tracked: true,
    });
    const tmpProd = (await getStateForBusiness(bizA)).products.find(
      (p) => p.sku === "TMP-DEL",
    )!;
    await commandForBusiness(bizA, regA.user, {
      action: "delete_product",
      productId: tmpProd.id,
    });
    assert.equal(
      (await getStateForBusiness(bizA)).products.some(
        (p) => p.sku === "TMP-DEL",
      ),
      false,
    );
    await assert.rejects(
      commandForBusiness(bizA, regA.user, {
        action: "delete_product",
        productId: kaosA.id,
      }),
      /riwayat penjualan/,
    );

    // Business tenant creates cashier account, resets password, cashier blocked from settings
    await commandForBusiness(bizB, regB.user, {
      action: "staff_create",
      displayName: "Kasir Sari",
      username: "kasirsari",
      password: "password123",
    });
    const cashierLogin = await loginUser({
      username: "kasirsari",
      password: "password123",
    });
    assert.equal(cashierLogin.user.role, "cashier");
    await assert.rejects(
      commandForBusiness(bizB, cashierLogin.user, {
        action: "settings",
        name: "Diubah Kasir",
        type: "Retail",
      }),
      /pemilik usaha/,
    );
    await commandForBusiness(bizB, regB.user, {
      action: "staff_reset_password",
      userId: cashierLogin.user.id,
      newPassword: "newpassword123",
    });
    const cashierRelogin = await loginUser({
      username: "kasirsari",
      password: "newpassword123",
    });
    assert.equal(cashierRelogin.user.username, "kasirsari");

    // Admin update_business auto-assigns Pro quota when upgrading from Basic with 0 quota
    const regC = await registerUser({
      username: "tokocandra",
      displayName: "Candra",
      password: "password123",
      businessName: "Toko Candra",
      businessType: "Retail",
    });
    await adminCommand(adminLogin.user, {
      action: "update_business",
      businessId: regC.user.businessId!,
      plan: "pro",
      ocrQuota: 0,
      addDays: 30,
    });
    assert.equal(
      (await getStateForBusiness(regC.user.businessId!)).settings.ocrQuota,
      150,
    );

    // verifySameOrigin handles comma-separated x-forwarded-host, :443 ports, and Sec-Fetch-Site cleanly
    const { verifySameOrigin } = await import("../src/server/auth.ts");
    const proxyReq = new Request("http://127.0.0.1:3000/api", {
      headers: {
        origin: "https://laba-pos.app.github.dev",
        "x-forwarded-host": "laba-pos.app.github.dev:443, 127.0.0.1:3000",
      },
    });
    assert.equal(verifySameOrigin(proxyReq), true);

    const tunnelReq = new Request("http://127.0.0.1:3000/api/auth/login", {
      headers: {
        origin: "https://cautious-eureka-3000.app.github.dev",
        host: "127.0.0.1:3000",
        "sec-fetch-site": "same-origin",
      },
    });
    assert.equal(verifySameOrigin(tunnelReq), true);

    const attackerReq = new Request("http://127.0.0.1:3000/api/auth/login", {
      headers: {
        origin: "https://evil.example",
        host: "127.0.0.1:3000",
        "sec-fetch-site": "cross-site",
      },
    });
    assert.equal(verifySameOrigin(attackerReq), false);

    // 10. Admin dashboard aggregates tenants accurately
    const dashboard = await getAdminDashboard();
    assert.equal(dashboard.summary.totalBusinesses, 3);
    assert.equal(dashboard.summary.proBusinesses, 2);
    assert.equal(dashboard.summary.businessTierCount, 1);
    assert.ok(dashboard.auditLogs.length >= 4);
  } finally {
    resetLocalDatabaseForTests();
    process.chdir(beforeCwd);
    if (oldDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldDbUrl;
    if (oldVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = oldVercel;
    if (oldDataDir === undefined) delete process.env.LABA_DATA_DIR;
    else process.env.LABA_DATA_DIR = oldDataDir;
    if (oldWebhookSecret === undefined)
      delete process.env.SAWERIA_WEBHOOK_SECRET;
    else process.env.SAWERIA_WEBHOOK_SECRET = oldWebhookSecret;
    rmSync(folder, { recursive: true, force: true });
  }
});
