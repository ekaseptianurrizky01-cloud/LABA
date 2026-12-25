import {
  isPostgresConfigured,
  queryPostgresOne,
  readDatabase,
  writeDatabase,
} from "./database.ts";
import { appError } from "./api-error.ts";
import { hashPassword, type SessionUser } from "./auth.ts";
import {
  getPlatformConfigWithDb,
  invalidatePlatformCache,
  invalidateSessionsForBusiness,
  invalidateSessionsForUser,
} from "./auth-service.ts";
import { commandForBusiness, getStateForBusiness } from "./pos-service.ts";
import { maskedGeminiKeyHint, isGeminiConfigured } from "./ocr-service.ts";
import {
  isGeminiChatConfigured,
  maskedGeminiChatKeyHint,
} from "./chat-service.ts";
import { isBusinessType, isPlanId, PLAN_DEFINITIONS } from "../domain/plans.ts";
import { integer, text } from "../domain/sale.ts";

function shapeAdminResponse(
  businesses: Record<string, unknown>[],
  requests: Record<string, unknown>[],
  tickets: Record<string, unknown>[],
  auditLogs: Record<string, unknown>[],
  config: Awaited<ReturnType<typeof getPlatformConfigWithDb>>,
) {
  const totalBusinesses = businesses.length;
  const proBusinesses = businesses.filter((b) => b.plan === "pro").length;
  const businessTierCount = businesses.filter(
    (b) => b.plan === "business",
  ).length;
  const basicBusinesses = businesses.filter((b) => b.plan === "basic").length;
  const pendingRequests = requests.filter((r) => r.status === "pending").length;
  const openTickets = tickets.filter((t) => t.status !== "resolved").length;
  const totalGmv = businesses.reduce(
    (sum, b) => sum + Number(b.total_revenue || 0),
    0,
  );
  const totalOcrUsed = businesses.reduce(
    (sum, b) => sum + Number(b.ocr_used || 0),
    0,
  );

  return {
    summary: {
      totalBusinesses,
      basicBusinesses,
      proBusinesses,
      businessTierCount,
      pendingRequests,
      openTickets,
      totalGmv,
      totalOcrUsed,
    },
    businesses,
    requests,
    tickets,
    auditLogs,
    platformConfig: config,
    system: {
      geminiConfigured: isGeminiConfigured(),
      geminiKeyHint: maskedGeminiKeyHint(),
      geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      chatConfigured: isGeminiChatConfigured(),
      chatKeyHint: maskedGeminiChatKeyHint(),
      webhookConfigured: Boolean(
        (
          process.env.SAWERIA_STREAM_KEY ||
          process.env.SAWERIA_WEBHOOK_SECRET ||
          ""
        ).trim(),
      ),
      databaseMode: isPostgresConfigured()
        ? "PostgreSQL / Supabase"
        : "SQLite Lokal",
    },
  };
}

