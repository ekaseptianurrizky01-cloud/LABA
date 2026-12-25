"use client";
import { useState } from "react";
import type { State } from "../types";
import type { ExecuteResult } from "./Checkout";
import { DownloadIcon, SparklesIcon } from "./Icons";

export default function Settings({
  state,
  execute,
}: {
  state: State;
  execute: (body: Record<string, unknown>) => Promise<ExecuteResult>;
}) {
  const [name, setName] = useState(state.settings.name);
  const [type, setType] = useState(state.settings.type);
  const [address, setAddress] = useState(state.settings.address);
  const [phone, setPhone] = useState(state.settings.phone);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    state.settings.low_stock_threshold,
  );
  const [taxPercent, setTaxPercent] = useState(state.settings.tax_percent);
  const [receiptNote, setReceiptNote] = useState(state.settings.receipt_note);
  const [busy, setBusy] = useState(false);

  function downloadBackupJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "LABA POS",
      ...state,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `laba-backup-${state.businessDay}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="two-columns">
      <section className="panel">
        <h2>Profil usaha & preferensi kasir</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await execute({
                action: "settings",
                name,
                type,
                address,
                phone,
                lowStockThreshold: Number(lowStockThreshold),
                taxPercent: Number(taxPercent),
                receiptNote,
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-grid-2">
            <label>
              Nama usaha
              <input
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Jenis usaha
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {["Retail", "Kuliner", "Jasa", "Lainnya"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Telepon / WhatsApp (struk)
              <input
                maxLength={30}
                placeholder="Contoh: 0812-3456-7890"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <label>
              Alamat usaha (struk)
              <input
                maxLength={160}
                placeholder="Contoh: Jl. Merdeka No. 10, Bandung"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            <label>
              Batas peringatan stok menipis
              <input
                type="number"
                min={0}
                max={1000}
                required
                value={lowStockThreshold}
                onChange={(e) =>
                  setLowStockThreshold(Number(e.target.value) || 0)
                }
              />
            </label>
            <label>
              Pajak / PPN default (%)
              <input
                type="number"
                min={0}
                max={30}
                required
                value={taxPercent}
                onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
              />
            </label>
          </div>

          <label>
            Catatan kaki struk
            <input
              maxLength={160}
              placeholder="Terima kasih telah berbelanja!"
              value={receiptNote}
              onChange={(e) => setReceiptNote(e.target.value)}
            />
          </label>

          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan pengaturan"}
          </button>
        </form>
      </section>

      <section className="panel">
        <h2>Katalog contoh, penyimpanan & cadangan</h2>
        <div className="receipt-meta" style={{ marginBottom: 16 }}>
          <div className="receipt-row">
            <span className="muted">Mode database</span>
            <b>
              {state.mode === "postgres-single-business"
                ? "PostgreSQL (Cloud)"
                : "SQLite Lokal"}
            </b>
          </div>
          <div className="receipt-row">
            <span className="muted">Hari usaha aktif (WIB)</span>
            <span className="mono">{state.businessDay}</span>
          </div>
          <div className="receipt-row">
            <span className="muted">Total katalog</span>
            <span className="num">{state.products.length} item</span>
          </div>
          <div className="receipt-row">
            <span className="muted">Total transaksi</span>
            <span className="num">{state.sales.length} transaksi</span>
          </div>
          <div className="receipt-row">
            <span className="muted">Total catatan pengeluaran</span>
            <span className="num">{state.expenses.length} pos</span>
          </div>
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await execute({
                  action: "seed_presets",
                  businessType: type,
                });
              } finally {
                setBusy(false);
              }
            }}
            style={{ width: "100%" }}
          >
            <SparklesIcon size={16} />
            Tambah produk contoh ({type})
          </button>

          <button
            type="button"
            onClick={downloadBackupJson}
            style={{ width: "100%" }}
          >
            <DownloadIcon size={16} />
            Unduh backup data (JSON)
          </button>
        </div>

        <p className="fine">
          Semua data lokal tersimpan di file <code>data/laba.sqlite</code> pada
          perangkat ini, dan skema sudah diselaraskan agar siap dimigrasikan ke
          PostgreSQL / Supabase kapan saja via <code>npm run db:migrate</code>{" "}
          dan <code>npm run db:import-local</code>.
        </p>
      </section>
    </div>
  );
}
