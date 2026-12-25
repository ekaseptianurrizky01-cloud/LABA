"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Checkout, { type ExecuteResult } from "../components/Checkout";
import Catalog from "../components/Catalog";
import Inventory from "../components/Inventory";
import History from "../components/History";
import Reports from "../components/Reports";
import Settings from "../components/Settings";
import Chart from "../components/Chart";
import ReceiptModal from "../components/ReceiptModal";
import {
  AlertIcon,
  CatalogIcon,
  DashboardIcon,
  HistoryIcon,
  InventoryIcon,
  LabaMark,
  MoonIcon,
  PosIcon,
  ReportsIcon,
  SettingsIcon,
  SunIcon,
  TrendingUpIcon,
  WalletIcon,
} from "../components/Icons";
import { formatDateTimeWib, money, receiptCode, type State } from "../types";

const TABS = [
  "Dashboard",
  "Kasir",
  "Produk & layanan",
  "Persediaan",
  "Riwayat",
  "Laporan & insight",
  "Pengaturan",
] as const;

type Tab = (typeof TABS)[number];

const TAB_ICONS: Record<Tab, ReactNode> = {
  Dashboard: <DashboardIcon size={17} />,
  Kasir: <PosIcon size={17} />,
  "Produk & layanan": <CatalogIcon size={17} />,
  Persediaan: <InventoryIcon size={17} />,
  Riwayat: <HistoryIcon size={17} />,
  "Laporan & insight": <ReportsIcon size={17} />,
  Pengaturan: <SettingsIcon size={17} />,
};

