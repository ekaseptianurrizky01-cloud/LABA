"use client";

import { useEffect, useRef, useState } from "react";
import { money, type Outlet, type Product } from "../types";
import { IconX } from "./Icons";

export default function Checkout({
  products,
  outlets,
  execute,
}: {
  products: Product[];
  outlets?: Outlet[];
  execute: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const searchRef = useRef<HTMLInputElement | null>(null);
  const cashRef = useRef<HTMLInputElement | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua");
  const [discountMode, setDiscountMode] = useState<"rp" | "pct">("rp");
  const [discountInput, setDiscountInput] = useState(0);
  const [cash, setCash] = useState(0);
  const [method, setMethod] = useState("Tunai");
  const [outletId, setOutletId] = useState<number>(outlets?.[0]?.id ?? 0);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [cashHint, setCashHint] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (
      outlets &&
      outlets.length > 0 &&
      !outlets.some((o) => o.id === outletId)
    ) {
      setOutletId(outlets[0].id);
    }
  }, [outlets, outletId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const categories = [
    "Semua",
    ...Array.from(new Set(products.map((p) => p.category))).sort(),
  ];

  const items = Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, quantity]) => ({ productId: +id, quantity }));

  const subtotal = items.reduce((n, i) => {
    const prod = products.find((p) => p.id === i.productId);
    return n + (prod ? prod.price * i.quantity : 0);
  }, 0);

  const rawDiscount =
    discountMode === "pct"
      ? Math.round((subtotal * Math.min(100, Math.max(0, discountInput))) / 100)
      : Math.max(0, discountInput);
  const safeDiscount = Math.min(rawDiscount, subtotal);
  const total = subtotal - safeDiscount;
  const totalItemsQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const shortfall =
    method === "Tunai" && total > 0 ? Math.max(0, total - cash) : 0;

  function qty(id: number, n: number) {
    setCart((c) => {
      const next = Math.max(0, (c[id] || 0) + n);
      return { ...c, [id]: next };
    });
    setCashHint("");
    setRequestKey(crypto.randomUUID());
  }

  function removeLine(id: number) {
    setCart((c) => {
      const next = { ...c };
      delete next[id];
      return next;
    });
    setCashHint("");
    setRequestKey(crypto.randomUUID());
  }

  const filtered = products.filter((p) => {
    const matchCat = category === "Semua" || p.category === category;
    const matchSearch = (p.name + " " + p.sku + " " + p.category)
      .toLowerCase()
      .includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div className="checkout">
      <section>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            ref={searchRef}
            id="cashier-search"
            placeholder="Cari nama barang, kategori, atau SKU… (tekan /)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="sm ghost"
              onClick={() => setSearch("")}
            >
              Reset
            </button>
          )}
        </div>
        <div className="filter-row">
          {categories.map((cat) => (
            <button
              type="button"
              key={cat}
              className={`chip ${category === cat ? "active" : ""}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="product-grid">
          {filtered.map((p) => {
            const outOfStock = Boolean(p.track_stock) && p.stock === 0;
            const inCart = cart[p.id] || 0;
            return (
              <button
                type="button"
                className="product-card"
                key={p.id}
                disabled={outOfStock}
                onClick={() => qty(p.id, 1)}
                style={
                  inCart > 0
                    ? {
                        borderColor: "var(--brand)",
                        boxShadow: "0 0 0 1px var(--brand-soft)",
                      }
                    : undefined
                }
              >
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span className="cat">{p.category}</span>
                  {inCart > 0 ? (
                    <span className="badge badge-business tabular">
                      {inCart}×
                    </span>
                  ) : (
                    <span
                      className="mono"
                      style={{ fontSize: 10, color: "var(--muted)" }}
                    >
                      {p.sku}
                    </span>
                  )}
                </div>
                <h3>{p.name}</h3>
                <div style={{ width: "100%" }}>
                  <b>{money(p.price)}</b>
                  <small>
                    {p.track_stock ? (
                      <span
                        style={{
                          color:
                            p.stock === 0
                              ? "var(--red)"
                              : p.stock <= 5
                                ? "var(--amber)"
                                : undefined,
                        }}
                      >
                        {p.stock === 0
                          ? "Stok habis"
                          : `${p.stock} ${p.unit || "unit"} tersedia`}
                      </span>
                    ) : (
                      "Layanan · tanpa stok"
                    )}
                  </small>
                </div>
              </button>
            );
          })}
        </div>
        {!filtered.length && (
          <p className="muted" style={{ marginTop: 18 }}>
            Tidak ada produk yang cocok dengan pencarian Anda.
          </p>
        )}
      </section>

      <section className="panel" style={{ position: "sticky", top: 20 }}>
        <div className="section-head">
          <div>
            <h2>Keranjang {totalItemsQty > 0 ? `(${totalItemsQty})` : ""}</h2>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              className="sm ghost"
              onClick={() => {
                setCart({});
                setDiscountInput(0);
                setCash(0);
                setCashHint("");
                setRequestKey(crypto.randomUUID());
              }}
            >
              Kosongkan
            </button>
          )}
        </div>

        {!items.length && (
          <p className="muted">
            Klik produk atau layanan di sebelah kiri untuk mulai transaksi.
          </p>
        )}

        {items.map((i) => {
          const prod = products.find((p) => p.id === i.productId);
          if (!prod) return null;
          return (
            <div className="cart-line" key={i.productId}>
              <div style={{ minWidth: 0 }}>
                <b>{prod.name}</b>
                <small className="tabular">
                  {money(prod.price)} × {i.quantity} ={" "}
                  {money(prod.price * i.quantity)}
                </small>
              </div>
              <div className="qty">
                <button
                  type="button"
                  onClick={() => qty(i.productId, -1)}
                  aria-label="Kurangi"
                >
                  −
                </button>
                <b
                  className="tabular"
                  style={{ minWidth: 20, textAlign: "center" }}
                >
                  {i.quantity}
                </b>
                <button
                  type="button"
                  disabled={
                    Boolean(prod.track_stock) && i.quantity >= prod.stock
                  }
                  onClick={() => qty(i.productId, 1)}
                  aria-label="Tambah"
                >
                  +
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => removeLine(i.productId)}
                  aria-label="Hapus item"
                  title="Hapus item"
                >
                  <IconX size={13} />
                </button>
              </div>
            </div>
          );
        })}

        <div style={{ marginTop: 16 }}>
          {outlets && outlets.length > 1 && (
            <label>
              Outlet
              <select
                value={outletId}
                onChange={(e) => setOutletId(Number(e.target.value))}
              >
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="form-grid-2">
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: "var(--text-soft)",
                  }}
                >
                  Diskon ({discountMode === "rp" ? "Rp" : "%"})
                </span>
                <div className="seg-tabs" style={{ padding: 2 }}>
                  <button
                    type="button"
                    style={{ padding: "2px 8px", fontSize: 11 }}
                    className={discountMode === "rp" ? "active" : ""}
                    onClick={() => {
                      setDiscountMode("rp");
                      setDiscountInput(0);
                      setRequestKey(crypto.randomUUID());
                    }}
                  >
                    Rp
                  </button>
                  <button
                    type="button"
                    style={{ padding: "2px 8px", fontSize: 11 }}
                    className={discountMode === "pct" ? "active" : ""}
                    onClick={() => {
                      setDiscountMode("pct");
                      setDiscountInput(0);
                      setRequestKey(crypto.randomUUID());
                    }}
                  >
                    %
                  </button>
                </div>
              </div>
              <input
                type="number"
                min={0}
                max={discountMode === "pct" ? 100 : subtotal}
                value={discountInput}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setDiscountInput(
                    discountMode === "pct" ? Math.min(100, val) : val,
                  );
                  setRequestKey(crypto.randomUUID());
                }}
              />
            </div>

            <label>
              Metode bayar
              <select
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value);
                  setCashHint("");
                  setRequestKey(crypto.randomUUID());
                }}
              >
                <option>Tunai</option>
                <option>Transfer</option>
                <option>QRIS manual</option>
              </select>
            </label>
          </div>

          {method === "Tunai" && (
            <>
              <label>
                Uang diterima (Rp)
                <input
                  ref={cashRef}
                  id="cash-received"
                  type="number"
                  min={0}
                  value={cash}
                  onChange={(e) => {
                    setCash(Math.max(0, Number(e.target.value) || 0));
                    setCashHint("");
                    setRequestKey(crypto.randomUUID());
                  }}
                />
              </label>
              {total > 0 && (
                <div className="quick-cash">
                  <button
                    type="button"
                    className="sm"
                    onClick={() => {
                      setCash(total);
                      setCashHint("");
                      setRequestKey(crypto.randomUUID());
                    }}
                  >
                    Uang pas
                  </button>
                  {[20000, 50000, 100000, 200000].map((val) => (
                    <button
                      type="button"
                      className="sm"
                      key={val}
                      onClick={() => {
                        setCash(val);
                        setCashHint("");
                        setRequestKey(crypto.randomUUID());
                      }}
                    >
                      {val / 1000}rb
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="receipt-line muted">
          <span>Subtotal</span>
          <span className="tabular">{money(subtotal)}</span>
        </div>
        {safeDiscount > 0 && (
          <div className="receipt-line muted">
            <span>
              Diskon {discountMode === "pct" ? `(${discountInput}%)` : ""}
            </span>
            <span className="tabular">−{money(safeDiscount)}</span>
          </div>
        )}
        <div className="total-row">
          <span>Total</span>
          <b className="tabular">{money(total)}</b>
        </div>
        {method === "Tunai" && (
          <p className="muted tabular" style={{ margin: "8px 0 14px" }}>
            {shortfall > 0 ? (
              <span style={{ color: "var(--amber)" }}>
                Kurang{" "}
                <b style={{ color: "var(--amber)" }}>{money(shortfall)}</b> dari
                total tagihan
              </span>
            ) : (
              <>
                Kembalian:{" "}
                <b style={{ color: "var(--green-ink)" }}>
                  {money(Math.max(0, cash - total))}
                </b>
              </>
            )}
          </p>
        )}

        {cashHint && (
          <div
            className="notification warn"
            style={{ marginBottom: 12, padding: "8px 12px" }}
          >
            <span>{cashHint}</span>
            <button
              type="button"
              className="sm"
              onClick={() => {
                setCash(total);
                setCashHint("");
              }}
            >
              Isi Uang Pas
            </button>
          </div>
        )}

        <button
          id="btn-checkout-submit"
          className="primary full-btn"
          disabled={busy || !items.length}
          onClick={async () => {
            if (method === "Tunai" && cash < total) {
              setCashHint(
                `Uang diterima kurang ${money(total - cash)}. Klik "Isi Uang Pas" atau sesuaikan nominal.`,
              );
              cashRef.current?.focus();
              return;
            }
            setBusy(true);
            try {
              const ok = await execute({
                action: "checkout",
                items,
                discount: safeDiscount,
                received: method === "Tunai" ? cash : total,
                method,
                outletId: outletId || undefined,
                requestKey,
              });
              if (ok) {
                setCart({});
                setDiscountInput(0);
                setCash(0);
                setCashHint("");
                setRequestKey(crypto.randomUUID());
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Menyimpan transaksi…" : "Selesaikan Transaksi"}
        </button>
        <p className="fine">
          Transfer &amp; QRIS dicatat manual. Harga &amp; modal tersimpan
          sebagai snapshot pada struk.
        </p>
      </section>
    </div>
  );
}
