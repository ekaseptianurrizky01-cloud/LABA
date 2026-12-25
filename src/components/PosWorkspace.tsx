"use client";

import { useEffect, useState } from "react";
import {
  hasFeature,
  BUSINESS_TYPE_TIPS,
  type BusinessType,
} from "../domain/plans";
import { money, shortDate, type AuthUser, type State } from "../types";
import Checkout from "./Checkout";
import Catalog from "./Catalog";
import History from "./History";
import Chart from "./Chart";
import ReceiptScanner from "./ReceiptScanner";
import Purchases from "./Purchases";
import Reports from "./Reports";
import OutletsStaff from "./OutletsStaff";
import SupportView from "./SupportView";
import PlanPicker from "./PlanPicker";
import ProGate from "./ProGate";
import LabaChatbot from "./LabaChatbot";
import ThemeToggle from "./ThemeToggle";
import {
  IconBox,
  IconCashier,
  IconChart,
  IconCrown,
  IconDashboard,
  IconHelp,
  IconLayers,
  IconLock,
  IconLogOut,
  IconPrinter,
  IconReceipt,
  IconScan,
  IconSettings,
  IconUsers,
  IconWallet,
  LabaLogo,
} from "./Icons";

type TabId =
  | "Dashboard"
  | "Kasir"
  | "Produk & layanan"
  | "Persediaan"
  | "Riwayat"
  | "Scan Nota AI"
  | "Pembelian Nota"
  | "Laporan & insight"
  | "Pengeluaran"
  | "Outlet & Staf"
  | "Langganan"
  | "Bantuan"
  | "Pengaturan";

