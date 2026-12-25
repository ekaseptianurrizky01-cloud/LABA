"use client";
import { useMemo, useState } from "react";
import {
  formatDateTimeWib,
  formatDayLabel,
  money,
  receiptCode,
  type Expense,
  type Product,
  type Sale,
} from "../types";
import ConfirmDialog from "./ConfirmDialog";
import type { ExecuteResult } from "./Checkout";
import {
  DownloadIcon,
  ReportsIcon,
  TrashIcon,
  TrendingUpIcon,
  WalletIcon,
} from "./Icons";

const EXPENSE_CATEGORIES = [
  "Bahan & Stok",
  "Operasional",
  "Gaji & Upah",
  "Sewa & Utilitas",
  "Promosi",
  "Lainnya",
] as const;

type Period = "today" | "7d" | "30d" | "month" | "all" | "custom";

function shiftDay(businessDay: string, deltaDays: number) {
  const [y, m, d] = businessDay.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function csvCell(value: unknown) {
  const str = String(value ?? "");
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content =
    "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Reports({
  sales,
  expenses,
  products,
  businessDay,
  lowStockThreshold,
  execute,
}: {
  sales: Sale[];
  expenses: Expense[];
  products: Product[];
  businessDay: string;
  lowStockThreshold: number;
  execute: (body: Record<string, unknown>) => Promise<ExecuteResult>;
}) {
  const [period, setPeriod] = useState<Period>("today");
  const [customStart, setCustomStart] = useState(() =>
    shiftDay(businessDay, -6),
  );
  const [customEnd, setCustomEnd] = useState(businessDay);

  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("Operasional");
  const [expenseDay, setExpenseDay] = useState(businessDay);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteExpense, setConfirmDeleteExpense] =
    useState<Expense | null>(null);

  const dateRange = useMemo(() => {
    switch (period) {
      case "today":
        return { start: businessDay, end: businessDay, title: "Hari ini" };
      case "7d":
        return {
          start: shiftDay(businessDay, -6),
          end: businessDay,
          title: "7 hari terakhir",
        };
      case "30d":
        return {
          start: shiftDay(businessDay, -29),
          end: businessDay,
          title: "30 hari terakhir",
        };
      case "month":
        return {
          start: `${businessDay.slice(0, 7)}-01`,
          end: businessDay,
          title: "Bulan berjalan",
        };
      case "custom":
        return {
          start: customStart <= customEnd ? customStart : customEnd,
          end: customStart <= customEnd ? customEnd : customStart,
          title: "Rentang kustom",
        };
      case "all":
      default:
        return { start: "", end: "", title: "Semua waktu" };
    }
  }, [period, businessDay, customStart, customEnd]);

  const inRange = (dayValue: string) => {
    if (!dateRange.start && !dateRange.end) return true;
    if (dateRange.start && dayValue < dateRange.start) return false;
    if (dateRange.end && dayValue > dateRange.end) return false;
    return true;
  };

  const periodSales = useMemo(
    () => sales.filter((s) => inRange(s.business_day)),
    [sales, dateRange],
  );
  const paidSales = useMemo(
    () => periodSales.filter((s) => s.status === "paid"),
    [periodSales],
  );
  const refundedCount = periodSales.length - paidSales.length;

  const periodExpenses = useMemo(
    () => expenses.filter((e) => inRange(e.business_day)),
    [expenses, dateRange],
  );

  const revenue = paidSales.reduce((a, s) => a + s.total, 0);
  const taxTotal = paidSales.reduce((a, s) => a + (s.tax || 0), 0);
  const grossProfit = paidSales.reduce((a, s) => a + s.profit, 0);
  const totalExpenses = periodExpenses.reduce((a, e) => a + e.amount, 0);
  const netResult = grossProfit - totalExpenses;
  const netSalesBase = revenue - taxTotal;
  const marginPct = netSalesBase > 0 ? (grossProfit / netSalesBase) * 100 : 0;

  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { name: string; quantity: number; revenue: number; profit: number }
    >();
    for (const s of paidSales) {
      for (const item of s.items) {
        const key = `${item.product_id}-${item.name}`;
        const cur = map.get(key) ?? {
          name: item.name,
          quantity: 0,
          revenue: 0,
          profit: 0,
        };
        cur.quantity += item.quantity;
        cur.revenue += item.price * item.quantity;
        cur.profit += (item.price - item.cost) * item.quantity;
        map.set(key, cur);
      }
    }
    return [...map.values()]
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
      .slice(0, 6);
  }, [paidSales]);

  const paymentBreakdown = useMemo(() => {
    const methods = ["Tunai", "Transfer", "QRIS manual"];
    return methods.map((m) => {
      const rows = paidSales.filter((s) => s.method === m);
      const total = rows.reduce((sum, s) => sum + s.total, 0);
      const pct = revenue > 0 ? Math.round((total / revenue) * 100) : 0;
      return { method: m, count: rows.length, total, pct };
    });
  }, [paidSales, revenue]);

  const lowProducts = useMemo(
    () =>
      products.filter(
        (p) => p.active !== 0 && p.track_stock && p.stock <= lowStockThreshold,
      ),
    [products, lowStockThreshold],
  );

  return (
    <>
      <section className="panel">
        <div className="section-head">
          <h2>Periode laporan</h2>
          <span className="muted">
            {dateRange.title}
            {dateRange.start
              ? ` · ${formatDayLabel(dateRange.start)} s/d ${formatDayLabel(dateRange.end)}`
              : ""}
          </span>
        </div>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="pill-row">
            {(
              [
                ["today", "Hari ini"],
                ["7d", "7 hari"],
                ["30d", "30 hari"],
                ["month", "Bulan ini"],
                ["all", "Semua data"],
                ["custom", "Kustom"],
              ] as const
            ).map(([key, caption]) => (
              <button
                key={key}
                type="button"
                className={`pill ${period === key ? "active" : ""}`}
                onClick={() => setPeriod(key)}
              >
                {caption}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <div className="toolbar-group">
              <input
                type="date"
                aria-label="Dari tanggal"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <span className="muted">s/d</span>
              <input
                type="date"
                aria-label="Sampai tanggal"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          )}
        </div>
      </section>

      <div className="stats">
        <article className="panel">
          <div className="kpi-head">
            <span>Omzet ({dateRange.title})</span>
            <div className="kpi-icon">
              <WalletIcon size={16} />
            </div>
          </div>
          <b className="num">{money(revenue)}</b>
          <div className="stat-sub">
            {paidSales.length} lunas
            {refundedCount > 0 ? ` · ${refundedCount} refund` : ""}
          </div>
        </article>
        <article className="panel">
          <div className="kpi-head">
            <span>Laba kotor</span>
            <div className="kpi-icon success">
              <TrendingUpIcon size={16} />
            </div>
          </div>
          <b className="num">{money(grossProfit)}</b>
          <div className="stat-sub">Margin kotor: {marginPct.toFixed(1)}%</div>
        </article>
        <article className="panel">
          <div className="kpi-head">
            <span>Pengeluaran tercatat</span>
            <div className="kpi-icon warning">
              <ReportsIcon size={16} />
            </div>
          </div>
          <b className="num">{money(totalExpenses)}</b>
          <div className="stat-sub">{periodExpenses.length} pos biaya</div>
        </article>
        <article className="panel">
          <div className="kpi-head">
            <span>Hasil bersih tercatat</span>
            <div className={`kpi-icon ${netResult < 0 ? "danger" : "success"}`}>
              <TrendingUpIcon size={16} />
            </div>
          </div>
          <b
            className="num"
            style={{
              color:
                netResult > 0
                  ? "var(--success)"
                  : netResult < 0
                    ? "var(--danger)"
                    : undefined,
            }}
          >
            {money(netResult)}
          </b>
          <div className="stat-sub">Laba kotor − biaya tercatat</div>
        </article>
      </div>

      <div className="equal-columns">
        <section className="panel">
          <h2>Produk terlaris ({dateRange.title})</h2>
          {!topProducts.length ? (
            <p className="muted">Belum ada penjualan lunas pada periode ini.</p>
          ) : (
            <div className="table-wrap">
              <table className="compact">
                <thead>
                  <tr>
                    <th>Produk / layanan</th>
                    <th>Terjual</th>
                    <th>Omzet</th>
                    <th>Laba</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((item) => (
                    <tr key={item.name}>
                      <td className="wrap-cell">
                        <strong>{item.name}</strong>
                      </td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{money(item.revenue)}</td>
                      <td className="num">{money(item.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <h2>Metode pembayaran ({dateRange.title})</h2>
          <div style={{ display: "grid", gap: 14 }}>
            {paymentBreakdown.map((row) => (
              <div key={row.method}>
                <div className="receipt-row">
                  <span>
                    <strong>{row.method}</strong>{" "}
                    <span className="muted">({row.count}×)</span>
                  </span>
                  <span className="num">
                    {money(row.total)}{" "}
                    <span className="muted">({row.pct}%)</span>
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="section-head">
          <h2>Insight & ekspor CSV</h2>
          <div className="toolbar-group">
            <button
              type="button"
              onClick={() =>
                downloadCsv(`laba-transaksi-${period}.csv`, [
                  [
                    "No Struk",
                    "Waktu (WIB)",
                    "Hari Usaha",
                    "Status",
                    "Metode",
                    "Item",
                    "Subtotal",
                    "Diskon",
                    "Pajak",
                    "Total",
                    "Modal",
                    "Laba Kotor",
                    "Diterima",
                    "Kembalian",
                    "Catatan",
                  ],
                  ...periodSales.map((s) => [
                    receiptCode(s.id),
                    formatDateTimeWib(s.created_at),
                    s.business_day,
                    s.status,
                    s.method,
                    s.items.map((i) => `${i.name} x${i.quantity}`).join("; "),
                    s.subtotal,
                    s.discount,
                    s.tax,
                    s.total,
                    s.costs,
                    s.profit,
                    s.received,
                    s.change_amount,
                    s.note,
                  ]),
                ])
              }
            >
              <DownloadIcon size={15} />
              Ekspor transaksi CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(`laba-pengeluaran-${period}.csv`, [
                  ["ID", "Tanggal", "Kategori", "Keterangan", "Nominal"],
                  ...periodExpenses.map((e) => [
                    e.id,
                    e.business_day,
                    e.category,
                    e.label,
                    e.amount,
                  ]),
                ])
              }
            >
              <DownloadIcon size={15} />
              Ekspor pengeluaran CSV
            </button>
          </div>
        </div>
        <p>
          Margin kotor periode ini tercatat <b>{marginPct.toFixed(1)}%</b>
          {topProducts[0]
            ? `, dengan kontributor jumlah terbesar adalah ${topProducts[0].name} (${topProducts[0].quantity} terjual)`
            : ""}
          .{" "}
          {lowProducts.length
            ? `Ada ${lowProducts.length} produk aktif dengan stok ≤ ${lowStockThreshold} yang perlu dicek.`
            : "Seluruh stok produk aktif masih aman di atas batas peringatan."}
        </p>
        {totalExpenses > 0 && grossProfit > 0 && (
          <p className="muted">
            Biaya operasional periode ini menyerap{" "}
            <b>{((totalExpenses / grossProfit) * 100).toFixed(1)}%</b> dari laba
            kotor.
          </p>
        )}
        <p className="fine">
          Ringkasan dihitung otomatis berbasis aturan dari data lokal (bukan
          prediksi AI generatif dan bukan pengganti laporan akuntansi pajak
          resmi).
        </p>
      </section>

      <div className="two-columns">
        <section className="panel">
          <div className="section-head">
            <h2>Daftar pengeluaran ({dateRange.title})</h2>
            <span className="num">
              Total: <b>{money(totalExpenses)}</b>
            </span>
          </div>
          <div className="table-wrap">
            <table className="compact">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Keterangan & kategori</th>
                  <th>Nominal</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {periodExpenses.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDayLabel(e.business_day)}</td>
                    <td className="wrap-cell">
                      <strong>{e.label}</strong>
                      <small>{e.category}</small>
                    </td>
                    <td className="num">{money(e.amount)}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="danger small"
                        aria-label={`Hapus ${e.label}`}
                        onClick={() => setConfirmDeleteExpense(e)}
                      >
                        <TrashIcon size={13} />
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!periodExpenses.length && (
              <p className="muted" style={{ paddingTop: 12 }}>
                Belum ada pengeluaran tercatat pada periode ini.
              </p>
            )}
          </div>
        </section>

        <section className="panel">
          <h2>Catat pengeluaran baru</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const res = await execute({
                  action: "expense",
                  label,
                  amount: Number(amount),
                  category,
                  businessDay: expenseDay,
                });
                if (res.ok) {
                  setLabel("");
                  setAmount("");
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Keterangan biaya
              <input
                required
                maxLength={100}
                placeholder="Contoh: Beli es batu & cup"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <div className="form-grid-2">
              <label>
                Kategori
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tanggal
                <input
                  type="date"
                  required
                  value={expenseDay}
                  onChange={(e) => setExpenseDay(e.target.value)}
                />
              </label>
            </div>
            <label>
              Nominal (Rp)
              <input
                type="number"
                min={1}
                required
                placeholder="50000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className="primary"
              style={{ width: "100%" }}
              disabled={busy}
            >
              {busy ? "Menyimpan…" : "Simpan pengeluaran"}
            </button>
          </form>
        </section>
      </div>

      <ConfirmDialog
        open={!!confirmDeleteExpense}
        title="Hapus catatan pengeluaran?"
        message={
          confirmDeleteExpense
            ? `Pengeluaran "${confirmDeleteExpense.label}" sebesar ${money(confirmDeleteExpense.amount)} akan dihapus permanen.`
            : ""
        }
        confirmLabel="Ya, hapus"
        danger
        busy={busy}
        onCancel={() => setConfirmDeleteExpense(null)}
        onConfirm={async () => {
          if (!confirmDeleteExpense) return;
          setBusy(true);
          try {
            const res = await execute({
              action: "delete_expense",
              expenseId: confirmDeleteExpense.id,
            });
            if (res.ok) setConfirmDeleteExpense(null);
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
