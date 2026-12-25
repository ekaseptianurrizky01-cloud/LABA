"use client";

import { useState } from "react";
import {
  buildSaweriaUrl,
  PLAN_DEFINITIONS,
  type PlanId,
} from "../domain/plans";
import {
  money,
  shortDate,
  type PlatformConfigDTO,
  type SubscriptionRequest,
} from "../types";
import {
  IconCheck,
  IconCopy,
  IconExternal,
  IconLogOut,
  IconRefresh,
} from "./Icons";
import ThemeToggle from "./ThemeToggle";
import { LabaLogo } from "./Icons";

export default function PlanPicker({
  mode,
  currentPlan,
  businessName,
  username,
  platform,
  requests,
  onSelectBasic,
  onSubmitUpgrade,
  onRefreshStatus,
  onLogout,
  initialSelectedPlan,
}: {
  mode: "onboarding" | "embedded";
  currentPlan: PlanId;
  businessName: string;
  username: string;
  platform: PlatformConfigDTO;
  requests: SubscriptionRequest[];
  onSelectBasic: () => Promise<boolean>;
  onSubmitUpgrade: (payload: {
    requestedPlan: "pro" | "business";
    amount: number;
    saweriaSender: string;
    saweriaReference: string;
    note: string;
  }) => Promise<boolean>;
  onRefreshStatus?: () => Promise<void>;
  onLogout?: () => void;
  initialSelectedPlan?: "pro" | "business" | null;
}) {
  const [payingPlan, setPayingPlan] = useState<"pro" | "business" | null>(
    initialSelectedPlan ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState("");

  const plans = [
    {
      ...PLAN_DEFINITIONS.basic,
      priceMonthly: 0,
      ocrQuotaMonthly: 0,
    },
    {
      ...PLAN_DEFINITIONS.pro,
      priceMonthly: platform.pro_price,
      ocrQuotaMonthly: platform.pro_ocr_quota,
    },
    {
      ...PLAN_DEFINITIONS.business,
      priceMonthly: platform.business_price,
      ocrQuotaMonthly: platform.business_ocr_quota,
    },
  ];

  const pendingReq = requests.find((r) => r.status === "pending");
  const activePayingDef = payingPlan
    ? plans.find((p) => p.id === payingPlan)
    : null;
  const saweriaHref = payingPlan
    ? buildSaweriaUrl(
        payingPlan === "business"
          ? platform.saweria_business_url
          : platform.saweria_pro_url,
        { username, businessName, plan: payingPlan },
      )
    : "";

  const content = (
    <>
      {mode === "onboarding" && (
        <div className="plan-topbar">
          <LabaLogo width={112} height={27} />
          <div className="row-actions">
            <span className="muted">
              Usaha: <b>{businessName}</b> ({username})
            </span>
            <ThemeToggle compact />
            {onLogout && (
              <button className="sm ghost" onClick={onLogout}>
                <IconLogOut size={15} /> Keluar
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "onboarding" && (
        <div className="plan-header">
          <p className="eyebrow">Langkah 2 dari 2 · Pilih Paket</p>
          <h1>Pilih menu POS yang sesuai dengan usaha Anda</h1>
          <p className="muted">
            Mulai dari <b>Basic (Gratis)</b> untuk kasir &amp; stok harian, atau
            pilih <b>Pro / Business</b> melalui tautan <b>Saweria</b> untuk
            membuka fitur baca foto nota AI otomatis, laporan laba kotor
            lengkap, dan multi-outlet.
          </p>
        </div>
      )}

      {pendingReq && (
        <div className="notification warn" style={{ marginBottom: 18 }}>
          <span>
            Pengajuan paket{" "}
            <b style={{ textTransform: "uppercase" }}>
              {pendingReq.requested_plan}
            </b>{" "}
            ({money(pendingReq.amount)}) dari <b>{pendingReq.saweria_sender}</b>{" "}
            menunggu verifikasi Admin Commander.
          </span>
          {onRefreshStatus && (
            <button
              type="button"
              className="sm"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefreshStatus();
                } finally {
                  setRefreshing(false);
                }
              }}
            >
              <IconRefresh size={14} />{" "}
              {refreshing ? "Memeriksa…" : "Periksa Status"}
            </button>
          )}
        </div>
      )}

      <div className="plan-grid">
        {plans.map((plan) => {
          const isCurrent = mode === "embedded" && currentPlan === plan.id;
          const isRecommended = plan.id === "pro";
          return (
            <article
              key={plan.id}
              className={`plan-card ${isRecommended ? "recommended" : ""}`}
            >
              <div className="plan-card-head">
                <div>
                  <h3>{plan.name}</h3>
                  <p
                    className="muted"
                    style={{ margin: "4px 0 0", fontSize: 12 }}
                  >
                    {plan.tagline}
                  </p>
                </div>
                {plan.badge && !isCurrent && (
                  <span className="badge badge-pro">{plan.badge}</span>
                )}
                {isCurrent && (
                  <span className="badge badge-business">Aktif</span>
                )}
              </div>

              <div className="plan-price">
                {plan.priceMonthly === 0 ? "Gratis" : money(plan.priceMonthly)}
                {plan.priceMonthly > 0 && <span> / usaha / bulan</span>}
              </div>
              <small style={{ marginTop: 0 }}>
                {plan.ocrQuotaMonthly > 0
                  ? `Kuota ${plan.ocrQuotaMonthly} foto nota AI / bulan`
                  : "Tanpa scan foto nota AI (stok manual)"}
              </small>

              <ul className="plan-list">
                {plan.highlights.map((h) => (
                  <li key={h}>
                    <IconCheck size={15} />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              {plan.id === "basic" ? (
                <button
                  id="btn-choose-basic"
                  disabled={busy || isCurrent}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onSelectBasic();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {isCurrent
                    ? "Paket saat ini"
                    : mode === "onboarding"
                      ? "Mulai Gratis (Menu Basic)"
                      : "Gunakan Menu Basic"}
                </button>
              ) : (
                <button
                  id={`btn-choose-${plan.id}`}
                  className={isRecommended ? "primary" : ""}
                  disabled={isCurrent}
                  onClick={() => {
                    setPayingPlan(plan.id as "pro" | "business");
                    setSubmitted(false);
                  }}
                >
                  {isCurrent
                    ? "Sudah aktif"
                    : `Langganan ${plan.name} via Saweria →`}
                </button>
              )}
            </article>
          );
        })}
      </div>

      {payingPlan && activePayingDef && (
        <section
          className="panel"
          style={{ marginTop: 22, borderColor: "var(--green)" }}
        >
          <div className="section-head">
            <div>
              <h2>Pembayaran Paket {activePayingDef.name} melalui Saweria</h2>
              <p className="muted" style={{ margin: 0 }}>
                {platform.payment_instructions}
              </p>
            </div>
            <button className="sm ghost" onClick={() => setPayingPlan(null)}>
              Tutup
            </button>
          </div>

          <div className="grid-2" style={{ marginTop: 14 }}>
            <div className="plan-pay-box">
              <span className="eyebrow">Langkah 1 · Bayar via Saweria</span>
              <div
                className="plan-price"
                style={{ fontSize: 24, marginTop: 8 }}
              >
                {money(activePayingDef.priceMonthly)}
                <span> / 30 hari</span>
              </div>
              <p className="muted" style={{ fontSize: 12 }}>
                Cantumkan username berikut pada kolom pesan Saweria agar cepat
                terdeteksi:
              </p>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 12px",
                  background: "var(--bg-elev)",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "var(--radius-sm)",
                  marginBottom: 14,
                }}
              >
                <span className="mono" style={{ fontSize: 13 }}>
                  {username}
                </span>
                <button
                  type="button"
                  className="sm ghost"
                  onClick={() => {
                    navigator.clipboard?.writeText(username).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  <IconCopy size={14} /> {copied ? "Tersalin" : "Salin"}
                </button>
              </div>
              {saweriaHref ? (
                <a
                  href={saweriaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary full-btn"
                  id="link-saweria-pay"
                >
                  Buka Saweria ({activePayingDef.name}){" "}
                  <IconExternal size={15} />
                </a>
              ) : (
                <p className="fine">
                  Link Saweria belum diatur oleh Admin Commander.
                </p>
              )}
              {platform.support_whatsapp && (
                <p className="fine">
                  Bantuan cepat WhatsApp: <b>{platform.support_whatsapp}</b>
                </p>
              )}
            </div>

            <div className="plan-pay-box">
              <span className="eyebrow">
                Langkah 2 · Konfirmasi ke Admin Commander
              </span>
              {submitted ? (
                <div style={{ marginTop: 12 }}>
                  <div className="notification success">
                    <div>
                      <b>Konfirmasi terkirim!</b> Permintaan upgrade Anda sudah
                      masuk ke antrian Admin Commander. Begitu diverifikasi,
                      semua menu {activePayingDef.name} langsung aktif otomatis.
                    </div>
                  </div>
                  {mode === "onboarding" && (
                    <button
                      className="primary full-btn"
                      onClick={async () => {
                        await onSelectBasic();
                      }}
                    >
                      Masuk ke menu Basic sambil menunggu →
                    </button>
                  )}
                </div>
              ) : (
                <form
                  key={payingPlan}
                  style={{ marginTop: 12 }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setFormError("");
                    const f = new FormData(e.currentTarget);
                    setBusy(true);
                    try {
                      const ok = await onSubmitUpgrade({
                        requestedPlan: payingPlan,
                        amount:
                          Number(f.get("amount")) ||
                          activePayingDef.priceMonthly,
                        saweriaSender: String(f.get("sender") || ""),
                        saweriaReference: String(f.get("reference") || ""),
                        note: String(f.get("note") || ""),
                      });
                      if (ok) setSubmitted(true);
                      else
                        setFormError(
                          "Gagal mengirim konfirmasi. Periksa kembali isian Anda.",
                        );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {formError && (
                    <div className="auth-error" role="alert">
                      {formError}
                    </div>
                  )}
                  <label>
                    Nama pengirim di Saweria
                    <input
                      name="sender"
                      required
                      defaultValue={businessName}
                      placeholder="Nama yang tampil di Saweria"
                    />
                  </label>
                  <div className="form-grid-2">
                    <label>
                      Nominal dibayar (Rp)
                      <input
                        name="amount"
                        type="number"
                        min={0}
                        required
                        defaultValue={activePayingDef.priceMonthly}
                      />
                    </label>
                    <label>
                      Kode / ID transaksi (opsional)
                      <input name="reference" placeholder="mis. SWR-88219" />
                    </label>
                  </div>
                  <label>
                    Catatan tambahan (opsional)
                    <input
                      name="note"
                      placeholder={`Upgrade ${businessName} ke ${activePayingDef.name}`}
                    />
                  </label>
                  <button className="success full-btn" disabled={busy}>
                    {busy
                      ? "Mengirim konfirmasi…"
                      : "Saya Sudah Bayar — Ajukan Aktivasi"}
                  </button>
                </form>
              )}
            </div>
          </div>
          {mode === "onboarding" && !submitted && (
            <p className="fine">
              Belum ingin membayar sekarang?{" "}
              <button
                type="button"
                className="sm ghost"
                onClick={async () => {
                  await onSelectBasic();
                }}
              >
                Lanjutkan dengan menu Basic gratis terlebih dahulu →
              </button>
            </p>
          )}
        </section>
      )}

      {requests.length > 0 && (
        <section className="panel" style={{ marginTop: 22 }}>
          <h2>Riwayat Pengajuan Langganan</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Paket</th>
                  <th>Pengirim Saweria</th>
                  <th>Nominal</th>
                  <th>Status</th>
                  <th>Catatan Admin</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>{shortDate(r.created_at)}</td>
                    <td style={{ textTransform: "uppercase", fontWeight: 600 }}>
                      {r.requested_plan}
                    </td>
                    <td>
                      {r.saweria_sender}
                      {r.saweria_reference && (
                        <small>{r.saweria_reference}</small>
                      )}
                    </td>
                    <td className="tabular">{money(r.amount)}</td>
                    <td>
                      <span
                        className={`badge ${
                          r.status === "approved"
                            ? "badge-pro"
                            : r.status === "rejected"
                              ? "badge-danger"
                              : "badge-warn"
                        }`}
                      >
                        {r.status === "approved"
                          ? "Disetujui"
                          : r.status === "rejected"
                            ? "Ditolak"
                            : "Menunggu"}
                      </span>
                    </td>
                    <td className="muted">{r.admin_note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );

  return mode === "onboarding" ? (
    <main className="plan-page">{content}</main>
  ) : (
    content
  );
}
