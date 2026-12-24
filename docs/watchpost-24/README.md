# Memulihkan Brief Harian dari berita yang sudah tersimpan

**Watchpost #24** mencatat kode keluar 1 dari jadwal `news:collect --brief`. Laporan penjadwal tidak menyertakan keluaran perintah. Penyebab kegagalan di server belum bisa dipastikan. Pengujian lokal menemukan masalah pada saat tim menjalankan ulang perintah itu di hari yang sama.

## Apa yang terjadi

Setiap pukul 06.00 WITA, aplikasi menyimpan berita pilihan sebelum menyusun topik dan ide untuk tim konten. Jika penyusunan brief gagal, **Berita Terbaru** sudah berisi berita hari ini, sementara **Brief Harian** belum punya edisi baru. Sebelumnya, bila pencarian berikutnya berhasil tanpa menghasilkan pilihan baru, perintah berhenti dengan kode 0 meski brief masih kosong.

[CollectNews](../../app/Console/Commands/CollectNews.php) kini memeriksa apakah ada berita yang dipilih pada tanggal WITA hari ini. Jika ada dan pencarian serta penilaian selesai tanpa kendala, perintah dengan opsi `--brief` meneruskan hasil [news:brief](../../app/Console/Commands/GenerateNewsBrief.php). Bila penyusunan masih gagal, kode keluar tetap 1. Bila brief sudah ada, perintah mempertahankan edisi dan ide yang sudah diambil.

Tidak ada jadwal baru. Pengambilan berita tanpa `--brief`, pratinjau `--dry-run`, dan pagi tanpa berita pilihan hari ini tidak memicu penyusunan dari arsip. Pengulangan `news:collect --brief` tetap melakukan pencarian dan penilaian. Untuk mengulang penyusunan saja, gunakan `php artisan news:brief` pada hari yang sama.

## Bukti pengujian

Semua gambar berasal dari aplikasi lokal di Orca dengan data contoh. Layanan berita dan penyusunan brief memakai respons simulasi.

| Langkah | Berita | Brief | Ide dalam brief | Kode keluar |
|---|---:|---:|---:|---:|
| Penyusunan awal menerima jawaban yang belum selesai | 2 | 0 | 0 | 1 |
| Ulang tanpa pilihan baru di versi lama | 2 | 0 | 0 | 0 |
| Ulang tanpa pilihan baru setelah perbaikan | 2 | 1 | 2 | 0 |
| Ulang setelah satu ide masuk ke Ide Konten | 2 | 1 | 2 | 0 |

**Sebelum perbaikan.** Dua berita sudah tersedia, tetapi brief masih kosong meski pengulangan dinyatakan berhasil.

![Berita Terbaru menampilkan dua pilihan pagi ini](berita.png)

![Brief Harian belum memiliki edisi](sebelum.png)

**Sesudah perbaikan.** Satu edisi berisi dua topik dan dua ide. Setelah memilih **Jadikan ide** dan mengulang perintah, pemeriksaan database menunjukkan tepat satu ide di daftar kerja dan satu tautan ke ide tersebut.

![Brief Harian menampilkan dua topik dan dua ide](sesudah.png)

## Pemeriksaan setelah rilis

1. Jalankan [tes Brief Harian](../../tests/Feature/NewsBriefTest.php) dengan `php artisan test tests/Feature/NewsBriefTest.php` pada database pengujian terpisah. Tes menggunakan tanggal WITA yang sudah berganti saat UTC masih hari sebelumnya.
2. Setelah jadwal berikutnya, bandingkan tanggal di **Berita Terbaru** dan **Brief Harian**. Pastikan sumber topik sesuai dengan pilihan hari itu.
3. Jika perintah gagal, periksa keluaran perintah dan log aplikasi sebelum mencoba lagi. Kegagalan pencarian atau penilaian tetap perlu ditangani. Pembuatan brief baru dapat memakai layanan berbayar.
