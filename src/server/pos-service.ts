import type { Sale, StockMovement } from "../types.ts";
import { readDatabase, writeDatabase } from "./database.ts";
import {
  calculateSale,
  dateString,
  integer,
  optionalText,
  text,
  type Product,
} from "../domain/sale.ts";

export const EXPENSE_CATEGORIES = [
  "Bahan & Stok",
  "Operasional",
  "Gaji & Upah",
  "Sewa & Utilitas",
  "Promosi",
  "Lainnya",
] as const;

export const BUSINESS_TYPES = ["Retail", "Kuliner", "Jasa", "Lainnya"] as const;

type PresetItem = readonly [
  sku: string,
  name: string,
  category: string,
  price: number,
  cost: number,
  stock: number,
  tracked: number,
  unit: string,
  barcode: string,
];

const PRESET_CATALOGS: Record<(typeof BUSINESS_TYPES)[number], PresetItem[]> = {
  Retail: [
    [
      "RT101",
      "Kemeja Oxford Polos",
      "Retail",
      149000,
      85000,
      15,
      1,
      "pcs",
      "8991001001018",
    ],
    [
      "RT102",
      "Topi Baseball Kanvas",
      "Retail",
      55000,
      26000,
      20,
      1,
      "pcs",
      "8991001001025",
    ],
    [
      "RT103",
      "Botol Minum Sports 750ml",
      "Retail",
      89000,
      45000,
      12,
      1,
      "pcs",
      "8991001001032",
    ],
    [
      "RT104",
      "Tas Selempang Mini",
      "Retail",
      125000,
      68000,
      8,
      1,
      "pcs",
      "8991001001049",
    ],
  ],
  Kuliner: [
    [
      "KL101",
      "Americano Dingin",
      "Kuliner",
      16000,
      5500,
      50,
      1,
      "cup",
      "8992001001011",
    ],
    [
      "KL102",
      "Rice Bowl Ayam Teriyaki",
      "Kuliner",
      28000,
      13500,
      25,
      1,
      "porsi",
      "8992001001028",
    ],
    [
      "KL103",
      "Pisang Goreng Keju",
      "Kuliner",
      18000,
      8000,
      20,
      1,
      "porsi",
      "8992001001035",
    ],
    [
      "KL104",
      "Teh Tarik Susu",
      "Kuliner",
      15000,
      6000,
      35,
      1,
      "cup",
      "8992001001042",
    ],
  ],
  Jasa: [
    ["JS101", "Cuci & Blow Rambut", "Jasa", 45000, 12000, 0, 0, "layanan", ""],
    [
      "JS102",
      "Creambath Aromaterapi",
      "Jasa",
      75000,
      25000,
      0,
      0,
      "layanan",
      "",
    ],
    ["JS103", "Konsultasi Perawatan", "Jasa", 50000, 10000, 0, 0, "sesi", ""],
    ["JS104", "Paket Layanan Express", "Jasa", 95000, 30000, 0, 0, "paket", ""],
  ],
  Lainnya: [
    [
      "UM101",
      "Paket Produk Unggulan",
      "Lainnya",
      75000,
      40000,
      15,
      1,
      "paket",
      "8993001001018",
    ],
    [
      "UM102",
      "Jasa Pengiriman Cepat",
      "Jasa",
      20000,
      8000,
      0,
      0,
      "layanan",
      "",
    ],
    [
      "UM103",
      "Aksesoris Tambahan",
      "Retail",
      35000,
      16000,
      20,
      1,
      "pcs",
      "8993001001032",
    ],
    [
      "UM104",
      "Minuman Pendamping",
      "Kuliner",
      12000,
      5000,
      30,
      1,
      "botol",
      "8993001001049",
    ],
  ],
};

export const day = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);

