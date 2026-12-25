"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { money, type BusinessSettings, type Product } from "../types";
import { SearchIcon } from "./Icons";

export type ExecuteResult = {
  ok: boolean;
  result?: Record<string, unknown>;
};

function categoryTone(cat: string) {
  const k = cat.trim().toLowerCase();
  if (k === "retail") return "retail";
  if (k === "kuliner") return "kuliner";
  if (k === "jasa") return "jasa";
  return "other";
}

export default function Checkout({
  products,
  settings,
  execute,
  onCompleted,
}: {
  products: Product[];
  settings: BusinessSettings;
  execute: (body: Record<string, unknown>) => Promise<ExecuteResult>;
  onCompleted: (saleId: number) => void;
}) {
  const [cart, setCart] = useState<Record<number, number>>({});
  const [search, setSearch] = useState("");
  const [scanHint, setScanHint] = useState("");
  const [category, setCategory] = useState("Semua");
  const [discountMode, setDiscountMode] = useState<"rp" | "pct">("rp");
  const [discountInput, setDiscountInput] = useState(0);
  const [cash, setCash] = useState(0);
  const [method, setMethod] = useState<"Tunai" | "Transfer" | "QRIS manual">(
    "Tunai",
  );
  const [note, setNote] = useState("");
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active !== 0),
    [products],
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of activeProducts) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    return [
      { name: "Semua", count: activeProducts.length },
      ...[...counts.entries()].map(([name, count]) => ({ name, count })),
    ];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (category !== "Semua" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, category, search]);

  const items = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, q]) => q > 0)
        .map(([id, quantity]) => {
          const product = activeProducts.find((p) => p.id === Number(id));
          return product ? { product, productId: Number(id), quantity } : null;
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null),
    [cart, activeProducts],
  );

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );

  const safeDiscount = useMemo(() => {
    if (subtotal <= 0) return 0;
    const raw = Number.isFinite(discountInput) ? Math.max(0, discountInput) : 0;
    if (discountMode === "pct") {
      const pct = Math.min(100, Math.round(raw));
      return Math.round((subtotal * pct) / 100);
    }
    return Math.min(subtotal, Math.round(raw));
  }, [subtotal, discountMode, discountInput]);

  const netSales = Math.max(0, subtotal - safeDiscount);
  const tax = Math.round((netSales * (settings.tax_percent || 0)) / 100);
  const total = netSales + tax;
  const safeCash = Number.isFinite(cash) ? Math.max(0, Math.round(cash)) : 0;
  const shortage = method === "Tunai" ? Math.max(0, total - safeCash) : 0;
  const change = method === "Tunai" ? Math.max(0, safeCash - total) : 0;

  const quickCashOptions = useMemo(() => {
    if (total <= 0) return [];
    const candidates = [
      total,
      Math.ceil(total / 5000) * 5000,
      Math.ceil(total / 10000) * 10000,
      Math.ceil(total / 50000) * 50000,
      Math.ceil(total / 100000) * 100000,
      20000,
      50000,
      100000,
      200000,
    ];
    return Array.from(new Set(candidates.filter((v) => v >= total)))
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [total]);

  function setItemQty(product: Product, nextQty: number) {
    const maxQty = product.track_stock ? Math.min(999, product.stock) : 999;
    const clamped = Math.max(0, Math.min(maxQty, Math.floor(nextQty || 0)));
    setCart((prev) => {
      const next = { ...prev };
      if (clamped <= 0) delete next[product.id];
      else next[product.id] = clamped;
      return next;
    });
    setRequestKey(crypto.randomUUID());
  }

  function handleQuickScan() {
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch =
      activeProducts.find(
        (p) =>
          p.sku.toLowerCase() === q ||
          (p.barcode && p.barcode.toLowerCase() === q),
      ) || (filteredProducts.length === 1 ? filteredProducts[0] : undefined);
    if (!exactMatch) {
      setScanHint("Tidak ada SKU/barcode yang cocok persis.");
      return;
    }
    const inCart = cart[exactMatch.id] || 0;
    if (exactMatch.track_stock && inCart >= exactMatch.stock) {
      setScanHint(`Stok ${exactMatch.name} sudah habis / maksimal.`);
      return;
    }
    setItemQty(exactMatch, inCart + 1);
    setScanHint(`+1 ${exactMatch.name} masuk keranjang.`);
    setSearch("");
  }

  function clearCart() {
    setCart({});
    setDiscountInput(0);
    setCash(0);
    setNote("");
    setScanHint("");
    setRequestKey(crypto.randomUUID());
  }

  const totalQty = items.reduce((n, i) => n + i.quantity, 0);
  const canSubmit =
    !busy && items.length > 0 && (method !== "Tunai" || safeCash >= total);

  return (
    <div className="checkout">
      <section>
        <div className="toolbar" style={{ marginBottom: 12 }}>
          <div className="search-wrap">
            <SearchIcon size={16} />
            <input
              ref={searchRef}
              aria-label="Cari produk, SKU, atau scan barcode"
              placeholder="Cari nama, SKU, atau scan barcode…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (scanHint) setScanHint("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleQuickScan();
                }
              }}
            />
            <span className="search-kbd">F2 · Enter scan</span>
          </div>
          {search && (
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                setSearch("");
                setScanHint("");
              }}
            >
              Reset
            </button>
          )}
        </div>

        {scanHint && (
          <p className="muted" style={{ marginBottom: 10 }}>
            {scanHint}
          </p>
        )}

        <div className="pill-row" role="tablist" aria-label="Filter kategori">
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              className={`pill ${category === cat.name ? "active" : ""}`}
              onClick={() => setCategory(cat.name)}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>

        {!filteredProducts.length ? (
          <div className="panel" style={{ marginTop: 14 }}>
            <p className="muted">
              Tidak ada produk atau layanan aktif yang cocok dengan pencarian.
            </p>
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((p) => {
              const inCart = cart[p.id] || 0;
              const outOfStock = !!p.track_stock && p.stock === 0;
              const maxReached = !!p.track_stock && inCart >= p.stock;
              const lowStock =
                !!p.track_stock &&
                p.stock > 0 &&
                p.stock <= settings.low_stock_threshold;
              const unit = p.unit || "pcs";

              return (
                <button
                  type="button"
                  className={`product ${inCart > 0 ? "in-cart" : ""}`}
                  key={p.id}
                  disabled={outOfStock || maxReached}
                  onClick={() => setItemQty(p, inCart + 1)}
                >
                  <div>
                    <div className="product-top">
                      <span className={`cat-chip ${categoryTone(p.category)}`}>
                        {p.category}
                      </span>
                      {inCart > 0 && (
                        <span className="cart-count-badge">{inCart}×</span>
                      )}
                    </div>
                    <h3>{p.name}</h3>
                    <div className="product-sku">
                      {p.sku}
                      {p.barcode ? ` · ${p.barcode}` : ""}
                    </div>
                  </div>
                  <div className="product-bottom">
                    <b>{money(p.price)}</b>
                    <small>
                      {!p.track_stock
                        ? `Layanan · per ${unit}`
                        : outOfStock
                          ? "Stok habis"
                          : maxReached
                            ? `Maksimal stok (${p.stock} ${unit})`
                            : lowStock
                              ? `Menipis · sisa ${p.stock} ${unit}`
                              : `Stok ${p.stock} ${unit}`}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel cart-panel">
        <div className="section-head">
          <h2>
            Keranjang{" "}
            {totalQty > 0 && (
              <span className="badge" style={{ marginLeft: 6 }}>
                {totalQty} item
              </span>
            )}
          </h2>
          {items.length > 0 && (
            <button type="button" className="ghost small" onClick={clearCart}>
              Kosongkan
            </button>
          )}
        </div>

        {!items.length ? (
          <p className="muted" style={{ padding: "12px 0 18px" }}>
            Pilih produk di sebelah kiri atau scan SKU/barcode lalu tekan Enter.
          </p>
        ) : (
          <div className="cart-list">
            {items.map(({ product, productId, quantity }) => {
              const maxQty = product.track_stock
                ? Math.min(999, product.stock)
                : 999;
              return (
                <div className="cart-line" key={productId}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{product.name}</div>
                    <small className="num">
                      {money(product.price)} × {quantity}{" "}
                      {product.unit || "pcs"} ={" "}
                      {money(product.price * quantity)}
                    </small>
                  </div>
                  <div className="qty">
                    <button
                      type="button"
                      aria-label={`Kurangi ${product.name}`}
                      onClick={() => setItemQty(product, quantity - 1)}
                    >
                      −
                    </button>
                    <input
                      className="qty-input num"
                      type="number"
                      aria-label={`Jumlah ${product.name}`}
                      min={1}
                      max={maxQty}
                      value={quantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 1) {
                          setItemQty(product, val);
                        }
                      }}
                    />
                    <button
                      type="button"
                      aria-label={`Tambah ${product.name}`}
                      disabled={quantity >= maxQty}
                      onClick={() => setItemQty(product, quantity + 1)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="ghost small"
                      title="Hapus dari keranjang"
                      onClick={() => setItemQty(product, 0)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <label>
          <span>Diskon ({discountMode === "rp" ? "Rupiah" : "Persen %"})</span>
          <div className="inline-input-group">
            <input
              type="number"
              min={0}
              max={discountMode === "pct" ? 100 : subtotal}
              value={discountInput}
              disabled={!items.length}
              onChange={(e) => {
                const v = Number(e.target.value);
                setDiscountInput(Number.isFinite(v) ? Math.max(0, v) : 0);
                setRequestKey(crypto.randomUUID());
              }}
            />
            <div className="pill-row">
              <button
                type="button"
                className={`pill ${discountMode === "rp" ? "active" : ""}`}
                onClick={() => {
                  setDiscountMode("rp");
                  setDiscountInput(safeDiscount);
                  setRequestKey(crypto.randomUUID());
                }}
              >
                Rp
              </button>
              <button
                type="button"
                className={`pill ${discountMode === "pct" ? "active" : ""}`}
                onClick={() => {
                  setDiscountMode("pct");
                  setDiscountInput(
                    subtotal > 0
                      ? Math.round((safeDiscount / subtotal) * 100)
                      : 0,
                  );
                  setRequestKey(crypto.randomUUID());
                }}
              >
                %
              </button>
            </div>
          </div>
        </label>

        <label>
          Catatan / nama pelanggan (opsional)
          <input
            type="text"
            maxLength={120}
            placeholder="Contoh: Meja 4 / Bpk Andi"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setRequestKey(crypto.randomUUID());
            }}
          />
        </label>

        <div style={{ marginBottom: 14 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 500,
              color: "var(--text-muted)",
              marginBottom: 6,
            }}
          >
            Metode pembayaran
          </div>
          <div className="pay-methods">
            {(["Tunai", "Transfer", "QRIS manual"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`pay-method-btn ${method === m ? "active" : ""}`}
                onClick={() => {
                  setMethod(m);
                  if (m === "Tunai" && cash === 0 && total > 0) {
                    setCash(total);
                  }
                  setRequestKey(crypto.randomUUID());
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {method === "Tunai" && (
          <label>
            Uang diterima
            <input
              type="number"
              min={0}
              value={cash}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCash(Number.isFinite(v) ? Math.max(0, v) : 0);
                setRequestKey(crypto.randomUUID());
              }}
            />
            {quickCashOptions.length > 0 && (
              <div className="quick-cash">
                {quickCashOptions.map((amount, idx) => (
                  <button
                    key={amount}
                    type="button"
                    className="ghost small num"
                    onClick={() => {
                      setCash(amount);
                      setRequestKey(crypto.randomUUID());
                    }}
                  >
                    {idx === 0 && amount === total
                      ? `Uang Pas (${money(amount)})`
                      : money(amount)}
                  </button>
                ))}
              </div>
            )}
          </label>
        )}

        <div className="summary-rows">
          <div className="summary-row">
            <span>Subtotal</span>
            <span className="num">{money(subtotal)}</span>
          </div>
          {safeDiscount > 0 && (
            <div className="summary-row">
              <span>Diskon</span>
              <span className="num">−{money(safeDiscount)}</span>
            </div>
          )}
          {settings.tax_percent > 0 && (
            <div className="summary-row">
              <span>Pajak ({settings.tax_percent}%)</span>
              <span className="num">{money(tax)}</span>
            </div>
          )}
          <div className="total">
            <span>Total</span>
            <b className="num">{money(total)}</b>
          </div>
        </div>

        {items.length > 0 && method === "Tunai" && (
          <div className={`cash-status ${shortage > 0 ? "short" : "ok"}`}>
            <span>{shortage > 0 ? "Uang masih kurang" : "Kembalian"}</span>
            <b className="num">{money(shortage > 0 ? shortage : change)}</b>
          </div>
        )}

        {items.length > 0 && method !== "Tunai" && (
          <div className="cash-status ok">
            <span>Dibayar pas ({method})</span>
            <b className="num">{money(total)}</b>
          </div>
        )}

        <button
          type="button"
          className="primary"
          style={{ width: "100%" }}
          disabled={!canSubmit}
          onClick={async () => {
            setBusy(true);
            try {
              const res = await execute({
                action: "checkout",
                items: items.map((i) => ({
                  productId: i.productId,
                  quantity: i.quantity,
                })),
                discount: safeDiscount,
                received: method === "Tunai" ? safeCash : total,
                method,
                note: note.trim(),
                requestKey,
              });
              if (res.ok) {
                const saleId = Number(res.result?.saleId);
                clearCart();
                if (saleId) onCompleted(saleId);
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Menyimpan transaksi…"
            : items.length > 0
              ? `Bayar ${money(total)}`
              : "Selesaikan transaksi"}
        </button>

        <p className="fine">
          Transfer & QRIS dicatat manual. Setelah simpan, struk siap cetak akan
          langsung tampil.
        </p>
      </section>
    </div>
  );
}
