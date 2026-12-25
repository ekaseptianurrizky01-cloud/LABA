"use client";

import { useState } from "react";
import { buildBusinessInsights } from "../domain/insights";
import type { BusinessType } from "../domain/plans";
import { money, type State } from "../types";
import { IconTrash } from "./Icons";

function csvCell(value: unknown): string {
  const s = String(value ?? "");
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function dayOffset(baseDay: string, deltaDays: number): string {
  const dt = new Date(`${baseDay}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export default function Reports({
  state,
  execute,
  onOpenScanner,
  showExpensesOnly = false,
}: {
  state: State;
  execute: (body: Record<string, unknown>) => Promise<boolean>;
  onOpenScanner: () => void;
  showExpensesOnly?: boolean;
}) {
  const [period, setPeriod] = useState<"today" | "7d" | "30d" | "all">("today");
  const [confirmExpenseId, setConfirmExpenseId] = useState<number | null>(null);

  const report = buildBusinessInsights({
    businessType: (state.settings.type as BusinessType) || "Retail",
    products: state.products,
    sales: state.sales,
    expenses: state.expenses,
    businessDay: state.businessDay,
  });

  const minDay =
    period === "today"
      ? state.businessDay
      : period === "7d"
        ? dayOffset(state.businessDay, -6)
        : period === "30d"
          ? dayOffset(state.businessDay, -29)
          : "";

  const inRange = (d: string) => (minDay ? d >= minDay : true);

  const periodSales = state.sales.filter(
    (s) => s.status === "paid" && inRange(s.business_day),
  );
  const periodRevenue = periodSales.reduce((sum, s) => sum + s.total, 0);
  const periodProfit = periodSales.reduce((sum, s) => sum + s.profit, 0);
  const periodExpenses = state.expenses
    .filter((e) => inRange(e.business_day))
    .reduce((sum, e) => sum + e.amount, 0);
  const periodMargin =
    periodRevenue > 0 ? (periodProfit / periodRevenue) * 100 : 0;

  const periodLabel =
    period === "today"
      ? "Hari ini"
      : period === "7d"
        ? "7 hari terakhir"
        : period === "30d"
          ? "30 hari terakhir"
          : "Semua waktu";

  function exportCsv() {
    const rows = [
      [
        "ID",
        "Tanggal",
        "Kasir",
        "Metode",
        "Subtotal",
        "Diskon",
        "Total",
        "Laba Kotor",
        "Status",
      ],
      ...state.sales
        .filter((s) => inRange(s.business_day))
        .map((s) => [
          `LABA-${String(s.id).padStart(5, "0")}`,
          s.created_at,
          s.cashier_name || "",
          s.method,
          s.subtotal,
          s.discount,
          s.total,
          s.profit,
          s.status,
        ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n")],
        {
          type: "text/csv;charset=utf-8",
        },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `laba-transaksi-${period}-${state.businessDay}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      {!showExpensesOnly && (
        <>
          <div
            className="section-head"
            style={{ flexWrap: "wrap", marginBottom: 14 }}
          >
            <div className="seg-tabs">
              {[
                ["today", "Hari Ini"],
                ["7d", "7 Hari"],
                ["30d", "30 Hari"],
                ["all", "Semua"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={period === id ? "active" : ""}
                  onClick={() => setPeriod(id as typeof period)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="sm" onClick={exportCsv}>
              Ekspor CSV ({periodLabel})
            </button>
          </div>

          <div className="stats">
            <article className="stat-card">
              <span>Omzet ({periodLabel})</span>
              <b>{money(periodRevenue)}</b>
              <small>{periodSales.length} transaksi lunas</small>
            </article>
            <article className="stat-card positive">
              <span>Laba kotor ({periodLabel})</span>
              <b>{money(periodProfit)}</b>
              <small>Margin kotor: {periodMargin.toFixed(1)}%</small>
            </article>
            <article className="stat-card warn">
              <span>Biaya operasional</span>
              <b>{money(periodExpenses)}</b>
              <small>Periode {periodLabel.toLowerCase()}</small>
            </article>
            <article className="stat-card">
              <span>Hasil setelah biaya tercatat</span>
              <b>{money(periodProfit - periodExpenses)}</b>
            </article>
          </div>

          <div className="two-columns">
            <section className="panel">
              <div className="section-head">
                <h2>
                  Insight &amp; Rekomendasi Belanja ({state.settings.type})
                </h2>
              </div>
              <p className="muted" style={{ marginTop: 0 }}>
                Margin kotor hari ini:{" "}
                <b className="tabular" style={{ color: "var(--text)" }}>
                  {report.marginPercent.toFixed(1)}%
                </b>
              </p>
              {report.insights.map((ins, i) => (
                <div className={`insight-item ${ins.level}`} key={i}>
                  <strong>{ins.title}</strong>
                  <p>{ins.detail}</p>
                  {ins.actionLabel && (
                    <button
                      type="button"
                      className="sm"
                      style={{ marginTop: 8 }}
                      onClick={onOpenScanner}
                    >
                      {ins.actionLabel} →
                    </button>
                  )}
                </div>
              ))}
              <p className="fine">
                Ringkasan dihitung deterministik dari data transaksi, stok, dan
                biaya aktual usaha Anda.
              </p>
            </section>

            <section className="panel">
              <h2>Produk Terlaris</h2>
              {report.topProducts.length === 0 ? (
                <p className="muted">Belum ada data penjualan lunas.</p>
              ) : (
                report.topProducts.map((tp, idx) => (
                  <div className="cart-line" key={tp.name}>
                    <div>
                      <b>
                        {idx + 1}. {tp.name}
                      </b>
                      <small>{tp.qty} unit terjual</small>
                    </div>
                    <b className="tabular">{money(tp.revenue)}</b>
                  </div>
                ))
              )}
            </section>
          </div>
        </>
      )}

      <section className="panel">
        <h2>Catat Pengeluaran Operasional</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (
              await execute({
                action: "expense",
                label: f.get("label"),
                category: f.get("category"),
                amount: Number(f.get("amount")),
              })
            ) {
              form.reset();
            }
          }}
        >
          <div className="form-grid">
            <label>
              Keterangan biaya
              <input
                name="label"
                required
                placeholder="mis. Listrik toko / Gas 3kg"
              />
            </label>
            <label>
              Kategori
              <select name="category" defaultValue="Operasional">
                <option>Operasional</option>
                <option>Gaji &amp; Harian</option>
                <option>Sewa &amp; Utilitas</option>
                <option>Kemasan</option>
                <option>Lainnya</option>
              </select>
            </label>
            <label>
              Nominal (Rp)
              <input name="amount" type="number" min={1} required />
            </label>
          </div>
          <button className="primary">Simpan Pengeluaran</button>
        </form>

        {state.expenses.length > 0 && (
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table>
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Keterangan</th>
                  <th>Kategori</th>
                  <th>Nominal</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {state.expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td>{ex.business_day}</td>
                    <td>{ex.label}</td>
                    <td>
                      <span className="badge">
                        {ex.category || "Operasional"}
                      </span>
                    </td>
                    <td className="tabular">{money(ex.amount)}</td>
                    <td>
                      {confirmExpenseId === ex.id ? (
                        <div className="row-actions">
                          <button
                            type="button"
                            className="sm danger"
                            onClick={async () => {
                              await execute({
                                action: "delete_expense",
                                expenseId: ex.id,
                              });
                              setConfirmExpenseId(null);
                            }}
                          >
                            Hapus
                          </button>
                          <button
                            type="button"
                            className="sm ghost"
                            onClick={() => setConfirmExpenseId(null)}
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="sm ghost"
                          onClick={() => setConfirmExpenseId(ex.id)}
                          aria-label="Hapus pengeluaran"
                        >
                          <IconTrash size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
