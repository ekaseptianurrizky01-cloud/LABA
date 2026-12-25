import type {
  Sale,
  State,
  PurchaseInvoice,
  SubscriptionRequest,
  SupportTicket,
} from "../types.ts";
import {
  isPostgresConfigured,
  queryPostgresOne,
  readDatabase,
  writeDatabase,
  type DatabaseSession,
} from "./database.ts";
import { calculateSale, integer, text, type Product } from "../domain/sale.ts";
import {
  hasFeature,
  isBusinessType,
  isPlanId,
  PLAN_DEFINITIONS,
  type PlanId,
} from "../domain/plans.ts";
import {
  invoiceFingerprint,
  validatePurchaseCommit,
} from "../domain/receipt.ts";
import { appError } from "./api-error.ts";
import {
  getPlatformConfigWithDb,
  invalidateSessionsForBusiness,
  type PlatformConfig,
} from "./auth-service.ts";
import { hashPassword, normalizeUsername, type SessionUser } from "./auth.ts";

export const day = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(),
  );

function resolveEffectivePlan(rawPlan: unknown, expiresAt: unknown): PlanId {
  const plan: PlanId = isPlanId(rawPlan) ? rawPlan : "basic";
  if (plan === "basic") return "basic";
  if (expiresAt && typeof expiresAt === "string") {
    const ms = Date.parse(expiresAt);
    if (Number.isFinite(ms) && ms < Date.now()) return "basic";
  }
  return plan;
}

function buildStatePayload(params: {
  businessId: number;
  biz: Record<string, unknown>;
  products: Product[];
  salesRows: Record<string, unknown>[];
  saleItems: Record<string, unknown>[];
  stockMovements: Record<string, unknown>[];
  expenses: Record<string, unknown>[];
  purchaseRows: Record<string, unknown>[];
  purchaseItems: Record<string, unknown>[];
  outlets: Record<string, unknown>[];
  staff: Record<string, unknown>[];
  subscriptionRequests: SubscriptionRequest[];
  supportTickets: SupportTicket[];
  platform?: PlatformConfig;
  viewerRole?: string;
}): State {
  const plan = resolveEffectivePlan(
    params.biz.plan,
    params.biz.plan_expires_at,
  );
  const groupedSales = new Map<number, Record<string, unknown>[]>();
  for (const item of params.saleItems) {
    const id = Number(item.sale_id);
    const list = groupedSales.get(id) ?? [];
    list.push(item);
    groupedSales.set(id, list);
  }
  const groupedPurchases = new Map<number, Record<string, unknown>[]>();
  for (const item of params.purchaseItems) {
    const id = Number(item.purchase_id);
    const list = groupedPurchases.get(id) ?? [];
    list.push(item);
    groupedPurchases.set(id, list);
  }

  return {
    products: params.products,
    sales: params.salesRows.map((s) => ({
      ...s,
      items: groupedSales.get(Number(s.id)) ?? [],
    })) as unknown as Sale[],
    expenses: params.expenses as unknown as State["expenses"],
    stockMovements: params.stockMovements as unknown as State["stockMovements"],
    purchases: params.purchaseRows.map((inv) => ({
      ...inv,
      items: groupedPurchases.get(Number(inv.id)) ?? [],
    })) as unknown as PurchaseInvoice[],
    outlets: params.outlets as unknown as State["outlets"],
    staff: params.staff as unknown as State["staff"],
    subscriptionRequests: params.subscriptionRequests,
    supportTickets: params.supportTickets,
    settings: {
      businessId: params.businessId,
      name: String(params.biz.name),
      type: String(params.biz.type),
      plan,
      rawPlan: String(params.biz.plan),
      planSelected: Boolean(Number(params.biz.plan_selected)),
      planExpiresAt: params.biz.plan_expires_at
        ? String(params.biz.plan_expires_at)
        : null,
      ocrQuota: Number(params.biz.ocr_quota ?? 0),
      ocrUsed: Number(params.biz.ocr_used ?? 0),
      isActive: Boolean(Number(params.biz.is_active)),
      notes:
        params.viewerRole === "super_admin"
          ? String(params.biz.notes || "")
          : "",
    },
    platform: params.platform,
    businessDay: day(),
    mode: isPostgresConfigured() ? "postgres-saas" : "local-sqlite-saas",
  };
}

