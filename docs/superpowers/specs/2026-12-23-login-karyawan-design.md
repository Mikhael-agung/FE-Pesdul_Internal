# Login karyawan dan hak akses baru (FE internal, bagian 1)

Tanggal: 2026-12-23. Status: disetujui di percakapan. Bagian 2 (stok saat scan, ganti makanan, add-on, kolom ditahan) menyusul.

## Tujuan
BE sudah memakai akun per karyawan, Super Admin, dan banyak cabang. Aplikasi internal masih memakai PIN saja, jadi tidak bisa login. Bagian ini membuatnya bisa dipakai lagi.

## Pendekatan
1. **Dipilih: sesuaikan aplikasi yang ada.** Tampilan keypad dan kerangka halaman dipertahankan.
2. Kerjakan seluruh tahap 5 SaaS sekaligus. Lebih lengkap, tapi kasir dan dapur menunggu lebih lama.

## Perilaku
- **Login** di `/{slug}/login`. Slug dikirim sebagai `X-Company` dan diingat di perangkat. `/`, `/pin`, dan halaman lain tanpa sesi diarahkan ke login slug terakhir, bawaan `pesdul`.
- **Karyawan:** kode karyawan lalu PIN, lewat keypad atau keyboard. **Super Admin:** email dan password.
- **PIN pertama:** selama `must_change_pin` true, semua halaman diarahkan ke `/pin-baru`. PIN baru 6 digit, aturan lainnya diperiksa BE.
- **Sesi** menyimpan data karyawan dari BE. Sesi versi lama (hanya role) dianggap belum login.
- **Super Admin** masuk ke halaman admin dan memilih cabang (`X-Branch`). Ganti cabang memuat ulang isi halaman dan membuang isian yang belum disimpan. Bila hanya ada satu cabang, cabang itu dipilih otomatis. Stok meminta cabang dipilih dulu.
- **Menu:** Super Admin mengubah menu, kategori, dan status aktif. Admin hanya mengatur dijual atau tidak di cabangnya (`PUT /internal/menus/{id}/availability`).
- **Scan:** `POST /internal/orders/lookup`.
- **Log:** menampilkan nama karyawan dan nama aktivitas yang baru.

## Di luar cakupan
Kelola karyawan, cabang, meja, waiting list, branding, daftar usaha, ganti PIN sukarela, dan ganti password.

## Tes
Playwright dengan API tiruan sesuai kontrak baru, lalu satu kali alur nyata ke BE salinan dengan SQLite.
