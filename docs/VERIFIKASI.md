# Hasil pemeriksaan versi lokal

- Build produksi Next.js dan pemeriksaan TypeScript (`tsc --noEmit`) berhasil tanpa galat.
- 12 pengujian domain, error handling, dan integrasi database SQLite (termasuk satuan, barcode unik, dan paket contoh per jenis usaha) berhasil melalui `npm test`.
- Browser (desktop 1280×800 & mobile 390×844, tema Gelap & Terang): seluruh 7 tab diverifikasi (Dashboard dengan chart 7 hari & toggle tema, Kasir dengan scan SKU/barcode Enter/filter kategori/diskon/catatan/uang pas/struk langsung, Katalog dengan satuan/barcode/stok awal/muat produk contoh/atur stok langsung/hapus-arsip, Persediaan dengan opname & riwayat pergerakan stok, Riwayat dengan filter & refund, Laporan & insight dengan filter periode/produk terlaris/daftar & hapus pengeluaran/ekspor CSV, serta Pengaturan profil, pajak, struk & backup JSON).
- Pengujian browser menggunakan database sementara terisolasi (`LABA_DATA_DIR`); data pengguna tidak tercemar data uji.
- Origin asing ditolak pada operasi POST `/api`.

## Cara mulai belajar

1. Buka `README.md`.
2. Baca `docs/ALUR-KODE.md` untuk alur permintaan dan data.
3. Jalankan `JALANKAN-LABA.cmd`, lalu buka http://127.0.0.1:3000.
4. Praktikkan contoh di `docs/PRESENTASI.md`.
5. Jalankan `npm test` untuk melihat pemeriksaan perhitungan dan database.

## Tahap berikutnya

Hubungkan Supabase dan login sesuai `docs/SUPABASE.md`. Mode lokal saat ini belum memakai autentikasi, isolasi beberapa usaha, AI eksternal, resep bahan, atau pembayaran otomatis.