export async function getStateForBusiness(
  businessId: number,
  options?: { viewerRole?: string; includePlatform?: boolean },
): Promise<State> {
  // Single round-trip PostgreSQL snapshot query avoids 13+ sequential WAN round-trips.
  if (isPostgresConfigured()) {
    const includePlatform = options?.includePlatform !== false;
    const row = await queryPostgresOne(
      `SELECT json_build_object(
        'biz', (SELECT row_to_json(b) FROM laba.businesses b WHERE b.id = $1),
        'products', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM laba.products WHERE business_id = $1 ORDER BY id) t), '[]'::json),
        'sales', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM laba.sales WHERE business_id = $1 ORDER BY id DESC) t), '[]'::json),
        'saleItems', COALESCE((SELECT json_agg(t) FROM (SELECT si.* FROM laba.sale_items si JOIN laba.sales s ON s.id = si.sale_id WHERE s.business_id = $1 ORDER BY si.sale_id, si.product_id) t), '[]'::json),
        'stockMovements', COALESCE((SELECT json_agg(t) FROM (SELECT sm.*, p.name AS product_name FROM laba.stock_movements sm LEFT JOIN laba.products p ON p.id = sm.product_id WHERE sm.business_id = $1 ORDER BY sm.id DESC LIMIT 100) t), '[]'::json),
        'expenses', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM laba.expenses WHERE business_id = $1 ORDER BY id DESC) t), '[]'::json),
        'purchases', COALESCE((SELECT json_agg(t) FROM (SELECT * FROM laba.purchase_invoices WHERE business_id = $1 ORDER BY id DESC LIMIT 50) t), '[]'::json),
        'purchaseItems', COALESCE((SELECT json_agg(t) FROM (SELECT pi.* FROM laba.purchase_items pi JOIN laba.purchase_invoices inv ON inv.id = pi.purchase_id WHERE inv.business_id = $1 ORDER BY pi.purchase_id, pi.id) t), '[]'::json),
        'outlets', COALESCE((SELECT json_agg(t) FROM (SELECT id, business_id, name, address, is_default, created_at FROM laba.outlets WHERE business_id = $1 ORDER BY id) t), '[]'::json),
        'staff', COALESCE((SELECT json_agg(t) FROM (SELECT id, username, display_name, role, is_active, created_at, last_login_at FROM laba.users WHERE business_id = $1 ORDER BY id) t), '[]'::json),
        'subscriptionRequests', COALESCE((SELECT json_agg(t) FROM (SELECT sr.*, u.username, u.display_name FROM laba.subscription_requests sr LEFT JOIN laba.users u ON u.id = sr.user_id WHERE sr.business_id = $1 ORDER BY sr.id DESC) t), '[]'::json),
        'supportTickets', COALESCE((SELECT json_agg(t) FROM (SELECT st.*, u.username, u.display_name FROM laba.support_tickets st LEFT JOIN laba.users u ON u.id = st.user_id WHERE st.business_id = $1 ORDER BY st.id DESC) t), '[]'::json),
        'platform', CASE WHEN $2::int = 1 THEN (SELECT row_to_json(pc) FROM laba.platform_config pc WHERE pc.id = 1) ELSE NULL END
      ) AS payload`,
      [businessId, includePlatform ? 1 : 0],
    );
    const payload = (row?.payload || {}) as Record<string, unknown>;
    const biz = payload.biz as Record<string, unknown> | null;
    if (!biz) throw appError("NOT_FOUND", "Ruang usaha tidak ditemukan");
    const rawPlat = payload.platform as Record<string, unknown> | null;
    const platform: PlatformConfig | undefined = includePlatform
      ? {
          saweria_pro_url: String(
            rawPlat?.saweria_pro_url || "https://saweria.co/raiQ",
          ),
          saweria_business_url: String(
            rawPlat?.saweria_business_url ||
              rawPlat?.saweria_pro_url ||
              "https://saweria.co/raiQ",
          ),
          pro_price: Number(
            rawPlat?.pro_price ?? PLAN_DEFINITIONS.pro.priceMonthly,
          ),
          business_price: Number(
            rawPlat?.business_price ?? PLAN_DEFINITIONS.business.priceMonthly,
          ),
          pro_ocr_quota: Number(
            rawPlat?.pro_ocr_quota ?? PLAN_DEFINITIONS.pro.ocrQuotaMonthly,
          ),
          business_ocr_quota: Number(
            rawPlat?.business_ocr_quota ??
              PLAN_DEFINITIONS.business.ocrQuotaMonthly,
          ),
          payment_instructions: String(
            rawPlat?.payment_instructions ||
              "Buka tautan Saweria, bayar sesuai nominal paket, lalu tulis username/email akun LABA pada pesan dukungan.",
          ),
          support_whatsapp: String(rawPlat?.support_whatsapp || ""),
          updated_at: String(rawPlat?.updated_at || new Date().toISOString()),
        }
      : undefined;

    return buildStatePayload({
      businessId,
      biz,
      products: (payload.products || []) as Product[],
      salesRows: (payload.sales || []) as Record<string, unknown>[],
      saleItems: (payload.saleItems || []) as Record<string, unknown>[],
      stockMovements: (payload.stockMovements || []) as Record<
        string,
        unknown
      >[],
      expenses: (payload.expenses || []) as Record<string, unknown>[],
      purchaseRows: (payload.purchases || []) as Record<string, unknown>[],
      purchaseItems: (payload.purchaseItems || []) as Record<string, unknown>[],
      outlets: (payload.outlets || []) as Record<string, unknown>[],
      staff: (payload.staff || []) as Record<string, unknown>[],
      subscriptionRequests: (payload.subscriptionRequests ||
        []) as SubscriptionRequest[],
      supportTickets: (payload.supportTickets || []) as SupportTicket[],
      platform,
      viewerRole: options?.viewerRole,
    });
  }

  return readDatabase(async (db) => {
    const biz = await db.get("SELECT * FROM businesses WHERE id=?", [
      businessId,
    ]);
    if (!biz) throw appError("NOT_FOUND", "Ruang usaha tidak ditemukan");

    const products = (await db.all(
      "SELECT * FROM products WHERE business_id=? ORDER BY id",
      [businessId],
    )) as unknown as Product[];

    const salesRows = await db.all(
      "SELECT * FROM sales WHERE business_id=? ORDER BY id DESC",
      [businessId],
    );
    const items =
      salesRows.length > 0
        ? await db.all(
            `SELECT si.* FROM sale_items si
             JOIN sales s ON s.id = si.sale_id
             WHERE s.business_id=?
             ORDER BY si.sale_id, si.product_id`,
            [businessId],
          )
        : [];
    const groupedSales = new Map<number, typeof items>();
    for (const item of items) {
      const id = Number(item.sale_id);
      const list = groupedSales.get(id) ?? [];
      list.push(item);
      groupedSales.set(id, list);
    }

    const stockMovements = await db.all(
      `SELECT sm.*, p.name AS product_name
       FROM stock_movements sm
       LEFT JOIN products p ON p.id = sm.product_id
       WHERE sm.business_id=?
       ORDER BY sm.id DESC
       LIMIT 100`,
      [businessId],
    );

    const expenses = await db.all(
      "SELECT * FROM expenses WHERE business_id=? ORDER BY id DESC",
      [businessId],
    );

    const purchaseRows = await db.all(
      "SELECT * FROM purchase_invoices WHERE business_id=? ORDER BY id DESC LIMIT 50",
      [businessId],
    );
    const pItems =
      purchaseRows.length > 0
        ? await db.all(
            `SELECT pi.* FROM purchase_items pi
             JOIN purchase_invoices inv ON inv.id = pi.purchase_id
             WHERE inv.business_id=?
             ORDER BY pi.purchase_id, pi.id`,
            [businessId],
          )
        : [];
    const groupedPurchases = new Map<number, typeof pItems>();
    for (const item of pItems) {
      const id = Number(item.purchase_id);
      const list = groupedPurchases.get(id) ?? [];
      list.push(item);
      groupedPurchases.set(id, list);
    }

    const outlets = await db.all(
      "SELECT id, business_id, name, address, is_default, created_at FROM outlets WHERE business_id=? ORDER BY id",
      [businessId],
    );

    const staff = await db.all(
      "SELECT id, username, display_name, role, is_active, created_at, last_login_at FROM users WHERE business_id=? ORDER BY id",
      [businessId],
    );

    const subscriptionRequests = (await db.all(
      `SELECT sr.*, u.username, u.display_name
       FROM subscription_requests sr
       LEFT JOIN users u ON u.id = sr.user_id
       WHERE sr.business_id=?
       ORDER BY sr.id DESC`,
      [businessId],
    )) as unknown as SubscriptionRequest[];

    const supportTickets = (await db.all(
      `SELECT st.*, u.username, u.display_name
       FROM support_tickets st
       LEFT JOIN users u ON u.id = st.user_id
       WHERE st.business_id=?
       ORDER BY st.id DESC`,
      [businessId],
    )) as unknown as SupportTicket[];

    const platform =
      options?.includePlatform === false
        ? undefined
        : await getPlatformConfigWithDb(db);

    return {
      products,
      sales: salesRows.map((s) => ({
        ...s,
        items: groupedSales.get(Number(s.id)) ?? [],
      })) as unknown as Sale[],
      expenses: expenses as unknown as State["expenses"],
      stockMovements: stockMovements as unknown as State["stockMovements"],
      purchases: purchaseRows.map((inv) => ({
        ...inv,
        items: groupedPurchases.get(Number(inv.id)) ?? [],
      })) as unknown as PurchaseInvoice[],
      outlets: outlets as unknown as State["outlets"],
      staff: staff as unknown as State["staff"],
      subscriptionRequests,
      supportTickets,
      settings: {
        businessId,
        name: String(biz.name),
        type: String(biz.type),
        plan: resolveEffectivePlan(biz.plan, biz.plan_expires_at),
        rawPlan: String(biz.plan),
        planSelected: Boolean(Number(biz.plan_selected)),
        planExpiresAt: biz.plan_expires_at ? String(biz.plan_expires_at) : null,
        ocrQuota: Number(biz.ocr_quota ?? 0),
        ocrUsed: Number(biz.ocr_used ?? 0),
        isActive: Boolean(Number(biz.is_active)),
        notes:
          options?.viewerRole === "super_admin" ? String(biz.notes || "") : "",
      },
      platform,
      businessDay: day(),
      mode: process.env.DATABASE_URL ? "postgres-saas" : "local-sqlite-saas",
    };
  });
}

