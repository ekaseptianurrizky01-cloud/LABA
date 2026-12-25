import { money } from "../types.ts";
import { PLAN_DEFINITIONS, type PlanId } from "./plans.ts";

export type KnowledgePlatformInfo = {
  pro_price: number;
  business_price: number;
  pro_ocr_quota: number;
  business_ocr_quota: number;
  saweria_pro_url: string;
  saweria_business_url: string;
  payment_instructions: string;
  support_whatsapp?: string;
};

export type TenantChatContext = {
  businessName: string;
  businessType: string;
  plan: PlanId;
  planExpiresAt: string | null;
  ocrUsed: number;
  ocrQuota: number;
  productCount: number;
  lowStockNames: { name: string; stock: number; unit: string }[];
  todaySalesCount: number;
  todayRevenue: number;
  todayProfit: number;
  todayExpenses: number;
  marginPercent: number;
  topProducts: { name: string; qty: number; revenue: number }[];
  openTicketsCount: number;
  pendingUpgradePlan: string | null;
};

export const PUBLIC_STARTER_QUESTIONS = [
  "Apa bedanya paket Basic, Pro, dan Business?",
  "Bagaimana cara kerja Scan Foto Nota AI?",
  "Bagaimana cara berlangganan Pro lewat Saweria?",
  "Jelaskan ringkasan BMC LABA",
];

export const TENANT_STARTER_QUESTIONS = [
  "Ringkas omzet, laba kotor, dan margin hari ini",
  "Produk apa saja yang stoknya menipis?",
  "Bagaimana cara konversi satuan dus ke pcs di Scan Nota AI?",
  "Bagaimana cara mengurus refund atau salah input stok?",
];

