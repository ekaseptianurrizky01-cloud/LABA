"use client";

import { useState } from "react";
import { PLAN_DEFINITIONS } from "../domain/plans";
import { money, type AuthUser, type PlatformConfigDTO } from "../types";
import {
  IconCheck,
  IconChevronDown,
  IconChart,
  IconScan,
  IconShield,
  IconStore,
  IconX,
  LabaLogo,
} from "./Icons";
import LabaChatbot from "./LabaChatbot";
import ThemeToggle from "./ThemeToggle";

type AuthMode = "login" | "register" | null;
type ShowcaseTab = "ocr" | "pos" | "admin";

const SAMPLE_OCR_ROWS = [
  {
    name: "Kopi Arabika Gayo",
    qty: "5 kg",
    stock: "+5",
    cost: "Rp120.000",
    status: "Baru",
  },
  {
    name: "Susu UHT Full Cream",
    qty: "12 pcs",
    stock: "+12",
    cost: "Rp18.000",
    status: "Cocok",
  },
  {
    name: "Sirup Gula Aren",
    qty: "6 btl",
    stock: "+6",
    cost: "Rp35.000",
    status: "Cocok",
  },
  {
    name: "Cup Kertas 12oz",
    qty: "100 pcs",
    stock: "+100",
    cost: "Rp850",
    status: "Baru",
  },
  {
    name: "Buku Catatan A5",
    qty: "10 pcs",
    stock: "+10",
    cost: "Rp12.000",
    status: "Cocok",
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Buat akun & pilih paket",
    desc: "Daftar dalam hitungan detik, lalu langsung pilih menu Basic (gratis) atau upgrade Pro / Business melalui tautan Saweria.",
  },
  {
    num: "02",
    title: "Catat penjualan atau foto nota",
    desc: "Gunakan Kasir untuk transaksi harian, atau foto nota belanja supplier di menu Pro agar barang, satuan, dan harga beli langsung siap masuk stok.",
  },
  {
    num: "03",
    title: "Pantau stok & laba kotor terhubung",
    desc: "Penjualan, pembelian, biaya operasional, dan margin kotor tercatat otomatis di ruang POS Anda sendiri yang terpisah dari akun lain.",
  },
];

const FAQS = [
  {
    q: "Apakah saya langsung masuk ke menu POS setelah login?",
    a: "Ya. Akun baru diarahkan sekali untuk memilih paket Basic (gratis) atau Pro (via Saweria), lalu langsung masuk ke ruang POS usaha sendiri. Login berikutnya langsung membuka Dashboard POS — sedangkan akun pengelola langsung masuk ke Admin Commander.",
  },
  {
    q: "Apakah data toko saya tercampur dengan pengguna lain?",
    a: "Tidak. Setiap pendaftaran membuat ruang usaha terpisah. Produk, transaksi, riwayat stok, pengeluaran, dan bukti nota sepenuhnya terisolasi per akun.",
  },
  {
    q: "Bagaimana cara berlangganan paket Pro lewat Saweria?",
    a: "Pilih paket Pro atau Business di halaman pilih paket atau menu Langganan. Buka tautan Saweria, bayar sesuai nominal sambil menulis username akun LABA pada kolom pesan, lalu kirim konfirmasi (atau aktif otomatis lewat HTTP Webhook Saweria saat sudah online).",
  },
  {
    q: "Apakah foto nota AI langsung mengubah stok tanpa dicek?",
    a: "Demi akurasi data, hasil baca AI selalu masuk dulu ke tabel koreksi. Anda bisa mengecek nama barang, konversi satuan (dus/lusin/kg), harga beli, serta peringatan nota ganda — baru satu klik untuk menambahkan semuanya ke stok.",
  },
];

