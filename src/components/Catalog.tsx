"use client";
import { useEffect, useMemo, useState } from "react";
import { money, type BusinessSettings, type Product } from "../types";
import ConfirmDialog from "./ConfirmDialog";
import type { ExecuteResult } from "./Checkout";
import {
  BarcodeIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  TrashIcon,
} from "./Icons";

function categoryTone(cat: string) {
  const k = cat.trim().toLowerCase();
  if (k === "retail") return "retail";
  if (k === "kuliner") return "kuliner";
  if (k === "jasa") return "jasa";
  return "other";
}

export default function Catalog({
  products,
  settings,
  execute,
}: {
  products: Product[];
  settings: BusinessSettings;
  execute: (body: Record<string, unknown>) => Promise<ExecuteResult>;
}) {
  const [editing, setEditing] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua");
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [stockModalProduct, setStockModalProduct] = useState<Product | null>(
    null,
  );
  const [stockMode, setStockMode] = useState<"adjust" | "opname">("adjust");
  const [stockDelta, setStockDelta] = useState<number>(5);
  const [stockTarget, setStockTarget] = useState<number>(0);
  const [stockReason, setStockReason] = useState("Pembelian supplier");
  const [busy, setBusy] = useState(false);

  // Live form state
  const [tracked, setTracked] = useState(true);
  const [price, setPrice] = useState(0);
  const [cost, setCost] = useState(0);

  useEffect(() => {
    if (!stockModalProduct) return;
    setStockMode("adjust");
    setStockDelta(5);
    setStockTarget(stockModalProduct.stock);
    setStockReason("Pembelian supplier");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setStockModalProduct(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stockModalProduct, busy]);

  function startEdit(p: Product) {
    setEditing(p);
    setTracked(!!p.track_stock);
    setPrice(p.price);
    setCost(p.cost);
  }

  function resetFormMode() {
    setEditing(null);
    setTracked(true);
    setPrice(0);
    setCost(0);
  }

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ["Semua", ...unique];
  }, [products]);

  const archivedCount = useMemo(
    () => products.filter((p) => p.active === 0).length,
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!showArchived && p.active === 0) return false;
      if (category !== "Semua" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, showArchived, category, search]);

  const marginAmount = price - cost;
  const marginPct =
    price > 0 ? ((marginAmount / price) * 100).toFixed(1) : "0.0";

  return (
    <>
      <section className="panel">
        <div className="section-head">
          <h2>
            {editing ? `Ubah: ${editing.name}` : "Tambah produk / layanan"}
          </h2>
          <div className="toolbar-group">
            {price > 0 && (
              <span
                className={`badge ${marginAmount >= 0 ? "success" : "danger"}`}
              >
                Laba/unit: {money(marginAmount)} ({marginPct}%)
              </span>
            )}
            <button
              type="button"
              className="small"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await execute({
                    action: "seed_presets",
                    businessType: settings.type,
                  });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <SparklesIcon size={14} />
              Muat produk contoh {settings.type}
            </button>
          </div>
        </div>

        <form
          key={editing?.id || "new"}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            setBusy(true);
            try {
              const res = await execute({
                action: "product",
                id: editing?.id,
                sku: f.get("sku"),
                barcode: f.get("barcode"),
                name: f.get("name"),
                category: f.get("category"),
                unit: f.get("unit"),
                price: Number(f.get("price")),
                cost: Number(f.get("cost")),
                tracked,
                ...(editing
                  ? {}
                  : {
                      initialStock: tracked
                        ? Number(f.get("initialStock") || 0)
                        : 0,
                    }),
              });
              if (res.ok) {
                resetFormMode();
                form.reset();
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-grid">
            <label>
              SKU (unik)
              <input
                name="sku"
                defaultValue={editing?.sku || ""}
                placeholder="Contoh: RT004"
                required
                maxLength={40}
              />
            </label>
            <label>
              Nama produk / layanan
              <input
                name="name"
                defaultValue={editing?.name || ""}
                placeholder="Contoh: Kemeja Linen"
                required
                maxLength={100}
              />
            </label>
            <label>
              Kategori
              <input
                name="category"
                list="laba-category-suggestions"
                defaultValue={editing?.category || settings.type || "Retail"}
                required
                maxLength={40}
              />
              <datalist id="laba-category-suggestions">
                <option value="Retail" />
                <option value="Kuliner" />
                <option value="Jasa" />
                <option value="Minuman" />
                <option value="Makanan" />
                <option value="Aksesoris" />
              </datalist>
            </label>
            <label>
              Harga jual (Rp)
              <input
                name="price"
                type="number"
                min={0}
                defaultValue={editing?.price ?? 0}
                onChange={(e) => setPrice(Number(e.target.value) || 0)}
                required
              />
            </label>
            <label>
              Modal / HPP (Rp)
              <input
                name="cost"
                type="number"
                min={0}
                defaultValue={editing?.cost ?? 0}
                onChange={(e) => setCost(Number(e.target.value) || 0)}
                required
              />
            </label>
            <label>
              Satuan jual
              <input
                name="unit"
                list="laba-unit-suggestions"
                defaultValue={editing?.unit || "pcs"}
                placeholder="pcs / cup / porsi / layanan"
                required
                maxLength={20}
              />
              <datalist id="laba-unit-suggestions">
                <option value="pcs" />
                <option value="cup" />
                <option value="porsi" />
                <option value="botol" />
                <option value="paket" />
                <option value="kg" />
                <option value="layanan" />
                <option value="sesi" />
              </datalist>
            </label>
            <label>
              Barcode / EAN (opsional)
              <input
                name="barcode"
                defaultValue={editing?.barcode || ""}
                placeholder="Contoh: 8991001000011"
                maxLength={40}
              />
            </label>
            {!editing && tracked ? (
              <label>
                Stok awal
                <input
                  name="initialStock"
                  type="number"
                  min={0}
                  max={100000}
                  defaultValue={0}
                />
              </label>
            ) : (
              <div style={{ display: "flex", alignItems: "center" }}>
                <small>
                  {editing
                    ? "Gunakan tombol 'Stok' pada tabel di bawah untuk menambah/mengurangi stok."
                    : "Layanan tanpa stok tidak membutuhkan stok awal."}
                </small>
              </div>
            )}
          </div>

          <label className="check">
            <input
              type="checkbox"
              name="tracked"
              checked={tracked}
              onChange={(e) => setTracked(e.target.checked)}
            />
            <span>Gunakan pelacakan stok (matikan untuk produk jasa)</span>
          </label>

          <div className="form-actions">
            <button type="submit" className="primary" disabled={busy}>
              {busy
                ? "Menyimpan…"
                : editing
                  ? "Simpan perubahan"
                  : "Tambah ke katalog"}
            </button>
            {editing && (
              <button type="button" className="ghost" onClick={resetFormMode}>
                Batal ubah
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="toolbar">
          <div className="toolbar-group" style={{ flex: 1 }}>
            <div className="search-wrap" style={{ maxWidth: 320 }}>
              <SearchIcon size={16} />
              <input
                aria-label="Cari katalog"
                placeholder="Cari nama, SKU, atau barcode…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingRight: 14 }}
              />
            </div>
            <div className="pill-row">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`pill ${category === cat ? "active" : ""}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          {archivedCount > 0 && (
            <button
              type="button"
              className={`pill ${showArchived ? "active" : ""}`}
              onClick={() => setShowArchived((v) => !v)}
            >
              {showArchived
                ? "Sembunyikan arsip"
                : `Tampilkan arsip (${archivedCount})`}
            </button>
          )}
        </div>

        <div className="table-wrap">
          <table className="compact">
            <thead>
              <tr>
                <th>Produk / layanan</th>
                <th>SKU & Barcode</th>
                <th>Harga & Modal</th>
                <th>Stok</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const margin = p.price - p.cost;
                const pct =
                  p.price > 0 ? Math.round((margin / p.price) * 100) : 0;
                const isArchived = p.active === 0;
                const isOut = !!p.track_stock && p.stock === 0;
                const isLow =
                  !!p.track_stock &&
                  p.stock > 0 &&
                  p.stock <= settings.low_stock_threshold;
                const unit = p.unit || "pcs";

                return (
                  <tr
                    key={p.id}
                    style={isArchived ? { opacity: 0.62 } : undefined}
                  >
                    <td className="wrap-cell">
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <strong>{p.name}</strong>
                        <span
                          className={`cat-chip ${categoryTone(p.category)}`}
                        >
                          {p.category}
                        </span>
                        {isArchived && (
                          <span className="badge muted">Diarsipkan</span>
                        )}
                      </div>
                      <small>Satuan: {unit}</small>
                    </td>
                    <td>
                      <span className="mono">{p.sku}</span>
                      {p.barcode && (
                        <small className="mono">
                          <BarcodeIcon
                            size={11}
                            style={{ verticalAlign: "middle", marginRight: 4 }}
                          />
                          {p.barcode}
                        </small>
                      )}
                    </td>
                    <td className="num wrap-cell">
                      <strong>{money(p.price)}</strong>
                      <small>Modal {money(p.cost)}</small>
                      <small>
                        Laba {money(margin)} ({pct}%)
                      </small>
                    </td>
                    <td className="num">
                      {!p.track_stock ? (
                        <span className="badge muted">Layanan</span>
                      ) : isOut ? (
                        <span className="badge danger">0 {unit} (Habis)</span>
                      ) : isLow ? (
                        <span className="badge warning">
                          {p.stock} {unit} (Menipis)
                        </span>
                      ) : (
                        <span className="badge success">
                          {p.stock} {unit}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        {!!p.track_stock && !isArchived && (
                          <button
                            type="button"
                            className="small"
                            title="Atur stok produk"
                            onClick={() => setStockModalProduct(p)}
                          >
                            <SlidersIcon size={13} />
                            Stok
                          </button>
                        )}
                        <button
                          type="button"
                          className="small"
                          onClick={() => startEdit(p)}
                        >
                          Edit
                        </button>
                        {isArchived ? (
                          <button
                            type="button"
                            className="small"
                            onClick={() =>
                              execute({
                                action: "toggle_product",
                                productId: p.id,
                                active: true,
                              })
                            }
                          >
                            Aktifkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="danger small"
                            aria-label={`Hapus ${p.name}`}
                            onClick={() => setConfirmDelete(p)}
                          >
                            <TrashIcon size={13} />
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtered.length && (
            <p className="muted" style={{ paddingTop: 14 }}>
              Tidak ada item di katalog untuk filter ini.
            </p>
          )}
        </div>
      </section>

      {stockModalProduct && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-label={`Atur stok ${stockModalProduct.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy)
              setStockModalProduct(null);
          }}
        >
          <section className="panel dialog">
            <div className="section-head">
              <h2>Atur stok: {stockModalProduct.name}</h2>
              <button
                type="button"
                className="ghost small"
                onClick={() => setStockModalProduct(null)}
              >
                ×
              </button>
            </div>
            <p className="muted" style={{ marginBottom: 14 }}>
              Stok saat ini:{" "}
              <b>
                {stockModalProduct.stock} {stockModalProduct.unit || "pcs"}
              </b>
            </p>
            <div className="pill-row" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={`pill ${stockMode === "adjust" ? "active" : ""}`}
                onClick={() => setStockMode("adjust")}
              >
                Tambah / Kurangi (+/-)
              </button>
              <button
                type="button"
                className={`pill ${stockMode === "opname" ? "active" : ""}`}
                onClick={() => setStockMode("opname")}
              >
                Atur stok fisik (Opname)
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const res =
                    stockMode === "adjust"
                      ? await execute({
                          action: "stock",
                          productId: stockModalProduct.id,
                          quantity: stockDelta,
                          reason: stockReason,
                        })
                      : await execute({
                          action: "stock_set",
                          productId: stockModalProduct.id,
                          targetStock: stockTarget,
                          reason: stockReason,
                        });
                  if (res.ok) setStockModalProduct(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {stockMode === "adjust" ? (
                <label>
                  Perubahan jumlah (+ masuk / − keluar)
                  <input
                    type="number"
                    required
                    value={stockDelta}
                    onChange={(e) => setStockDelta(Number(e.target.value))}
                  />
                  <div className="quick-cash">
                    {[-5, -1, 1, 5, 10, 25].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="ghost small num"
                        onClick={() => setStockDelta(n)}
                      >
                        {n > 0 ? `+${n}` : n}
                      </button>
                    ))}
                  </div>
                </label>
              ) : (
                <label>
                  Stok fisik hasil hitung ({stockModalProduct.unit || "pcs"})
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    required
                    value={stockTarget}
                    onChange={(e) => setStockTarget(Number(e.target.value))}
                  />
                </label>
              )}

              <label>
                Alasan
                <input
                  required
                  maxLength={100}
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value)}
                />
              </label>

              <div
                className="form-actions"
                style={{ justifyContent: "flex-end" }}
              >
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setStockModalProduct(null)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="primary"
                  disabled={
                    busy ||
                    !stockReason.trim() ||
                    (stockMode === "adjust"
                      ? stockDelta === 0 ||
                        stockModalProduct.stock + stockDelta < 0
                      : stockTarget === stockModalProduct.stock)
                  }
                >
                  {busy ? "Menyimpan…" : "Simpan stok"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title={`Hapus ${confirmDelete?.name}?`}
        message="Jika produk belum pernah terjual, produk akan dihapus permanen. Jika sudah memiliki riwayat transaksi, produk akan diarsipkan agar struk lama tetap utuh."
        confirmLabel="Ya, lanjutkan"
        danger
        busy={busy}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setBusy(true);
          try {
            const res = await execute({
              action: "delete_product",
              productId: confirmDelete.id,
            });
            if (res.ok) {
              if (editing?.id === confirmDelete.id) resetFormMode();
              setConfirmDelete(null);
            }
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
