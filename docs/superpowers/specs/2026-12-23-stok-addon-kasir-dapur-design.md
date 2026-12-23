# Stok, ganti makanan, dan add-on (FE internal, bagian 2)

Tanggal: 2026-12-23. Status: disetujui di percakapan. Lanjutan dari `2026-12-23-login-karyawan-design.md`.

## Tujuan
Kasir tahu ada makanan yang habis sebelum menerima uang dan bisa langsung menggantinya. Dapur melihat add-on. Admin mengatur stok dan add-on dengan angka yang benar.

## Pendekatan
1. **Dipilih: editor isi pesanan di halaman scan.** Kasir tidak pindah halaman, dan seluruh isi baru dikirim sekali.
2. Ganti per item langsung ke server. Lebih sederhana, tapi BE meminta seluruh isi pesanan dan pesanan bisa tersimpan setengah jadi.

## Perilaku
- **Cek pesanan:** pesanan kasir yang belum dibayar menampilkan sisa stok per item. Bila ada yang tidak tersedia, tombol terima uang mati sampai isinya diganti atau stoknya dicek ulang.
- **Ganti makanan:** ubah jumlah, ganti menu, ubah pilihan dan catatan, hapus, atau tambah. Menu dan add-on yang sudah ada di pesanan memakai harga saat dipesan. Angka di editor hanya perkiraan, yang ditagih adalah `amount_due` dari BE.
- **Add-on** tampil di cek pesanan, detail pesanan, dan antrean dapur.
- **Stok:** kolom "Ditahan" (pesanan QRIS yang belum dibayar). Stok minimal = terjual + ditahan.
- **Add-on (admin):** menyalakan atau mematikan add-on di cabangnya. **Super Admin** juga membuat, mengubah, dan menghapus grup. Pilihan yang akan terhapus disebutkan dan harus disetujui dulu.
- **BE:** `StaffOrder.items[].addons[]` memuat `addon_id`, supaya pilihan lama bisa dikirim balik.

## Di luar cakupan
Nomor meja, waiting list, dan urutan grup add-on.

## Tes
Playwright dengan API tiruan, lalu satu kali alur nyata ke BE salinan dengan SQLite.