async function assertFeature(
  db: DatabaseSession,
  businessId: number,
  feature: Parameters<typeof hasFeature>[1],
  isAdminOverride: boolean,
) {
  if (isAdminOverride) return;
  const biz = await db.get(
    "SELECT plan, plan_expires_at FROM businesses WHERE id=?",
    [businessId],
  );
  if (!biz) throw appError("NOT_FOUND", "Usaha tidak ditemukan");
  const plan = resolveEffectivePlan(biz.plan, biz.plan_expires_at);
  if (!hasFeature(plan, feature)) {
    throw appError(
      "PLAN_REQUIRED",
      "Fitur ini tersedia untuk paket Pro / Business. Silakan berlangganan melalui Saweria.",
    );
  }
}

export async function commandForBusiness(
  businessId: number,
  actor: Pick<SessionUser, "id" | "username" | "displayName" | "role">,
  input: Record<string, unknown>,
  options?: { isAdminOverride?: boolean },
) {
  const isAdminOverride = Boolean(
    options?.isAdminOverride && actor.role === "super_admin",
  );

  return writeDatabase(async (db) => {
    const now = new Date().toISOString();
    const biz = await db.get("SELECT * FROM businesses WHERE id=?", [
      businessId,
    ]);
    if (!biz) throw appError("NOT_FOUND", "Usaha tidak ditemukan");

    switch (input.action) {
      case "checkout": {
        const key = text(input.requestKey, "ID permintaan", 100);
        const outletId = input.outletId
          ? integer(Number(input.outletId), "Outlet", 1)
          : null;
        if (outletId) {
          const validOutlet = await db.get(
            "SELECT id FROM outlets WHERE id=? AND business_id=?",
            [outletId, businessId],
          );
          if (!validOutlet) throw Error("Outlet tidak valid untuk usaha ini");
        }
        const payload = JSON.stringify({
          items: input.items,
          discount: input.discount,
          received: input.received,
          method: input.method,
        });
        const prior = await db.get(
          "SELECT * FROM sales WHERE business_id=? AND request_key=?",
          [businessId, key],
        );
        if (prior) {
          if (prior.payload !== payload) {
            throw Error("ID permintaan sudah digunakan untuk transaksi lain");
          }
          return { saleId: Number(prior.id) };
        }
        const products = (await db.all(
          "SELECT * FROM products WHERE business_id=?",
          [businessId],
        )) as unknown as Product[];
        const sale = calculateSale(
          products,
          input.items,
          input.discount,
          input.received,
          input.method,
        );
        const inserted = await db.get(
          `INSERT INTO sales(
            business_id, outlet_id, cashier_name, request_key, payload, created_at, business_day,
            subtotal, discount, total, costs, profit, method, received, change_amount
          ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
          [
            businessId,
            outletId,
            actor.displayName || actor.username,
            key,
            payload,
            now,
            day(),
            sale.subtotal,
            sale.discount,
            sale.total,
            sale.costs,
            sale.profit,
            sale.method,
            sale.received,
            sale.change,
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
            await db.run(
              "UPDATE products SET stock=stock-? WHERE id=? AND business_id=?",
              [i.quantity, i.productId, businessId],
            );
            await db.run(
              "INSERT INTO stock_movements(business_id,product_id,quantity,reason,source,created_at) VALUES(?,?,?,?,?,?)",
              [
                businessId,
                i.productId,
                -i.quantity,
                "Penjualan #" + id,
                "sale",
                now,
              ],
            );
          }
        }
        return { saleId: id };
      }

      case "refund": {
        const id = integer(Number(input.saleId), "Transaksi", 1);
        const sale = await db.get(
          "SELECT * FROM sales WHERE id=? AND business_id=?",
          [id, businessId],
        );
        if (!sale) throw appError("NOT_FOUND", "Transaksi tidak ditemukan");
        if (sale.status === "refunded") throw Error("Transaksi sudah direfund");
        for (const i of await db.all(
          "SELECT * FROM sale_items WHERE sale_id=?",
          [id],
        )) {
          if (i.tracked) {
            await db.run(
              "UPDATE products SET stock=stock+? WHERE id=? AND business_id=?",
              [Number(i.quantity), Number(i.product_id), businessId],
            );
            await db.run(
              "INSERT INTO stock_movements(business_id,product_id,quantity,reason,source,created_at) VALUES(?,?,?,?,?,?)",
              [
                businessId,
                Number(i.product_id),
                Number(i.quantity),
                "Refund #" + id,
                "refund",
                now,
              ],
            );
          }
        }
        await db.run(
          "UPDATE sales SET status='refunded' WHERE id=? AND business_id=?",
          [id, businessId],
        );
        if (isAdminOverride) {
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "admin_refund",
              `Refund bantuan transaksi #${id}`,
              now,
            ],
          );
        }
        return { saleId: id };
      }

      case "product": {
        const sku = text(input.sku, "SKU", 40);
        const name = text(input.name, "Nama");
        const category = text(input.category, "Kategori", 40);
        const unit = input.unit ? text(input.unit, "Satuan", 20) : "pcs";
        const price = integer(Number(input.price), "Harga");
        const cost = integer(Number(input.cost), "Modal");
        const tracked = input.tracked === true ? 1 : 0;
        const id = input.id ? integer(Number(input.id), "ID", 1) : 0;
        if (id) {
          const existing = await db.get(
            "SELECT id FROM products WHERE id=? AND business_id=?",
            [id, businessId],
          );
          if (!existing) throw appError("NOT_FOUND", "Produk tidak ditemukan");
          await db.run(
            "UPDATE products SET sku=?,name=?,category=?,unit=?,price=?,cost=?,track_stock=? WHERE id=? AND business_id=?",
            [sku, name, category, unit, price, cost, tracked, id, businessId],
          );
        } else {
          const initialStock =
            tracked && input.initialStock
              ? integer(Number(input.initialStock), "Stok awal", 0, 100000)
              : 0;
          const created = await db.get(
            "INSERT INTO products(business_id,sku,name,category,unit,price,cost,stock,track_stock) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id",
            [
              businessId,
              sku,
              name,
              category,
              unit,
              price,
              cost,
              initialStock,
              tracked,
            ],
          );
          if (initialStock > 0 && created) {
            await db.run(
              "INSERT INTO stock_movements(business_id,product_id,quantity,reason,source,created_at) VALUES(?,?,?,?,?,?)",
              [
                businessId,
                Number(created.id),
                initialStock,
                "Stok awal katalog",
                "manual",
                now,
              ],
            );
          }
        }
        if (isAdminOverride) {
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "admin_product",
              `${id ? "Edit" : "Tambah"} produk ${sku} (${name})`,
              now,
            ],
          );
        }
        return { ok: true };
      }

      case "stock": {
        const id = integer(Number(input.productId), "Produk", 1);
        const qty = integer(
          Number(input.quantity),
          "Penyesuaian",
          -100000,
          100000,
        );
        const reason = text(input.reason, "Alasan");
        if (qty === 0) throw Error("Perubahan jumlah tidak boleh 0");
        const p = await db.get(
          "SELECT * FROM products WHERE id=? AND business_id=?",
          [id, businessId],
        );
        if (!p || !p.track_stock) throw Error("Produk tidak memakai stok");
        if (Number(p.stock) + qty < 0) throw Error("Stok tidak boleh negatif");
        await db.run(
          "UPDATE products SET stock=stock+? WHERE id=? AND business_id=?",
          [qty, id, businessId],
        );
        await db.run(
          "INSERT INTO stock_movements(business_id,product_id,quantity,reason,source,created_at) VALUES(?,?,?,?,?,?)",
          [
            businessId,
            id,
            qty,
            isAdminOverride ? `[Admin] ${reason}` : reason,
            isAdminOverride ? "admin" : "manual",
            now,
          ],
        );
        if (isAdminOverride) {
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "admin_stock",
              `Koreksi stok ${p.name}: ${qty > 0 ? "+" : ""}${qty} (${reason})`,
              now,
            ],
          );
        }
        return { ok: true };
      }

      case "stock_set": {
        const id = integer(Number(input.productId), "Produk", 1);
        const target = integer(
          Number(input.targetStock),
          "Stok fisik",
          0,
          1000000,
        );
        const reason = input.reason
          ? text(input.reason, "Alasan", 100)
          : "Opname stok fisik";
        const p = await db.get(
          "SELECT * FROM products WHERE id=? AND business_id=?",
          [id, businessId],
        );
        if (!p || !p.track_stock) throw Error("Produk tidak memakai stok");
        const current = Number(p.stock);
        const diff = target - current;
        if (diff === 0) return { ok: true, unchanged: true, stock: current };
        await db.run(
          "UPDATE products SET stock=? WHERE id=? AND business_id=?",
          [target, id, businessId],
        );
        const fullReason = `${reason} (${current} → ${target})`;
        await db.run(
          "INSERT INTO stock_movements(business_id,product_id,quantity,reason,source,created_at) VALUES(?,?,?,?,?,?)",
          [
            businessId,
            id,
            diff,
            isAdminOverride ? `[Admin] ${fullReason}` : fullReason,
            isAdminOverride ? "admin" : "manual",
            now,
          ],
        );
        if (isAdminOverride) {
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "admin_stock",
              `Opname ${p.name}: ${fullReason}`,
              now,
            ],
          );
        }
        return { ok: true, diff, stock: target };
      }

      case "delete_product": {
        const id = integer(Number(input.productId), "Produk", 1);
        const p = await db.get(
          "SELECT id, name FROM products WHERE id=? AND business_id=?",
          [id, businessId],
        );
        if (!p) throw appError("NOT_FOUND", "Produk tidak ditemukan");
        const usedInSale = await db.get(
          "SELECT 1 AS used FROM sale_items WHERE product_id=? LIMIT 1",
          [id],
        );
        if (usedInSale) {
          throw Error(
            "Produk sudah ada di riwayat penjualan sehingga tidak dapat dihapus agar laporan historis tetap akurat.",
          );
        }
        const usedInPurchase = await db.get(
          "SELECT 1 AS used FROM purchase_items WHERE product_id=? LIMIT 1",
          [id],
        );
        if (usedInPurchase) {
          throw Error(
            "Produk sudah tercatat pada arsip pembelian nota sehingga tidak dapat dihapus.",
          );
        }
        await db.run(
          "DELETE FROM stock_movements WHERE product_id=? AND business_id=?",
          [id, businessId],
        );
        await db.run("DELETE FROM products WHERE id=? AND business_id=?", [
          id,
          businessId,
        ]);
        if (isAdminOverride) {
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "admin_delete_product",
              `Hapus produk "${p.name}"`,
              now,
            ],
          );
        }
        return { ok: true };
      }

      case "expense": {
        await assertFeature(db, businessId, "expenses", isAdminOverride);
        const label = text(input.label, "Keterangan");
        const category = input.category
          ? text(input.category, "Kategori biaya", 40)
          : "Operasional";
        const amount = integer(Number(input.amount), "Biaya", 1);
        await db.run(
          "INSERT INTO expenses(business_id,label,category,amount,business_day,created_at) VALUES(?,?,?,?,?,?)",
          [businessId, label, category, amount, day(), now],
        );
        return { ok: true };
      }

      case "delete_expense": {
        await assertFeature(db, businessId, "expenses", isAdminOverride);
        const id = integer(Number(input.expenseId), "ID biaya", 1);
        await db.run("DELETE FROM expenses WHERE id=? AND business_id=?", [
          id,
          businessId,
        ]);
        return { ok: true };
      }

      case "purchase_commit": {
        await assertFeature(db, businessId, "receipt_ocr", isAdminOverride);
        const validated = validatePurchaseCommit(input);
        const imageHash = String(input.imageHash || "")
          .trim()
          .slice(0, 128);
        const source = String(input.source || "gemini")
          .trim()
          .slice(0, 30);
        const receiptImagePath = String(input.receiptImagePath || "")
          .trim()
          .slice(0, 200);
        const allowDuplicate = input.allowDuplicate === true;
        const recordExpense = input.recordExpense === true;

        const fp = invoiceFingerprint({
          supplierName: validated.supplierName,
          invoiceNumber: validated.invoiceNumber,
          invoiceDate: validated.invoiceDate,
          total: validated.total,
        });

        if (!allowDuplicate) {
          const dupByFp = await db.get(
            "SELECT id, supplier_name, invoice_date, total FROM purchase_invoices WHERE business_id=? AND fingerprint=?",
            [businessId, fp],
          );
          const dupByNumber = validated.invoiceNumber
            ? await db.get(
                `SELECT id, supplier_name, invoice_date, invoice_number
                 FROM purchase_invoices
                 WHERE business_id=? AND lower(supplier_name)=lower(?) AND lower(invoice_number)=lower(?) AND invoice_date=?`,
                [
                  businessId,
                  validated.supplierName,
                  validated.invoiceNumber,
                  validated.invoiceDate,
                ],
              )
            : undefined;
          const dup = dupByFp || dupByNumber;
          if (dup) {
            throw appError(
              "DUPLICATE_INVOICE",
              `Nota serupa sudah tercatat (Pembelian #${dup.id} · ${dup.supplier_name} · ${dup.invoice_date}). Centang konfirmasi jika memang pembelian berbeda.`,
            );
          }
          if (imageHash) {
            const dupByHash = await db.get(
              "SELECT id, supplier_name, invoice_date FROM purchase_invoices WHERE business_id=? AND image_hash=?",
              [businessId, imageHash],
            );
            if (dupByHash) {
              throw appError(
                "DUPLICATE_INVOICE",
                `Foto nota ini persis sama dengan Pembelian #${dupByHash.id} (${dupByHash.supplier_name}).`,
              );
            }
          }
        }

        const insertedPurchase = await db.get(
          `INSERT INTO purchase_invoices(
            business_id, supplier_name, invoice_number, invoice_date, image_hash, fingerprint,
            subtotal, discount, tax, total, source, notes, receipt_image_path, created_by, created_at
          ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
          [
            businessId,
            validated.supplierName,
            validated.invoiceNumber,
            validated.invoiceDate,
            imageHash,
            fp,
            validated.subtotal,
            validated.discount,
            validated.tax,
            validated.total,
            source,
            validated.notes,
            receiptImagePath,
            actor.username,
            now,
          ],
        );
        if (!insertedPurchase) throw Error("Gagal menyimpan nota pembelian");
        const purchaseId = Number(insertedPurchase.id);

        let createdProducts = 0;
        let updatedProducts = 0;
        for (const item of validated.items) {
          let productId = item.matchedProductId;
          if (item.mode === "match" && productId) {
            const existing = await db.get(
              "SELECT * FROM products WHERE id=? AND business_id=?",
              [productId, businessId],
            );
            if (!existing)
              throw Error(`Produk tujuan untuk "${item.name}" tidak ditemukan`);
            if (!existing.track_stock) {
              throw Error(
                `Produk "${existing.name}" bertipe layanan tanpa stok`,
              );
            }
            if (item.updateCost && item.costPerStockUnit > 0) {
              await db.run(
                "UPDATE products SET stock=stock+?, cost=? WHERE id=? AND business_id=?",
                [item.stockAdded, item.costPerStockUnit, productId, businessId],
              );
            } else {
              await db.run(
                "UPDATE products SET stock=stock+? WHERE id=? AND business_id=?",
                [item.stockAdded, productId, businessId],
              );
            }
            updatedProducts++;
          } else {
            // Ensure unique SKU within this business if duplicate SKU suggested.
            let candidateSku = item.suggestedSku;
            const taken = await db.get(
              "SELECT id FROM products WHERE business_id=? AND sku=?",
              [businessId, candidateSku],
            );
            if (taken) {
              candidateSku = `${candidateSku.slice(0, 18)}-${Math.floor(Math.random() * 900 + 100)}`;
            }
            const created = await db.get(
              `INSERT INTO products(business_id, sku, name, category, unit, price, cost, stock, track_stock)
               VALUES(?,?,?,?,?,?,?,?,1) RETURNING id`,
              [
                businessId,
                candidateSku,
                item.name,
                item.suggestedCategory,
                item.conversionFactor > 1 ? "pcs" : item.unit,
                item.suggestedSellPrice,
                item.costPerStockUnit,
                item.stockAdded,
              ],
            );
            if (!created)
              throw Error(`Gagal membuat produk baru "${item.name}"`);
            productId = Number(created.id);
            createdProducts++;
          }

          await db.run(
            `INSERT INTO purchase_items(purchase_id,product_id,raw_name,quantity,unit,conversion_factor,stock_added,unit_cost,line_total)
             VALUES(?,?,?,?,?,?,?,?,?)`,
            [
              purchaseId,
              productId,
              item.name,
              item.quantity,
              item.unit,
              item.conversionFactor,
              item.stockAdded,
              item.unitCost,
              item.lineTotal,
            ],
          );
          await db.run(
            "INSERT INTO stock_movements(business_id,product_id,quantity,reason,source,created_at) VALUES(?,?,?,?,?,?)",
            [
              businessId,
              productId,
              item.stockAdded,
              `Nota #${purchaseId} · ${validated.supplierName} (${item.quantity} ${item.unit} × ${item.conversionFactor})`,
              "receipt_ai",
              now,
            ],
          );
        }

        if (recordExpense && validated.total > 0) {
          await db.run(
            "INSERT INTO expenses(business_id,label,category,amount,business_day,created_at) VALUES(?,?,?,?,?,?)",
            [
              businessId,
              `Pembelian Nota #${purchaseId} (${validated.supplierName})`,
              "Belanja Stok",
              validated.total,
              day(),
              now,
            ],
          );
        }

        return {
          purchaseId,
          createdProducts,
          updatedProducts,
          totalItems: validated.items.length,
        };
      }

      case "settings": {
        if (!isAdminOverride && actor.role === "cashier") {
          throw appError(
            "FORBIDDEN",
            "Hanya pemilik usaha yang dapat mengubah pengaturan toko",
          );
        }
        const type = text(input.type, "Jenis usaha", 40);
        if (!isBusinessType(type)) throw Error("Jenis usaha tidak valid");
        const name = text(input.name, "Nama usaha", 80);
        await db.run("UPDATE businesses SET name=?, type=? WHERE id=?", [
          name,
          type,
          businessId,
        ]);
        invalidateSessionsForBusiness(businessId);
        return { ok: true };
      }

      case "select_plan": {
        const plan = String(input.plan || "");
        if (!isPlanId(plan)) throw Error("Paket tidak valid");
        // Selecting Basic activates Basic immediately. Pro/Business mark selection done while keeping Basic active until Saweria verified.
        await db.run("UPDATE businesses SET plan_selected=1 WHERE id=?", [
          businessId,
        ]);
        invalidateSessionsForBusiness(businessId);
        return { ok: true, planSelected: true, requestedPlan: plan };
      }

      case "subscription_request": {
        if (actor.role === "cashier") {
          throw appError(
            "FORBIDDEN",
            "Hanya pemilik usaha yang dapat mengajukan langganan",
          );
        }
        const plan = String(input.requestedPlan || "pro");
        if (plan !== "pro" && plan !== "business") {
          throw Error("Pilih paket Pro atau Business untuk langganan");
        }
        const config = await getPlatformConfigWithDb(db);
        const defaultAmount =
          plan === "business" ? config.business_price : config.pro_price;
        const amount = input.amount
          ? integer(Number(input.amount), "Nominal bayar", 0)
          : defaultAmount;
        const sender = text(
          input.saweriaSender,
          "Nama pengirim di Saweria",
          80,
        );
        const reference = String(input.saweriaReference || "")
          .trim()
          .slice(0, 100);
        const note = String(input.note || "")
          .trim()
          .slice(0, 300);

        await db.run("UPDATE businesses SET plan_selected=1 WHERE id=?", [
          businessId,
        ]);
        invalidateSessionsForBusiness(businessId);
        const inserted = await db.get(
          `INSERT INTO subscription_requests(
            business_id, user_id, requested_plan, amount, saweria_sender, saweria_reference, note, status, created_at
          ) VALUES(?,?,?,?,?,?,?,'pending',?) RETURNING id`,
          [businessId, actor.id, plan, amount, sender, reference, note, now],
        );
        await db.run(
          "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
          [
            actor.id,
            actor.username,
            businessId,
            "subscription_request",
            `Konfirmasi Saweria paket ${plan.toUpperCase()} Rp${amount} dari ${sender}`,
            now,
          ],
        );
        return { requestId: Number(inserted?.id || 0), status: "pending" };
      }

      case "support_ticket": {
        const subject = text(input.subject, "Judul kendala", 100);
        const message = text(input.message, "Pesan kendala", 1000);
        const inserted = await db.get(
          `INSERT INTO support_tickets(business_id, user_id, subject, message, status, admin_reply, created_at, updated_at)
           VALUES(?,?,?,?,'open','',?,?) RETURNING id`,
          [businessId, actor.id, subject, message, now, now],
        );
        return { ticketId: Number(inserted?.id || 0) };
      }

      case "outlet_create": {
        if (!isAdminOverride && actor.role === "cashier") {
          throw appError(
            "FORBIDDEN",
            "Hanya pemilik usaha yang dapat menambah outlet",
          );
        }
        await assertFeature(db, businessId, "multi_outlet", isAdminOverride);
        const plan = resolveEffectivePlan(biz.plan, biz.plan_expires_at);
        const limit = PLAN_DEFINITIONS[plan].maxOutlets;
        const countRow = await db.get(
          "SELECT count(*) AS n FROM outlets WHERE business_id=?",
          [businessId],
        );
        if (!isAdminOverride && Number(countRow?.n || 0) >= limit) {
          throw Error(
            `Batas outlet paket ${PLAN_DEFINITIONS[plan].name} adalah ${limit} outlet`,
          );
        }
        const name = text(input.name, "Nama outlet", 60);
        const address = String(input.address || "")
          .trim()
          .slice(0, 200);
        await db.run(
          "INSERT INTO outlets(business_id, name, address, is_default, created_at) VALUES(?,?,?,0,?)",
          [businessId, name, address, now],
        );
        return { ok: true };
      }

      case "staff_create": {
        if (actor.role === "cashier") {
          throw appError(
            "FORBIDDEN",
            "Hanya pemilik usaha yang dapat menambah akun kasir",
          );
        }
        await assertFeature(db, businessId, "staff_accounts", isAdminOverride);
        const plan = resolveEffectivePlan(biz.plan, biz.plan_expires_at);
        const limit = PLAN_DEFINITIONS[plan].maxStaff;
        const countRow = await db.get(
          "SELECT count(*) AS n FROM users WHERE business_id=?",
          [businessId],
        );
        if (!isAdminOverride && Number(countRow?.n || 0) >= limit) {
          throw Error(
            `Batas pengguna paket ${PLAN_DEFINITIONS[plan].name} adalah ${limit} orang`,
          );
        }
        const username = normalizeUsername(input.username);
        if (username === "admin") throw Error("Username tidak diizinkan");
        const displayName = text(input.displayName, "Nama kasir", 80);
        const password = String(input.password || "");
        if (password.length < 6)
          throw Error("Password kasir minimal 6 karakter");
        await db.run(
          `INSERT INTO users(username, display_name, password_hash, role, business_id, is_active, created_at)
           VALUES(?, ?, ?, 'cashier', ?, 1, ?)`,
          [username, displayName, hashPassword(password), businessId, now],
        );
        return { ok: true };
      }

      case "staff_toggle": {
        if (actor.role === "cashier") {
          throw appError(
            "FORBIDDEN",
            "Hanya pemilik usaha yang dapat mengelola staf",
          );
        }
        const targetId = integer(Number(input.userId), "Staf", 1);
        const target = await db.get(
          "SELECT id, role, is_active FROM users WHERE id=? AND business_id=?",
          [targetId, businessId],
        );
        if (!target || target.role === "owner")
          throw Error("Akun kasir tidak ditemukan");
        await db.run("UPDATE users SET is_active=? WHERE id=?", [
          Number(target.is_active) ? 0 : 1,
          targetId,
        ]);
        invalidateSessionsForBusiness(businessId);
        return { ok: true };
      }

      case "staff_reset_password": {
        if (actor.role === "cashier") {
          throw appError(
            "FORBIDDEN",
            "Hanya pemilik usaha yang dapat mereset password staf",
          );
        }
        const targetId = integer(Number(input.userId), "Staf", 1);
        const newPassword = String(input.newPassword || "");
        if (newPassword.length < 6 || newPassword.length > 100) {
          throw Error("Password baru minimal 6 karakter");
        }
        const target = await db.get(
          "SELECT id, role FROM users WHERE id=? AND business_id=?",
          [targetId, businessId],
        );
        if (!target || target.role !== "cashier")
          throw Error("Akun kasir tidak ditemukan");
        await db.run("UPDATE users SET password_hash=? WHERE id=?", [
          hashPassword(newPassword),
          targetId,
        ]);
        await db.run("DELETE FROM sessions WHERE user_id=?", [targetId]);
        invalidateSessionsForBusiness(businessId);
        return { ok: true };
      }

      default:
        throw Error("Aksi tidak dikenal");
    }
  }, businessId);
}