export default function LandingPage({
  platform,
  initialDbError,
  onSuccess,
}: {
  platform: PlatformConfigDTO | null;
  initialDbError?: string;
  onSuccess: (user: AuthUser) => void;
}) {
  const [authModal, setAuthModal] = useState<AuthMode>(null);
  const [showcase, setShowcase] = useState<ShowcaseTab>("ocr");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const proPrice = platform?.pro_price ?? PLAN_DEFINITIONS.pro.priceMonthly;
  const bizPrice =
    platform?.business_price ?? PLAN_DEFINITIONS.business.priceMonthly;
  const proQuota =
    platform?.pro_ocr_quota ?? PLAN_DEFINITIONS.pro.ocrQuotaMonthly;
  const bizQuota =
    platform?.business_ocr_quota ?? PLAN_DEFINITIONS.business.ocrQuotaMonthly;

  function openAuth(mode: "login" | "register") {
    setError(initialDbError || "");
    setAuthModal(mode);
  }

  async function submitLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: f.get("username"),
          password: f.get("password"),
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        const suffix = data.code ? ` (Kode: ${data.code})` : "";
        throw Error((data.error || "Gagal masuk") + suffix);
      }
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Koneksi terputus");
    } finally {
      setBusy(false);
    }
  }

  async function submitRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: f.get("displayName"),
          businessName: f.get("businessName"),
          businessType: f.get("businessType"),
          username: f.get("username"),
          password: f.get("password"),
          seedSamples: f.get("seedSamples") === "on",
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        const suffix = data.code ? ` (Kode: ${data.code})` : "";
        throw Error((data.error || "Gagal mendaftar") + suffix);
      }
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Koneksi terputus");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lp-shell">
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <a href="#top" className="lp-brand">
            <LabaLogo width={96} height={23} />
          </a>

          <nav className="lp-nav-links" aria-label="Navigasi utama">
            <a href="#pratinjau">Pratinjau</a>
            <a href="#alur">Alur Kerja</a>
            <a href="#fitur">Fitur</a>
            <a href="#harga">Harga</a>
            <a href="#faq">FAQ</a>
          </nav>

          <div className="lp-nav-actions">
            <ThemeToggle compact />
            <button
              id="btn-open-login"
              type="button"
              className="lp-btn-ghost"
              onClick={() => openAuth("login")}
            >
              Masuk
            </button>
            <button
              id="btn-open-register"
              type="button"
              className="lp-btn-light"
              onClick={() => openAuth("register")}
            >
              Mulai Gratis
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {initialDbError && (
          <div style={{ maxWidth: 1140, margin: "16px auto 0", padding: "0 24px" }}>
            <div className="notification error" role="alert" style={{ marginBottom: 0 }}>
              <span>{initialDbError}</span>
            </div>
          </div>
        )}
        {/* Clean Flagship Hero */}
        <section className="lp-hero">
          <div className="lp-hero-inner">
            <div className="lp-hero-pill">
              <IconScan size={14} /> POS UMKM Multi-Usaha + Scan Nota AI
            </div>
            <h1 className="lp-hero-title">
              Kasir UMKM yang rapi.
              <br />
              Stok otomatis dari foto nota.
            </h1>
            <p className="lp-hero-sub">
              Satu ruang POS terpisah untuk setiap akun retail, kuliner, dan
              jasa. Mulai gratis dengan menu Basic, lalu buka pembacaan foto
              nota AI dan laporan laba kotor lewat Saweria.
            </p>

            <div className="lp-hero-ctas">
              <button
                type="button"
                id="btn-hero-register"
                className="lp-btn-light lp-btn-lg"
                onClick={() => openAuth("register")}
              >
                Buat Ruang POS Gratis →
              </button>
              <button
                type="button"
                id="btn-hero-login"
                className="lp-btn-outline lp-btn-lg"
                onClick={() => openAuth("login")}
              >
                Masuk ke POS / Admin
              </button>
            </div>

            <div className="lp-trust-row">
              <span>
                <IconCheck size={14} /> Gratis selamanya untuk Basic
              </span>
              <span>
                <IconCheck size={14} /> Data terisolasi per akun
              </span>
              <span>
                <IconCheck size={14} /> Siap di ponsel &amp; laptop
              </span>
            </div>
          </div>
        </section>

        {/* Interactive Product Window Showcase */}
        <section id="pratinjau" className="lp-section lp-preview-section">
          <div className="lp-window">
            <div className="lp-window-bar">
              <div className="lp-window-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div
                className="lp-window-tabs"
                role="tablist"
                aria-label="Pratinjau tampilan aplikasi"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={showcase === "ocr"}
                  className={showcase === "ocr" ? "active" : ""}
                  onClick={() => setShowcase("ocr")}
                >
                  Scan Nota AI
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showcase === "pos"}
                  className={showcase === "pos" ? "active" : ""}
                  onClick={() => setShowcase("pos")}
                >
                  Kasir &amp; Laba
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showcase === "admin"}
                  className={showcase === "admin" ? "active" : ""}
                  onClick={() => setShowcase("admin")}
                >
                  Admin Commander
                </button>
              </div>
              <span className="lp-window-label mono">Pratinjau UI</span>
            </div>

            <div className="lp-window-body">
              {showcase === "ocr" && (
                <div className="lp-demo-ocr">
                  <div className="lp-demo-receipt">
                    <img
                      src="/images/sample-receipt.jpg"
                      alt="Contoh nota grosir supplier untuk fitur Scan Nota AI"
                    />
                  </div>
                  <div className="lp-demo-panel">
                    <div className="lp-demo-meta">
                      <div>
                        <p className="eyebrow">CONTOH HASIL BACA</p>
                        <h3>GROSIR MAJU JAYA · No. 04223/TRX</h3>
                      </div>
                      <span className="badge badge-pro">
                        ✓ Tidak ada nota ganda
                      </span>
                    </div>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Barang</th>
                            <th>Qty</th>
                            <th>Masuk Stok</th>
                            <th>Harga Beli</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {SAMPLE_OCR_ROWS.map((row) => (
                            <tr key={row.name}>
                              <td>
                                <b>{row.name}</b>
                              </td>
                              <td className="tabular muted">{row.qty}</td>
                              <td>
                                <span className="badge badge-pro tabular">
                                  {row.stock}
                                </span>
                              </td>
                              <td className="tabular">{row.cost}</td>
                              <td>
                                <span
                                  className={`badge ${row.status === "Cocok" ? "badge-business" : ""}`}
                                >
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="lp-demo-foot">
                      <span className="muted tabular">
                        Total nota:{" "}
                        <b style={{ color: "var(--text)" }}>Rp1.231.000</b>
                      </span>
                      <button
                        type="button"
                        className="lp-btn-light sm"
                        onClick={() => openAuth("register")}
                      >
                        Coba di ruang POS Anda →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {showcase === "pos" && (
                <div className="lp-demo-pos">
                  <div className="lp-demo-kpis">
                    <div className="lp-mini-kpi">
                      <span>Omzet hari ini</span>
                      <b>Rp842.000</b>
                    </div>
                    <div className="lp-mini-kpi">
                      <span>Laba kotor</span>
                      <b style={{ color: "var(--green-ink)" }}>Rp368.000</b>
                    </div>
                    <div className="lp-mini-kpi">
                      <span>Margin kotor</span>
                      <b>43,7%</b>
                    </div>
                  </div>
                  <div className="lp-demo-pos-grid">
                    <div className="lp-demo-products">
                      {[
                        ["Es Kopi Susu Aren", "Rp18.000", "40 cup"],
                        ["Matcha Latte Dingin", "Rp24.000", "22 cup"],
                        ["Croissant Butter", "Rp22.000", "14 pcs"],
                        ["Sirup Gula Aren 1L", "Rp45.000", "4 btl"],
                      ].map(([n, pr, st]) => (
                        <div className="lp-demo-tile" key={n}>
                          <strong>{n}</strong>
                          <div>
                            <b className="tabular">{pr}</b>
                            <small>{st}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="lp-demo-cart">
                      <div
                        className="lp-demo-meta"
                        style={{ marginBottom: 10 }}
                      >
                        <strong>Keranjang #0042</strong>
                        <span className="badge badge-pro">QRIS / Tunai</span>
                      </div>
                      <div className="cart-line">
                        <span>Es Kopi Susu Aren × 2</span>
                        <b className="tabular">Rp36.000</b>
                      </div>
                      <div className="cart-line">
                        <span>Croissant Butter × 1</span>
                        <b className="tabular">Rp22.000</b>
                      </div>
                      <div className="total-row" style={{ fontSize: 16 }}>
                        <span>Total</span>
                        <b className="tabular">Rp58.000</b>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showcase === "admin" && (
                <div className="lp-demo-admin">
                  <div className="lp-demo-kpis">
                    <div className="lp-mini-kpi">
                      <span>Usaha aktif</span>
                      <b>24</b>
                    </div>
                    <div className="lp-mini-kpi">
                      <span>Antrian Saweria</span>
                      <b style={{ color: "var(--amber)" }}>2 pending</b>
                    </div>
                    <div className="lp-mini-kpi">
                      <span>Nota AI diproses</span>
                      <b style={{ color: "var(--green-ink)" }}>318</b>
                    </div>
                  </div>
                  <div className="lp-demo-panel" style={{ marginTop: 14 }}>
                    <div className="cart-line">
                      <div>
                        <b>Kopi Senja Nusantara</b>{" "}
                        <span className="badge badge-pro">→ PRO</span>
                        <small>
                          Pengirim Saweria: Budi S. · Rp79.000 · kopisenja
                        </small>
                      </div>
                      <button
                        type="button"
                        className="success sm"
                        onClick={() => openAuth("login")}
                      >
                        Setujui 30 hr
                      </button>
                    </div>
                    <div className="cart-line" style={{ borderBottom: 0 }}>
                      <div>
                        <b>Toko Bintang Jaya</b>{" "}
                        <span className="badge badge-warn">Tiket Bantuan</span>
                        <small>
                          Admin dapat masuk mode Bantu POS untuk koreksi stok
                          &amp; refund
                        </small>
                      </div>
                      <button
                        type="button"
                        className="lp-btn-outline sm"
                        onClick={() => openAuth("login")}
                      >
                        Bantu POS
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 3-Step Workflow + Editorial Photography */}
        <section id="alur" className="lp-section">
          <div className="lp-workflow-grid">
            <div>
              <p className="eyebrow">ALUR KERJA</p>
              <h2 className="lp-left-h2">
                Dari daftar hingga siap jualan dalam tiga langkah.
              </h2>
              <div className="lp-steps">
                {WORKFLOW_STEPS.map((s) => (
                  <div className="lp-step" key={s.num}>
                    <span className="lp-step-num mono">{s.num}</span>
                    <div>
                      <h3>{s.title}</h3>
                      <p>{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="lp-photo-card">
              <img
                src="/images/laba-hero.jpg"
                alt="Meja kasir UMKM modern menggunakan tablet POS LABA dan nota belanja supplier"
              />
            </div>
          </div>
        </section>

        {/* 3 Core Feature Pillars */}
        <section id="fitur" className="lp-section">
          <div className="lp-section-head">
            <p className="eyebrow">FITUR UTAMA</p>
            <h2>Dirancang khusus untuk ritme belanja dan kasir UMKM.</h2>
            <p>
              Fokus pada pencatatan yang cepat, akurat, dan terhubung antara
              stok, modal, penjualan, serta laba kotor.
            </p>
          </div>

          <div className="lp-features-grid">
            <article className="lp-feature">
              <div className="lp-feature-icon">
                <IconStore size={19} />
              </div>
              <h3>Ruang POS terpisah per akun</h3>
              <p>
                Setiap pendaftaran otomatis mendapat katalog, riwayat transaksi,
                stok, dan pengaturan sendiri yang sepenuhnya terisolasi dari
                pengguna lain.
              </p>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-icon">
                <IconScan size={19} />
              </div>
              <h3>Foto nota masuk stok otomatis</h3>
              <p>
                Fitur Pro mengekstrak barang, jumlah, satuan, konversi isi, dan
                harga beli dari foto nota supplier dengan deteksi nota ganda.
              </p>
            </article>

            <article className="lp-feature">
              <div className="lp-feature-icon">
                <IconChart size={19} />
              </div>
              <h3>Laba kotor &amp; Admin Commander</h3>
              <p>
                Pantau omzet, biaya operasional, dan margin harian. Jika ada
                kendala atau salah input, Admin Commander siap membantu
                memperbaiki langsung.
              </p>
            </article>
          </div>
        </section>

        {/* Live Pricing Grid */}
        <section id="harga" className="lp-section">
          <div className="lp-section-head">
            <p className="eyebrow">HARGA &amp; PAKET</p>
            <h2>Mulai gratis, tingkatkan lewat Saweria.</h2>
            <p>
              Setelah mendaftar, Anda langsung memilih menu Basic gratis atau
              paket Pro / Business sesuai kebutuhan usaha.
            </p>
          </div>

          <div className="lp-pricing-grid">
            <article className="lp-price-card">
              <h3>Basic</h3>
              <div className="lp-price-num">
                Gratis<span> / selamanya</span>
              </div>
              <p className="lp-price-desc">
                Menu kasir dasar untuk mencatat penjualan dan stok manual.
              </p>
              <ul>
                {PLAN_DEFINITIONS.basic.highlights.slice(0, 5).map((item) => (
                  <li key={item}>
                    <IconCheck size={14} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="lp-btn-outline full-btn"
                onClick={() => openAuth("register")}
              >
                Mulai Basic gratis
              </button>
            </article>

            <article className="lp-price-card lp-price-featured">
              <div className="lp-price-top">
                <h3>Pro</h3>
                <span className="badge badge-pro">Populer</span>
              </div>
              <div className="lp-price-num">
                {money(proPrice)}
                <span> / usaha / bulan</span>
              </div>
              <p className="lp-price-desc">
                Semua menu Basic + {proQuota} foto nota AI, anti nota ganda
                &amp; laporan laba kotor.
              </p>
              <ul>
                {PLAN_DEFINITIONS.pro.highlights.slice(0, 6).map((item) => (
                  <li key={item}>
                    <IconCheck size={14} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="lp-btn-light full-btn"
                onClick={() => openAuth("register")}
              >
                Pilih Pro via Saweria
              </button>
            </article>

            <article className="lp-price-card">
              <h3>Business</h3>
              <div className="lp-price-num">
                {money(bizPrice)}
                <span> / usaha / bulan</span>
              </div>
              <p className="lp-price-desc">
                Kuota {bizQuota} nota/bulan, hingga 3 outlet &amp; 10 akun
                pegawai kasir.
              </p>
              <ul>
                {PLAN_DEFINITIONS.business.highlights.map((item) => (
                  <li key={item}>
                    <IconCheck size={14} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="lp-btn-outline full-btn"
                onClick={() => openAuth("register")}
              >
                Pilih Business via Saweria
              </button>
            </article>
          </div>
        </section>

        {/* Minimal FAQ */}
        <section id="faq" className="lp-section lp-faq-section">
          <div className="lp-section-head">
            <h2>Pertanyaan yang sering diajukan</h2>
          </div>
          <div className="lp-faq-list">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div className="lp-faq-item" key={item.q}>
                  <button
                    type="button"
                    className="lp-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                  >
                    <span>{item.q}</span>
                    <IconChevronDown
                      size={17}
                      style={{
                        transform: isOpen ? "rotate(180deg)" : "none",
                        transition: "transform 160ms ease",
                        flexShrink: 0,
                      }}
                    />
                  </button>
                  {isOpen && <p className="lp-faq-answer">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="lp-section lp-cta-section">
          <div className="lp-cta-box">
            <h2>Siap merapikan kasir &amp; stok usaha Anda?</h2>
            <p>
              Buat ruang POS gratis sekarang dan rasakan alur kerja yang jauh
              lebih cepat.
            </p>
            <div className="lp-hero-ctas" style={{ marginTop: 22 }}>
              <button
                type="button"
                className="lp-btn-light lp-btn-lg"
                onClick={() => openAuth("register")}
              >
                Daftar Gratis Sekarang →
              </button>
              <button
                type="button"
                className="lp-btn-outline lp-btn-lg"
                onClick={() => openAuth("login")}
              >
                Masuk
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <LabaLogo width={76} height={18} />
            <span className="muted" style={{ fontSize: 12 }}>
              POS untuk retail, kuliner, dan jasa.
            </span>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="lp-inline-link"
              onClick={() => openAuth("login")}
            >
              Masuk POS / Admin
            </button>
            <button
              type="button"
              className="lp-inline-link"
              onClick={() => openAuth("register")}
            >
              Daftar Usaha
            </button>
          </div>
        </div>
      </footer>

      {authModal && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          onClick={() => setAuthModal(null)}
        >
          <div className="auth-card" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <LabaLogo width={90} height={22} />
              <button
                type="button"
                className="sm ghost"
                aria-label="Tutup dialog"
                onClick={() => setAuthModal(null)}
              >
                <IconX size={16} />
              </button>
            </div>

            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                id="tab-login"
                role="tab"
                aria-selected={authModal === "login"}
                className={authModal === "login" ? "active" : ""}
                onClick={() => {
                  setAuthModal("login");
                  setError(initialDbError || "");
                }}
              >
                Masuk
              </button>
              <button
                type="button"
                id="tab-register"
                role="tab"
                aria-selected={authModal === "register"}
                className={authModal === "register" ? "active" : ""}
                onClick={() => {
                  setAuthModal("register");
                  setError(initialDbError || "");
                }}
              >
                Daftar Usaha
              </button>
            </div>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            {authModal === "login" ? (
              <form onSubmit={submitLogin}>
                <h2>Masuk ke LABA</h2>
                <p className="sub">
                  Lanjutkan ke menu POS usaha Anda atau panel Admin Commander.
                </p>
                <label>
                  Username atau email
                  <input
                    id="login-username"
                    name="username"
                    autoComplete="username"
                    placeholder="contoh: kopibudi atau admin"
                    required
                    autoFocus
                  />
                </label>
                <label>
                  Password
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    required
                  />
                </label>
                <button
                  id="btn-login-submit"
                  className="lp-btn-light full-btn"
                  disabled={busy}
                >
                  {busy ? "Memeriksa akun…" : "Masuk ke POS →"}
                </button>
                <p
                  className="fine"
                  style={{ display: "flex", gap: 6, alignItems: "center" }}
                >
                  <IconShield size={14} />
                  Setiap akun otomatis diarahkan ke ruang POS miliknya sendiri.
                </p>
              </form>
            ) : (
              <form onSubmit={submitRegister}>
                <h2>Buat ruang POS baru</h2>
                <p className="sub">
                  Setelah daftar, Anda langsung memilih paket Basic gratis atau
                  Pro via Saweria.
                </p>
                <div className="form-grid-2">
                  <label>
                    Nama lengkap
                    <input
                      id="reg-name"
                      name="displayName"
                      placeholder="Budi Santoso"
                      required
                      maxLength={80}
                      autoFocus
                    />
                  </label>
                  <label>
                    Jenis usaha
                    <select
                      id="reg-type"
                      name="businessType"
                      defaultValue="Retail"
                    >
                      <option value="Retail">Retail / Toko</option>
                      <option value="Kuliner">Kuliner / Kafe</option>
                      <option value="Jasa">Jasa / Servis</option>
                      <option value="Lainnya">Lainnya</option>
                    </select>
                  </label>
                </div>
                <label>
                  Nama usaha / toko
                  <input
                    id="reg-business"
                    name="businessName"
                    placeholder="Kopi Senja Nusantara"
                    required
                    maxLength={80}
                  />
                </label>
                <label>
                  Username atau email login
                  <input
                    id="reg-username"
                    name="username"
                    autoComplete="username"
                    placeholder="kopisenja atau budi@toko.id"
                    required
                    maxLength={80}
                  />
                </label>
                <label>
                  Password (min. 6 karakter)
                  <input
                    id="reg-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimal 6 karakter"
                    minLength={6}
                    required
                  />
                </label>
                <label className="check">
                  <input type="checkbox" name="seedSamples" defaultChecked />
                  <span>Isi contoh katalog sesuai jenis usaha</span>
                </label>
                <button
                  id="btn-register-submit"
                  className="lp-btn-light full-btn"
                  disabled={busy}
                >
                  {busy ? "Menyiapkan ruang POS…" : "Daftar & Pilih Paket →"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      <LabaChatbot mode="public" />
    </div>
  );
}