export default function PosWorkspace({
  user,
  onUserRefresh,
  onLogout,
}: {
  user: AuthUser;
  onUserRefresh: () => Promise<void>;
  onLogout: () => void;
}) {
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<TabId>("Dashboard");
  const [billingTarget, setBillingTarget] = useState<"pro" | "business" | null>(
    null,
  );
  const [message, setMessage] = useState<{
    text: string;
    type: "info" | "success" | "error";
    receiptSaleId?: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [stockMode, setStockMode] = useState<"adjust" | "opname">("adjust");
  const [selectedStockProductId, setSelectedStockProductId] =
    useState<number>(0);
  const [historyFocusSaleId, setHistoryFocusSaleId] = useState<number | null>(
    null,
  );

  async function load() {
    try {
      const r = await fetch("/api");
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Ruang usaha tidak dapat dimuat");
      setState(data);
    } catch (e) {
      setMessage({
        text: e instanceof Error ? e.message : "Koneksi terputus",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function execute(body: Record<string, unknown>, customMsg?: string) {
    try {
      const r = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Gagal menyimpan");
      setState(data.state);
      const createdSaleId =
        body.action === "checkout" && data.result?.saleId
          ? Number(data.result.saleId)
          : undefined;
      const msg =
        customMsg ||
        (body.action === "checkout"
          ? `Transaksi #${data.result.saleId} tersimpan.`
          : body.action === "subscription_request"
            ? "Konfirmasi Saweria terkirim ke Admin Commander! Mohon tunggu verifikasi."
            : body.action === "support_ticket"
              ? "Tiket bantuan berhasil dikirim ke Admin Commander."
              : "Perubahan tersimpan.");
      setMessage({ text: msg, type: "success", receiptSaleId: createdSaleId });
      return true;
    } catch (e) {
      setMessage({
        text: e instanceof Error ? e.message : "Koneksi terputus, coba lagi",
        type: "error",
      });
      return false;
    }
  }

  if (!state) {
    return (
      <main className="loading-screen">
        <div className="loading-box">
          <LabaLogo width={118} height={28} />
          {loading ? (
            <>
              <div className="spinner" />
              <p className="muted">Menyiapkan ruang POS usaha Anda…</p>
            </>
          ) : (
            <>
              <p className="muted">{message?.text}</p>
              <button className="primary" onClick={load}>
                Coba lagi
              </button>
            </>
          )}
        </div>
      </main>
    );
  }

  const plan = state.settings.plan;
  const isCashier = user.role === "cashier";
  const canOcr = hasFeature(plan, "receipt_ocr");
  const canReports = hasFeature(plan, "reports_advanced");
  const canExpenses = hasFeature(plan, "expenses");
  const canMulti = hasFeature(plan, "multi_outlet");
  const bizTip =
    BUSINESS_TYPE_TIPS[(state.settings.type as BusinessType) || "Retail"] ||
    BUSINESS_TYPE_TIPS.Retail;

  const paidToday = state.sales.filter(
    (s) => s.business_day === state.businessDay && s.status === "paid",
  );
  const revenue = paidToday.reduce((a, s) => a + s.total, 0);
  const profit = paidToday.reduce((a, s) => a + s.profit, 0);
  const expensesToday = state.expenses
    .filter((e) => e.business_day === state.businessDay)
    .reduce((a, e) => a + e.amount, 0);
  const low = state.products.filter((p) => p.track_stock && p.stock <= 5);
  const pendingSub = state.subscriptionRequests.find(
    (r) => r.status === "pending",
  );
  const trackedProducts = state.products.filter((p) => p.track_stock);
  const activeStockProdId = trackedProducts.some(
    (p) => p.id === selectedStockProductId,
  )
    ? selectedStockProductId
    : (trackedProducts[0]?.id ?? 0);

  const basicNav: { id: TabId; icon: React.ReactNode }[] = [
    { id: "Dashboard", icon: <IconDashboard size={17} /> },
    { id: "Kasir", icon: <IconCashier size={17} /> },
    { id: "Produk & layanan", icon: <IconBox size={17} /> },
    { id: "Persediaan", icon: <IconLayers size={17} /> },
    { id: "Riwayat", icon: <IconReceipt size={17} /> },
  ];

  const proNav: { id: TabId; icon: React.ReactNode; locked: boolean }[] = [
    { id: "Scan Nota AI", icon: <IconScan size={17} />, locked: !canOcr },
    { id: "Pembelian Nota", icon: <IconReceipt size={17} />, locked: !canOcr },
    {
      id: "Laporan & insight",
      icon: <IconChart size={17} />,
      locked: !canReports,
    },
    { id: "Pengeluaran", icon: <IconWallet size={17} />, locked: !canExpenses },
  ];

  const accountNav: { id: TabId; icon: React.ReactNode; locked?: boolean }[] =
    isCashier
      ? [{ id: "Bantuan", icon: <IconHelp size={17} /> }]
      : [
          {
            id: "Outlet & Staf",
            icon: <IconUsers size={17} />,
            locked: !canMulti,
          },
          { id: "Langganan", icon: <IconCrown size={17} /> },
          { id: "Bantuan", icon: <IconHelp size={17} /> },
          { id: "Pengaturan", icon: <IconSettings size={17} /> },
        ];

  function goToBilling(target: "pro" | "business") {
    setBillingTarget(target);
    setTab("Langganan");
    setMessage(null);
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <LabaLogo width={106} height={25} />
          <span
            className={`badge ${
              plan === "business"
                ? "badge-business"
                : plan === "pro"
                  ? "badge-pro"
                  : ""
            }`}
            style={{ textTransform: "uppercase" }}
          >
            {plan}
          </span>
        </div>

        <div className="business-card">
          <strong>{state.settings.name}</strong>
          <div className="business-meta">
            <span className="muted" style={{ fontSize: 11 }}>
              {state.settings.type}
            </span>
            {plan !== "basic" && state.settings.planExpiresAt && (
              <span style={{ fontSize: 10, color: "var(--green-ink)" }}>
                s/d {shortDate(state.settings.planExpiresAt)}
              </span>
            )}
          </div>
        </div>

        <div className="nav-group-label">Menu Basic</div>
        <nav className="side-nav">
          {basicNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "active" : ""}
              onClick={() => {
                setTab(item.id);
                setMessage(null);
              }}
            >
              <span className="nav-left">
                {item.icon}
                {item.id}
              </span>
            </button>
          ))}
        </nav>

        <div className="nav-group-label">Menu Pro</div>
        <nav className="side-nav">
          {proNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "active" : ""}
              onClick={() => {
                setTab(item.id);
                setMessage(null);
              }}
            >
              <span className="nav-left">
                {item.icon}
                {item.id}
              </span>
              {item.locked && (
                <IconLock size={13} style={{ color: "var(--muted)" }} />
              )}
            </button>
          ))}
        </nav>

        <div className="nav-group-label">Layanan &amp; Akun</div>
        <nav className="side-nav">
          {accountNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "active" : ""}
              onClick={() => {
                setTab(item.id);
                setBillingTarget(null);
                setMessage(null);
              }}
            >
              <span className="nav-left">
                {item.icon}
                {item.id}
              </span>
              {item.locked && (
                <IconLock size={13} style={{ color: "var(--muted)" }} />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          {!isCashier && plan === "basic" && (
            <button
              type="button"
              className="primary sm full-btn"
              onClick={() => goToBilling("pro")}
            >
              <IconCrown size={14} /> Upgrade Pro (Saweria)
            </button>
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ThemeToggle compact />
            <span className="badge" style={{ fontSize: 10 }}>
              {isCashier ? "Kasir" : "Pemilik"}
            </span>
          </div>
          <div className="user-row">
            <div style={{ minWidth: 0 }}>
              <strong>{user.displayName}</strong>
              <small className="mono">{user.username}</small>
            </div>
            <button
              type="button"
              className="sm ghost"
              onClick={onLogout}
              title="Keluar"
            >
              <IconLogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="page-head">
          <div>
            <p className="eyebrow">
              {state.settings.name.toUpperCase()} ·{" "}
              {state.settings.type.toUpperCase()}
            </p>
            <h1>{tab}</h1>
          </div>
          <div className="head-right">
            <div>
              {new Date().toLocaleDateString("id-ID", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "Asia/Jakarta",
              })}
              <small>Zona Asia/Jakarta · POS terisolasi</small>
            </div>
          </div>
        </header>

        {!isCashier &&
          pendingSub &&
          plan === "basic" &&
          tab !== "Langganan" && (
            <div className="notification warn">
              <span>
                Pengajuan upgrade ke{" "}
                <b>{pendingSub.requested_plan.toUpperCase()}</b> sedang menunggu
                verifikasi Saweria oleh Admin Commander.
              </span>
              <button
                type="button"
                className="sm"
                onClick={() => setTab("Langganan")}
              >
                Lihat status
              </button>
            </div>
          )}

        {message && (
          <div className={`notification ${message.type}`} role="status">
            <span>{message.text}</span>
            <div className="row-actions">
              {message.receiptSaleId && (
                <button
                  type="button"
                  className="sm primary"
                  onClick={() => {
                    setHistoryFocusSaleId(message.receiptSaleId!);
                    setTab("Riwayat");
                    setMessage(null);
                  }}
                >
                  <IconPrinter size={13} /> Lihat &amp; Cetak Struk
                </button>
              )}
              <button
                type="button"
                className="sm ghost"
                onClick={() => setMessage(null)}
              >
                ×
              </button>
            </div>
          </div>
        )}

        {tab === "Dashboard" && (
          <>
            <div className="stats">
              <article className="stat-card">
                <span>Omzet hari ini</span>
                <b>{money(revenue)}</b>
                <small>{paidToday.length} transaksi lunas</small>
              </article>
              <article className="stat-card positive">
                <span>Laba kotor hari ini</span>
                <b>{money(profit)}</b>
                <small>
                  Bersih stlh biaya: {money(profit - expensesToday)}
                </small>
              </article>
              <article className="stat-card">
                <span>Total produk aktif</span>
                <b>{state.products.length} item</b>
                <small>{trackedProducts.length} lacak stok</small>
              </article>
              <article className={`stat-card ${low.length > 0 ? "warn" : ""}`}>
                <span>Stok menipis</span>
                <b>{low.length} produk</b>
                <small>
                  {low.length > 0
                    ? "Batas peringatan ≤ 5 unit"
                    : "Semua stok aman"}
                </small>
              </article>
            </div>

            <div className="two-columns">
              <section className="panel">
                <div className="section-head">
                  <h2>Omzet &amp; Laba Kotor 7 Hari</h2>
                  <span className="muted" style={{ fontSize: 12 }}>
                    Data transaksi aktual usaha Anda
                  </span>
                </div>
                <Chart sales={state.sales} />
              </section>

              <section className="panel">
                <h2>{bizTip.restockLabel}</h2>
                {low.map((p) => (
                  <div className="cart-line" key={p.id}>
                    <div>
                      <span>{p.name}</span>
                      <small className="mono">{p.sku}</small>
                    </div>
                    <button
                      type="button"
                      className="sm ghost"
                      onClick={() => {
                        setSelectedStockProductId(p.id);
                        setTab("Persediaan");
                      }}
                    >
                      <b className="tabular" style={{ color: "var(--amber)" }}>
                        {p.stock} {p.unit || "unit"}
                      </b>
                    </button>
                  </div>
                ))}
                {!low.length && (
                  <p className="muted">
                    Semua persediaan berada di atas batas 5 unit.
                  </p>
                )}
                <p className="fine">{bizTip.focus}</p>
                <div className="row-actions" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="sm"
                    onClick={() => setTab("Persediaan")}
                  >
                    Kelola stok →
                  </button>
                  <button
                    type="button"
                    className="sm primary"
                    onClick={() => setTab("Scan Nota AI")}
                  >
                    <IconScan size={14} /> Scan Nota AI
                  </button>
                </div>
              </section>
            </div>

            <div className="row-actions">
              <button
                type="button"
                className="primary"
                onClick={() => setTab("Kasir")}
              >
                <IconCashier size={16} /> Buka Kasir →
              </button>
              <button type="button" onClick={() => setTab("Produk & layanan")}>
                <IconBox size={15} /> Kelola Katalog
              </button>
              {!isCashier && plan === "basic" && (
                <button type="button" onClick={() => goToBilling("pro")}>
                  <IconCrown size={15} /> Aktifkan Fitur Pro via Saweria
                </button>
              )}
            </div>
          </>
        )}

        {tab === "Kasir" && (
          <Checkout
            products={state.products}
            outlets={state.outlets}
            execute={execute}
          />
        )}

        {tab === "Produk & layanan" && (
          <Catalog
            products={state.products}
            defaultCategory={state.settings.type}
            onQuickRestock={(pid) => {
              setSelectedStockProductId(pid);
              setTab("Persediaan");
            }}
            execute={execute}
          />
        )}

        {tab === "Persediaan" && (
          <>
            <section className="panel">
              <div className="section-head" style={{ flexWrap: "wrap" }}>
                <div>
                  <h2>
                    {stockMode === "adjust"
                      ? "Penyesuaian Stok Manual (+/-)"
                      : "Opname Stok Fisik (Set Target)"}
                  </h2>
                  <p className="muted" style={{ margin: 0 }}>
                    {stockMode === "adjust"
                      ? "Gunakan angka positif untuk barang masuk dan negatif untuk koreksi keluar."
                      : "Masukkan jumlah fisik sebenarnya di rak — sistem menghitung selisih otomatis."}
                  </p>
                </div>
                <div className="row-actions">
                  <div className="seg-tabs">
                    <button
                      type="button"
                      className={stockMode === "adjust" ? "active" : ""}
                      onClick={() => setStockMode("adjust")}
                    >
                      Tambah / Kurang (+/-)
                    </button>
                    <button
                      type="button"
                      className={stockMode === "opname" ? "active" : ""}
                      onClick={() => setStockMode("opname")}
                    >
                      Opname Fisik
                    </button>
                  </div>
                  <button
                    type="button"
                    className="sm"
                    onClick={() => setTab("Scan Nota AI")}
                  >
                    <IconScan size={14} /> Nota AI (Pro)
                  </button>
                </div>
              </div>

              {stockMode === "adjust" ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    if (
                      await execute({
                        action: "stock",
                        productId: Number(f.get("productId")),
                        quantity: Number(f.get("quantity")),
                        reason: f.get("reason"),
                      })
                    ) {
                      form.reset();
                    }
                  }}
                >
                  <div className="form-grid">
                    <label>
                      Produk
                      <select
                        name="productId"
                        value={activeStockProdId}
                        onChange={(e) =>
                          setSelectedStockProductId(Number(e.target.value))
                        }
                      >
                        {trackedProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.stock} {p.unit || "unit"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Perubahan jumlah
                      <input
                        name="quantity"
                        type="number"
                        required
                        defaultValue={1}
                      />
                    </label>
                    <label>
                      Alasan
                      <input
                        name="reason"
                        required
                        placeholder="Pembelian manual / koreksi"
                      />
                    </label>
                  </div>
                  <button className="primary">Simpan Pergerakan Stok</button>
                </form>
              ) : (
                <form
                  key={activeStockProdId}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    if (
                      await execute(
                        {
                          action: "stock_set",
                          productId: Number(f.get("productId")),
                          targetStock: Number(f.get("targetStock")),
                          reason: f.get("reason"),
                        },
                        "Hasil opname stok fisik berhasil diterapkan!",
                      )
                    ) {
                      form.reset();
                    }
                  }}
                >
                  <div className="form-grid">
                    <label>
                      Produk
                      <select
                        name="productId"
                        value={activeStockProdId}
                        onChange={(e) =>
                          setSelectedStockProductId(Number(e.target.value))
                        }
                      >
                        {trackedProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · sistem {p.stock} {p.unit || "unit"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Jumlah stok fisik sekarang
                      <input
                        name="targetStock"
                        type="number"
                        min={0}
                        required
                        defaultValue={
                          trackedProducts.find(
                            (p) => p.id === activeStockProdId,
                          )?.stock ?? 0
                        }
                      />
                    </label>
                    <label>
                      Catatan opname
                      <input
                        name="reason"
                        defaultValue="Opname stok fisik"
                        required
                      />
                    </label>
                  </div>
                  <button className="primary">Terapkan Hasil Opname</button>
                </form>
              )}
            </section>

            <section className="panel">
              <h2>Riwayat Pergerakan Stok</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Waktu</th>
                      <th>Produk</th>
                      <th>Perubahan</th>
                      <th>Sumber</th>
                      <th>Alasan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.stockMovements.map((m) => (
                      <tr key={m.id}>
                        <td style={{ fontSize: 12 }}>
                          {new Date(m.created_at).toLocaleString("id-ID", {
                            timeZone: "Asia/Jakarta",
                          })}
                        </td>
                        <td>{m.product_name || `#${m.product_id}`}</td>
                        <td
                          className="tabular"
                          style={{
                            color:
                              m.quantity > 0
                                ? "var(--green-ink)"
                                : "var(--red)",
                            fontWeight: 600,
                          }}
                        >
                          {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              m.source === "receipt_ai"
                                ? "badge-pro"
                                : m.source === "admin"
                                  ? "badge-warn"
                                  : ""
                            }`}
                          >
                            {m.source === "receipt_ai"
                              ? "Nota AI"
                              : m.source === "sale"
                                ? "Penjualan"
                                : m.source === "refund"
                                  ? "Refund"
                                  : m.source === "admin"
                                    ? "Admin"
                                    : "Manual"}
                          </span>
                        </td>
                        <td className="muted">{m.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!state.stockMovements.length && (
                <p className="muted" style={{ marginTop: 12 }}>
                  Belum ada pergerakan stok tercatat.
                </p>
              )}
            </section>
          </>
        )}

        {tab === "Riwayat" && (
          <History
            sales={state.sales}
            businessName={state.settings.name}
            initialSelectedSaleId={historyFocusSaleId}
            onClearInitialSelected={() => setHistoryFocusSaleId(null)}
            execute={execute}
          />
        )}

        {tab === "Scan Nota AI" &&
          (canOcr ? (
            <ReceiptScanner
              products={state.products}
              defaultCategory={state.settings.type}
              ocrUsed={state.settings.ocrUsed}
              ocrQuota={state.settings.ocrQuota}
              onCommitted={async (msg) => {
                await load();
                await onUserRefresh();
                setMessage({ text: msg, type: "success" });
              }}
            />
          ) : (
            <ProGate
              title="Foto nota supplier, stok langsung masuk otomatis."
              description="Kurangi input ulang stok manual. Cukup foto nota kulakan dari ponsel atau unggah gambar — AI LABA membaca nama barang, jumlah, satuan, konversi isi, serta harga beli, lengkap dengan deteksi nota ganda."
              platform={state.platform}
              username={user.username}
              businessName={state.settings.name}
              showReceiptPreview
              onGoToBilling={goToBilling}
            />
          ))}

        {tab === "Pembelian Nota" &&
          (canOcr ? (
            <Purchases purchases={state.purchases} />
          ) : (
            <ProGate
              title="Arsip seluruh pembelian supplier & bukti nota."
              description="Lacak riwayat kulakan, perubahan harga beli dari supplier, dan hasil konversi satuan stok di satu tempat terhubung."
              platform={state.platform}
              username={user.username}
              businessName={state.settings.name}
              onGoToBilling={goToBilling}
            />
          ))}

        {tab === "Laporan & insight" &&
          (canReports ? (
            <Reports
              state={state}
              execute={execute}
              onOpenScanner={() => setTab("Scan Nota AI")}
            />
          ) : (
            <ProGate
              title="Laporan laba kotor, produk terlaris & rekomendasi belanja."
              description="Ketahui margin kotor harian, item fast-moving yang wajib segera restock, pengeluaran operasional, serta ekspor laporan ke CSV kapan saja."
              platform={state.platform}
              username={user.username}
              businessName={state.settings.name}
              onGoToBilling={goToBilling}
            />
          ))}

        {tab === "Pengeluaran" &&
          (canExpenses ? (
            <Reports
              state={state}
              execute={execute}
              onOpenScanner={() => setTab("Scan Nota AI")}
              showExpensesOnly
            />
          ) : (
            <ProGate
              title="Catat biaya operasional terpisah dari harga pokok."
              description="Pantau biaya listrik, sewa, kemasan, dan gaji harian agar hasil usaha setelah biaya tercatat selalu transparan."
              platform={state.platform}
              username={user.username}
              businessName={state.settings.name}
              onGoToBilling={goToBilling}
            />
          ))}

        {tab === "Outlet & Staf" &&
          (canMulti ? (
            <OutletsStaff state={state} execute={execute} />
          ) : (
            <ProGate
              title="Kelola hingga 3 outlet & 10 akun pegawai kasir."
              description="Pisahkan login pemilik dan kasir, serta pantau transaksi dari beberapa cabang dalam satu ruang usaha LABA Business."
              requiredPlan="business"
              platform={state.platform}
              username={user.username}
              businessName={state.settings.name}
              onGoToBilling={goToBilling}
            />
          ))}

        {tab === "Langganan" && state.platform && (
          <PlanPicker
            mode="embedded"
            currentPlan={plan}
            businessName={state.settings.name}
            username={user.username}
            platform={state.platform}
            requests={state.subscriptionRequests}
            initialSelectedPlan={billingTarget}
            onRefreshStatus={async () => {
              await load();
              await onUserRefresh();
            }}
            onSelectBasic={() =>
              execute({ action: "select_plan", plan: "basic" })
            }
            onSubmitUpgrade={(payload) =>
              execute({ action: "subscription_request", ...payload })
            }
          />
        )}

        {tab === "Bantuan" && (
          <SupportView tickets={state.supportTickets} execute={execute} />
        )}

        {tab === "Pengaturan" && (
          <section className="panel">
            <h2>Profil Usaha</h2>
            <form
              key={state.settings.name + state.settings.type}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                await execute({
                  action: "settings",
                  name: f.get("name"),
                  type: f.get("type"),
                });
              }}
            >
              <div className="form-grid-2">
                <label>
                  Nama usaha
                  <input
                    name="name"
                    defaultValue={state.settings.name}
                    required
                  />
                </label>
                <label>
                  Jenis usaha
                  <select name="type" defaultValue={state.settings.type}>
                    <option value="Retail">Retail</option>
                    <option value="Kuliner">Kuliner</option>
                    <option value="Jasa">Jasa</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </label>
              </div>
              <button className="primary">Simpan Pengaturan</button>
            </form>
            <p className="fine">
              Jenis usaha menyesuaikan panduan belanja &amp; rekomendasi insight
              di Dashboard. ID Ruang Usaha Anda:{" "}
              <span className="mono">#{state.settings.businessId}</span>
            </p>
          </section>
        )}
      </main>
      <LabaChatbot mode="tenant" businessName={state.settings.name} />
    </div>
  );
}