export async function getState() {
  return readDatabase(async (db) => {
    const rawProducts = await db.all(
      "SELECT * FROM products ORDER BY active DESC, id ASC",
    );
    const products: Product[] = rawProducts.map((p) => ({
      id: Number(p.id),
      sku: String(p.sku),
      name: String(p.name),
      category: String(p.category),
      price: Number(p.price),
      cost: Number(p.cost),
      stock: Number(p.stock),
      track_stock: Number(p.track_stock),
      active: Number(p.active ?? 1),
      unit: String(p.unit || "pcs"),
      barcode: String(p.barcode || ""),
    }));
    const sales = await db.all("SELECT * FROM sales ORDER BY id DESC");
    const items = await db.all(
      "SELECT * FROM sale_items ORDER BY sale_id,product_id",
    );
    const grouped = new Map<number, typeof items>();
    for (const item of items) {
      const id = Number(item.sale_id);
      const group = grouped.get(id) ?? [];
      group.push(item);
      grouped.set(id, group);
    }
    const stockMovements = (await db.all(
      "SELECT sm.id, sm.product_id, COALESCE(p.name, 'Produk terhapus') AS product_name, COALESCE(p.sku, '-') AS product_sku, COALESCE(p.unit, 'pcs') AS product_unit, sm.quantity, sm.reason, sm.created_at FROM stock_movements sm LEFT JOIN products p ON p.id = sm.product_id ORDER BY sm.id DESC LIMIT 200",
    )) as unknown as StockMovement[];
    const expenses = await db.all(
      "SELECT * FROM expenses ORDER BY business_day DESC, id DESC",
    );
    const rawSettings = await db.get("SELECT * FROM settings WHERE id=1");
    return {
      products,
      sales: sales.map((s) => ({
        ...s,
        tax: Number(s.tax ?? 0),
        note: String(s.note ?? ""),
        refunded_at: s.refunded_at ? String(s.refunded_at) : null,
        items: grouped.get(Number(s.id)) ?? [],
      })) as unknown as Sale[],
      expenses: expenses.map((e) => ({
        id: Number(e.id),
        label: String(e.label),
        amount: Number(e.amount),
        business_day: String(e.business_day),
        category: String(e.category ?? "Operasional"),
        created_at: String(e.created_at ?? ""),
      })),
      stockMovements,
      settings: {
        name: String(rawSettings?.name ?? "Usaha LABA"),
        type: String(rawSettings?.type ?? "Retail"),
        low_stock_threshold: Number(rawSettings?.low_stock_threshold ?? 5),
        tax_percent: Number(rawSettings?.tax_percent ?? 0),
        address: String(rawSettings?.address ?? ""),
        phone: String(rawSettings?.phone ?? ""),
        receipt_note: String(
          rawSettings?.receipt_note ?? "Terima kasih telah berbelanja!",
        ),
      },
      businessDay: day(),
      mode: process.env.DATABASE_URL
        ? ("postgres-single-business" as const)
        : ("local-learning" as const),
    };
  });
}

