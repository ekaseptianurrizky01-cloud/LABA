# LABA POS

Aplikasi Next.js + TypeScript untuk mempelajari alur POS retail, kuliner, dan jasa. Versi ini mendukung SQLite lokal dan PostgreSQL Supabase melalui DATABASE_URL. Lihat docs/VERCEL.md untuk konfigurasi cloud.

## Mulai

1. Pasang Node.js 24 LTS.
2. Buka terminal di folder ini.
3. Jalankan npm install lalu npm run dev.
4. Buka http://localhost:3000.

Database dibuat otomatis di data/laba.sqlite. Produk awal adalah contoh; riwayat penjualan mulai kosong. Data bertahan setelah browser ditutup.

## Yang sudah bisa dipakai secara lokal

Kasir dengan scan SKU/barcode (Enter), filter kategori, diskon nominal/persen, pajak opsional, catatan transaksi, pembayaran & kembalian cepat, serta struk langsung siap cetak; katalog produk/layanan dengan satuan jual, barcode, stok awal, muat produk contoh sesuai jenis usaha, atur stok langsung dari katalog, dan arsip/hapus aman; persediaan dengan penyesuaian stok, stok opname, dan riwayat pergerakan stok; riwayat transaksi dengan pencarian, filter, dan refund; laporan periode (hari ini hingga kustom), produk terlaris, metode pembayaran, chart tujuh hari, daftar & hapus pengeluaran, ekspor CSV transaksi dan pengeluaran; serta pengaturan usaha, struk, tema Gelap/Terang, dan unduh backup JSON.

## Urutan membaca kode

Baca docs/ALUR-KODE.md lalu src/domain/sale.ts, src/server/database.ts, src/server/pos-service.ts, src/app/api/route.ts, dan komponen UI.

## Pemeriksaan

npm test menjalankan aturan perhitungan. npm run build memeriksa kompilasi dan tipe.

## Batas versi

Mode lokal ini khusus pembelajaran satu usaha. Belum ada autentikasi dan isolasi beberapa usaha, integrasi Supabase, AI eksternal, resep bahan, pembayaran otomatis, mode offline atau subscription aktif. Jangan membuka server mode lokal ke internet. Perubahan jenis usaha mengubah profil; katalog tetap dapat menampung produk dan layanan.

Website pemasaran sebelumnya dikelola terpisah. Tidak ada perubahan ke hosting pemasaran dari proyek lokal ini.
