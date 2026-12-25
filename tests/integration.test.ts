import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { command, getState } from "../src/server/pos-service.ts";
import { database } from "../src/server/sqlite.ts";

test("transaksi, idempotensi, snapshot, rollback dan persaingan stok", async () => {
  const before = process.cwd();
  const folder = mkdtempSync(path.join(tmpdir(), "laba-test-"));
  const cloud = process.env.DATABASE_URL;
  const vercel = process.env.VERCEL;
  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  process.chdir(folder);
  try {
    const initial = await getState();
    const request = {
      action: "checkout",
      requestKey: "test-001",
      items: [{ productId: 1, quantity: 2 }],
      discount: 8000,
      received: 200000,
      method: "Tunai",
    };
    const r = (await command(request)) as { saleId: number };
    assert.equal((await getState()).sales.length, 1);
    assert.equal((await getState()).products[0].stock, 23);
    await command(request);
    assert.equal((await getState()).sales.length, 1);
    await assert.rejects(
      command({ ...request, received: 300000 }),
      /sudah digunakan/,
    );
    await assert.rejects(
      command({
        ...request,
        requestKey: "test-002",
        items: [{ productId: 1, quantity: 999 }],
      }),
      /Stok/,
    );
    assert.equal((await getState()).sales.length, 1);
    assert.equal((await getState()).products[0].stock, 23);
    await command({
      action: "product",
      id: 1,
      sku: "RT001",
      name: "Kaos Baru",
      category: "Retail",
      price: 120000,
      cost: 60000,
      tracked: true,
    });
    assert.equal((await getState()).sales[0].total, 190000);
    assert.equal((await getState()).sales[0].profit, 80000);
    await command({ action: "refund", saleId: r.saleId });
    assert.equal(
      (await getState()).products[0].stock,
      initial.products[0].stock,
    );
    await assert.rejects(
      command({ action: "refund", saleId: r.saleId }),
      /sudah direfund/,
    );

    await command({
      action: "product",
      sku: "RACE",
      name: "Sisa satu",
      category: "Retail",
      price: 10000,
      cost: 4000,
      tracked: true,
    });
    const product = (await getState()).products.find((p) => p.sku === "RACE")!;
    await command({
      action: "stock",
      productId: product.id,
      quantity: 1,
      reason: "Stok awal pengujian",
    });
    const order = {
      action: "checkout",
      items: [{ productId: product.id, quantity: 1 }],
      discount: 0,
      received: 10000,
      method: "Tunai",
    };
    const competing = await Promise.allSettled([
      command({ ...order, requestKey: "race-a" }),
      command({ ...order, requestKey: "race-b" }),
    ]);
    assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(competing.filter((r) => r.status === "rejected").length, 1);
    assert.equal(
      (await getState()).products.find((p) => p.id === product.id)!.stock,
      0,
    );
    const won = competing.find(
      (r) => r.status === "fulfilled",
    ) as PromiseFulfilledResult<{ saleId: number }>;
    const refunds = await Promise.allSettled([
      command({ action: "refund", saleId: won.value.saleId }),
      command({ action: "refund", saleId: won.value.saleId }),
    ]);
    assert.equal(refunds.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      (await getState()).products.find((p) => p.id === product.id)!.stock,
      1,
    );
    const same = await Promise.all([
      command({ ...order, requestKey: "same-request" }),
      command({ ...order, requestKey: "same-request" }),
    ]);
    assert.deepEqual(same[0], same[1]);
    assert.equal(
      (await getState()).products.find((p) => p.id === product.id)!.stock,
      0,
    );

    // Fitur lanjutan: stok awal, hapus vs arsip produk, opname, pengeluaran, pengaturan & pajak
    const created = (await command({
      action: "product",
      sku: "INIT1",
      name: "Produk Stok Awal",
      category: "Retail",
      price: 50000,
      cost: 25000,
      tracked: true,
      initialStock: 12,
    })) as { ok: boolean; productId: number };
    assert.equal(created.ok, true);
    assert.equal(
      (await getState()).products.find((p) => p.id === created.productId)!
        .stock,
      12,
    );
    assert.ok(
      (await getState()).stockMovements.some(
        (m) => m.product_id === created.productId && m.quantity === 12,
      ),
    );

    // Opname stok fisik + tolak perubahan 0
    await assert.rejects(
      command({
        action: "stock",
        productId: created.productId,
        quantity: 0,
        reason: "Nol",
      }),
      /tidak boleh 0/,
    );
    const opname = (await command({
      action: "stock_set",
      productId: created.productId,
      targetStock: 9,
      reason: "Hitung fisik",
    })) as { delta: number };
    assert.equal(opname.delta, -3);
    assert.equal(
      (await getState()).products.find((p) => p.id === created.productId)!
        .stock,
      9,
    );

    // Produk belum terjual bisa dihapus permanen
    const deleted = (await command({
      action: "delete_product",
      productId: created.productId,
    })) as { deleted?: boolean };
    assert.equal(deleted.deleted, true);
    assert.equal(
      (await getState()).products.find((p) => p.id === created.productId),
      undefined,
    );

    // Produk yang pernah terjual (product.id) diarsipkan saat dihapus agar riwayat struk aman
    const archived = (await command({
      action: "delete_product",
      productId: product.id,
    })) as { archived?: boolean };
    assert.equal(archived.archived, true);
    assert.equal(
      (await getState()).products.find((p) => p.id === product.id)!.active,
      0,
    );
    await command({
      action: "toggle_product",
      productId: product.id,
      active: true,
    });
    assert.equal(
      (await getState()).products.find((p) => p.id === product.id)!.active,
      1,
    );

    // Pengeluaran + hapus pengeluaran
    await command({
      action: "expense",
      label: "Beli plastik kemasan",
      amount: 15000,
      category: "Bahan & Stok",
      businessDay: "2026-12-24",
    });
    const expState = await getState();
    assert.equal(expState.expenses.length, 1);
    assert.equal(expState.expenses[0].category, "Bahan & Stok");
    await command({
      action: "delete_expense",
      expenseId: expState.expenses[0].id,
    });
    assert.equal((await getState()).expenses.length, 0);

    // Pengaturan lengkap + pajak 10% dan catatan transaksi
    await command({
      action: "settings",
      name: "Toko Nusantara",
      type: "Kuliner",
      lowStockThreshold: 3,
      taxPercent: 10,
      address: "Jl. Asia Afrika 1",
      phone: "08123456789",
      receiptNote: "Matur nuwun!",
    });
    const sAfter = await getState();
    assert.equal(sAfter.settings.tax_percent, 10);
    assert.equal(sAfter.settings.low_stock_threshold, 3);

    const taxedSale = (await command({
      action: "checkout",
      requestKey: "taxed-001",
      items: [{ productId: 3, quantity: 1 }], // Es Kopi Susu 18.000
      discount: 0,
      received: 20000,
      method: "Tunai",
      note: "Meja 2",
    })) as { saleId: number };
    const latestSale = (await getState()).sales.find(
      (s) => s.id === taxedSale.saleId,
    )!;
    assert.equal(latestSale.tax, 1800);
    assert.equal(latestSale.total, 19800);
    assert.equal(latestSale.change_amount, 200);
    assert.equal(latestSale.note, "Meja 2");

    // Satuan, barcode unik, dan paket contoh produk per jenis usaha
    const withBarcode = (await command({
      action: "product",
      sku: "BAR01",
      name: "Teh Botol",
      category: "Kuliner",
      unit: "botol",
      barcode: "8999999000123",
      price: 7000,
      cost: 3500,
      tracked: true,
      initialStock: 20,
    })) as { productId: number };
    const barProd = (await getState()).products.find(
      (p) => p.id === withBarcode.productId,
    )!;
    assert.equal(barProd.unit, "botol");
    assert.equal(barProd.barcode, "8999999000123");
    await assert.rejects(
      command({
        action: "product",
        sku: "BAR02",
        name: "Produk Duplikat Barcode",
        category: "Kuliner",
        barcode: "8999999000123",
        price: 8000,
        cost: 4000,
        tracked: true,
      }),
      /Barcode/,
    );
    const seededFirst = (await command({
      action: "seed_presets",
      businessType: "Kuliner",
    })) as { added: number };
    assert.equal(seededFirst.added, 4);
    const seededAgain = (await command({
      action: "seed_presets",
      businessType: "Kuliner",
    })) as { added: number };
    assert.equal(seededAgain.added, 0);
  } finally {
    database().close();
    (globalThis as unknown as { labaDb?: unknown }).labaDb = undefined;
    process.chdir(before);
    if (cloud === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = cloud;
    if (vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = vercel;
    rmSync(folder, { recursive: true, force: true });
  }
});
