import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

const globalDb = globalThis as unknown as { labaDb?: DatabaseSync };

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string,
) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!columns.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function database() {
  if (globalDb.labaDb) return globalDb.labaDb;
  const folder = process.env.LABA_DATA_DIR || path.join(process.cwd(), "data");
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(path.join(folder, "laba.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,sku TEXT UNIQUE NOT NULL,name TEXT NOT NULL,category TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),cost INTEGER NOT NULL CHECK(cost>=0),stock INTEGER NOT NULL CHECK(stock>=0),track_stock INTEGER NOT NULL CHECK(track_stock IN(0,1)),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),unit TEXT NOT NULL DEFAULT 'pcs',barcode TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY,request_key TEXT UNIQUE NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,business_day TEXT NOT NULL,subtotal INTEGER NOT NULL,discount INTEGER NOT NULL,tax INTEGER NOT NULL DEFAULT 0,total INTEGER NOT NULL,costs INTEGER NOT NULL,profit INTEGER NOT NULL,method TEXT NOT NULL,received INTEGER NOT NULL,change_amount INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'paid',note TEXT NOT NULL DEFAULT '',refunded_at TEXT);
CREATE TABLE IF NOT EXISTS sale_items(sale_id INTEGER NOT NULL REFERENCES sales(id),product_id INTEGER NOT NULL REFERENCES products(id),name TEXT NOT NULL,quantity INTEGER NOT NULL,price INTEGER NOT NULL,cost INTEGER NOT NULL,tracked INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS stock_movements(id INTEGER PRIMARY KEY,product_id INTEGER REFERENCES products(id),quantity INTEGER NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY,label TEXT NOT NULL,amount INTEGER NOT NULL,business_day TEXT NOT NULL,category TEXT NOT NULL DEFAULT 'Operasional',created_at TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT NOT NULL,type TEXT NOT NULL,low_stock_threshold INTEGER NOT NULL DEFAULT 5,tax_percent INTEGER NOT NULL DEFAULT 0,address TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',receipt_note TEXT NOT NULL DEFAULT 'Terima kasih telah berbelanja!');`);

  // Safe migrations for existing local SQLite databases created by earlier versions.
  ensureColumn(
    db,
    "products",
    "active",
    "INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1))",
  );
  ensureColumn(db, "products", "unit", "TEXT NOT NULL DEFAULT 'pcs'");
  ensureColumn(db, "products", "barcode", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "sales", "tax", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "sales", "note", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "sales", "refunded_at", "TEXT");
  ensureColumn(
    db,
    "expenses",
    "category",
    "TEXT NOT NULL DEFAULT 'Operasional'",
  );
  ensureColumn(db, "expenses", "created_at", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(
    db,
    "settings",
    "low_stock_threshold",
    "INTEGER NOT NULL DEFAULT 5",
  );
  ensureColumn(db, "settings", "tax_percent", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "settings", "address", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "settings", "phone", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(
    db,
    "settings",
    "receipt_note",
    "TEXT NOT NULL DEFAULT 'Terima kasih telah berbelanja!'",
  );

  db.exec(
    `INSERT OR IGNORE INTO settings(id,name,type) VALUES(1,'Usaha LABA','Retail');`,
  );

  if (
    (db.prepare("SELECT count(*) AS n FROM products").get() as { n: number })
      .n === 0
  ) {
    const add = db.prepare(
      "INSERT INTO products(sku,name,category,price,cost,stock,track_stock,active,unit,barcode) VALUES(?,?,?,?,?,?,?,1,?,?)",
    );
    const addMove = db.prepare(
      "INSERT INTO stock_movements(product_id,quantity,reason,created_at) VALUES(?,?,?,?)",
    );
    const now = new Date().toISOString();
    for (const p of [
      [
        "RT001",
        "Kaos Basic Cotton",
        "Retail",
        99000,
        55000,
        25,
        1,
        "pcs",
        "8991001000011",
      ],
      [
        "RT002",
        "Tote Bag Kanvas",
        "Retail",
        65000,
        30000,
        18,
        1,
        "pcs",
        "8991001000028",
      ],
      [
        "KL001",
        "Es Kopi Susu Gula Aren",
        "Kuliner",
        18000,
        8500,
        40,
        1,
        "cup",
        "8992001000014",
      ],
      [
        "JS001",
        "Potong Rambut & Styling",
        "Jasa",
        35000,
        10000,
        0,
        0,
        "layanan",
        "",
      ],
      [
        "RT003",
        "Buku Catatan A5",
        "Retail",
        22000,
        12000,
        4,
        1,
        "pcs",
        "8991001000035",
      ],
      [
        "KL002",
        "Matcha Latte Dingin",
        "Kuliner",
        24000,
        11000,
        28,
        1,
        "cup",
        "8992001000021",
      ],
      [
        "KL003",
        "Croissant Butter",
        "Kuliner",
        22000,
        10500,
        14,
        1,
        "pcs",
        "8992001000038",
      ],
      [
        "KL004",
        "Air Mineral 600ml",
        "Kuliner",
        5000,
        2200,
        60,
        1,
        "botol",
        "8992001000045",
      ],
      [
        "RT004",
        "Tumbler Stainless 500ml",
        "Retail",
        115000,
        65000,
        10,
        1,
        "pcs",
        "8991001000042",
      ],
      ["JS002", "Bungkus Kado & Kartu", "Jasa", 12000, 3500, 0, 0, "paket", ""],
    ] as const) {
      const result = add.run(...p);
      if (p[6] === 1 && p[5] > 0) {
        addMove.run(
          Number(result.lastInsertRowid),
          p[5],
          "Stok awal contoh",
          now,
        );
      }
    }
  }
  globalDb.labaDb = db;
  return db;
}