export async function getAdminDashboard() {
  if (isPostgresConfigured()) {
    const row = await queryPostgresOne(
      `SELECT json_build_object(
        'businesses', COALESCE((SELECT json_agg(t) FROM (
          SELECT b.*,
            (SELECT count(*) FROM laba.users u WHERE u.business_id = b.id AND u.role = 'owner') AS owner_count,
            (SELECT u.username FROM laba.users u WHERE u.business_id = b.id ORDER BY u.id LIMIT 1) AS owner_username,
            (SELECT u.display_name FROM laba.users u WHERE u.business_id = b.id ORDER BY u.id LIMIT 1) AS owner_name,
            (SELECT u.id FROM laba.users u WHERE u.business_id = b.id ORDER BY u.id LIMIT 1) AS owner_id,
            (SELECT count(*) FROM laba.products p WHERE p.business_id = b.id) AS product_count,
            (SELECT count(*) FROM laba.sales s WHERE s.business_id = b.id AND s.status='paid') AS sale_count,
            (SELECT COALESCE(sum(s.total), 0) FROM laba.sales s WHERE s.business_id = b.id AND s.status='paid') AS total_revenue,
            (SELECT count(*) FROM laba.purchase_invoices pi WHERE pi.business_id = b.id) AS purchase_count,
            (SELECT count(*) FROM laba.subscription_requests sr WHERE sr.business_id = b.id AND sr.status='pending') AS pending_upgrades,
            (SELECT count(*) FROM laba.support_tickets st WHERE st.business_id = b.id AND st.status!='resolved') AS open_tickets
          FROM laba.businesses b
          ORDER BY b.id DESC
        ) t), '[]'::json),
        'requests', COALESCE((SELECT json_agg(t) FROM (
          SELECT sr.*, b.name AS business_name, b.plan AS current_plan, u.username, u.display_name
          FROM laba.subscription_requests sr
          JOIN laba.businesses b ON b.id = sr.business_id
          JOIN laba.users u ON u.id = sr.user_id
          ORDER BY CASE WHEN sr.status='pending' THEN 0 ELSE 1 END, sr.id DESC
        ) t), '[]'::json),
        'tickets', COALESCE((SELECT json_agg(t) FROM (
          SELECT st.*, b.name AS business_name, b.plan AS current_plan, u.username, u.display_name
          FROM laba.support_tickets st
          JOIN laba.businesses b ON b.id = st.business_id
          JOIN laba.users u ON u.id = st.user_id
          ORDER BY CASE WHEN st.status='open' THEN 0 WHEN st.status='in_progress' THEN 1 ELSE 2 END, st.id DESC
        ) t), '[]'::json),
        'auditLogs', COALESCE((SELECT json_agg(t) FROM (
          SELECT a.*, b.name AS business_name
          FROM laba.audit_logs a
          LEFT JOIN laba.businesses b ON b.id = a.target_business_id
          ORDER BY a.id DESC
          LIMIT 100
        ) t), '[]'::json),
        'config', (SELECT row_to_json(pc) FROM laba.platform_config pc WHERE pc.id = 1)
      ) AS payload`,
    );
    const payload = (row?.payload || {}) as Record<string, unknown>;
    const rawPlat = (payload.config || {}) as Record<string, unknown>;
    const config = {
      saweria_pro_url: String(
        rawPlat.saweria_pro_url || "https://saweria.co/raiQ",
      ),
      saweria_business_url: String(
        rawPlat.saweria_business_url ||
          rawPlat.saweria_pro_url ||
          "https://saweria.co/raiQ",
      ),
      pro_price: Number(rawPlat.pro_price ?? PLAN_DEFINITIONS.pro.priceMonthly),
      business_price: Number(
        rawPlat.business_price ?? PLAN_DEFINITIONS.business.priceMonthly,
      ),
      pro_ocr_quota: Number(
        rawPlat.pro_ocr_quota ?? PLAN_DEFINITIONS.pro.ocrQuotaMonthly,
      ),
      business_ocr_quota: Number(
        rawPlat.business_ocr_quota ?? PLAN_DEFINITIONS.business.ocrQuotaMonthly,
      ),
      payment_instructions: String(
        rawPlat.payment_instructions ||
          "Buka tautan Saweria, bayar sesuai nominal paket, lalu tulis username/email akun LABA pada pesan dukungan.",
      ),
      support_whatsapp: String(rawPlat.support_whatsapp || ""),
      updated_at: String(rawPlat.updated_at || new Date().toISOString()),
    };
    return shapeAdminResponse(
      (payload.businesses || []) as Record<string, unknown>[],
      (payload.requests || []) as Record<string, unknown>[],
      (payload.tickets || []) as Record<string, unknown>[],
      (payload.auditLogs || []) as Record<string, unknown>[],
      config,
    );
  }

  return readDatabase(async (db) => {
    const businesses = await db.all(
      `SELECT b.*,
        (SELECT count(*) FROM users u WHERE u.business_id = b.id AND u.role = 'owner') AS owner_count,
        (SELECT u.username FROM users u WHERE u.business_id = b.id ORDER BY u.id LIMIT 1) AS owner_username,
        (SELECT u.display_name FROM users u WHERE u.business_id = b.id ORDER BY u.id LIMIT 1) AS owner_name,
        (SELECT u.id FROM users u WHERE u.business_id = b.id ORDER BY u.id LIMIT 1) AS owner_id,
        (SELECT count(*) FROM products p WHERE p.business_id = b.id) AS product_count,
        (SELECT count(*) FROM sales s WHERE s.business_id = b.id AND s.status='paid') AS sale_count,
        (SELECT COALESCE(sum(s.total), 0) FROM sales s WHERE s.business_id = b.id AND s.status='paid') AS total_revenue,
        (SELECT count(*) FROM purchase_invoices pi WHERE pi.business_id = b.id) AS purchase_count,
        (SELECT count(*) FROM subscription_requests sr WHERE sr.business_id = b.id AND sr.status='pending') AS pending_upgrades,
        (SELECT count(*) FROM support_tickets st WHERE st.business_id = b.id AND st.status!='resolved') AS open_tickets
       FROM businesses b
       ORDER BY b.id DESC`,
    );

    const requests = await db.all(
      `SELECT sr.*, b.name AS business_name, b.plan AS current_plan, u.username, u.display_name
       FROM subscription_requests sr
       JOIN businesses b ON b.id = sr.business_id
       JOIN users u ON u.id = sr.user_id
       ORDER BY CASE WHEN sr.status='pending' THEN 0 ELSE 1 END, sr.id DESC`,
    );

    const tickets = await db.all(
      `SELECT st.*, b.name AS business_name, b.plan AS current_plan, u.username, u.display_name
       FROM support_tickets st
       JOIN businesses b ON b.id = st.business_id
       JOIN users u ON u.id = st.user_id
       ORDER BY CASE WHEN st.status='open' THEN 0 WHEN st.status='in_progress' THEN 1 ELSE 2 END, st.id DESC`,
    );

    const auditLogs = await db.all(
      `SELECT a.*, b.name AS business_name
       FROM audit_logs a
       LEFT JOIN businesses b ON b.id = a.target_business_id
       ORDER BY a.id DESC
       LIMIT 100`,
    );

    const config = await getPlatformConfigWithDb(db);
    return shapeAdminResponse(businesses, requests, tickets, auditLogs, config);
  });
}

