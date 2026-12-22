---
version: 1
slug: "resources-js-pages-report-tsx"
primary_target: "resources/js/pages/report.tsx"
related_targets: ["resources/js/components/report"]
---

# Laporan Berkala

## Lingkup dan tujuan

Halaman `/laporan` memakai mode **Operate** dalam desain Lembut Kisantra. Tim pemasaran internal mengevaluasi **Leads** dan **Konten** di dua tab terpisah. Apa yang berubah sejak periode sebelumnya, kapan perubahan itu terjadi, dan berapa kontribusi tiap channel?

## Periode dan tindakan

- Halaman dibuka di Leads, dari tanggal 1 bulan berjalan hingga hari ini menurut WITA. Rentang tetap sama saat berpindah tab.
- Pilih rentang cepat atau tanggal di kalender, lalu tekan **Terapkan**. Kedua tanggal ikut dihitung. Rentang khusus dibandingkan dengan jumlah hari yang sama tepat sebelumnya. **Sebulan penuh** dan **Seminggu penuh** langsung membuka periode kalender yang memuat tanggal awal.
- Panah menggeser periode. Tanggal pembanding terlihat di dekat tab. Menu **Ekspor** mengikuti tab dan periode aktif. Pengguna dengan izin ekspor dapat mencetak, menyimpan PDF, atau mengunduh CSV berisi lead masuk atau konten terjadwal.

## Membaca hasil

Grafik kecil di tiap kartu merangkum enam periode dari kiri ke kanan. Pilih kartu lalu buka **6 periode** untuk melihat rentang tanggal, nilai, dan perubahan dari satu periode ke periode berikutnya. Jika nilai sebelumnya nol, gunakan selisih angka tanpa persentase.

Kenaikan pada metrik Lead masuk, Deal & Client Aktif, Conversion Rate, Estimasi nilai, dan Sudah tayang dinilai membaik. Untuk keterlambatan, angka yang lebih rendah berarti membaik. Jumlah konten terjadwal dan menunggu tayang menunjukkan beban kerja sehingga keterangannya cukup bertambah, berkurang, atau tetap.

Di desktop, pemilih tanggal, deretan metrik, tren, dan rincian per channel terlihat bersama. Di ponsel, ringkasan menjadi dua kolom dan rincian mengikuti grafik.

Memilih metrik langsung mengubah grafik di bawahnya. Batang hijau kebiruan menunjukkan periode aktif dan garis putus-putus menunjukkan pembanding. Arahkan penunjuk, sentuh grafik, atau gunakan tombol panah untuk membaca tanggal dan nilai lengkap kedua periode. Untuk satu hari, dua batang mendatar memperlihatkan perbandingan langsung.

- **Leads** menampilkan empat kartu. **Deal & Client Aktif** menghitung setiap lead sekali per periode pada tanggal pertama masuk salah satu tahap itu, termasuk lead lama. **Conversion Rate** menghitung persentase lead yang masuk dan mencapai salah satu tahap itu dalam periode yang sama. Grafik mengikuti tanggal masuk. Selisih ditampilkan dalam poin persentase. Tanpa lead masuk, tampilkan tanda pisah. Jika ada lead masuk dan belum ada yang berhasil, tampilkan 0%.
- **Asal lead** dapat dilihat menurut jumlah atau nilai. Persentase client aktif menunjukkan bagian dari lead yang masuk pada periode itu dan kini berstatus Client aktif. Perjalanan lead dan hasil per PJ mengikuti kelompok lead yang masuk pada periode itu.
- **Konten** membedakan konten yang dijadwalkan, sudah tayang, menunggu tayang, dan terlambat. Ringkasan menghitung satu konten sekali. Rincian produksi menghitungnya di setiap channel penerbit dan bisa dialihkan ke PJ. WhatsApp hanya muncul sebagai asal lead.

Jika kedua periode kosong, pertahankan ringkasan dan tawarkan pilihan untuk melihat periode sebelumnya, membuka Leads, atau memeriksa kalender sesuai tab aktif.

## Status

Tinjauan selesai. Tidak ada keputusan desain yang tertunda untuk halaman ini.