export async function command(input: Record<string, unknown>) {
  return writeDatabase(async (db) => {
    switch (input.action) {
      case "checkout": {
        const key = text(input.requestKey, "ID permintaan", 100);
        const note = optionalText(input.note, "Catatan transaksi", 120);
        const payload = JSON.stringify({
          items: input.items,
          discount: input.discount,
          received: input.received,
          method: input.method,
          ...(note ? { note } : {}),
        });
        const prior = await db.get("SELECT * FROM sales WHERE request_key=?", [
          key,
        ]);
        if (prior) {
          if (prior.payload !== payload)
            throw Error("ID permintaan sudah digunakan untuk transaksi lain");
          return { saleId: Number(prior.id) };
        }
        const products = (await db.all(
          "SELECT * FROM products",
        )) as unknown as Product[];
        const settings = await db.get(
          "SELECT tax_percent FROM settings WHERE id=1",
        );
        const taxPercent = Number(settings?.tax_percent ?? 0);
        const sale = calculateSale(
          products,
          input.items,
          input.discount,
          input.received,
          input.method,
          taxPercent,
        );
        const now = new Date().toISOString();
        const inserted = await db.get(
          "INSERT INTO sales(request_key,payload,created_at,business_day,subtotal,discount,tax,total,costs,profit,method,received,change_amount,status,note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'paid',?) RETURNING id",
          [
            key,
            payload,
            now,
            day(),
            sale.subtotal,
            sale.discount,
            sale.tax,
            sale.total,
            sale.costs,
            sale.profit,
            sale.method,
            sale.received,
            sale.change,
            note,
          ],
        );
        if (!inserted) throw Error("Transaksi tidak berhasil dibuat");
        const id = Number(inserted.id);
        for (const i of sale.items) {
          await db.run(
            "INSERT INTO sale_items(sale_id,product_id,name,quantity,price,cost,tracked) VALUES(?,?,?,?,?,?,?)",
            [id, i.productId, i.name, i.quantity, i.price, i.cost, i.tracked],
          );
          if (i.tracked) {
            await db.run("UPDATE products SET stock=stock-? WHERE id=?", [
              i.quantity,
              i.productId,
            ]);
            await db.run(
              "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
              [i.productId, -i.quantity, "Penjualan #" + id, now],
            );
          }
        }
        return { saleId: id };
      }
      case "refund": {
        const id = integer(input.saleId, "Transaksi", 1);
        const sale = await db.get("SELECT * FROM sales WHERE id=?", [id]);
        if (!sale) throw Error("Transaksi tidak ditemukan");
        if (sale.status === "refunded") throw Error("Transaksi sudah direfund");
        const now = new Date().toISOString();
        for (const i of await db.all(
          "SELECT * FROM sale_items WHERE sale_id=?",
          [id],
        )) {
          if (i.tracked) {
            await db.run("UPDATE products SET stock=stock+? WHERE id=?", [
              Number(i.quantity),
              Number(i.product_id),
            ]);
            await db.run(
              "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
              [Number(i.product_id), Number(i.quantity), "Refund #" + id, now],
            );
          }
        }
        await db.run(
          "UPDATE sales SET status='refunded', refunded_at=? WHERE id=?",
          [now, id],
        );
        return { saleId: id };
      }
      case "product": {
        const sku = text(input.sku, "SKU", 40).toUpperCase(),
          name = text(input.name, "Nama"),
          category = text(input.category, "Kategori", 40);
        const unit = optionalText(input.unit, "Satuan", 20) || "pcs";
        const barcode = optionalText(input.barcode, "Barcode", 40);
        const price = integer(input.price, "Harga"),
          cost = integer(input.cost, "Modal"),
          tracked = input.tracked === true ? 1 : 0;
        const id = input.id ? integer(input.id, "ID", 1) : 0;
        if (barcode) {
          const dupBarcode = await db.get(
            "SELECT id FROM products WHERE barcode=? AND id!=?",
            [barcode, id],
          );
          if (dupBarcode) throw Error("Barcode sudah dipakai produk lain");
        }
        if (id) {
          const existing = await db.get("SELECT * FROM products WHERE id=?", [
            id,
          ]);
          if (!existing) throw Error("Produk tidak ditemukan");
          const active =
            input.active === undefined
              ? Number(existing.active ?? 1)
              : input.active === true || input.active === 1
                ? 1
                : 0;
          await db.run(
            "UPDATE products SET sku=?,name=?,category=?,price=?,cost=?,track_stock=?,active=?,unit=?,barcode=? WHERE id=?",
            [
              sku,
              name,
              category,
              price,
              cost,
              tracked,
              active,
              unit,
              barcode,
              id,
            ],
          );
          return { ok: true, productId: id };
        } else {
          const initialStock =
            tracked && input.initialStock !== undefined
              ? integer(input.initialStock, "Stok awal", 0, 100000)
              : 0;
          const inserted = await db.get(
            "INSERT INTO products(sku,name,category,price,cost,stock,track_stock,active,unit,barcode) VALUES(?,?,?,?,?,?,?,1,?,?) RETURNING id",
            [
              sku,
              name,
              category,
              price,
              cost,
              initialStock,
              tracked,
              unit,
              barcode,
            ],
          );
          const productId = Number(inserted?.id);
          if (tracked && initialStock > 0 && productId) {
            await db.run(
              "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
              [
                productId,
                initialStock,
                "Stok awal produk",
                new Date().toISOString(),
              ],
            );
          }
          return { ok: true, productId };
        }
      }
      case "seed_presets": {
        const businessType = text(
          input.businessType,
          "Jenis usaha",
          40,
        ) as (typeof BUSINESS_TYPES)[number];
        if (!BUSINESS_TYPES.includes(businessType))
          throw Error("Jenis usaha tidak valid");
        const presets = PRESET_CATALOGS[businessType];
        const existingRows = await db.all("SELECT sku, barcode FROM products");
        const existingSkus = new Set(
          existingRows.map((r) => String(r.sku).toUpperCase()),
        );
        const existingBarcodes = new Set(
          existingRows.map((r) => String(r.barcode || "")).filter(Boolean),
        );
        const now = new Date().toISOString();
        let added = 0;
        for (const [
          sku,
          name,
          category,
          price,
          cost,
          stock,
          tracked,
          unit,
          barcode,
        ] of presets) {
          if (existingSkus.has(sku.toUpperCase())) continue;
          const safeBarcode =
            barcode && existingBarcodes.has(barcode) ? "" : barcode;
          const inserted = await db.get(
            "INSERT INTO products(sku,name,category,price,cost,stock,track_stock,active,unit,barcode) VALUES(?,?,?,?,?,?,?,1,?,?) RETURNING id",
            [
              sku,
              name,
              category,
              price,
              cost,
              stock,
              tracked,
              unit,
              safeBarcode,
            ],
          );
          const productId = Number(inserted?.id);
          if (tracked === 1 && stock > 0 && productId) {
            await db.run(
              "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
              [productId, stock, `Paket contoh ${businessType}`, now],
            );
          }
          added++;
        }
        return { ok: true, added, businessType };
      }
      case "toggle_product": {
        const id = integer(input.productId, "Produk", 1);
        const existing = await db.get("SELECT id FROM products WHERE id=?", [
          id,
        ]);
        if (!existing) throw Error("Produk tidak ditemukan");
        const active = input.active === true || input.active === 1 ? 1 : 0;
        await db.run("UPDATE products SET active=? WHERE id=?", [active, id]);
        return { ok: true, active };
      }
      case "delete_product": {
        const id = integer(input.productId, "Produk", 1);
        const existing = await db.get("SELECT id FROM products WHERE id=?", [
          id,
        ]);
        if (!existing) throw Error("Produk tidak ditemukan");
        const usedInSales = await db.get(
          "SELECT sale_id FROM sale_items WHERE product_id=? LIMIT 1",
          [id],
        );
        if (usedInSales) {
          await db.run("UPDATE products SET active=0 WHERE id=?", [id]);
          return { ok: true, archived: true };
        }
        await db.run("DELETE FROM stock_movements WHERE product_id=?", [id]);
        await db.run("DELETE FROM products WHERE id=?", [id]);
        return { ok: true, deleted: true };
      }
      case "stock": {
        const id = integer(input.productId, "Produk", 1),
          qty = integer(input.quantity, "Penyesuaian", -100000, 100000),
          reason = text(input.reason, "Alasan");
        if (qty === 0) throw Error("Perubahan jumlah tidak boleh 0");
        const p = await db.get("SELECT * FROM products WHERE id=?", [id]);
        if (!p || !p.track_stock) throw Error("Produk tidak memakai stok");
        if (Number(p.stock) + qty < 0) throw Error("Stok tidak boleh negatif");
        await db.run("UPDATE products SET stock=stock+? WHERE id=?", [qty, id]);
        await db.run(
          "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
          [id, qty, reason, new Date().toISOString()],
        );
        return { ok: true };
      }
      case "stock_set": {
        const id = integer(input.productId, "Produk", 1);
        const target = integer(input.targetStock, "Stok fisik", 0, 1_000_000);
        const reason = text(input.reason, "Alasan");
        const p = await db.get("SELECT * FROM products WHERE id=?", [id]);
        if (!p || !p.track_stock) throw Error("Produk tidak memakai stok");
        const delta = target - Number(p.stock);
        if (delta === 0)
          throw Error("Stok fisik sudah sama dengan stok sistem");
        await db.run("UPDATE products SET stock=? WHERE id=?", [target, id]);
        await db.run(
          "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
          [id, delta, "Stok opname: " + reason, new Date().toISOString()],
        );
        return { ok: true, delta };
      }
      case "expense": {
        const category =
          input.category === undefined
            ? "Operasional"
            : text(input.category, "Kategori biaya", 40);
        if (
          !EXPENSE_CATEGORIES.includes(
            category as (typeof EXPENSE_CATEGORIES)[number],
          )
        )
          throw Error("Kategori pengeluaran tidak valid");
        const businessDay =
          input.businessDay === undefined || input.businessDay === ""
            ? day()
            : dateString(input.businessDay, "Tanggal pengeluaran");
        await db.run(
          "INSERT INTO expenses(label,amount,business_day,category,created_at) VALUES(?,?,?,?,?)",
          [
            text(input.label, "Keterangan"),
            integer(input.amount, "Biaya", 1),
            businessDay,
            category,
            new Date().toISOString(),
          ],
        );
        return { ok: true };
      }
      case "delete_expense": {
        const id = integer(input.expenseId, "Pengeluaran", 1);
        const existing = await db.get("SELECT id FROM expenses WHERE id=?", [
          id,
        ]);
        if (!existing) throw Error("Pengeluaran tidak ditemukan");
        await db.run("DELETE FROM expenses WHERE id=?", [id]);
        return { ok: true };
      }
      case "settings": {
        const type = text(input.type, "Jenis usaha", 40);
        if (!BUSINESS_TYPES.includes(type as (typeof BUSINESS_TYPES)[number]))
          throw Error("Jenis usaha tidak valid");
        const current = await db.get("SELECT * FROM settings WHERE id=1");
        const lowStockThreshold =
          input.lowStockThreshold === undefined
            ? Number(current?.low_stock_threshold ?? 5)
            : integer(input.lowStockThreshold, "Batas stok menipis", 0, 1000);
        const taxPercent =
          input.taxPercent === undefined
            ? Number(current?.tax_percent ?? 0)
            : integer(input.taxPercent, "Pajak (%)", 0, 30);
        const address =
          input.address === undefined
            ? String(current?.address ?? "")
            : optionalText(input.address, "Alamat usaha", 160);
        const phone =
          input.phone === undefined
            ? String(current?.phone ?? "")
            : optionalText(input.phone, "Nomor telepon", 30);
        const receiptNote =
          input.receiptNote === undefined
            ? String(current?.receipt_note ?? "Terima kasih telah berbelanja!")
            : optionalText(input.receiptNote, "Catatan struk", 160);
        await db.run(
          "UPDATE settings SET name=?,type=?,low_stock_threshold=?,tax_percent=?,address=?,phone=?,receipt_note=? WHERE id=1",
          [
            text(input.name, "Nama usaha"),
            type,
            lowStockThreshold,
            taxPercent,
            address,
            phone,
            receiptNote || "Terima kasih telah berbelanja!",
          ],
        );
        return { ok: true };
      }
      default:
        throw Error("Aksi tidak dikenal");
    }
  });
}