type Toast = {
  text: string;
  tone: "success" | "error" | "info";
  receiptId?: number;
};

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "LB"
  );
}

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("Dashboard");
  const [toast, setToast] = useState<Toast | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [quickReceiptId, setQuickReceiptId] = useState<number | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    try {
      const saved =
        document.documentElement.dataset.theme === "light" ||
        localStorage.getItem("laba-theme") === "light"
          ? "light"
          : "dark";
      setTheme(saved);
      document.documentElement.dataset.theme = saved;
    } catch {
      setTheme("dark");
    }
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("laba-theme", next);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const r = await fetch("/api", { cache: "no-store" });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw Error(err.error || "Database tidak dapat dimuat");
      }
      setState(await r.json());
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Database tidak dapat dimuat",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function execute(
    body: Record<string, unknown>,
  ): Promise<ExecuteResult> {
    try {
      const r = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Gagal menyimpan");
      setState(data.state);

      const action = String(body.action || "");
      let text = "Perubahan tersimpan.";
      let receiptId: number | undefined;
      if (action === "checkout") {
        receiptId = Number(data.result?.saleId);
        text = `Transaksi ${receiptCode(receiptId)} tersimpan.`;
      } else if (action === "refund") {
        text = `Transaksi ${receiptCode(Number(body.saleId))} direfund dan stok dikembalikan.`;
      } else if (action === "delete_product") {
        text = data.result?.archived
          ? "Produk memiliki riwayat transaksi sehingga diarsipkan."
          : "Produk dihapus permanen dari katalog.";
      } else if (action === "delete_expense") {
        text = "Catatan pengeluaran dihapus.";
      } else if (action === "stock_set") {
        text = "Hasil stok opname disimpan.";
      } else if (action === "seed_presets") {
        const added = Number(data.result?.added ?? 0);
        text =
          added > 0
            ? `${added} produk contoh ${data.result?.businessType} ditambahkan.`
            : `Semua produk contoh ${data.result?.businessType} sudah ada di katalog.`;
      }
      setToast({ text, tone: "success", receiptId });
      return { ok: true, result: data.result };
    } catch (e) {
      setToast({
        text: e instanceof Error ? e.message : "Koneksi terputus, coba lagi",
        tone: "error",
      });
      return { ok: false };
    }
  }

  const quickReceiptSale = useMemo(
    () => state?.sales.find((s) => s.id === quickReceiptId) ?? null,
    [state?.sales, quickReceiptId],
  );

  if (!state) {
    return (
      <main className="loading">
        <h1>LABA.</h1>
        <p className="muted">
          {loading ? "Menyiapkan ruang usaha…" : loadError}
        </p>
        {!loading && (
          <div>
            <button type="button" className="primary" onClick={load}>
              Coba lagi
            </button>
          </div>
        )}
      </main>
    );
  }

  const todaySales = state.sales.filter(
    (s) => s.business_day === state.businessDay && s.status === "paid",
  );
  const revenue = todaySales.reduce((a, s) => a + s.total, 0);
  const profit = todaySales.reduce((a, s) => a + s.profit, 0);
  const todayExpenses = state.expenses
    .filter((e) => e.business_day === state.businessDay)
    .reduce((a, e) => a + e.amount, 0);
  const lowProducts = state.products.filter(
    (p) =>
      p.active !== 0 &&
      p.track_stock &&
      p.stock <= state.settings.low_stock_threshold,
  );
  const recentSales = state.sales.slice(0, 5);

  return (
    <div className="shell">
      <aside>
        <div className="aside-head">
          <a
            className="logo"
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              setTab("Dashboard");
            }}
          >
            <LabaMark size={26} />
          </a>
          <div className="mobile-actions">
            <span className="mobile-biz">{state.settings.name}</span>
            <button
              type="button"
              className="ghost small"
              aria-label={
                theme === "dark"
                  ? "Ganti ke tema terang"
                  : "Ganti ke tema gelap"
              }
              onClick={toggleTheme}
            >
              {theme === "dark" ? (
                <SunIcon size={15} />
              ) : (
                <MoonIcon size={15} />
              )}
            </button>
          </div>
        </div>

        <div className="business-card">
          <div className="business-avatar">{initials(state.settings.name)}</div>
          <div className="business-info">
            <div className="business-name">{state.settings.name}</div>
            <div className="business-type">{state.settings.type}</div>
          </div>
        </div>

        <nav aria-label="Menu utama">
          {TABS.map((t) => (
            <button
              type="button"
              className={tab === t ? "active" : ""}
              onClick={() => {
                setTab(t);
                setToast(null);
              }}
              key={t}
            >
              <span className="nav-left">
                {TAB_ICONS[t]}
                <span>{t}</span>
              </span>
              {t === "Persediaan" && lowProducts.length > 0 && (
                <span className="nav-pill">{lowProducts.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="aside-footer">
          <button type="button" className="theme-toggle" onClick={toggleTheme}>
            <span>{theme === "dark" ? "Tema Gelap" : "Tema Terang"}</span>
            {theme === "dark" ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>
          <div className="local">
            <span className="status-dot" />
            {state.mode === "postgres-single-business"
              ? "PostgreSQL Cloud"
              : "SQLite Lokal"}
            <small>
              {state.mode === "postgres-single-business"
                ? "Terhubung ke database server."
                : "Data tersimpan otomatis di perangkat."}
            </small>
          </div>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <p className="eyebrow">
              {state.settings.name.toUpperCase()} /{" "}
              {state.settings.type.toUpperCase()}
            </p>
            <h1>{tab}</h1>
          </div>
          <div className="topbar-right">
            <div className="date">
              {new Intl.DateTimeFormat("id-ID", {
                timeZone: "Asia/Jakarta",
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              }).format(new Date())}
              <small>Hari usaha aktif: {state.businessDay} (WIB)</small>
            </div>
            {tab !== "Kasir" && (
              <button
                type="button"
                className="primary topbar-cta"
                onClick={() => setTab("Kasir")}
              >
                <PosIcon size={16} />
                Buka kasir
              </button>
            )}
          </div>
        </header>

        {toast && (
          <div className={`notification ${toast.tone}`} role="status">
            <span>{toast.text}</span>
            <div className="notification-actions">
              {toast.receiptId && (
                <button
                  type="button"
                  className="small"
                  onClick={() => setQuickReceiptId(toast.receiptId!)}
                >
                  Lihat / cetak struk
                </button>
              )}
              <button
                type="button"
                className="close-toast"
                aria-label="Tutup pemberitahuan"
                onClick={() => setToast(null)}
              >
                ×
              </button>
            </div>
          </div>
        )}

        {tab === "Dashboard" && (
          <>
            <div className="stats">
              <article className="panel">
                <div className="kpi-head">
                  <span>Omzet hari ini</span>
                  <div className="kpi-icon">
                    <WalletIcon size={16} />
                  </div>
                </div>
                <b className="num">{money(revenue)}</b>
                <div className="stat-sub">
                  {todaySales.length} transaksi lunas
                </div>
              </article>
              <article className="panel">
                <div className="kpi-head">
                  <span>Laba kotor hari ini</span>
                  <div className="kpi-icon success">
                    <TrendingUpIcon size={16} />
                  </div>
                </div>
                <b className="num">{money(profit)}</b>
                <div className="stat-sub">
                  Margin:{" "}
                  {revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : "0.0"}%
                </div>
              </article>
              <article className="panel">
                <div className="kpi-head">
                  <span>Pengeluaran hari ini</span>
                  <div className="kpi-icon warning">
                    <ReportsIcon size={16} />
                  </div>
                </div>
                <b className="num">{money(todayExpenses)}</b>
                <div className="stat-sub">
                  Sisa bersih:{" "}
                  <span className="num">{money(profit - todayExpenses)}</span>
                </div>
              </article>
              <article className="panel">
                <div className="kpi-head">
                  <span>Stok perlu dicek</span>
                  <div
                    className={`kpi-icon ${lowProducts.length > 0 ? "danger" : "success"}`}
                  >
                    <AlertIcon size={16} />
                  </div>
                </div>
                <b className="num">{lowProducts.length} produk</b>
                <div className="stat-sub">
                  Batas ≤ {state.settings.low_stock_threshold}
                </div>
              </article>
            </div>

            <div className="two-columns">
              <section className="panel">
                <div className="section-head">
                  <h2>Omzet & laba 7 hari terakhir</h2>
                  <div className="legend-row">
                    <span>
                      <span
                        className="legend-dot"
                        style={{ background: "var(--accent)" }}
                      />
                      Omzet
                    </span>
                    <span>
                      <span
                        className="legend-dot"
                        style={{ background: "var(--success)" }}
                      />
                      Laba kotor
                    </span>
                  </div>
                </div>
                <Chart sales={state.sales} />
              </section>

              <section className="panel">
                <div className="section-head">
                  <h2>Stok perlu diperhatikan</h2>
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => setTab("Persediaan")}
                  >
                    Kelola stok →
                  </button>
                </div>
                {!lowProducts.length ? (
                  <p className="muted">
                    Semua produk aktif memiliki stok di atas{" "}
                    {state.settings.low_stock_threshold}.
                  </p>
                ) : (
                  <div style={{ display: "grid", gap: 6 }}>
                    {lowProducts.slice(0, 6).map((p) => (
                      <div className="cart-line" key={p.id}>
                        <div>
                          <strong>{p.name}</strong>
                          <small className="mono">{p.sku}</small>
                        </div>
                        <span
                          className={`badge ${p.stock === 0 ? "danger" : "warning"}`}
                        >
                          {p.stock === 0
                            ? "Habis"
                            : `${p.stock} ${p.unit || "pcs"}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="panel">
              <div className="section-head">
                <h2>Transaksi terbaru</h2>
                <div className="toolbar-group">
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => setTab("Riwayat")}
                  >
                    Semua riwayat →
                  </button>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => setTab("Kasir")}
                  >
                    <PosIcon size={16} />
                    Buka kasir
                  </button>
                </div>
              </div>
              {!recentSales.length ? (
                <p className="muted">
                  Belum ada transaksi tercatat. Klik <b>Buka kasir</b> untuk
                  memulai penjualan pertama.
                </p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Struk</th>
                        <th>Waktu</th>
                        <th>Metode</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {recentSales.map((s) => (
                        <tr key={s.id}>
                          <td className="mono">
                            <strong>{receiptCode(s.id)}</strong>
                          </td>
                          <td>{formatDateTimeWib(s.created_at)}</td>
                          <td>{s.method}</td>
                          <td className="num">{money(s.total)}</td>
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
                              onClick={() => setQuickReceiptId(s.id)}
                            >
                              Struk
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {tab === "Kasir" && (
          <Checkout
            products={state.products}
            settings={state.settings}
            execute={execute}
            onCompleted={(saleId) => setQuickReceiptId(saleId)}
          />
        )}

        {tab === "Produk & layanan" && (
          <Catalog
            products={state.products}
            settings={state.settings}
            execute={execute}
          />
        )}

        {tab === "Persediaan" && (
          <Inventory
            products={state.products}
            stockMovements={state.stockMovements}
            settings={state.settings}
            execute={execute}
          />
        )}

        {tab === "Riwayat" && (
          <History
            sales={state.sales}
            settings={state.settings}
            onRefund={async (saleId) => {
              const res = await execute({ action: "refund", saleId });
              return res.ok;
            }}
          />
        )}

        {tab === "Laporan & insight" && (
          <Reports
            sales={state.sales}
            expenses={state.expenses}
            products={state.products}
            businessDay={state.businessDay}
            lowStockThreshold={state.settings.low_stock_threshold}
            execute={execute}
          />
        )}

        {tab === "Pengaturan" && <Settings state={state} execute={execute} />}

        <ReceiptModal
          sale={quickReceiptSale}
          settings={state.settings}
          onClose={() => setQuickReceiptId(null)}
          onRefund={async (saleId) => {
            const res = await execute({ action: "refund", saleId });
            return res.ok;
          }}
        />
      </main>
    </div>
  );
}
