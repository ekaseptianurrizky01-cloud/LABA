"use client";
import { useMemo, useState } from "react";
import {
  formatDateTimeWib,
  money,
  receiptCode,
  type BusinessSettings,
  type Sale,
} from "../types";
import ReceiptModal from "./ReceiptModal";
import { HistoryIcon, SearchIcon } from "./Icons";

export default function History({
  sales,
  settings,
  onRefund,
}: {
  sales: Sale[];
  settings: BusinessSettings;
  onRefund: (saleId: number) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "refunded">(
    "all",
  );
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (methodFilter !== "all" && s.method !== methodFilter) return false;
      if (dateFilter && s.business_day !== dateFilter) return false;
      if (!q) return true;
      const code = receiptCode(s.id).toLowerCase();
      return (
        code.includes(q) ||
        String(s.id).includes(q) ||
        (s.note || "").toLowerCase().includes(q) ||
        s.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [sales, search, statusFilter, methodFilter, dateFilter]);

  const paidFilteredTotal = useMemo(
    () =>
      filtered
        .filter((s) => s.status === "paid")
        .reduce((sum, s) => sum + s.total, 0),
    [filtered],
  );

  const selectedSale = useMemo(
    () => sales.find((s) => s.id === selectedId) ?? null,
    [sales, selectedId],
  );

  return (
    <>
      <section className="panel">
        <div className="toolbar">
          <div className="toolbar-group" style={{ flex: 1 }}>
            <div className="search-wrap" style={{ maxWidth: 280 }}>
              <SearchIcon size={16} />
              <input
                aria-label="Cari transaksi"
                placeholder="Cari no. struk, produk, catatan…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingRight: 14 }}
              />
            </div>
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "paid" | "refunded")
              }
            >
              <option value="all">Semua status</option>
              <option value="paid">Lunas</option>
              <option value="refunded">Refund</option>
            </select>
            <select
              aria-label="Filter metode"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
            >
              <option value="all">Semua metode</option>
              <option value="Tunai">Tunai</option>
              <option value="Transfer">Transfer</option>
              <option value="QRIS manual">QRIS manual</option>
            </select>
            <input
              type="date"
              aria-label="Filter tanggal"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>
          {(search ||
            statusFilter !== "all" ||
            methodFilter !== "all" ||
            dateFilter) && (
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setMethodFilter("all");
                setDateFilter("");
              }}
            >
              Reset filter
            </button>
          )}
        </div>

        <p className="muted" style={{ marginBottom: 12 }}>
          Menampilkan <b>{filtered.length}</b> dari {sales.length} transaksi ·
          Total lunas terfilter:{" "}
          <b className="num">{money(paidFilteredTotal)}</b>
        </p>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nomor / waktu (WIB)</th>
                <th>Ringkasan item</th>
                <th>Total</th>
                <th>Laba kotor</th>
                <th>Metode</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong className="mono">{receiptCode(s.id)}</strong>
                    <small>{formatDateTimeWib(s.created_at)}</small>
                  </td>
                  <td>
                    {s.items
                      .slice(0, 2)
                      .map((i) => `${i.name} ×${i.quantity}`)
                      .join(", ")}
                    {s.items.length > 2 ? ` +${s.items.length - 2} lagi` : ""}
                    {s.note && <small>Catatan: {s.note}</small>}
                  </td>
                  <td className="num">
                    <strong>{money(s.total)}</strong>
                  </td>
                  <td className="num">
                    {s.status === "paid" ? money(s.profit) : "—"}
                  </td>
                  <td>{s.method}</td>
                  <td>
                    <span
                      className={`badge ${s.status === "paid" ? "success" : "danger"}`}
                    >
                      {s.status === "paid" ? "Lunas" : "Refund"}
                    </span>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="small"
                      onClick={() => setSelectedId(s.id)}
                    >
                      <HistoryIcon size={13} />
                      Struk & detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <p className="muted" style={{ paddingTop: 14 }}>
              {sales.length
                ? "Tidak ada transaksi yang sesuai filter."
                : "Belum ada transaksi. Mulai melalui halaman Kasir."}
            </p>
          )}
        </div>
      </section>

      <ReceiptModal
        sale={selectedSale}
        settings={settings}
        onClose={() => setSelectedId(null)}
        onRefund={onRefund}
      />
    </>
  );
}
