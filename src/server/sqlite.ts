import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { hashPassword } from "./auth.ts";
import { PLAN_DEFINITIONS, starterProductsFor } from "../domain/plans.ts";
export { starterProductsFor };

const globalDb = globalThis as unknown as { labaDb?: DatabaseSync };

function tableHasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return rows.some((r) => r.name === column);
}

function tableExists(db: DatabaseSync, table: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
    .get(table);
  return Boolean(row);
}

export function initSchemaAndSeed(db: DatabaseSync) {
  db.exec(`PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;`);

  // Detect legacy single-tenant schema (products without business_id) and migrate cleanly.
  const isLegacy = tableExists(db, "products") && !tableHasColumn(db, "products", "business_id");
  if (isLegacy) {
    const suffix = "_legacy_" + Date.now();
    db.exec("PRAGMA foreign_keys=OFF;");
    for (const t of ["sale_items", "stock_movements", "sales", "products", "expenses", "settings"]) {
      if (tableExists(db, t)) {
        db.exec(`ALTER TABLE ${t} RENAME TO ${t}${suffix};`);
      }
    }
    db.exec("PRAGMA foreign_keys=ON;");
  }

  db.exec(`
CREATE TABLE IF NOT EXISTS platform_config(
  id INTEGER PRIMARY KEY CHECK(id=1),
  saweria_pro_url TEXT NOT NULL DEFAULT 'https://saweria.co/raiQ',
  saweria_business_url TEXT NOT NULL DEFAULT 'https://saweria.co/raiQ',
  pro_price INTEGER NOT NULL DEFAULT 79000,
  business_price INTEGER NOT NULL DEFAULT 199000,
  pro_ocr_quota INTEGER NOT NULL DEFAULT 150,
  business_ocr_quota INTEGER NOT NULL DEFAULT 500,
  payment_instructions TEXT NOT NULL DEFAULT 'Buka tautan Saweria, bayar sesuai nominal paket, lalu cantumkan username atau email akun LABA di pesan dukungan agar Admin Commander dapat mengaktifkan paket Anda.',
  support_whatsapp TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS businesses(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Retail',
  plan TEXT NOT NULL DEFAULT 'basic',
  plan_selected INTEGER NOT NULL DEFAULT 0,
  plan_expires_at TEXT,
  ocr_quota INTEGER NOT NULL DEFAULT 0,
  ocr_used INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outlets(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  business_id INTEGER REFERENCES businesses(id),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'pcs',
  price INTEGER NOT NULL CHECK(price>=0),
  cost INTEGER NOT NULL CHECK(cost>=0),
  stock INTEGER NOT NULL CHECK(stock>=0),
  track_stock INTEGER NOT NULL CHECK(track_stock IN(0,1)),
  UNIQUE(business_id, sku)
);

CREATE TABLE IF NOT EXISTS sales(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  outlet_id INTEGER REFERENCES outlets(id),
  cashier_name TEXT NOT NULL DEFAULT '',
  request_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  business_day TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL,
  total INTEGER NOT NULL,
  costs INTEGER NOT NULL,
  profit INTEGER NOT NULL,
  method TEXT NOT NULL,
  received INTEGER NOT NULL,
  change_amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid',
  UNIQUE(business_id, request_key)
);

CREATE TABLE IF NOT EXISTS sale_items(
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  price INTEGER NOT NULL,
  cost INTEGER NOT NULL,
  tracked INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  product_id INTEGER REFERENCES products(id),
  quantity INTEGER NOT NULL,
  reason TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  label TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Operasional',
  amount INTEGER NOT NULL,
  business_day TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_invoices(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  supplier_name TEXT NOT NULL,
  invoice_number TEXT NOT NULL DEFAULT '',
  invoice_date TEXT NOT NULL,
  image_hash TEXT NOT NULL DEFAULT '',
  fingerprint TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'gemini',
  notes TEXT NOT NULL DEFAULT '',
  receipt_image_path TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id INTEGER NOT NULL REFERENCES purchase_invoices(id),
  product_id INTEGER REFERENCES products(id),
  raw_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit TEXT NOT NULL,
  conversion_factor INTEGER NOT NULL,
  stock_added INTEGER NOT NULL,
  unit_cost INTEGER NOT NULL,
  line_total INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subscription_requests(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  requested_plan TEXT NOT NULL,
  amount INTEGER NOT NULL,
  saweria_sender TEXT NOT NULL DEFAULT '',
  saweria_reference TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT
);

CREATE TABLE IF NOT EXISTS support_tickets(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  admin_reply TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER,
  actor_username TEXT NOT NULL,
  target_business_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS products_biz_idx ON products(business_id);
CREATE INDEX IF NOT EXISTS sales_biz_day_idx ON sales(business_id, business_day);
CREATE INDEX IF NOT EXISTS purchases_biz_fp_idx ON purchase_invoices(business_id, fingerprint);
`);

  const now = new Date().toISOString();
  const proUrl = process.env.SAWERIA_PRO_URL || "https://saweria.co/raiQ";
  const bizUrl = process.env.SAWERIA_BUSINESS_URL || proUrl;
  db.prepare(
    `INSERT OR IGNORE INTO platform_config(
      id, saweria_pro_url, saweria_business_url, pro_price, business_price,
      pro_ocr_quota, business_ocr_quota, payment_instructions, support_whatsapp, updated_at
    ) VALUES(1,?,?,?,?,?,?,?,?,?)`,
  ).run(
    proUrl,
    bizUrl,
    PLAN_DEFINITIONS.pro.priceMonthly,
    PLAN_DEFINITIONS.business.priceMonthly,
    PLAN_DEFINITIONS.pro.ocrQuotaMonthly,
    PLAN_DEFINITIONS.business.ocrQuotaMonthly,
    "Buka tautan Saweria sesuai paket, masukkan nominal yang tertera, lalu tulis username/email akun LABA pada kolom pesan Saweria agar aktivasi berjalan cepat.",
    "",
    now,
  );
  db.exec(`UPDATE platform_config SET saweria_pro_url='https://saweria.co/raiQ' WHERE saweria_pro_url='https://saweria.co/laba-pos';
UPDATE platform_config SET saweria_business_url='https://saweria.co/raiQ' WHERE saweria_business_url='https://saweria.co/laba-pos';`);

  // Always ensure the Admin Commander account exists (username: admin, password: ADMIN_PASSWORD or admin123).
  const adminUser = db.prepare("SELECT id FROM users WHERE username='admin'").get();
  if (!adminUser) {
    const adminPassword = (process.env.ADMIN_PASSWORD || "").trim() || "admin123";
    db.prepare(
      `INSERT INTO users(username, display_name, password_hash, role, business_id, is_active, created_at)
       VALUES('admin', 'Admin Commander', ?, 'super_admin', NULL, 1, ?)`,
    ).run(hashPassword(adminPassword), now);
    db.prepare(
      `INSERT INTO audit_logs(actor_user_id, actor_username, target_business_id, action, detail, created_at)
       VALUES(NULL, 'system', NULL, 'seed_admin', 'Akun Admin Commander dibuat otomatis', ?)`,
    ).run(now);
  }
}

export function database() {
  if (globalDb.labaDb) {
    if (!tableExists(globalDb.labaDb, "platform_config")) {
      initSchemaAndSeed(globalDb.labaDb);
    }
    return globalDb.labaDb;
  }
  const folder = process.env.LABA_DATA_DIR || path.join(process.cwd(), "data");
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(path.join(folder, "laba.sqlite"));
  initSchemaAndSeed(db);
  globalDb.labaDb = db;
  return db;
}

export function resetLocalDatabaseForTests() {
  if (globalDb.labaDb) {
    try {
      globalDb.labaDb.close();
    } catch {
      // ignore close errors during test teardown
    }
    globalDb.labaDb = undefined;
  }
}
