"use client";

import { useEffect, useState } from "react";
import { money, type Sale } from "../types";
import { IconPrinter } from "./Icons";

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

export default function History({
  sales,
  businessName = "Usaha LABA",
  initialSelectedSaleId = null,
  onClearInitialSelected,
  execute,
}: {
  sales: Sale[];
  businessName?: string;
  initialSelectedSaleId?: number | null;
  onClearInitialSelected?: () => void;
  execute: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [selected, setSelected] = useState<Sale | null>(null);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "refunded">(
    "all",
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialSelectedSaleId) {
      const found = sales.find((s) => s.id === initialSelectedSaleId);
      if (found) {
        setSelected(found);
        setConfirmRefund(false);
      }
      onClearInitialSelected?.();
    }
  }, [initialSelectedSaleId, sales, onClearInitialSelected]);

  const filtered = sales.filter((s) => {
    const matchStatus = statusFilter === "all" || s.status === statusFilter;
    const matchSearch =
      `LABA-${String(s.id).padStart(5, "0")} ${s.method} ${s.cashier_name || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  const paidFiltered = filtered.filter((s) => s.status === "paid");
  const totalFilteredRevenue = paidFiltered.reduce(
    (sum, s) => sum + s.total,
    0,
  );
  const totalFilteredProfit = paidFiltered.reduce(
    (sum, s) => sum + s.profit,
    0,
  );

  return (
    <>
      <div className="stats" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <article className="stat-card">
          <span>Transaksi lunas (filter)</span>
          <b>{paidFiltered.length} trx</b>
        </article>
        <article className="stat-card">
          <span>Total omzet lunas</span>
          <b>{money(totalFilteredRevenue)}</b>
        </article>
        <article className="stat-card positive">
          <span>Total laba kotor</span>
          <b>{money(totalFilteredProfit)}</b>
        </article>
      </div>

      <section className="panel">
        <div className="section-head" style={{ flexWrap: "wrap" }}>
          <h2>Riwayat Transaksi ({filtered.length})</h2>
          <div className="row-actions">
            <select
              style={{ width: 140 }}
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "paid" | "refunded")
              }
            >
              <option value="all">Semua status</option>
              <option value="paid">Lunas</option>
              <option value="refunded">Refund</option>
            </select>
            <input
              style={{ maxWidth: 220 }}
              placeholder="Cari nomor / kasir…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nomor / waktu</th>
                <th>Kasir</th>
                <th>Metode</th>
                <th>Total</th>
                <th>Laba kotor</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="mono">
                      LABA-{String(s.id).padStart(5, "0")}
                    </span>
                    <small>{fmtDateTime(s.created_at)} WIB</small>
                  </td>
                  <td className="muted">{s.cashier_name || "—"}</td>
                  <td>{s.method}</td>
                  <td className="tabular">{money(s.total)}</td>
                  <td
                    className="tabular"
                    style={{
                      color:
                        s.status === "paid"
                          ? "var(--green-ink)"
                          : "var(--muted)",
                    }}
                  >
                    {money(s.profit)}
                  </td>
                  <td>
                    <span
                      className={`badge ${s.status === "paid" ? "badge-pro" : "badge-danger"}`}
                    >
                      {s.status === "paid" ? "Lunas" : "Refund"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="sm"
                      onClick={() => {
                        setSelected(s);
                        setConfirmRefund(false);
                      }}
                    >
                      Struk
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <p className="muted" style={{ marginTop: 14 }}>
            Belum ada transaksi yang cocok. Mulai mencatat penjualan di halaman
            Kasir.
          </p>
        )}
      </section>

      {selected && (
        <div className="modal" onClick={() => setSelected(null)}>
          <section className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="no-print section-head">
              <span className="badge">Pratinjau Struk 80mm</span>
              <button
                type="button"
                className="sm ghost"
                onClick={() => setSelected(null)}
              >
                Tutup ×
              </button>
            </div>
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <h2 style={{ margin: 0 }}>{businessName}</h2>
              <small>
                No: LABA-{String(selected.id).padStart(5, "0")} ·{" "}
                {fmtDateTime(selected.created_at)} WIB
              </small>
              {selected.cashier_name && (
                <small>Kasir: {selected.cashier_name}</small>
              )}
            </div>
            <div
              style={{
                borderTop: "1px dashed var(--border-strong)",
                borderBottom: "1px dashed var(--border-strong)",
                padding: "12px 0",
                marginBottom: 12,
              }}
            >
              {selected.items.map((i, j) => (
                <div className="receipt-line" key={j}>
                  <span>
                    {i.name} × {i.quantity}
                  </span>
                  <b className="tabular">{money(i.price * i.quantity)}</b>
                </div>
              ))}
            </div>
            <div className="receipt-line muted">
              <span>Diskon</span>
              <span className="tabular">{money(selected.discount)}</span>
            </div>
            <div className="total-row">
              <span>Total</span>
              <b className="tabular">{money(selected.total)}</b>
            </div>
            <div className="receipt-line muted" style={{ marginTop: 10 }}>
              <span>Metode</span>
              <span>{selected.method}</span>
            </div>
            <div className="receipt-line muted">
              <span>Diterima</span>
              <span className="tabular">{money(selected.received)}</span>
            </div>
            <div className="receipt-line muted">
              <span>Kembalian</span>
              <span className="tabular">{money(selected.change_amount)}</span>
            </div>
            {selected.status === "refunded" && (
              <div
                className="notification error"
                style={{ marginTop: 14, marginBottom: 0 }}
              >
                <span>
                  Transaksi ini telah direfund (stok telah dikembalikan).
                </span>
              </div>
            )}
            <div className="no-print row-actions" style={{ marginTop: 20 }}>
              <button
                type="button"
                className="primary"
                onClick={() => window.print()}
              >
                <IconPrinter size={15} /> Cetak Struk
              </button>
              {selected.status === "paid" && !confirmRefund && (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => setConfirmRefund(true)}
                >
                  Refund Transaksi
                </button>
              )}
            </div>
            {confirmRefund && selected.status === "paid" && (
              <div className="no-print confirm-bar">
                <span>
                  Yakin refund seluruh transaksi ini? Stok barang akan
                  dikembalikan.
                </span>
                <div className="row-actions">
                  <button
                    type="button"
                    className="sm danger"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        if (
                          await execute({
                            action: "refund",
                            saleId: selected.id,
                          })
                        ) {
                          setConfirmRefund(false);
                          setSelected(null);
                        }
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {busy ? "Memproses…" : "Ya, Proses Refund"}
                  </button>
                  <button
                    type="button"
                    className="sm ghost"
                    onClick={() => setConfirmRefund(false)}
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
