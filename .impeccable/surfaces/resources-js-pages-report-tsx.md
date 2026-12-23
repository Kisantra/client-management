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

Grafik kecil di tiap kartu merangkum enam periode dari kiri ke kanan. **6 periode** menampilkan tanggal, nilai, dan perubahan metrik terpilih. Jika nilai sebelumnya nol, gunakan selisih angka tanpa persentase.

Kenaikan pada metrik Lead masuk, Deal & Client Aktif, Conversion Rate, Estimasi nilai, dan Sudah tayang dinilai membaik. Untuk keterlambatan, angka yang lebih rendah berarti membaik. Jumlah konten terjadwal dan menunggu tayang menunjukkan beban kerja sehingga keterangannya cukup bertambah, berkurang, atau tetap.

Di desktop, pemilih tanggal, deretan metrik, tren, dan rincian per channel terlihat bersama. Di ponsel, ringkasan menjadi dua kolom dan rincian mengikuti grafik.

Pada grafik tren, batang hijau kebiruan menunjukkan periode aktif dan garis putus-putus menunjukkan pembanding. Untuk satu hari, dua batang mendatar memperlihatkan perbandingan langsung.

- **Leads** menampilkan empat kartu. **Deal & Client Aktif** menghitung setiap lead sekali per periode pada tanggal pertama masuk salah satu tahap itu, termasuk lead lama. **Conversion Rate** menghitung persentase lead yang masuk dan mencapai salah satu tahap itu dalam periode yang sama. Grafik mengikuti tanggal masuk. Selisih ditampilkan dalam poin persentase. Tanpa lead masuk, tampilkan tanda pisah. Jika ada lead masuk dan belum ada yang berhasil, tampilkan 0%.
- **Asal lead** dapat dilihat menurut jumlah atau nilai. Persentase client aktif menunjukkan bagian dari lead yang masuk pada periode itu dan kini berstatus Client aktif. Perjalanan lead dan hasil per PJ mengikuti kelompok lead yang masuk pada periode itu.
- **Konten** membedakan konten yang dijadwalkan, sudah tayang, menunggu tayang, dan terlambat. Ringkasan menghitung satu konten sekali. Rincian produksi menghitungnya di setiap channel penerbit dan bisa dialihkan ke PJ. WhatsApp hanya muncul sebagai asal lead.

Jika kedua periode kosong, pertahankan ringkasan dan tawarkan pilihan untuk melihat periode sebelumnya, membuka Leads, atau memeriksa kalender sesuai tab aktif.

## Insight

Setelah periode dimulai, baris **Insight** muncul di bawah kartu metrik jika ada perubahan, proyeksi, atau hambatan perjalanan lead. Pilih **Lihat detail** untuk membuka rinciannya di tempat.

- **Perubahan periode** membandingkan metrik yang memiliki nilai di kedua periode. Hanya angka yang berubah yang tampil, dengan urutan penurunan kinerja, perbaikan, lalu perubahan beban kerja. Selisih konversi memakai poin persentase. Metrik lain memakai persentase jika nilai sebelumnya minimal lima dan satuan asli jika kurang dari lima. Pilih baris untuk membuka rincian periode aktif.
- **Proyeksi akhir bulan** berlaku untuk metrik dengan target jika rentang dimulai tanggal 1 bulan berjalan dan berakhir pada bulan yang sama. Data dihitung hingga akhir rentang atau hari ini menurut WITA, mana yang lebih awal. Angka proyeksi tersedia mulai hari ketiga dan hilang saat data mencakup sebulan penuh.
- Untuk jumlah dan nilai rupiah, kalikan rata-rata harian termasuk hari tanpa aktivitas dengan jumlah hari dalam bulan, lalu bulatkan. Konversi dan ketepatan jadwal diasumsikan tetap pada persentase kumulatif terakhir. Tanpa penyebut, tampilkan tanda pisah. **Capaian** menunjukkan proyeksi sebagai persentase dari target. Pilih baris proyeksi untuk melihat grafik **Target vs aktual**.
- Di tab Leads, **Mandek terbanyak** dan **Tidak lanjut terbanyak** tetap muncul meski tidak ada perubahan atau proyeksi. Pilih tahap untuk membuka daftar lead terkait.

## Rekomendasi (fase 2.3.4)

Di panel **Insight**, **Rekomendasi** menampilkan hingga tiga tindakan sesuai tab dan periode aktif. Tindakan paling mendesak beserta alasannya langsung terlihat. Lead mandek dan konten terlambat mendapat prioritas. Pilih **1 lainnya** atau **2 lainnya** untuk melihat saran lain. Jika tidak ada saran, bagian ini tidak muncul.

Pilih baris untuk membuka daftar lead atau konten dengan filter yang sesuai, misalnya lead yang belum terkonversi dari channel tertentu. Rincian mengikuti rentang aktif kecuali jika saran menyebut hari ini atau periode lalu. Baris berikon grafik membuka **Target vs aktual** untuk metrik terkait.

## Perjalanan lead (fase 2.3.3)

Laporan mengikuti lead yang masuk pada periode pilihan hingga hari ini, termasuk perkembangan setelah periode berakhir.

