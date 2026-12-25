"use client";

import { useEffect, useState } from "react";
import {
  money,
  shortDate,
  type AdminDashboardData,
  type AuthUser,
  type PlanId,
  type State,
} from "../types";
import {
  IconCheck,
  IconCrown,
  IconDashboard,
  IconHelp,
  IconLogOut,
  IconSettings,
  IconShield,
  IconStore,
  IconUsers,
  LabaLogo,
} from "./Icons";
import ThemeToggle from "./ThemeToggle";

type AdminTab =
  | "Ringkasan"
  | "Verifikasi Saweria"
  | "Customer & Usaha"
  | "Tiket Bantuan"
  | "Pengaturan Saweria"
  | "Log Audit";

export default function AdminCommander({
  user,
  onLogout,
}: {
  user: AuthUser;
  onLogout: () => void;
}) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [tab, setTab] = useState<AdminTab>("Ringkasan");
  const [message, setMessage] = useState<{
    text: string;
    type: "info" | "success" | "error";
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [bizSearch, setBizSearch] = useState("");
  const [reqFilter, setReqFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [ticketFilter, setTicketFilter] = useState<"all" | "open" | "resolved">(
    "all",
  );
  const [editingBiz, setEditingBiz] = useState<
    AdminDashboardData["businesses"][0] | null
  >(null);
  const [editPlan, setEditPlan] = useState<PlanId>("basic");
  const [editQuota, setEditQuota] = useState<number>(0);
  const [editAddDays, setEditAddDays] = useState<number>(0);
  const [rejectingReq, setRejectingReq] = useState<
    AdminDashboardData["requests"][0] | null
  >(null);
  const [rejectNote, setRejectNote] = useState(
    "Mutasi Saweria belum ditemukan",
  );
  const [inspectState, setInspectState] = useState<State | null>(null);
  const [inspectName, setInspectName] = useState("");
  const [inspectSearch, setInspectSearch] = useState("");
  const [confirmRefundSaleId, setConfirmRefundSaleId] = useState<number | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const r = await fetch("/api/admin");
      const json = await r.json();
      if (!r.ok) throw Error(json.error || "Gagal memuat panel admin");
      setData(json);
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Koneksi gagal",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function exec(
    payload: Record<string, unknown>,
    successText = "Perubahan admin tersimpan.",
  ) {
    setBusy(true);
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await r.json();
      if (!r.ok) throw Error(json.error || "Aksi gagal");
      if (json.dashboard) setData(json.dashboard);
      if (json.result?.state) setInspectState(json.result.state);
      if (successText) setMessage({ text: successText, type: "success" });
      return json;
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Gagal menjalankan aksi",
        type: "error",
      });
      return null;
    } finally {
      setBusy(false);
    }
  }

  function startEditBusiness(b: AdminDashboardData["businesses"][0]) {
    setEditingBiz(b);
    setEditPlan(b.plan);
    setEditQuota(b.ocr_quota);
    setEditAddDays(0);
  }

  function handlePlanSelectChange(nextPlan: PlanId) {
    setEditPlan(nextPlan);
    if (!data) return;
    if (nextPlan === "pro") {
      setEditQuota(data.platformConfig.pro_ocr_quota);
      if (
        editingBiz?.plan === "basic" &&
        !editingBiz.plan_expires_at &&
        editAddDays === 0
      ) {
        setEditAddDays(30);
      }
    } else if (nextPlan === "business") {
      setEditQuota(data.platformConfig.business_ocr_quota);
      if (
        editingBiz?.plan === "basic" &&
        !editingBiz.plan_expires_at &&
        editAddDays === 0
      ) {
        setEditAddDays(30);
      }
    } else {
      setEditQuota(0);
      setEditAddDays(0);
    }
  }

  async function openInspect(biz: AdminDashboardData["businesses"][0]) {
    setInspectName(biz.name);
    setInspectSearch("");
    setConfirmRefundSaleId(null);
    const json = await exec(
      { action: "inspect_business", businessId: biz.id },
      "",
    );
    if (json?.result?.state) setInspectState(json.result.state);
  }

  if (loading && !data) {
    return (
      <main className="loading-screen">
        <div className="loading-box">
          <div className="spinner" />
          <p className="muted">Memuat Admin Commander…</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="loading-screen">
        <div className="loading-box">
          <h2>Panel Admin tidak dapat dimuat</h2>
          <p className="muted">{message?.text}</p>
          <button className="primary" onClick={load}>
            Coba lagi
          </button>
        </div>
      </main>
    );
  }

  const filteredBiz = data.businesses.filter((b) =>
    (b.name + " " + (b.owner_username || "") + " " + b.type + " " + b.plan)
      .toLowerCase()
      .includes(bizSearch.toLowerCase()),
  );

  const filteredRequests = data.requests.filter(
    (r) => reqFilter === "all" || r.status === reqFilter,
  );

  const filteredTickets = data.tickets.filter((t) =>
    ticketFilter === "all"
      ? true
      : ticketFilter === "open"
        ? t.status !== "resolved"
        : t.status === "resolved",
  );

  const navItems: { id: AdminTab; icon: React.ReactNode; badge?: number }[] = [
    { id: "Ringkasan", icon: <IconDashboard size={17} /> },
    {
      id: "Verifikasi Saweria",
      icon: <IconCrown size={17} />,
      badge: data.summary.pendingRequests || undefined,
    },
    { id: "Customer & Usaha", icon: <IconStore size={17} /> },
    {
      id: "Tiket Bantuan",
      icon: <IconHelp size={17} />,
      badge: data.summary.openTickets || undefined,
    },
    { id: "Pengaturan Saweria", icon: <IconSettings size={17} /> },
    { id: "Log Audit", icon: <IconShield size={17} /> },
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <LabaLogo width={106} height={25} />
          <span className="badge badge-business">ADMIN</span>
        </div>

        <div
          className="business-card"
          style={{ borderColor: "var(--border-strong)" }}
        >
          <strong>Command Center</strong>
          <div className="business-meta">
            <span className="muted" style={{ fontSize: 11 }}>
              Kelola pelanggan &amp; Saweria
            </span>
          </div>
        </div>

        <div className="nav-group-label">Panel Commander</div>
        <nav className="side-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "active" : ""}
              onClick={() => {
                setTab(item.id);
                setMessage(null);
              }}
            >
              <span className="nav-left">
                {item.icon}
                {item.id}
              </span>
              {item.badge ? (
                <span className="badge badge-warn">{item.badge}</span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <ThemeToggle compact />
          <div className="user-row">
            <div>
              <strong>{user.displayName}</strong>
              <small className="mono">{user.username}</small>
            </div>
            <button
              type="button"
              className="sm ghost"
              onClick={onLogout}
              title="Keluar"
            >
              <IconLogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="page-head">
          <div>
            <p className="eyebrow">LABA ADMIN COMMANDER</p>
            <h1>{tab}</h1>
          </div>
          <div className="head-right">
            <span className="badge badge-pro">
              AI OCR:{" "}
              {data.system.geminiConfigured
                ? data.system.geminiKeyHint
                : "Belum dipasang"}
            </span>
            <button type="button" className="sm" onClick={load}>
              Muat ulang
            </button>
          </div>
        </header>

        {message && (
          <div className={`notification ${message.type}`} role="status">
            <span>{message.text}</span>
            <button
              type="button"
              className="sm ghost"
              onClick={() => setMessage(null)}
            >
              ×
            </button>
          </div>
        )}

        {tab === "Ringkasan" && (
          <>
            <div className="stats">
              <article className="stat-card">
                <span>Total usaha terdaftar</span>
                <b>{data.summary.totalBusinesses}</b>
                <small>
                  {data.summary.basicBusinesses} Basic ·{" "}
                  {data.summary.proBusinesses} Pro ·{" "}
                  {data.summary.businessTierCount} Business
                </small>
              </article>
              <article className="stat-card warn">
                <span>Menunggu verifikasi Saweria</span>
                <b>{data.summary.pendingRequests}</b>
                <small>Klik Verifikasi Saweria untuk aktivasi</small>
              </article>
              <article className="stat-card positive">
                <span>Total GMV transaksi platform</span>
                <b>{money(data.summary.totalGmv)}</b>
                <small>Akumulasi seluruh POS pelanggan</small>
              </article>
              <article className="stat-card">
                <span>Total nota AI diproses</span>
                <b>{data.summary.totalOcrUsed}</b>
                <small>{data.summary.openTickets} tiket bantuan terbuka</small>
              </article>
            </div>

            <div className="two-columns">
              <section className="panel">
                <div className="section-head">
                  <h2>Antrian Verifikasi Saweria Terbaru</h2>
                  <button
                    type="button"
                    className="sm"
                    onClick={() => setTab("Verifikasi Saweria")}
                  >
                    Lihat semua →
                  </button>
                </div>
                {data.requests.filter((r) => r.status === "pending").length ===
                0 ? (
                  <p className="muted">
                    Tidak ada pengajuan upgrade yang menunggu verifikasi.
                  </p>
                ) : (
                  data.requests
                    .filter((r) => r.status === "pending")
                    .slice(0, 5)
                    .map((req) => (
                      <div className="cart-line" key={req.id}>
                        <div>
                          <b>{req.business_name}</b>{" "}
                          <span
                            className="badge badge-pro"
                            style={{ textTransform: "uppercase" }}
                          >
                            → {req.requested_plan}
                          </span>
                          <small>
                            {req.saweria_sender} · {money(req.amount)} ·{" "}
                            {req.username}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="sm success"
                          disabled={busy}
                          onClick={() =>
                            exec(
                              {
                                action: "resolve_subscription",
                                requestId: req.id,
                                decision: "approve",
                                durationDays: 30,
                              },
                              `Paket ${req.requested_plan.toUpperCase()} untuk ${req.business_name} diaktifkan 30 hari!`,
                            )
                          }
                        >
                          <IconCheck size={14} /> Setujui
                        </button>
                      </div>
                    ))
                )}
              </section>

              <section className="panel">
                <h2>Status Sistem</h2>
                <div className="cart-line">
                  <span className="muted">Database</span>
                  <b>{data.system.databaseMode}</b>
                </div>
                <div className="cart-line">
                  <span className="muted">Gemini OCR Key</span>
                  <span
                    className={`badge ${data.system.geminiConfigured ? "badge-pro" : "badge-warn"} mono`}
                  >
                    {data.system.geminiKeyHint}
                  </span>
                </div>
                <div className="cart-line">
                  <span className="muted">Asisten Tanya LABA</span>
                  <span
                    className={`badge ${data.system.chatConfigured ? "badge-pro" : "badge-business"} mono`}
                  >
                    {data.system.chatKeyHint}
                  </span>
                </div>
                <div className="cart-line">
                  <span className="muted">Model OCR</span>
                  <span className="mono" style={{ fontSize: 12 }}>
                    {data.system.geminiModel}
                  </span>
                </div>
                <div className="cart-line">
                  <span className="muted">Webhook Saweria</span>
                  <span
                    className={`badge ${data.system.webhookConfigured ? "badge-pro" : "badge-warn"}`}
                  >
                    {data.system.webhookConfigured ? "Aktif" : "Manual (Admin)"}
                  </span>
                </div>
                <p className="fine">
                  Link Saweria Pro aktif:{" "}
                  <span className="mono">
                    {data.platformConfig.saweria_pro_url}
                  </span>
                </p>
              </section>
            </div>
          </>
        )}

        {tab === "Verifikasi Saweria" && (
          <section className="panel">
            <div className="section-head" style={{ flexWrap: "wrap" }}>
              <h2>
                Daftar Pengajuan Langganan Saweria ({filteredRequests.length})
              </h2>
              <div className="seg-tabs">
                {[
                  ["all", "Semua"],
                  ["pending", "Menunggu"],
                  ["approved", "Disetujui"],
                  ["rejected", "Ditolak"],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={reqFilter === k ? "active" : ""}
                    onClick={() => setReqFilter(k as typeof reqFilter)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Usaha / Akun</th>
                    <th>Paket</th>
                    <th>Pengirim &amp; Bukti</th>
                    <th>Nominal</th>
                    <th>Status</th>
                    <th>Aksi Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.map((req) => (
                    <tr key={req.id}>
                      <td>{shortDate(req.created_at)}</td>
                      <td>
                        <b>{req.business_name}</b>
                        <small className="mono">{req.username}</small>
                      </td>
                      <td>
                        <span
                          className="badge badge-business"
                          style={{ textTransform: "uppercase" }}
                        >
                          {req.requested_plan}
                        </span>
                      </td>
                      <td>
                        {req.saweria_sender}
                        <small>
                          {req.saweria_reference ||
                            req.note ||
                            "Tanpa kode ref"}
                        </small>
                      </td>
                      <td className="tabular">{money(req.amount)}</td>
                      <td>
                        <span
                          className={`badge ${
                            req.status === "approved"
                              ? "badge-pro"
                              : req.status === "rejected"
                                ? "badge-danger"
                                : "badge-warn"
                          }`}
                        >
                          {req.status === "approved"
                            ? "Disetujui"
                            : req.status === "rejected"
                              ? "Ditolak"
                              : "Pending"}
                        </span>
                      </td>
                      <td>
                        {req.status === "pending" ? (
                          <div className="row-actions">
                            <button
                              type="button"
                              className="sm success"
                              disabled={busy}
                              onClick={() =>
                                exec(
                                  {
                                    action: "resolve_subscription",
                                    requestId: req.id,
                                    decision: "approve",
                                    durationDays: 30,
                                  },
                                  `Usaha ${req.business_name} aktif ${req.requested_plan.toUpperCase()} 30 hari.`,
                                )
                              }
                            >
                              Setujui 30 hr
                            </button>
                            <button
                              type="button"
                              className="sm danger"
                              disabled={busy}
                              onClick={() => {
                                setRejectingReq(req);
                                setRejectNote("Mutasi Saweria belum ditemukan");
                              }}
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <small>{req.resolved_by || "—"}</small>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filteredRequests.length && (
              <p className="muted" style={{ marginTop: 12 }}>
                Belum ada pengajuan upgrade pada filter ini.
              </p>
            )}
          </section>
        )}

        {tab === "Customer & Usaha" && (
          <section className="panel">
            <div className="section-head" style={{ flexWrap: "wrap" }}>
              <h2>Semua Customer &amp; Ruang POS ({filteredBiz.length})</h2>
              <input
                style={{ maxWidth: 280 }}
                placeholder="Cari usaha, username, paket…"
                value={bizSearch}
                onChange={(e) => setBizSearch(e.target.value)}
              />
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Usaha / Pemilik</th>
                    <th>Jenis</th>
                    <th>Paket &amp; Masa Aktif</th>
                    <th>Nota AI</th>
                    <th>Produk / Trx</th>
                    <th>Omzet</th>
                    <th>Status</th>
                    <th>Commander</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBiz.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <b>{b.name}</b>
                        <small className="mono">
                          {b.owner_username || "—"} ({b.owner_name || "—"})
                        </small>
                      </td>
                      <td>{b.type}</td>
                      <td>
                        <span
                          className={`badge ${
                            b.plan === "business"
                              ? "badge-business"
                              : b.plan === "pro"
                                ? "badge-pro"
                                : ""
                          }`}
                          style={{ textTransform: "uppercase" }}
                        >
                          {b.plan}
                        </span>
                        <small>
                          {b.plan === "basic"
                            ? "Gratis"
                            : `s/d ${shortDate(b.plan_expires_at)}`}
                        </small>
                      </td>
                      <td className="tabular">
                        {b.ocr_used} / {b.ocr_quota}
                      </td>
                      <td className="tabular">
                        {b.product_count} item · {b.sale_count} trx
                      </td>
                      <td className="tabular">
                        {money(Number(b.total_revenue || 0))}
                      </td>
                      <td>
                        <span
                          className={`badge ${b.is_active ? "badge-pro" : "badge-danger"}`}
                        >
                          {b.is_active ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="sm"
                            onClick={() => startEditBusiness(b)}
                          >
                            Kelola
                          </button>
                          <button
                            type="button"
                            className="sm primary"
                            onClick={() => openInspect(b)}
                          >
                            Bantu POS
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filteredBiz.length && (
              <p className="muted" style={{ marginTop: 12 }}>
                Belum ada pelanggan terdaftar. Customer baru yang mendaftar akan
                otomatis muncul di sini.
              </p>
            )}
          </section>
        )}

        {tab === "Tiket Bantuan" && (
          <section className="panel">
            <div className="section-head" style={{ flexWrap: "wrap" }}>
              <h2>Kotak Masuk Bantuan Pelanggan ({filteredTickets.length})</h2>
              <div className="seg-tabs">
                {[
                  ["all", "Semua"],
                  ["open", "Terbuka"],
                  ["resolved", "Selesai"],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={ticketFilter === k ? "active" : ""}
                    onClick={() => setTicketFilter(k as typeof ticketFilter)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            {!filteredTickets.length && (
              <p className="muted">Belum ada tiket bantuan pada filter ini.</p>
            )}
            {filteredTickets.map((t) => (
              <div className="insight-item" key={t.id}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div>
                    <strong>
                      {t.subject} —{" "}
                      <span className="muted">{t.business_name}</span>
                    </strong>
                    <small className="mono">
                      {t.username} · {shortDate(t.created_at)}
                    </small>
                  </div>
                  <span
                    className={`badge ${
                      t.status === "resolved"
                        ? "badge-pro"
                        : t.status === "in_progress"
                          ? "badge-business"
                          : "badge-warn"
                    }`}
                  >
                    {t.status === "resolved"
                      ? "Selesai"
                      : t.status === "in_progress"
                        ? "Diproses"
                        : "Terbuka"}
                  </span>
                </div>
                <p style={{ marginTop: 8 }}>{t.message}</p>
                {t.admin_reply && (
                  <p style={{ marginTop: 8, color: "var(--green-ink)" }}>
                    <b>Balasan terakhir:</b> {t.admin_reply}
                  </p>
                )}
                <form
                  className="ticket-reply-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    await exec(
                      {
                        action: "reply_ticket",
                        ticketId: t.id,
                        adminReply: f.get("reply"),
                        status: f.get("status"),
                      },
                      "Balasan tiket dikirim ke customer.",
                    );
                  }}
                >
                  <input
                    name="reply"
                    required
                    defaultValue={t.admin_reply}
                    placeholder="Tulis balasan untuk customer…"
                  />
                  <select
                    name="status"
                    defaultValue={t.status === "open" ? "resolved" : t.status}
                  >
                    <option value="in_progress">Diproses</option>
                    <option value="resolved">Selesai</option>
                  </select>
                  <button className="sm primary" disabled={busy}>
                    Kirim
                  </button>
                </form>
              </div>
            ))}
          </section>
        )}

        {tab === "Pengaturan Saweria" && (
          <section className="panel">
            <h2>Konfigurasi Link Saweria, Harga &amp; Kuota</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Ubah tautan Saweria Anda di sini. Perubahan langsung diterapkan di
              halaman pemilihan paket dan layar upgrade seluruh pelanggan.
            </p>
            <form
              key={data.platformConfig.updated_at}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                await exec(
                  {
                    action: "update_platform_config",
                    saweriaProUrl: f.get("saweriaProUrl"),
                    saweriaBusinessUrl: f.get("saweriaBusinessUrl"),
                    proPrice: Number(f.get("proPrice")),
                    businessPrice: Number(f.get("businessPrice")),
                    proOcrQuota: Number(f.get("proOcrQuota")),
                    businessOcrQuota: Number(f.get("businessOcrQuota")),
                    paymentInstructions: f.get("paymentInstructions"),
                    supportWhatsapp: f.get("supportWhatsapp"),
                  },
                  "Pengaturan Saweria & paket berhasil diperbarui!",
                );
              }}
            >
              <div className="form-grid-2">
                <label>
                  Link Saweria Paket Pro
                  <input
                    name="saweriaProUrl"
                    required
                    defaultValue={data.platformConfig.saweria_pro_url}
                    placeholder="https://saweria.co/namaanda"
                  />
                </label>
                <label>
                  Link Saweria Paket Business
                  <input
                    name="saweriaBusinessUrl"
                    required
                    defaultValue={data.platformConfig.saweria_business_url}
                    placeholder="https://saweria.co/namaanda"
                  />
                </label>
                <label>
                  Harga Pro / bulan (Rp)
                  <input
                    name="proPrice"
                    type="number"
                    min={0}
                    required
                    defaultValue={data.platformConfig.pro_price}
                  />
                </label>
                <label>
                  Harga Business / bulan (Rp)
                  <input
                    name="businessPrice"
                    type="number"
                    min={0}
                    required
                    defaultValue={data.platformConfig.business_price}
                  />
                </label>
                <label>
                  Kuota Scan Nota AI Pro / bulan
                  <input
                    name="proOcrQuota"
                    type="number"
                    min={0}
                    required
                    defaultValue={data.platformConfig.pro_ocr_quota}
                  />
                </label>
                <label>
                  Kuota Scan Nota AI Business / bulan
                  <input
                    name="businessOcrQuota"
                    type="number"
                    min={0}
                    required
                    defaultValue={data.platformConfig.business_ocr_quota}
                  />
                </label>
                <label>
                  Nomor WhatsApp bantuan (opsional)
                  <input
                    name="supportWhatsapp"
                    defaultValue={data.platformConfig.support_whatsapp}
                    placeholder="0812xxxx"
                  />
                </label>
              </div>
              <label>
                Instruksi pembayaran untuk customer
                <textarea
                  name="paymentInstructions"
                  required
                  defaultValue={data.platformConfig.payment_instructions}
                />
              </label>
              <button className="primary" disabled={busy}>
                Simpan Pengaturan Saweria
              </button>
            </form>
            <div className="insight-item" style={{ marginTop: 20 }}>
              <strong>
                Endpoint Webhook Otomatis Saweria (untuk produksi HTTPS)
              </strong>
              <p>
                Buka Dashboard Saweria → <b>Integrations / Webhook</b> →
                aktifkan HTTP Webhook ke{" "}
                <span className="mono">
                  https://domain-anda/api/saweria/webhook
                </span>
                . Masukkan Stream Key Saweria Anda ke environment variable{" "}
                <span className="mono">SAWERIA_STREAM_KEY</span> agar sistem
                memverifikasi header resmi{" "}
                <span className="mono">Saweria-Callback-Signature</span>{" "}
                (HMAC-SHA256) dan otomatis mengaktifkan paket Pro/Business.
              </p>
            </div>
          </section>
        )}

        {tab === "Log Audit" && (
          <section className="panel">
            <h2>
              Log Aktivitas &amp; Perubahan Admin ({data.auditLogs.length})
            </h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktor</th>
                    <th>Target Usaha</th>
                    <th>Aksi</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td style={{ fontSize: 12 }}>
                        {new Date(log.created_at).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                        })}
                      </td>
                      <td className="mono">{log.actor_username}</td>
                      <td>{log.business_name || "—"}</td>
                      <td>
                        <span className="badge">{log.action}</span>
                      </td>
                      <td style={{ whiteSpace: "normal", minWidth: 260 }}>
                        {log.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Modal Penolakan Pengajuan Saweria */}
        {rejectingReq && (
          <div className="modal" onClick={() => setRejectingReq(null)}>
            <section
              className="modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="section-head">
                <div>
                  <h2>Tolak Pengajuan: {rejectingReq.business_name}</h2>
                  <small className="mono">
                    {rejectingReq.username} · {money(rejectingReq.amount)}
                  </small>
                </div>
                <button
                  type="button"
                  className="sm ghost"
                  onClick={() => setRejectingReq(null)}
                >
                  Tutup ×
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await exec(
                    {
                      action: "resolve_subscription",
                      requestId: rejectingReq.id,
                      decision: "reject",
                      adminNote: rejectNote,
                    },
                    "Pengajuan ditolak dan catatan dikirim ke customer.",
                  );
                  if (res) setRejectingReq(null);
                }}
              >
                <div className="preset-chips" style={{ marginBottom: 12 }}>
                  {[
                    "Mutasi Saweria belum ditemukan",
                    "Nominal belum sesuai paket",
                    "Username pada pesan Saweria tidak cocok",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="preset-chip"
                      onClick={() => setRejectNote(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <label>
                  Alasan penolakan (tampil di halaman Langganan customer)
                  <textarea
                    required
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                  />
                </label>
                <div className="row-actions">
                  <button className="danger" disabled={busy}>
                    Konfirmasi Tolak
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => setRejectingReq(null)}
                  >
                    Batal
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* Modal Edit / Commander Customer */}
        {editingBiz && (
          <div className="modal" onClick={() => setEditingBiz(null)}>
            <section
              className="modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="section-head">
                <div>
                  <h2>Kelola Usaha: {editingBiz.name}</h2>
                  <small className="mono">
                    Owner: {editingBiz.owner_username}
                  </small>
                </div>
                <button
                  type="button"
                  className="sm ghost"
                  onClick={() => setEditingBiz(null)}
                >
                  Tutup ×
                </button>
              </div>
              <form
                key={editingBiz.id}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const res = await exec(
                    {
                      action: "update_business",
                      businessId: editingBiz.id,
                      name: f.get("name"),
                      type: f.get("type"),
                      plan: editPlan,
                      addDays: editAddDays,
                      ocrQuota: editQuota,
                      resetOcrUsed: f.get("resetOcrUsed") === "on",
                      isActive: f.get("isActive") === "on",
                      notes: f.get("notes"),
                    },
                    `Data usaha ${editingBiz.name} diperbarui!`,
                  );
                  if (res) setEditingBiz(null);
                }}
              >
                <div className="form-grid-2">
                  <label>
                    Nama usaha
                    <input
                      name="name"
                      defaultValue={editingBiz.name}
                      required
                    />
                  </label>
                  <label>
                    Jenis usaha
                    <select name="type" defaultValue={editingBiz.type}>
                      <option value="Retail">Retail</option>
                      <option value="Kuliner">Kuliner</option>
                      <option value="Jasa">Jasa</option>
                      <option value="Lainnya">Lainnya</option>
                    </select>
                  </label>
                  <label>
                    Paket aktif
                    <select
                      name="plan"
                      value={editPlan}
                      onChange={(e) =>
                        handlePlanSelectChange(e.target.value as PlanId)
                      }
                    >
                      <option value="basic">Basic (Gratis)</option>
                      <option value="pro">Pro</option>
                      <option value="business">Business</option>
                    </select>
                  </label>
                  <label>
                    Tambah masa aktif (hari, 0 = tetap)
                    <input
                      name="addDays"
                      type="number"
                      min={0}
                      value={editAddDays}
                      onChange={(e) =>
                        setEditAddDays(Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </label>
                  <label>
                    Kuota nota AI
                    <input
                      name="ocrQuota"
                      type="number"
                      min={0}
                      value={editQuota}
                      onChange={(e) =>
                        setEditQuota(Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </label>
                  <div
                    style={{ display: "grid", alignContent: "center", gap: 6 }}
                  >
                    <label className="check" style={{ margin: 0 }}>
                      <input type="checkbox" name="resetOcrUsed" /> Reset
                      pemakaian nota (0)
                    </label>
                    <label className="check" style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        name="isActive"
                        defaultChecked={Boolean(editingBiz.is_active)}
                      />{" "}
                      Usaha aktif
                    </label>
                  </div>
                </div>
                <label>
                  Catatan internal Admin Commander
                  <textarea
                    name="notes"
                    defaultValue={editingBiz.notes}
                    placeholder="Catatan pendampingan customer…"
                  />
                </label>
                <button className="primary full-btn" disabled={busy}>
                  Simpan Perubahan Usaha
                </button>
              </form>

              {editingBiz.owner_id && (
                <form
                  style={{
                    marginTop: 18,
                    paddingTop: 16,
                    borderTop: "1px solid var(--border)",
                  }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    const res = await exec(
                      {
                        action: "reset_user_password",
                        userId: editingBiz.owner_id,
                        newPassword: f.get("newPassword"),
                      },
                      `Password ${editingBiz.owner_username} berhasil direset!`,
                    );
                    if (res) form.reset();
                  }}
                >
                  <h3>
                    <IconUsers
                      size={14}
                      style={{ verticalAlign: "middle", marginRight: 6 }}
                    />
                    Reset Password Pemilik ({editingBiz.owner_username})
                  </h3>
                  <div className="row-actions">
                    <input
                      name="newPassword"
                      type="text"
                      minLength={6}
                      required
                      placeholder="Password baru (min. 6 karakter)"
                      style={{ flex: 1 }}
                    />
                    <button className="danger sm" disabled={busy}>
                      Reset Password
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {/* Modal Commander POS Inspection & Fix */}
        {inspectState && (
          <div className="modal" onClick={() => setInspectState(null)}>
            <section
              className="modal-card wide"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="section-head">
                <div>
                  <span className="badge badge-warn">
                    Mode Bantuan Admin Commander
                  </span>
                  <h2 style={{ marginTop: 6 }}>
                    Inspeksi &amp; Koreksi POS: {inspectName}
                  </h2>
                  <small>
                    Setiap perbaikan stok, opname, atau refund langsung tercatat
                    di Log Audit.
                  </small>
                </div>
                <button
                  type="button"
                  className="sm ghost"
                  onClick={() => setInspectState(null)}
                >
                  Tutup ×
                </button>
              </div>

              <div className="grid-2">
                <div>
                  <div className="section-head" style={{ marginBottom: 8 }}>
                    <h3 style={{ margin: 0 }}>
                      Produk &amp; Koreksi Stok ({inspectState.products.length})
                    </h3>
                    <input
                      style={{
                        maxWidth: 180,
                        padding: "5px 10px",
                        fontSize: 12,
                      }}
                      placeholder="Filter produk…"
                      value={inspectSearch}
                      onChange={(e) => setInspectSearch(e.target.value)}
                    />
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Produk</th>
                          <th>Harga</th>
                          <th>Stok</th>
                          <th>Koreksi cepat</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectState.products
                          .filter((p) =>
                            `${p.name} ${p.sku}`
                              .toLowerCase()
                              .includes(inspectSearch.toLowerCase()),
                          )
                          .map((p) => (
                            <tr key={p.id}>
                              <td>
                                <b>{p.name}</b>
                                <small className="mono">{p.sku}</small>
                              </td>
                              <td className="tabular">{money(p.price)}</td>
                              <td className="tabular">
                                {p.track_stock ? p.stock : "Jasa"}
                              </td>
                              <td>
                                {p.track_stock ? (
                                  <div className="row-actions">
                                    <button
                                      type="button"
                                      className="sm"
                                      disabled={busy}
                                      onClick={() =>
                                        exec(
                                          {
                                            action: "pos_override",
                                            businessId:
                                              inspectState.settings.businessId,
                                            payload: {
                                              action: "stock",
                                              productId: p.id,
                                              quantity: 1,
                                              reason: "Koreksi bantuan admin",
                                            },
                                          },
                                          `Stok ${p.name} ditambah +1.`,
                                        )
                                      }
                                    >
                                      +1
                                    </button>
                                    <button
                                      type="button"
                                      className="sm"
                                      disabled={busy || p.stock <= 0}
                                      onClick={() =>
                                        exec(
                                          {
                                            action: "pos_override",
                                            businessId:
                                              inspectState.settings.businessId,
                                            payload: {
                                              action: "stock",
                                              productId: p.id,
                                              quantity: -1,
                                              reason: "Koreksi bantuan admin",
                                            },
                                          },
                                          `Stok ${p.name} dikurangi -1.`,
                                        )
                                      }
                                    >
                                      −1
                                    </button>
                                  </div>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3>Transaksi Terakhir ({inspectState.sales.length})</h3>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Total</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {inspectState.sales.slice(0, 15).map((s) => (
                          <tr key={s.id}>
                            <td className="mono">
                              LABA-{String(s.id).padStart(5, "0")}
                            </td>
                            <td className="tabular">{money(s.total)}</td>
                            <td>
                              <span
                                className={`badge ${s.status === "paid" ? "badge-pro" : "badge-danger"}`}
                              >
                                {s.status}
                              </span>
                            </td>
                            <td>
                              {s.status === "paid" &&
                                (confirmRefundSaleId === s.id ? (
                                  <div className="row-actions">
                                    <button
                                      type="button"
                                      className="sm danger"
                                      disabled={busy}
                                      onClick={async () => {
                                        await exec(
                                          {
                                            action: "pos_override",
                                            businessId:
                                              inspectState.settings.businessId,
                                            payload: {
                                              action: "refund",
                                              saleId: s.id,
                                            },
                                          },
                                          `Transaksi #${s.id} berhasil direfund.`,
                                        );
                                        setConfirmRefundSaleId(null);
                                      }}
                                    >
                                      Ya Refund
                                    </button>
                                    <button
                                      type="button"
                                      className="sm ghost"
                                      onClick={() =>
                                        setConfirmRefundSaleId(null)
                                      }
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="sm danger"
                                    disabled={busy}
                                    onClick={() => setConfirmRefundSaleId(s.id)}
                                  >
                                    Refund
                                  </button>
                                ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!inspectState.sales.length && (
                    <p className="muted">Belum ada transaksi.</p>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
