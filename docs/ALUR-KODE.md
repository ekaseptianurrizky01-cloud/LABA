# Peta kode dan cara menjelaskan

## Urutan alur transaksi

1. src/components/Checkout.tsx menyimpan pilihan pelanggan dalam state React.
2. Tombol Selesaikan transaksi memanggil execute di src/app/page.tsx.
3. execute mengirim JSON POST /api dengan action checkout dan requestKey unik.
4. src/app/api/route.ts memeriksa origin, membaca JSON dan memanggil command.
5. src/server/pos-service.ts membuka transaksi database BEGIN IMMEDIATE. Request dengan ID sama dan isi sama tidak dicatat dua kali.
6. src/domain/sale.ts menggabungkan produk duplikat, memeriksa stok, jumlah, diskon dan uang diterima. Fungsi ini tidak bergantung React atau database.
7. Service menyimpan header penjualan, item dengan snapshot harga/modal, mengurangi stok, dan mencatat pergerakan stok. Semua sukses: COMMIT. Salah satu gagal: ROLLBACK.
8. API mengembalikan state baru, UI menampilkan angka terbaru.

## Mengapa dipisahkan?

- domain: aturan hitung (`calculateSale`, pajak, validasi tanggal dan input) yang bisa dites sendiri.
- server/database: pembukaan dan struktur penyimpanan SQLite / PostgreSQL (`migrations/*.sql`).
- server/pos-service: alur bisnis dan transaksi atomik (checkout, refund, katalog/arsip, stok & opname, pengeluaran, pengaturan).
- app/api: pintu HTTP GET/POST dengan validasi origin.
- components: tampilan per modul (`Checkout`, `Catalog`, `Inventory`, `History`, `Reports`, `Settings`, `Chart`, `ReceiptModal`, `ConfirmDialog`).
- app/page: navigasi, dashboard ringkas, notifikasi, dan penghubung state.

## Cara menjelaskan saat presentasi

Mulai dari tindakan pengguna, ikuti permintaannya ke API, tunjukkan validasi domain, lalu perubahan database dan hasil yang kembali ke layar. Contoh: dua kaos Rp99.000, modal Rp55.000, diskon Rp8.000 => total Rp190.000, modal Rp110.000, laba kotor Rp80.000.

## Menambah fitur

Tulis aturan di domain jika ada perhitungan. Tambahkan operasi di service dengan transaksi bila menyentuh beberapa tabel. Tambahkan UI pada komponen terpisah. Uji perhitungan, kegagalan penyimpanan, dan tampilan. Hindari menghitung ulang laba dari harga katalog terbaru: penjualan menyimpan harga dan modal saat kejadian.

## Refund

Refund mengembalikan stok hanya sekali dan memberi status refunded beserta waktu `refunded_at`; catatan penjualan tetap ada. Laporan saat ini mengecualikan penjualan refunded dari tanggal penjualan semula. Ini bukan pembukuan akuntansi dengan jurnal refund pada tanggal kejadian.

## Operasional lokal

Cadangkan file `data/laba.sqlite` saat server mati atau gunakan tombol **Unduh backup data (JSON)** di tab Pengaturan. Jangan menghapus file database untuk sekadar mereset tampilan. Perubahan struktur tabel berikutnya dibuat sebagai migrasi (`migrations/002_enhancements.sql` dan `ensureColumn` di `src/server/sqlite.ts`).