- **Alur** menghitung setiap lead sekali di tiap tahap sampai tahap tertinggi yang pernah dicapai, meski kemudian mundur. Batang menunjukkan persentase dari seluruh lead masuk.
- **Lanjut** menunjukkan persentase lead yang mencapai tahap berikutnya dari semua yang mencapai tahap pada baris itu. **Belum lanjut** menghitung sisanya, termasuk lead aktif dan yang berhenti. Tanpa penyebut atau tahap berikutnya, kedua kolom menampilkan tanda pisah.
- **Hambatan** mengelompokkan lead menurut tahap saat ini. **Mandek** mencakup lead **Aktif** yang sudah melewati batas hari di samping nama tahap. Client aktif tidak memiliki batas ini. **Tidak lanjut** hanya menghitung lead yang sudah ditutup.
- Jika beberapa tahap memiliki jumlah tertinggi yang sama dan lebih dari nol, sorot semuanya untuk masing-masing kategori **Belum lanjut**, **Mandek**, dan **Tidak lanjut**.
- Pilih tahap atau angka berpanah untuk melihat lead terkait. Persentase **Lanjut** membuka daftar yang mencapai tahap berikutnya. Tiap baris membuka lead asli di tab baru. Jika diizinkan, **Ekspor CSV** mengunduh seluruh daftar sesuai kelompok dan filter aktif.

## Target bulanan

- Di atas kartu, **Target bulanan** membuka pengaturan tim untuk satu bulan kalender. Admin, Direktur, dan Manager dengan izin Kelola Laporan bisa menyimpan atau mengosongkan setiap target. Panah bulan di pengaturan tidak mengubah tanggal laporan. Simpan atau urungkan perubahan sebelum berpindah bulan.
- Progres tampil jika rentang dimulai tanggal 1 dan berakhir pada bulan yang sama. Angka aktual dibandingkan dengan target sebulan penuh. Kartu menampilkan sisa atau kelebihan, termasuk selisih poin untuk persentase. Batang berhenti di ujung saat target terlampaui dan persentase tetap menunjukkan pencapaian sebenarnya.
- Jika satu sampai tiga metrik Leads punya target, progresnya berbagi satu baris di bawah kartu dan tersusun vertikal di ponsel. Memilih progres membuka rincian metrik yang sama. Jika keempatnya punya target, progres tampil langsung di setiap kartu.
- Pada Konten, target jumlah tayang dan ketepatan jadwal berada di bawah ringkasan. Ketepatan jadwal menghitung konten yang tayang pada atau sebelum tanggal terjadwal, dibagi jumlah konten dengan tanggal tayang tercatat ditambah konten belum tayang yang melewati jadwal. Tanpa penyebut, pencapaian belum bisa dinilai.

## Grafik Target vs aktual

- Jika tersedia, grafik membuka metrik pertama yang memiliki target. Pilih metrik lain dari judul grafik atau pilih **Tren harian** untuk melihat batang per tanggal. Metrik tanpa target tetap memiliki grafik tren biasa.
- Garis hijau menunjukkan hasil kumulatif hingga tanggal yang dipilih, paling jauh sampai hari ini. Garis biru putus-putus mengikuti target sampai akhir bulan. Jumlah dan nilai rupiah dibagi merata menurut hari kalender, dibulatkan ke satuan terdekat. Persentase memakai ambang bulanan yang tetap. Garis titik-titik menunjukkan hari ke-n pada periode pembanding. Jika tanggal itu tidak tersedia, tandanya berupa garis pendek.
- Conversion Rate mengikuti tanggal masuk lead dan hasil konversinya selama periode laporan. Konten mengikuti tanggal di kalender. Kedua persentase dihitung ulang dari jumlah kumulatif.
- Geser atau ketuk grafik untuk membaca angka pada suatu tanggal. Tombol panah, Home, dan End juga memilih tanggal. Escape kembali ke hasil terakhir. Angka dengan panah kecil membuka daftar dari awal periode sampai tanggal tersebut. Ketepatan jadwal hanya menampilkan hasil perhitungan.

## Menelusuri angka

- Memilih kartu langsung memperbarui grafik dan membuka panel rincian di sisi kanan. Di ponsel, panel memenuhi layar. Saat panel ditutup, grafik tetap menampilkan metrik pilihan.
- Klik batang tren atau titik pembanding untuk membuka rincian tanggal tersebut. Dengan papan ketik, pilih tanggal memakai tombol panah lalu tekan **Enter** untuk periode aktif atau **Shift+Enter** untuk pembanding. Tiap baris di **6 periode** membuka rincian periode tersebut.
- **Conversion Rate** membuka tab **Berhasil**. Beralih ke **Belum** atau **Semua** mengubah daftar tanpa mengubah persentase. Tanggal pada grafik menyaring lead menurut tanggal masuk. Konversi tetap dihitung hingga akhir periode laporan yang dipilih.
- **Filter** membuka pilihan channel dan PJ, serta layanan untuk lead. Pilihan langsung terlihat saat masuk dari channel atau PJ tertentu. Jumlah filter aktif tetap terlihat jika kontrol ditutup.
- Pilih asal lead, tahap, PJ, atau baris produksi untuk menelusuri kelompok terkait. Tiap baris membuka lead atau konten asli di tab baru. Jika diizinkan, **Ekspor CSV** mengunduh seluruh hasil sesuai filter dan pilihan konversi.

## Status

Tinjauan selesai. Tidak ada keputusan desain yang tertunda untuk halaman ini.