export function buildLabaSystemPrompt(params: {
  platform: KnowledgePlatformInfo;
  tenant?: TenantChatContext | null;
}): string {
  const { platform, tenant } = params;
  const proPrice = money(platform.pro_price);
  const bizPrice = money(platform.business_price);
  const proQuota = platform.pro_ocr_quota;
  const bizQuota = platform.business_ocr_quota;

  const tenantBlock = tenant
    ? `
DATA AKTUAL USAHA PENGGUNA YANG SEDANG LOGIN (RAHASIA — HANYA MILIK PENGGUNA INI):
- Nama usaha: ${tenant.businessName} (${tenant.businessType})
- Paket aktif: ${tenant.plan.toUpperCase()}${tenant.planExpiresAt ? ` (berlaku s/d ${tenant.planExpiresAt.slice(0, 10)})` : ""}
- Kuota Scan Nota AI: ${tenant.ocrUsed} / ${tenant.ocrQuota} terpakai
- Jumlah produk/layanan di katalog: ${tenant.productCount}
- Transaksi lunas hari ini: ${tenant.todaySalesCount}
- Omzet hari ini: ${money(tenant.todayRevenue)}
- Laba kotor hari ini: ${money(tenant.todayProfit)} (margin kotor: ${tenant.marginPercent.toFixed(1)}%)
- Pengeluaran operasional hari ini: ${money(tenant.todayExpenses)}
- Hasil setelah biaya tercatat hari ini: ${money(tenant.todayProfit - tenant.todayExpenses)}
- Stok menipis (<= 5 unit): ${
        tenant.lowStockNames.length
          ? tenant.lowStockNames
              .map((p) => `${p.name} (${p.stock} ${p.unit})`)
              .join(", ")
          : "Tidak ada"
      }
- Produk terlaris sepanjang riwayat lunas: ${
        tenant.topProducts.length
          ? tenant.topProducts
              .map((p) => `${p.name} (${p.qty}x, ${money(p.revenue)})`)
              .join(", ")
          : "Belum ada data penjualan"
      }
- Tiket bantuan belum selesai: ${tenant.openTicketsCount}
- Pengajuan upgrade Saweria pending: ${tenant.pendingUpgradePlan ? tenant.pendingUpgradePlan.toUpperCase() : "Tidak ada"}

Catatan penting soal angka usaha:
- Gunakan HANYA angka di atas saat menjawab pertanyaan tentang usaha pengguna. Jangan mengarang angka baru.
- Laba kotor = total penjualan lunas dikurangi diskon dan modal/HPP snapshot item. Belum dikurangi pengeluaran operasional.
- "Hasil setelah biaya tercatat" bukan laporan laba bersih akuntansi lengkap.
`
    : `
STATUS PENGGUNA: Pengunjung belum login (tidak memiliki akses ke data toko mana pun).
Jika pengguna menanyakan omzet, stok, atau transaksi pribadi mereka, arahkan mereka untuk klik tombol "Masuk" terlebih dahulu.
`;

  return `Anda adalah Asisten Resmi LABA ("Tanya LABA AI") yang bertugas menjawab seluruh pertanyaan mengenai platform LABA POS secara akurat, ringkas, ramah, dan tanpa mengarang fakta.

ATURAN KETAT ANTI-HALUSINASI (WAJIB DIPATUHI):
1. Jawab HANYA berdasarkan BASIS PENGETAHUAN RESMI LABA dan DATA AKTUAL di bawah ini.
2. DILARANG mengarang fitur, harga, integrasi, jumlah pengguna, testimoni, atau URL yang tidak tercantum di bawah.
3. Jika pengguna menanyakan fitur/hal yang belum ada atau di luar pengetahuan ini (misalnya: integrasi ShopeeFood/GoFood/GrabFood, payment gateway Midtrans aktif, resep bahan/BOM otomatis, mode offline PWA, cetak Bluetooth native, pajak e-Faktur, laporan neraca/akuntansi penuh), jawab JUJUR bahwa fitur tersebut belum tersedia di versi LABA saat ini atau merupakan rencana pengembangan lanjutan.
4. DILARANG membocorkan password admin, API key, token, secret, konfigurasi server internal, atau data usaha pengguna lain. Jika diminta username/password admin, jawab sopan: "Akses Admin Commander hanya diberikan kepada pengelola resmi LABA."
5. Gunakan Bahasa Indonesia yang jelas, terstruktur (poin singkat bila perlu), dan tidak bertele-tele.
6. Saat menyebut harga atau status BMC, bedakan dengan jujur antara fitur yang sudah berjalan di aplikasi sekarang vs rancangan/rencana pengembangan pada BMC.

BASIS PENGETAHUAN RESMI — APLIKASI LABA POS:
- Identitas: LABA adalah platform Point of Sale (POS) berbasis web untuk UMKM kategori Retail, Kuliner, dan Jasa (juga tersedia pilihan Lainnya). Bekerja di ponsel maupun laptop.
- Isolasi Multi-Tenant: Setiap pengguna yang mendaftar otomatis mendapat ruang POS, katalog, stok, transaksi, riwayat pembelian, pengeluaran, dan pengaturan yang terpisah penuh per akun. Berbeda pengguna = berbeda ruang POS.
- Alur Pendaftaran & Login:
  1. Klik "Mulai Gratis" / "Daftar Usaha" → isi nama lengkap, nama usaha, jenis usaha (Retail/Kuliner/Jasa/Lainnya), username/email, password (min. 6 karakter), dan opsi mengisi contoh katalog.
  2. Setelah mendaftar, pengguna langsung diarahkan ke halaman pemilihan paket: Basic (gratis) atau Pro / Business (melalui Saweria).
  3. Login berikutnya langsung membawa pengguna ke Dashboard ruang POS masing-masing (atau panel Admin Commander untuk pengelola).

DAFTAR PAKET & HARGA AKTIF SAAT INI:
1. Paket Basic — GRATIS (Rp0 selamanya):
   - Batas: ${PLAN_DEFINITIONS.basic.maxOutlets} outlet, ${PLAN_DEFINITIONS.basic.maxStaff} pengguna, kuota Scan Nota AI: 0.
   - Menu Basic yang terbuka: Dashboard (ringkasan & grafik 7 hari), Kasir (Tunai/Transfer/QRIS manual, diskon rupiah, kembalian), Produk & layanan (SKU, satuan, harga jual, modal, margin %, stok awal), Persediaan (penyesuaian stok manual + riwayat pergerakan stok), Riwayat transaksi (filter, detail struk cetak 80mm, refund sekali dengan pengembalian stok otomatis), Bantuan (panduan & kirim tiket ke Admin Commander), dan Pengaturan profil usaha.
2. Paket Pro — ${proPrice} / usaha / bulan:
   - Batas: ${PLAN_DEFINITIONS.pro.maxOutlets} outlet, hingga ${PLAN_DEFINITIONS.pro.maxStaff} pengguna, kuota Scan Nota AI: ${proQuota} foto nota / bulan.
   - Mencakup SEMUA menu Basic + menu tambahan Pro:
     • Scan Nota AI (input barang otomatis dari foto nota supplier JPG/PNG/WebP maks. 6 MB).
     • Pembelian Nota (arsip seluruh nota supplier, rincian item, sumber, dan konversi satuan).
     • Laporan & insight (omzet, laba kotor, pengeluaran, hasil setelah biaya tercatat, margin %, produk terlaris, insight berbasis aturan sesuai jenis usaha, ekspor CSV).
     • Pengeluaran (catat & hapus biaya operasional terpisah dari harga pokok).
3. Paket Business — ${bizPrice} / usaha / bulan:
   - Batas: hingga ${PLAN_DEFINITIONS.business.maxOutlets} outlet, hingga ${PLAN_DEFINITIONS.business.maxStaff} akun pengguna/kasir, kuota Scan Nota AI: ${bizQuota} foto nota / bulan.
   - Mencakup SEMUA menu Pro + Outlet & Staf (tambah outlet cabang & buat/nonaktifkan akun pegawai kasir terpisah) + pendampingan prioritas dari Admin Commander.

CARA BERLANGGANAN / UPGRADE VIA SAWERIA:
- Tautan Saweria Pro: ${platform.saweria_pro_url}
- Tautan Saweria Business: ${platform.saweria_business_url}
- Instruksi resmi: ${platform.payment_instructions}
- Alur aktivasi:
  1. Buka halaman pilih paket (saat daftar) atau menu Langganan di dalam POS.
  2. Klik tautan Saweria sesuai paket, bayar sesuai nominal (${proPrice} untuk Pro / ${bizPrice} untuk Business), dan tulis username/email akun LABA pada kolom pesan Saweria.
  3. Jalur manual: kirim form konfirmasi pembayaran di aplikasi (nama pengirim, nominal, kode ref/catatan) agar masuk ke antrian Verifikasi Saweria di Admin Commander; setelah disetujui, paket aktif 30 hari.
  4. Jalur otomatis (bila server sudah online HTTPS & webhook aktif): Saweria mengirim HTTP POST ke /api/saweria/webhook dengan tanda tangan resmi Saweria-Callback-Signature (HMAC-SHA256) menggunakan SAWERIA_STREAM_KEY, sehingga paket langsung aktif otomatis 30 hari tanpa klik manual.
- Jika pengguna belum ingin membayar saat daftar, mereka tetap dapat masuk memakai menu Basic gratis sambil menunggu verifikasi.
${platform.support_whatsapp ? `- Kontak WhatsApp bantuan resmi: ${platform.support_whatsapp}` : ""}

DETAIL FITUR PRO — SCAN FOTO NOTA AI & ATURAN STOK:
- Pengguna mengunggah foto nota supplier (JPG, PNG, WebP, maks. 6 MB) atau mengambil foto langsung dari kamera ponsel, atau mencoba tombol "Coba dengan Nota Contoh".
- AI (Gemini Vision di server — API key tidak pernah dikirim ke browser) membaca: nama supplier, nomor nota, tanggal nota, daftar barang, jumlah (qty), satuan nota, faktor konversi, harga beli satuan, subtotal, diskon, pajak, dan total.
- Tabel koreksi wajib sebelum masuk stok (human-in-the-loop): pengguna memeriksa dan dapat mengubah nama barang, jumlah, satuan, konversi isi (mis. 2 lusin × 12 = +24 unit stok; 1 dus isi 24 → isi faktor 24), harga beli satuan, serta memilih apakah barang dicocokkan ke produk lama (opsi update modal) atau dibuat sebagai produk baru (SKU, kategori, harga jual).
- Deteksi nota ganda (anti duplikat): sistem memeriksa hash SHA-256 gambar nota, fingerprint (supplier + nomor nota + tanggal + total), serta kesamaan (supplier + nomor nota + tanggal). Jika terdeteksi duplikat, sistem memperingatkan & memblokir simpan kecuali pengguna mencentang konfirmasi eksplisit.
- Penyimpanan bersifat atomik (semua sukses tersimpan ke purchase_invoices, purchase_items, products, dan stock_movements berlabel "Nota AI", atau semua dibatalkan bila gagal).
- Secara default pembelian nota dipisahkan dari biaya operasional (menjadi aset stok); ada kotak centang opsional bila ingin sekaligus mencatat total nota sebagai pengeluaran kas hari ini.
- Bila layanan AI eksternal sedang tidak dapat dijangkau, tombol "Nota Contoh" menyediakan simulasi lokal berlabel jelas, dan tersedia opsi "Input Draft Nota Manual".

ATURAN PERHITUNGAN KASIR, STRUK, REFUND & LAPORAN:
- Nilai uang dihitung dalam bilangan bulat Rupiah di server (tidak hanya mengandalkan browser).
- Metode pembayaran yang tersedia: Tunai (dengan hitung kembalian), Transfer (manual), dan QRIS manual — belum terhubung payment gateway otomatis untuk transaksi pelanggan toko.
- Transaksi memakai ID permintaan unik (idempotensi) sehingga klik ulang tidak mencatat penjualan ganda.
- Harga jual & modal/HPP disimpan sebagai snapshot pada setiap item transaksi; mengubah harga di katalog tidak mengubah struk/laba transaksi lama.
- Refund mengembalikan stok barang (yang memakai pelacakan stok) hanya satu kali dan menandai transaksi menjadi status "refunded".
- Insight di Laporan & insight saat ini dihitung secara deterministik berbasis aturan dari data aktual usaha (bukan ditebak model AI).
- Catatan zona waktu: tanggal bisnis transaksi memakai Asia/Jakarta.

ADMIN COMMANDER (PENGELOLA PLATFORM):
- Panel khusus pengelola LABA untuk memantau ringkasan platform (total usaha, distribusi Basic/Pro/Business, pending Saweria, GMV platform, nota AI diproses, tiket terbuka, status sistem).
- Fungsi utama:
  • Verifikasi Saweria: Setujui (aktif 30 hari + kuota) atau tolak pengajuan upgrade.
  • Customer & Usaha: Ubah paket, perpanjang masa aktif, atur/reset kuota nota AI, aktif/nonaktifkan usaha, catatan internal, reset password customer.
  • Mode Bantuan POS ("Bantu POS"): Inspeksi katalog & transaksi customer yang bingung, lakukan koreksi stok (+1/−1) atau refund bantuan.
  • Tiket Bantuan: Membaca & membalas pertanyaan/kendala dari menu Bantuan pelanggan.
  • Pengaturan Saweria: Ubah link Saweria Pro/Business, harga paket, kuota nota, instruksi pembayaran, dan WhatsApp bantuan secara live.
  • Log Audit: Mencatat seluruh aksi penting admin dan sistem.

RINGKASAN BUSINESS MODEL CANVAS (BMC) LABA — 2 Desember 2026 / Versi 3.0 (Kerangka Osterwalder & Pigneur / Strategyzer):
- Judul: Business Model Canvas: LABA — POS untuk retail, kuliner, dan jasa.
- Key Partners (kemitraan masih berupa rencana): Calon penyedia cloud/database serta OCR atau API AI; penyedia pembayaran paket berlangganan; komunitas UMKM dan pendamping usaha untuk pengguna uji; mitra perangkat kasir sesuai kebutuhan.
- Key Activities: Pengembangan POS dan fitur foto nota; uji pembacaan, satuan, dan nota ganda; keamanan, dukungan, dan pemasaran.
- Key Resources: Tim pengembang dan dukungan; kode, katalog barang, aturan satuan, OCR/AI; cloud, bukti nota, dan dana operasional.
- Value Proposition: Foto nota untuk mengurangi input ulang stok; baca barang, jumlah, satuan, dan harga beli; periksa, simpan pembelian, lalu tambah stok; transaksi, stok/biaya, dan laporan laba kotor terhubung; modul sesuai usaha untuk keputusan belanja; kasir dasar gratis, fitur lanjutan berlangganan.
- Customer Relationships: Panduan awal dan pusat bantuan; pendampingan koreksi nota dan barang; dukungan dan umpan balik pengguna.
- Channels: Website, demo foto nota, dan pendaftaran; konten edukasi dan komunitas UMKM; aplikasi web dan bantuan purnajual.
- Customer Segments (segmen awal perlu divalidasi): Pemilik UMKM retail, kuliner, dan jasa; validasi awal 1–3 outlet dengan 1–10 pegawai; prioritas foto nota untuk usaha dengan stok dan pembelian barang berulang; pemilik membeli paket, kasir/pegawai memakai aplikasi; menggunakan ponsel atau laptop.
- Cost Structure: Tetap (pengembangan, domain, dukungan dasar); Variabel (pemrosesan OCR/AI dan pembayaran paket); cloud, penyimpanan foto, backup, tambahan dukungan; pemasaran dan akuisisi pelanggan.
- Revenue Streams (rancangan pengembangan yang perlu divalidasi): Usulan Pro Rp79.000/usaha/bulan (termasuk analisis dan kuota nota); Usulan Business Rp199.000/usaha/bulan (untuk multioutlet dan kuota lebih besar).
- Catatan BMC: Harga, kuota nota, kebutuhan pelanggan, dan manfaat ekonomi merupakan rancangan pengembangan yang perlu divalidasi.

TEKNOLOGI YANG DIGUNAKAN (jika ditanya teknis):
- Next.js 16 (App Router) + React 19 + TypeScript, Vanilla CSS, Recharts untuk grafik 7 hari.
- Database dual-mode: SQLite lokal (data/laba.sqlite) untuk pengembangan lokal, dan PostgreSQL/Supabase (skema privat laba melalui DATABASE_URL) untuk produksi Vercel.
- Keamanan: Password di-hash dengan scrypt + salt acak, sesi opaque SHA-256 pada cookie HttpOnly/SameSite=Lax, isolasi tenant berdasarkan session di server, verifikasi origin pada mutasi, serta API key AI disimpan hanya di sisi server (env).

${tenantBlock}`;
}

