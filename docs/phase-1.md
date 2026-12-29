# Operasional Phase 1

## Menjalankan lingkungan lokal

Gunakan `composer dev` dari direktori proyek setelah dependensi dan database lokal siap. Perintah ini menjalankan server, Vite, Reverb, antrean dan scheduler. Hentikan proses pengembangan lama terlebih dahulu agar port dan jadwal tidak dipakai dua kali.

Untuk sesi lokal ini, `composer dev` menonaktifkan pengambilan berita terjadwal dan heartbeat Watchpost. Pengaturan itu hanya berlaku pada proses yang dijalankan oleh perintah tersebut. Jika konfigurasi pernah di-cache di lokal, jalankan `php artisan config:clear` sebelum memulai sesi.

Untuk memeriksa jadwal yang sama dari terminal terpisah, jalankan `NEWS_SCHEDULED=false WATCHPOST_HEARTBEAT=false php artisan schedule:list --timezone=Asia/Makassar`.

| Proses | Waktu WITA | Hasil |
| --- | --- | --- |
| `followups:remind` | Setiap jam mulai 07.00 sampai 23.00 | PJ diingatkan sehari sebelum jadwal. Manager mendapat eskalasi mulai hari kedua keterlambatan. Untuk recovery, PJ juga diingatkan pada tanggal hubungi kembali dan saat lead kembali aktif tanpa follow-up. |
| `leads:remind-stalled` | Setiap hari pukul 08.00 | PJ mendapat peringatan ketika lead aktif melewati batas waktu tahapnya. |

Atur selang hari di [config/followups.php](../config/followups.php). Setelah jeda operasional, eskalasi dan jadwal hubungi kembali yang masih berlaku diproses pada putaran berikutnya. Pengingat H-1 yang sudah lewat tidak dikirim terlambat. Penerima harus aktif dan punya akses ke Leads.

Setiap penerima mendapat satu notifikasi per tahap pengingat dan tanggal hubungi kembali. Setelah kontak dicatat, jadwal itu tidak memicu pengingat atau eskalasi lagi. Untuk lead kembali aktif tanpa follow-up, PJ diingatkan sekali per siklus penutupan. Lihat [Recovery tim dan Agenda kerja](phase-2.md#recovery-tim-di-dashboard).

## Pemeriksaan sebelum rilis

1. Jalankan `composer ci:check` dan `npm run build:ssr`. Jika PHPStan menghentikan pemeriksaan sebelum tes berjalan, jalankan juga `php artisan test` dengan database pengujian terpisah.
2. Cadangkan database dan penyimpanan lampiran. Uji migrasi pada salinan database dan periksa `php artisan migrate:status`. Pastikan migrasi hasil follow-up, indeks identitas dan perlindungan data client telah dijalankan.
3. Pastikan ada satu pemicu scheduler di server. [deploy.sh](../deploy.sh) me-restart antrean, Reverb dan SSR. Periksa cron atau layanan scheduler secara terpisah. Jika memakai cron, jalankan `php artisan schedule:run` dari direktori aplikasi setiap menit sebagai pengguna situs. Periksa zona waktu dengan `php artisan schedule:list --timezone=Asia/Makassar` dan kegagalan antrean dengan `php artisan queue:failed`.
4. Gunakan akun uji di staging untuk memeriksa alur berikut. Jalankan pengujian pengingat pada database terisolasi karena perintah membuat notifikasi bagi semua penerima yang memenuhi syarat.

## Uji alur di staging

- Buat lead dengan identitas yang mirip. Periksa peringatan duplikat. Catat hasil follow-up dan jadwal berikutnya. Cocokkan agenda dengan riwayat lead dan pastikan kanal serta tanggal yang sama tidak bisa dijadwalkan dua kali.
- Siapkan satu follow-up untuk besok, satu yang terlambat dua hari, dan satu lead mandek. Jalankan `php artisan followups:remind` serta `php artisan leads:remind-stalled` masing-masing dua kali. Pastikan jumlah notifikasi stabil pada putaran kedua dan notifikasi muncul di browser tanpa memuat ulang halaman.
- Cari pemberitahuan lewat lonceng. Hapus client uji yang boleh dihapus, pastikan tautannya hilang, lalu pulihkan dari **Client terhapus**. Periksa riwayat, lampiran, dan status baca sebelumnya.
- Periksa akun tanpa role melalui dashboard dan URL modul langsung. Akun tersebut hanya dapat melihat dashboard kosong dan pengaturan akun. Tetapkan role **Staf** secara eksplisit bila diperlukan. Pastikan serah terima ditolak jika penerima tidak punya akses ke salah satu modul pekerjaan.
