"use client";

import { buildSaweriaUrl } from "../domain/plans";
import { money, type PlatformConfigDTO } from "../types";
import { IconCrown, IconExternal, IconLock } from "./Icons";

export default function ProGate({
  title,
  description,
  requiredPlan = "pro",
  platform,
  username,
  businessName,
  showReceiptPreview = false,
  onGoToBilling,
}: {
  title: string;
  description: string;
  requiredPlan?: "pro" | "business";
  platform?: PlatformConfigDTO;
  username: string;
  businessName: string;
  showReceiptPreview?: boolean;
  onGoToBilling: (plan: "pro" | "business") => void;
}) {
  const price =
    requiredPlan === "business"
      ? (platform?.business_price ?? 199000)
      : (platform?.pro_price ?? 79000);
  const saweriaHref = platform
    ? buildSaweriaUrl(
        requiredPlan === "business"
          ? platform.saweria_business_url
          : platform.saweria_pro_url,
        { username, businessName, plan: requiredPlan },
      )
    : "";

  const perks =
    requiredPlan === "business"
      ? [
          "Semua fitur paket Pro + kuota 500 nota AI/bulan",
          "Kelola hingga 3 outlet / cabang dalam satu akun",
          "Hingga 10 akun pegawai / kasir terpisah",
          "Reset password & kontrol aktif/nonaktif akun kasir",
        ]
      : [
          "Scan foto nota supplier AI langsung ke stok",
          "Deteksi nota ganda & konversi satuan (dus, lusin, kg)",
          "Riwayat pembelian supplier & pengeluaran operasional",
          "Laporan laba kotor, margin & ekspor CSV",
        ];

  return (
    <section className="pro-gate">
      <div>
        <span
          className={`badge ${requiredPlan === "business" ? "badge-business" : "badge-pro"}`}
        >
          <IconLock size={12} /> Khusus paket{" "}
          {requiredPlan === "business" ? "Business" : "Pro"}
        </span>
        <h2
          style={{
            fontSize: 24,
            margin: "14px 0 10px",
            letterSpacing: "-0.02em",
          }}
        >
          {title}
        </h2>
        <p className="muted" style={{ fontSize: 14, margin: "0 0 18px" }}>
          {description}
        </p>
        <p style={{ margin: "0 0 20px", fontSize: 14 }}>
          Aktifkan mulai <b className="tabular">{money(price)}/usaha/bulan</b>{" "}
          melalui Saweria. Setelah dikonfirmasi Admin Commander, fitur langsung
          terbuka di akun <b>{businessName}</b>.
        </p>
        <div className="row-actions">
          <button
            className="primary"
            onClick={() => onGoToBilling(requiredPlan)}
          >
            <IconCrown size={15} /> Upgrade ke{" "}
            {requiredPlan === "business" ? "Business" : "Pro"} →
          </button>
          {saweriaHref && (
            <a
              href={saweriaHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontSize: 13,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              Lihat link Saweria <IconExternal size={14} />
            </a>
          )}
        </div>
      </div>

      {showReceiptPreview ? (
        <div className="receipt-preview-box">
          <img
            src="/images/sample-receipt.jpg"
            alt="Contoh foto nota grosir Indonesia yang dapat dibaca otomatis oleh fitur Pro LABA"
          />
          <div style={{ padding: 12, fontSize: 12, color: "var(--muted)" }}>
            Contoh nota grosir: 5 item, satuan kg/pcs/btl, total Rp1.231.000
            terbaca otomatis menjadi draft stok siap simpan.
          </div>
        </div>
      ) : (
        <div className="plan-pay-box" style={{ padding: 22 }}>
          <span className="eyebrow">Termasuk dalam upgrade</span>
          <ul className="plan-list" style={{ marginBottom: 0 }}>
            {perks.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