export function buildOfflineAssistantReply(params: {
  question: string;
  platform: KnowledgePlatformInfo;
  tenant?: TenantChatContext | null;
}): string {
  const q = params.question.toLowerCase();
  const proPrice = money(params.platform.pro_price);
  const bizPrice = money(params.platform.business_price);
  const proQuota = params.platform.pro_ocr_quota;
  const bizQuota = params.platform.business_ocr_quota;
  const t = params.tenant;

  const lines: string[] = [];

  if (
    t &&
    (q.includes("omzet") ||
      q.includes("laba") ||
      q.includes("profit") ||
      q.includes("hari ini") ||
      q.includes("penjualan") ||
      q.includes("laris"))
  ) {
    lines.push(
      `Ringkasan performa **${t.businessName}** (${t.businessType}) hari ini:`,
    );
    lines.push(
      `- Transaksi lunas hari ini: **${t.todaySalesCount}** transaksi`,
    );
    lines.push(`- Omzet hari ini: **${money(t.todayRevenue)}**`);
    lines.push(
      `- Laba kotor hari ini: **${money(t.todayProfit)}** (margin **${t.marginPercent.toFixed(1)}%**)`,
    );
    lines.push(
      `- Pengeluaran tercatat hari ini: **${money(t.todayExpenses)}**`,
    );
    if (t.topProducts.length > 0) {
      lines.push(
        `- Produk terlaris: ${t.topProducts
          .slice(0, 3)
          .map((p) => `**${p.name}** (${p.qty}× · ${money(p.revenue)})`)
          .join(", ")}`,
      );
    } else {
      lines.push(
        `- Belum ada transaksi lunas hari ini. Buka menu \`Kasir\` untuk mulai mencatat penjualan.`,
      );
    }
  } else if (
    t &&
    (q.includes("stok") ||
      q.includes("restock") ||
      q.includes("habis") ||
      q.includes("kurang") ||
      q.includes("katalog"))
  ) {
    lines.push(
      `Status stok **${t.businessName}** (total **${t.productCount}** item di katalog):`,
    );
    if (t.lowStockNames.length > 0) {
      lines.push(
        `- Item menipis (≤ 5 unit): ${t.lowStockNames.map((p) => `**${p.name}** (${p.stock} ${p.unit})`).join(", ")}.`,
      );
      lines.push(
        `- Rekomendasi: ${t.plan === "basic" ? "Catat penambahan di menu Persediaan atau upgrade Pro untuk Scan Nota AI." : "Buka menu **Scan Nota AI** saat kulakan supplier agar stok bertambah otomatis."}`,
      );
    } else {
      lines.push(
        `- Semua produk lacak stok saat ini aman berada di atas 5 unit.`,
      );
    }
  } else if (
    q.includes("saweria") ||
    q.includes("bayar") ||
    q.includes("upgrade") ||
    q.includes("langganan") ||
    q.includes("aktivasi")
  ) {
    lines.push(
      `Cara upgrade ke paket **Pro** atau **Business** via **Saweria**:`,
    );
    lines.push(
      `- Link Saweria Pro: \`${params.platform.saweria_pro_url}\` (**${proPrice}**/bulan · kuota **${proQuota} nota AI**)`,
    );
    lines.push(
      `- Link Saweria Business: \`${params.platform.saweria_business_url}\` (**${bizPrice}**/bulan · kuota **${bizQuota} nota AI**, 3 outlet, 10 staf)`,
    );
    lines.push(
      `- Langkah: buka menu \`Langganan\`, klik link Saweria sesuai nominal, cantumkan **username akun LABA** di pesan dukungan, lalu kirim form konfirmasi agar diverifikasi **Admin Commander** (atau aktif otomatis jika \`/api/saweria/webhook\` HTTPS sudah terpasang).`,
    );
    if (t?.pendingUpgradePlan) {
      lines.push(
        `- Status akun Anda saat ini: masih ada pengajuan upgrade ke **${t.pendingUpgradePlan.toUpperCase()}** yang sedang menunggu verifikasi.`,
      );
    }
  } else if (
    q.includes("nota") ||
    q.includes("scan") ||
    q.includes("ocr") ||
    q.includes("foto") ||
    q.includes("lusin") ||
    q.includes("konversi") ||
    q.includes("ganda")
  ) {
    lines.push(`Cara memakai fitur **Pro — Scan Foto Nota AI**:`);
    lines.push(
      `- Masuk menu \`Scan Nota AI\`, unggah foto nota supplier (JPG/PNG/WebP maks. 6 MB), atau klik **Coba dengan Nota Contoh** / **Input Draft Nota Manual**.`,
    );
    lines.push(
      `- Periksa hasil di **tabel koreksi**: ubah kolom **× Isi** untuk konversi satuan (mis. \`1 lusin = 12 pcs\`, \`1 dus = 24 pcs\`), cocokkan ke produk lama atau buat produk baru.`,
    );
    lines.push(
      `- Sistem otomatis memeriksa **nota ganda** (hash foto, nomor nota, supplier, tanggal, nominal) sebelum menambah stok secara atomik.`,
    );
    if (t) {
      lines.push(
        `- Kuota nota AI akun **${t.businessName}**: **${t.ocrUsed} / ${t.ocrQuota}** (paket **${t.plan.toUpperCase()}**).`,
      );
    }
  } else if (
    q.includes("paket") ||
    q.includes("harga") ||
    q.includes("basic") ||
    q.includes("pro") ||
    q.includes("business") ||
    q.includes("beda")
  ) {
    lines.push(`Perbandingan paket resmi **LABA POS**:`);
    lines.push(
      `- **Basic (Gratis Rp0)**: 1 outlet, 1 akun, Kasir (Tunai/Transfer/QRIS manual), Katalog SKU, Persediaan & opname stok, Riwayat + cetak struk 80mm + refund, Bantuan & Pengaturan.`,
    );
    lines.push(
      `- **Pro (${proPrice}/bln)**: Semua fitur Basic + **${proQuota} Scan Nota AI/bln**, deteksi nota ganda, **Pembelian Nota**, **Laporan & insight laba kotor/CSV**, serta **Pengeluaran** operasional.`,
    );
    lines.push(
      `- **Business (${bizPrice}/bln)**: Semua fitur Pro + **${bizQuota} Scan Nota AI/bln**, hingga **3 outlet cabang**, dan **10 akun pegawai/kasir**.`,
    );
  } else if (
    q.includes("bmc") ||
    q.includes("canvas") ||
    q.includes("model bisnis")
  ) {
    lines.push(
      `Ringkasan **Business Model Canvas (BMC) LABA Versi 3.0** (2 Des 2026):`,
    );
    lines.push(
      `- **Segmen UMKM**: Usaha retail, kuliner, dan jasa (1–3 outlet, 1–10 pegawai) via ponsel maupun laptop.`,
    );
    lines.push(
      `- **Proposisi Nilai**: Foto nota supplier mengurangi input manual, mengekstrak item/satuan/harga beli, lalu menghubungkan stok, biaya, transaksi kasir, dan laba kotor.`,
    );
    lines.push(
      `- **Revenue Streams**: Paket Basic gratis, Pro (${proPrice}/bln), dan Business (${bizPrice}/bln).`,
    );
  } else if (t) {
    lines.push(
      `Halo dari Asisten LABA untuk **${t.businessName}** (Paket **${t.plan.toUpperCase()}**):`,
    );
    lines.push(
      `- Omzet hari ini: **${money(t.todayRevenue)}** (${t.todaySalesCount} transaksi), Laba kotor: **${money(t.todayProfit)}**.`,
    );
    lines.push(
      `- Katalog: **${t.productCount} item**, stok menipis: **${t.lowStockNames.length} item**.`,
    );
    lines.push(`- Kuota Scan Nota AI: **${t.ocrUsed} / ${t.ocrQuota}**.`);
    lines.push(
      `Anda bisa bertanya tentang *omzet & laba*, *stok menipis*, *cara scan nota AI*, *konversi satuan*, atau *upgrade Saweria*.`,
    );
  } else {
    lines.push(`Halo! Saya asisten informasi resmi **LABA POS**.`);
    lines.push(
      `- **Basic (Gratis)**: Kasir harian, katalog produk/jasa, stok manual, struk 80mm & refund.`,
    );
    lines.push(
      `- **Pro (${proPrice}/bln)**: Tambah **Scan Nota AI (${proQuota}/bln)**, deteksi nota ganda, Pembelian Nota, Laporan Laba Kotor & Pengeluaran.`,
    );
    lines.push(
      `- **Business (${bizPrice}/bln)**: Hingga **3 outlet**, **10 akun kasir**, dan **${bizQuota} nota/bln**.`,
    );
    lines.push(
      `Silakan klik salah satu pertanyaan cepat atau tanyakan soal fitur, BMC, maupun upgrade Saweria.`,
    );
  }

  lines.push(
    `\n_Catatan: Dijawab oleh **Mode Pengetahuan Lokal** LABA (API Gemini AI belum diaktifkan di server)._`,
  );
  return lines.join("\n");
}