export async function adminCommand(
  actor: SessionUser,
  input: Record<string, unknown>,
) {
  if (actor.role !== "super_admin") {
    throw appError("FORBIDDEN", "Akses khusus Admin Commander");
  }
  const action = String(input.action || "");

  if (action === "inspect_business") {
    const businessId = integer(Number(input.businessId), "Usaha", 1);
    return {
      state: await getStateForBusiness(businessId, {
        viewerRole: "super_admin",
      }),
    };
  }

  if (action === "pos_override") {
    const businessId = integer(Number(input.businessId), "Usaha", 1);
    const payload = (
      input.payload && typeof input.payload === "object" ? input.payload : {}
    ) as Record<string, unknown>;
    const result = await commandForBusiness(businessId, actor, payload, {
      isAdminOverride: true,
    });
    return {
      result,
      state: await getStateForBusiness(businessId, {
        viewerRole: "super_admin",
      }),
    };
  }

  return writeDatabase(async (db) => {
    const now = new Date().toISOString();
    switch (action) {
      case "update_business": {
        const businessId = integer(Number(input.businessId), "Usaha", 1);
        const biz = await db.get("SELECT * FROM businesses WHERE id=?", [
          businessId,
        ]);
        if (!biz) throw appError("NOT_FOUND", "Usaha tidak ditemukan");
        const name =
          input.name !== undefined
            ? text(input.name, "Nama usaha", 80)
            : String(biz.name);
        const type =
          input.type !== undefined ? String(input.type) : String(biz.type);
        if (!isBusinessType(type)) throw Error("Jenis usaha tidak valid");
        const plan =
          input.plan !== undefined ? String(input.plan) : String(biz.plan);
        if (!isPlanId(plan)) throw Error("Paket tidak valid");
        const isActive =
          input.isActive !== undefined
            ? input.isActive
              ? 1
              : 0
            : Number(biz.is_active);
        const notes =
          input.notes !== undefined
            ? String(input.notes).trim().slice(0, 500)
            : String(biz.notes || "");

        let ocrQuota =
          input.ocrQuota !== undefined
            ? integer(Number(input.ocrQuota), "Kuota nota", 0, 100000)
            : Number(biz.ocr_quota);
        let ocrUsed =
          input.ocrUsed !== undefined
            ? integer(Number(input.ocrUsed), "Nota terpakai", 0, 100000)
            : Number(biz.ocr_used);
        if (input.resetOcrUsed === true) ocrUsed = 0;
        if (plan !== biz.plan) {
          const config = await getPlatformConfigWithDb(db);
          const upgradingFromBasicZero =
            biz.plan === "basic" && plan !== "basic" && ocrQuota === 0;
          if (input.ocrQuota === undefined || upgradingFromBasicZero) {
            ocrQuota =
              plan === "business"
                ? config.business_ocr_quota
                : plan === "pro"
                  ? config.pro_ocr_quota
                  : 0;
          } else if (plan === "basic" && input.ocrQuota === undefined) {
            ocrQuota = 0;
          }
        }

        let planExpiresAt: string | null = biz.plan_expires_at
          ? String(biz.plan_expires_at)
          : null;
        if (input.addDays && Number(input.addDays) > 0) {
          const days = integer(Number(input.addDays), "Tambah hari", 1, 3650);
          const baseMs =
            planExpiresAt && Date.parse(planExpiresAt) > Date.now()
              ? Date.parse(planExpiresAt)
              : Date.now();
          planExpiresAt = new Date(
            baseMs + days * 24 * 60 * 60 * 1000,
          ).toISOString();
        } else if (input.planExpiresAt === "") {
          planExpiresAt = null;
        } else if (
          typeof input.planExpiresAt === "string" &&
          input.planExpiresAt.trim()
        ) {
          const parsed = Date.parse(input.planExpiresAt);
          if (Number.isFinite(parsed))
            planExpiresAt = new Date(parsed).toISOString();
        } else if (plan === "basic" && input.plan === "basic") {
          planExpiresAt = null;
        }

        await db.run(
          `UPDATE businesses
           SET name=?, type=?, plan=?, plan_selected=1, plan_expires_at=?, ocr_quota=?, ocr_used=?, is_active=?, notes=?
           WHERE id=?`,
          [
            name,
            type,
            plan,
            planExpiresAt,
            ocrQuota,
            ocrUsed,
            isActive,
            notes,
            businessId,
          ],
        );
        await db.run(
          "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
          [
            actor.id,
            actor.username,
            businessId,
            "update_business",
            `Update usaha "${name}": paket=${plan.toUpperCase()}, aktif=${Boolean(isActive)}, kuota=${ocrUsed}/${ocrQuota}`,
            now,
          ],
        );
        invalidateSessionsForBusiness(businessId);
        return { ok: true };
      }

      case "resolve_subscription": {
        const requestId = integer(Number(input.requestId), "Permintaan", 1);
        const decision = String(input.decision || "");
        if (decision !== "approve" && decision !== "reject") {
          throw Error("Keputusan harus approve atau reject");
        }
        const adminNote = String(input.adminNote || "")
          .trim()
          .slice(0, 300);
        const reqRow = await db.get(
          "SELECT * FROM subscription_requests WHERE id=?",
          [requestId],
        );
        if (!reqRow)
          throw appError("NOT_FOUND", "Permintaan upgrade tidak ditemukan");
        if (reqRow.status !== "pending")
          throw Error("Permintaan ini sudah diproses sebelumnya");

        const businessId = Number(reqRow.business_id);
        const biz = await db.get("SELECT * FROM businesses WHERE id=?", [
          businessId,
        ]);
        if (!biz) throw appError("NOT_FOUND", "Usaha tidak ditemukan");

        if (decision === "approve") {
          const targetPlan =
            reqRow.requested_plan === "business" ? "business" : "pro";
          const config = await getPlatformConfigWithDb(db);
          const quota =
            targetPlan === "business"
              ? config.business_ocr_quota
              : config.pro_ocr_quota;
          const days = input.durationDays
            ? integer(Number(input.durationDays), "Durasi hari", 1, 3650)
            : 30;
          const existingExp = biz.plan_expires_at
            ? Date.parse(String(biz.plan_expires_at))
            : 0;
          const baseMs =
            existingExp > Date.now() && biz.plan === targetPlan
              ? existingExp
              : Date.now();
          const newExpiresAt = new Date(
            baseMs + days * 24 * 60 * 60 * 1000,
          ).toISOString();

          await db.run(
            "UPDATE businesses SET plan=?, plan_selected=1, plan_expires_at=?, ocr_quota=?, ocr_used=0 WHERE id=?",
            [targetPlan, newExpiresAt, quota, businessId],
          );
          await db.run(
            "UPDATE subscription_requests SET status='approved', admin_note=?, resolved_at=?, resolved_by=? WHERE id=?",
            [
              adminNote ||
                `Paket ${PLAN_DEFINITIONS[targetPlan].name} aktif ${days} hari.`,
              now,
              actor.username,
              requestId,
            ],
          );
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "approve_subscription",
              `Saweria #${requestId} disetujui -> ${targetPlan.toUpperCase()} (${days} hari, kuota ${quota} nota)`,
              now,
            ],
          );
        } else {
          await db.run(
            "UPDATE subscription_requests SET status='rejected', admin_note=?, resolved_at=?, resolved_by=? WHERE id=?",
            [
              adminNote || "Pembayaran belum ditemukan di mutasi Saweria.",
              now,
              actor.username,
              requestId,
            ],
          );
          await db.run(
            "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
            [
              actor.id,
              actor.username,
              businessId,
              "reject_subscription",
              `Saweria #${requestId} ditolak: ${adminNote || "Belum terverifikasi"}`,
              now,
            ],
          );
        }
        invalidateSessionsForBusiness(businessId);
        return { ok: true };
      }

      case "reply_ticket": {
        const ticketId = integer(Number(input.ticketId), "Tiket", 1);
        const status = String(input.status || "resolved");
        if (!["open", "in_progress", "resolved"].includes(status)) {
          throw Error("Status tiket tidak valid");
        }
        const reply = text(input.adminReply, "Balasan admin", 1000);
        const ticket = await db.get(
          "SELECT * FROM support_tickets WHERE id=?",
          [ticketId],
        );
        if (!ticket) throw appError("NOT_FOUND", "Tiket tidak ditemukan");
        await db.run(
          "UPDATE support_tickets SET status=?, admin_reply=?, updated_at=? WHERE id=?",
          [status, reply, now, ticketId],
        );
        await db.run(
          "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
          [
            actor.id,
            actor.username,
            Number(ticket.business_id),
            "reply_ticket",
            `Balas tiket #${ticketId} (${status})`,
            now,
          ],
        );
        return { ok: true };
      }

      case "reset_user_password": {
        const userId = integer(Number(input.userId), "Pengguna", 1);
        const newPassword = String(input.newPassword || "");
        if (newPassword.length < 6)
          throw Error("Password baru minimal 6 karakter");
        const target = await db.get(
          "SELECT id, username, business_id FROM users WHERE id=?",
          [userId],
        );
        if (!target) throw appError("NOT_FOUND", "Akun tidak ditemukan");
        await db.run("UPDATE users SET password_hash=? WHERE id=?", [
          hashPassword(newPassword),
          userId,
        ]);
        await db.run("DELETE FROM sessions WHERE user_id=?", [userId]);
        await db.run(
          "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
          [
            actor.id,
            actor.username,
            target.business_id ? Number(target.business_id) : null,
            "reset_password",
            `Reset password untuk akun ${target.username}`,
            now,
          ],
        );
        invalidateSessionsForUser(userId);
        return { ok: true };
      }

      case "update_platform_config": {
        const proUrl = text(input.saweriaProUrl, "Link Saweria Pro", 300);
        const bizUrl = text(
          input.saweriaBusinessUrl,
          "Link Saweria Business",
          300,
        );
        for (const u of [proUrl, bizUrl]) {
          let parsed: URL;
          try {
            parsed = new URL(u);
          } catch {
            throw Error(
              "Format URL Saweria tidak valid (contoh: https://saweria.co/namaanda)",
            );
          }
          if (!["http:", "https:"].includes(parsed.protocol)) {
            throw Error("URL Saweria harus diawali https:// atau http://");
          }
        }
        const proPrice = integer(Number(input.proPrice), "Harga Pro", 0);
        const bizPrice = integer(
          Number(input.businessPrice),
          "Harga Business",
          0,
        );
        const proQuota = integer(
          Number(input.proOcrQuota),
          "Kuota nota Pro",
          0,
          100000,
        );
        const bizQuota = integer(
          Number(input.businessOcrQuota),
          "Kuota nota Business",
          0,
          100000,
        );
        const instructions = text(
          input.paymentInstructions,
          "Instruksi pembayaran",
          1000,
        );
        const supportWhatsapp = String(input.supportWhatsapp || "")
          .trim()
          .slice(0, 40);

        await db.run(
          `UPDATE platform_config
           SET saweria_pro_url=?, saweria_business_url=?, pro_price=?, business_price=?,
               pro_ocr_quota=?, business_ocr_quota=?, payment_instructions=?, support_whatsapp=?, updated_at=?
           WHERE id=1`,
          [
            proUrl,
            bizUrl,
            proPrice,
            bizPrice,
            proQuota,
            bizQuota,
            instructions,
            supportWhatsapp,
            now,
          ],
        );
        await db.run(
          "INSERT INTO audit_logs(actor_user_id,actor_username,target_business_id,action,detail,created_at) VALUES(?,?,?,?,?,?)",
          [
            actor.id,
            actor.username,
            null,
            "update_platform_config",
            `Update Saweria & harga (Pro Rp${proPrice}, Business Rp${bizPrice})`,
            now,
          ],
        );
        invalidatePlatformCache();
        return { ok: true };
      }

      default:
        throw Error("Aksi admin tidak dikenal");
    }
  });
}
