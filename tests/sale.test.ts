import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateSale,
  dateString,
  optionalText,
  type Product,
} from "../src/domain/sale.ts";
const p: Product = {
  id: 1,
  sku: "A",
  name: "Kaos",
  category: "Retail",
  price: 99000,
  cost: 55000,
  stock: 3,
  track_stock: 1,
};
test("harga, diskon, laba dan kembalian dihitung tepat", () => {
  const s = calculateSale(
    [p],
    [{ productId: 1, quantity: 2 }],
    8000,
    200000,
    "Tunai",
  );
  assert.equal(s.total, 190000);
  assert.equal(s.profit, 80000);
  assert.equal(s.change, 10000);
});
test("baris produk duplikat digabung sebelum cek stok", () =>
  assert.throws(
    () =>
      calculateSale(
        [p],
        [
          { productId: 1, quantity: 2 },
          { productId: 1, quantity: 2 },
        ],
        0,
        500000,
        "Tunai",
      ),
    /Stok/,
  ));
test("diskon melebihi subtotal ditolak", () =>
  assert.throws(
    () =>
      calculateSale(
        [p],
        [{ productId: 1, quantity: 1 }],
        100000,
        100000,
        "Tunai",
      ),
    /Diskon/,
  ));
test("layanan tidak dibatasi stok", () =>
  assert.equal(
    calculateSale(
      [{ ...p, track_stock: 0, stock: 0 }],
      [{ productId: 1, quantity: 5 }],
      0,
      0,
      "Transfer",
    ).total,
    495000,
  ));
test("pembayaran tidak cukup ditolak", () =>
  assert.throws(
    () => calculateSale([p], [{ productId: 1, quantity: 1 }], 0, 1000, "Tunai"),
    /Uang/,
  ));
test("jumlah pecahan ditolak", () =>
  assert.throws(
    () =>
      calculateSale([p], [{ productId: 1, quantity: 1.5 }], 0, 0, "Transfer"),
    /Jumlah/,
  ));
test("pajak dihitung pada total tanpa menggelembungkan laba", () => {
  const s = calculateSale(
    [p],
    [{ productId: 1, quantity: 2 }],
    8000,
    220000,
    "Tunai",
    10,
  );
  assert.equal(s.subtotal, 198000);
  assert.equal(s.tax, 19000);
  assert.equal(s.total, 209000);
  assert.equal(s.profit, 80000);
  assert.equal(s.change, 11000);
});
test("produk yang diarsipkan ditolak saat checkout", () =>
  assert.throws(
    () =>
      calculateSale(
        [{ ...p, active: 0 }],
        [{ productId: 1, quantity: 1 }],
        0,
        100000,
        "Tunai",
      ),
    /diarsipkan/,
  ));
test("validasi tanggal dan teks opsional bekerja benar", () => {
  assert.equal(dateString("2026-12-24", "Tanggal"), "2026-12-24");
  assert.throws(() => dateString("2026-02-30", "Tanggal"), /tidak valid/);
  assert.equal(optionalText(undefined, "Catatan"), "");
  assert.equal(optionalText("  Meja 3 ", "Catatan"), "Meja 3");
});
