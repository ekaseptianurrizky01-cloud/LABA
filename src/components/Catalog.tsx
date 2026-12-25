"use client";

import { useState } from "react";
import { money, type Product } from "../types";
import { IconTrash } from "./Icons";

export default function Catalog({
  products,
  defaultCategory = "Retail",
  onQuickRestock,
  execute,
}: {
  products: Product[];
  defaultCategory?: string;
  onQuickRestock?: (productId: number) => void;
  execute: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Semua");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const categories = [
    "Semua",
    ...Array.from(new Set(products.map((p) => p.category))).sort(),
  ];

  const filtered = products.filter((p) => {
    const matchCat =
      categoryFilter === "Semua" || p.category === categoryFilter;
    const matchSearch = (p.name + " " + p.sku + " " + p.category)
      .toLowerCase()
      .includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <>
      <section className="panel">
        <div className="section-head">
          <h2>
            {editing ? `Ubah: ${editing.name}` : "Tambah produk / layanan baru"}
          </h2>
          {editing && (
            <button
              type="button"
              className="sm ghost"
              onClick={() => setEditing(null)}
            >
              Batal edit
            </button>
          )}
        </div>
        <form
          key={editing?.id || "new"}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (
              await execute({
                action: "product",
                id: editing?.id,
                sku: f.get("sku"),
                name: f.get("name"),
                category: f.get("category"),
                unit: f.get("unit") || "pcs",
                price: Number(f.get("price")),
                cost: Number(f.get("cost")),
                initialStock: editing
                  ? undefined
                  : Number(f.get("initialStock") || 0),
                tracked: f.get("tracked") === "on",
              })
            ) {
              setEditing(null);
              form.reset();
            }
          }}
        >
          <div className="form-grid">
            <label>
              SKU
              <input
                name="sku"
                defaultValue={editing?.sku}
                required
                placeholder="mis. RT004"
                maxLength={40}
              />
            </label>
            <label>
              Nama produk / layanan
              <input
                name="name"
                defaultValue={editing?.name}
                required
                placeholder="mis. Kopi Susu Botol"
                maxLength={100}
              />
            </label>
            <label>
              Kategori
              <input
                name="category"
                defaultValue={editing?.category || defaultCategory}
                required
                maxLength={40}
              />
            </label>
            <label>
              Satuan stok
              <input
                name="unit"
                defaultValue={editing?.unit || "pcs"}
                required
                placeholder="pcs / cup / kg / layanan"
                maxLength={20}
              />
            </label>
            <label>
              Harga jual (Rp)
              <input
                name="price"
                type="number"
                min={0}
                defaultValue={editing?.price ?? 0}
                required
              />
            </label>
            <label>
              Modal / HPP satuan (Rp)
              <input
                name="cost"
                type="number"
                min={0}
                defaultValue={editing?.cost ?? 0}
                required
              />
            </label>
            {!editing && (
              <label>
                Stok awal (opsional)
                <input
                  name="initialStock"
                  type="number"
                  min={0}
                  defaultValue={0}
                />
              </label>
            )}
          </div>
          <label className="check">
            <input
              type="checkbox"
              name="tracked"
              defaultChecked={editing ? Boolean(editing.track_stock) : true}
            />
            <span>Gunakan pelacakan stok (matikan untuk jasa / layanan)</span>
          </label>
          <div className="row-actions">
            <button className="primary">
              {editing ? "Simpan Perubahan" : "Tambah ke Katalog"}
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="section-head" style={{ flexWrap: "wrap" }}>
          <h2>Daftar Katalog ({filtered.length})</h2>
          <input
            style={{ maxWidth: 260 }}
            placeholder="Cari SKU atau nama…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-row">
          {categories.map((cat) => (
            <button
              type="button"
              key={cat}
              className={`chip ${categoryFilter === cat ? "active" : ""}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Produk / layanan</th>
                <th>SKU</th>
                <th>Harga jual</th>
                <th>Modal</th>
                <th>Margin</th>
                <th>Stok</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const margin =
                  p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0;
                const unitProfit = p.price - p.cost;
                return (
                  <tr key={p.id}>
                    <td>
                      <b>{p.name}</b>
                      <small>{p.category}</small>
                    </td>
                    <td className="mono">{p.sku}</td>
                    <td className="tabular">{money(p.price)}</td>
                    <td className="tabular muted">
                      {money(p.cost)}
                      <small
                        style={{
                          color:
                            unitProfit >= 0 ? "var(--green-ink)" : "var(--red)",
                        }}
                      >
                        +{money(unitProfit)}/unit
                      </small>
                    </td>
                    <td className="tabular">
                      <span
                        className={`badge ${margin >= 30 ? "badge-pro" : margin < 15 ? "badge-warn" : ""}`}
                      >
                        {margin.toFixed(0)}%
                      </span>
                    </td>
                    <td className="tabular">
                      {p.track_stock ? (
                        <span
                          style={{
                            color: p.stock <= 5 ? "var(--amber)" : undefined,
                          }}
                        >
                          {p.stock} {p.unit || "pcs"}
                        </span>
                      ) : (
                        <span className="muted">Layanan</span>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="sm"
                          onClick={() => setEditing(p)}
                        >
                          Edit
                        </button>
                        {p.track_stock && onQuickRestock && (
                          <button
                            type="button"
                            className="sm ghost"
                            onClick={() => onQuickRestock(p.id)}
                          >
                            +Stok
                          </button>
                        )}
                        {confirmDeleteId === p.id ? (
                          <>
                            <button
                              type="button"
                              className="sm danger"
                              onClick={async () => {
                                await execute({
                                  action: "delete_product",
                                  productId: p.id,
                                });
                                setConfirmDeleteId(null);
                              }}
                            >
                              Yakin Hapus
                            </button>
                            <button
                              type="button"
                              className="sm ghost"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="sm ghost"
                            title="Hapus produk (jika belum pernah terjual)"
                            onClick={() => setConfirmDeleteId(p.id)}
                          >
                            <IconTrash size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <p className="muted" style={{ marginTop: 14 }}>
            Belum ada produk yang cocok pada filter ini.
          </p>
        )}
      </section>
    </>
  );
}
