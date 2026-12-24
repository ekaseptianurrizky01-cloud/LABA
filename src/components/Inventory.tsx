"use client";
import { useEffect, useMemo, useState } from "react";
import {
  formatDateTimeWib,
  money,
  type BusinessSettings,
  type Product,
  type StockMovement,
} from "../types";
import type { ExecuteResult } from "./Checkout";
import {
  AlertIcon,
  InventoryIcon,
  SearchIcon,
  TrendingUpIcon,
  WalletIcon,
} from "./Icons";

export default function Inventory({
  products,
  stockMovements,
  settings,
  execute,
}: {
  products: Product[];
  stockMovements: StockMovement[];
  settings: BusinessSettings;
  execute: (body: Record<string, unknown>) => Promise<ExecuteResult>;
}) {
  const trackedProducts = useMemo(
    () => products.filter((p) => p.track_stock && p.active !== 0),
    [products],
  );

  const [selectedId, setSelectedId] = useState<number>(
    () => trackedProducts[0]?.id ?? 0,
  );
  const [mode, setMode] = useState<"adjust" | "opname">("adjust");
  const [quantity, setQuantity] = useState<number>(1);
  const [targetStock, setTargetStock] = useState<number>(0);
  const [reason, setReason] = useState("");
  const [searchMove, setSearchMove] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedProduct =
    trackedProducts.find((p) => p.id === selectedId) ?? trackedProducts[0];

  useEffect(() => {
    if (selectedProduct && selectedId !== selectedProduct.id) {
      setSelectedId(selectedProduct.id);
    }
  }, [selectedProduct, selectedId]);

  useEffect(() => {
    if (selectedProduct) {
      setTargetStock(selectedProduct.stock);
    }
  }, [selectedProduct?.id, selectedProduct?.stock]);

  const outCount = trackedProducts.filter((p) => p.stock === 0).length;
  const lowCount = trackedProducts.filter(
    (p) => p.stock > 0 && p.stock <= settings.low_stock_threshold,
  ).length;
  const totalValue = trackedProducts.reduce(
    (sum, p) => sum + p.stock * p.cost,
    0,
  );

  const filteredMovements = useMemo(() => {
    const q = searchMove.trim().toLowerCase();
    if (!q) return stockMovements;
    return stockMovements.filter(
      (m) =>
        m.product_name.toLowerCase().includes(q) ||
        m.product_sku.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q),
    );
  }, [stockMovements, searchMove]);

  const deltaPreview =
    selectedProduct && mode === "opname"
      ? targetStock - selectedProduct.stock
      : quantity;
  const selectedUnit = selectedProduct?.unit || "pcs";

  return (
    <>
      <div className="stats">
        <article className="panel">
          <div className="kpi-head">
            <span>Produk dilacak</span>
            <div className="kpi-icon">
              <InventoryIcon size={16} />
            </div>
          </div>
          <b className="num">{trackedProducts.length}</b>
          <div className="stat-sub">Produk aktif dengan stok</div>
        </article>
        <article className="panel">
          <div className="kpi-head">
            <span>Stok menipis</span>
            <div className="kpi-icon warning">
              <AlertIcon size={16} />
            </div>
          </div>
          <b className="num">{lowCount}</b>
          <div className="stat-sub">
            Batas peringatan ≤ {settings.low_stock_threshold}
          </div>
        </article>
        <article className="panel">
          <div className="kpi-head">
            <span>Stok habis</span>
            <div className="kpi-icon danger">
              <TrendingUpIcon size={16} />
            </div>
          </div>
          <b className="num">{outCount}</b>
          <div className="stat-sub">Perlu restok segera</div>
        </article>
        <article className="panel">
          <div className="kpi-head">
            <span>Nilai persediaan</span>
            <div className="kpi-icon success">
              <WalletIcon size={16} />
            </div>
          </div>
          <b className="num">{money(totalValue)}</b>
          <div className="stat-sub">Dihitung dari modal / HPP</div>
        </article>
      </div>

      <div className="two-columns">
        <section className="panel">
          <div className="section-head">
            <h2>Kelola stok barang</h2>
            <div className="pill-row">
              <button
                type="button"
                className={`pill ${mode === "adjust" ? "active" : ""}`}
                onClick={() => setMode("adjust")}
              >
                Penyesuaian (+/-)
              </button>
              <button
                type="button"
                className={`pill ${mode === "opname" ? "active" : ""}`}
                onClick={() => setMode("opname")}
              >
                Stok opname
              </button>
            </div>
          </div>

          {!trackedProducts.length ? (
            <p className="muted">
              Belum ada produk aktif yang memakai pelacakan stok. Tambahkan atau
              aktifkan pelacakan stok di tab Produk & layanan.
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!selectedProduct) return;
                setBusy(true);
                try {
                  const res =
                    mode === "adjust"
                      ? await execute({
                          action: "stock",
                          productId: selectedProduct.id,
                          quantity,
                          reason,
                        })
                      : await execute({
                          action: "stock_set",
                          productId: selectedProduct.id,
                          targetStock,
                          reason,
                        });
                  if (res.ok) {
                    setReason("");
                    if (mode === "adjust") setQuantity(1);
                  }
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="form-grid-2">
                <label>
                  Pilih produk
                  <select
                    value={selectedProduct?.id ?? 0}
                    onChange={(e) => setSelectedId(Number(e.target.value))}
                  >
                    {trackedProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name} ({p.stock} {p.unit || "pcs"})
                      </option>
                    ))}
                  </select>
                </label>

                {mode === "adjust" ? (
                  <label>
                    Perubahan jumlah (+ masuk / − keluar)
                    <input
                      type="number"
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                    />
                  </label>
                ) : (
                  <label>
                    Stok fisik hasil hitung ({selectedUnit})
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      required
                      value={targetStock}
                      onChange={(e) => setTargetStock(Number(e.target.value))}
                    />
                  </label>
                )}
              </div>

              <label>
                Alasan pergerakan
                <input
                  required
                  maxLength={100}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Restok dari supplier / koreksi hitung"
                />
                <div className="quick-cash">
                  {[
                    "Pembelian supplier",
                    "Stok opname rutin",
                    "Barang rusak / kadaluarsa",
                    "Retur pelanggan",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="ghost small"
                      onClick={() => setReason(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </label>

              {selectedProduct && (
                <p className="muted" style={{ marginBottom: 14 }}>
                  Stok saat ini:{" "}
                  <b>
                    {selectedProduct.stock} {selectedUnit}
                  </b>{" "}
                  → setelah disimpan:{" "}
                  <b>
                    {mode === "adjust"
                      ? selectedProduct.stock +
                        (Number.isFinite(quantity) ? quantity : 0)
                      : targetStock}{" "}
                    {selectedUnit}
                  </b>{" "}
                  ({deltaPreview >= 0 ? `+${deltaPreview}` : deltaPreview})
                </p>
              )}

              <button
                type="submit"
                className="primary"
                disabled={
                  busy ||
                  !selectedProduct ||
                  !reason.trim() ||
                  deltaPreview === 0 ||
                  (mode === "adjust" && selectedProduct.stock + quantity < 0)
                }
              >
                {busy
                  ? "Menyimpan…"
                  : mode === "adjust"
                    ? "Simpan penyesuaian stok"
                    : "Simpan hasil stok opname"}
              </button>
            </form>
          )}
        </section>

        <section className="panel">
          <h2>Daftar stok saat ini</h2>
          {!trackedProducts.length ? (
            <p className="muted">Tidak ada produk dilacak.</p>
          ) : (
            <div className="table-wrap">
              <table className="compact">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Stok</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {trackedProducts.map((p) => {
                    const unit = p.unit || "pcs";
                    return (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.name}</strong>
                          <small className="mono">{p.sku}</small>
                        </td>
                        <td className="num">
                          {p.stock === 0 ? (
                            <span className="badge danger">0 {unit}</span>
                          ) : p.stock <= settings.low_stock_threshold ? (
                            <span className="badge warning">
                              {p.stock} {unit}
                            </span>
                          ) : (
                            <span className="badge success">
                              {p.stock} {unit}
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="small"
                            onClick={() => {
                              setSelectedId(p.id);
                              setMode("adjust");
                              setQuantity(10);
                              setReason("Pembelian supplier");
                            }}
                          >
                            + Restok
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="section-head">
          <h2>Riwayat pergerakan stok</h2>
          <div className="search-wrap" style={{ maxWidth: 280 }}>
            <SearchIcon size={16} />
            <input
              aria-label="Filter riwayat stok"
              placeholder="Cari produk atau alasan…"
              value={searchMove}
              onChange={(e) => setSearchMove(e.target.value)}
              style={{ paddingRight: 14 }}
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu (WIB)</th>
                <th>Produk</th>
                <th>Perubahan</th>
                <th>Alasan</th>
              </tr>
            </thead>
            <tbody>
              {filteredMovements.map((m) => (
                <tr key={m.id}>
                  <td>{formatDateTimeWib(m.created_at)}</td>
                  <td>
                    <strong>{m.product_name}</strong>
                    <small className="mono">{m.product_sku}</small>
                  </td>
                  <td className="num">
                    <span
                      className={`badge ${m.quantity > 0 ? "success" : "warning"}`}
                    >
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity}{" "}
                      {m.product_unit || "pcs"}
                    </span>
                  </td>
                  <td>{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filteredMovements.length && (
            <p className="muted" style={{ paddingTop: 12 }}>
              Belum ada catatan pergerakan stok yang cocok.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
