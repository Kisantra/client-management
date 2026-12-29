# Phase 2 · Laporan Berkala

Phase 2 sudah mencakup **2.5.9.3, Performa recovery per PJ**. Buka `/laporan` dan pilih **Leads** atau **Konten**. Periode awal mencakup tanggal 1 bulan berjalan hingga hari ini menurut WITA. Rentang pilihan tetap berlaku saat berpindah tab.

| Tahap | Yang bisa dilakukan |
| --- | --- |
| 2.1 | Pilih kartu atau titik grafik untuk membuka rincian, memfilter daftar dan mengekspor CSV sesuai izin. |
| 2.2 | Tetapkan target bulanan dan pantau kemajuan lewat kartu serta grafik Target vs aktual. |
| 2.3.1 dan 2.3.2 | Baca perubahan antarperiode dan proyeksi akhir bulan di Insight. |
| 2.3.3 | Telusuri perjalanan lead, tahap yang menghambat dan hasil per PJ. |
| 2.3.4 | Buka rekomendasi untuk melihat daftar yang perlu ditindaklanjuti. |
| 2.4 | Bandingkan hasil per konten di bawah grafik utama dan buka lead yang membentuk angkanya. |
| 2.5.1 | Ikuti konversi lead sampai hari ke-7, 14, 30, 60 dan 90 sejak masuk, termasuk yang melewati akhir periode. |
| 2.5.2 | Bandingkan median waktu closing dan durasi tiap tahap dengan periode sebelumnya. |
| 2.5.3 | Bandingkan konversi, median waktu closing dan estimasi nilai konversi per channel. |
| 2.5.4 | Bandingkan konversi dan penyelesaian follow-up per PJ, lalu buka jadwal yang terlambat. |
| 2.5.5.1 | Bandingkan jumlah lead tidak lanjut, tingkat kehilangan, dan estimasi nilainya dengan periode sebelumnya. |
| 2.5.5.2 | Urutkan alasan menurut jumlah lead atau estimasi nilai, lalu buka rincian tiap periode. |
| 2.5.5.3 | Cari tahap, channel, PJ, dan layanan dengan jumlah atau persentase kehilangan tertinggi. |
| 2.5.5.4 | Lihat lead yang bisa dihubungi kembali dan atur jadwal langsung dari rincian. |
| 2.5.6.1 | Catat kontak dan telusuri setiap siklus penutupan, perubahan jadwal, pembukaan kembali, dan konversi. |
| 2.5.6.2 | Bandingkan jumlah lead unik, konversi dan estimasi nilai hasil recovery untuk dua periode penutupan. |
| 2.5.6.3 | Lihat proporsi lead yang mencapai setiap tahap recovery dan buka daftar lead yang belum maju ke tahap berikutnya. |
| 2.5.6.4 | Bandingkan recovery per PJ dan urutkan hasil menurut jumlah berhasil, konversi atau estimasi nilai. |
| 2.5.7.1 | Bandingkan median hari sampai kontak, pembukaan kembali, dan keberhasilan serta konversi dalam 7, 14, 30, 60, dan 90 hari sejak ditutup. |
| 2.5.7.2 | Bandingkan hasil recovery menurut channel asal lead lalu buka daftar dan ekspor hasil per periode. |
| 2.5.7.3 | Buka prioritas hari ini untuk mencatat kontak, mengatur jadwal hubungi kembali atau membuat follow-up bagi lead yang kembali aktif. |
| 2.5.7.4 | Temukan perubahan kinerja recovery antarperiode dan buka lead yang perlu ditinjau dari setiap temuan. |
| 2.5.8.1 | Lihat nilai antrean recovery tim dan tangani lima lead teratas langsung dari Dashboard. |
| 2.5.8.2 | Pantau jadwal recovery di Agenda kerja dan Tugas. Terima pengingat PJ dan eskalasi manager di lonceng aplikasi. |
| 2.5.8.3 | Pilih beberapa lead di Prioritas recovery dan jadwalkan tindak lanjut pada tanggal yang sama. |
| 2.5.8.4 | Catat hasil kontak per lead, atur jadwal ulang atau buka kembali lead dengan pilihan membuat follow-up. |
| 2.5.9.1 | Bandingkan hasil setiap upaya kontak recovery dan telusuri lead di kedua periode. |
| 2.5.9.2 | Periksa proporsi jadwal yang ditangani tepat waktu, terlambat, atau belum ditangani. |
| 2.5.9.3 | Bandingkan kepatuhan jadwal, respons kontak dan konversi per PJ, lalu buka rincian kedua periode. |

## Membaca grafik konversi dan waktu closing

Kedua grafik ada di tab **Leads**, di bawah tren dan asal lead. Pilih **Sebulan penuh** untuk melihat kelompok per bulan kalender. Rentang khusus menggunakan periode berurutan dengan jumlah hari yang sama.

**Konversi sejak lead masuk** memakai hingga enam periode. Setiap baris mengelompokkan lead berdasarkan tanggal masuk. Persentase pada tiap kolom adalah jumlah lead yang pertama kali mencapai Deal atau Client Aktif selambatnya pada hari tersebut dibagi seluruh lead dalam baris. Tanggal masuk dihitung sebagai hari ke-0.

- Contohnya, lead yang masuk 28 Desember dan mencapai Deal 5 Januari butuh 8 hari. Di baris Desember lead itu masuk hasil 14 hari dan seterusnya. Kartu Conversion Rate Desember tetap hanya menghitung keberhasilan dalam Desember.
- Tanda **—** berarti setidaknya satu lead belum mencapai usia pengamatan tersebut. **0%** berarti semua lead sudah cukup lama diamati dan belum ada yang berhasil dalam batas waktu itu. Hasil untuk periode berjalan dapat berubah saat ada lead baru.
- Pilih persentase untuk melihat daftar dan filter hasil. **Belum** juga mencakup lead yang berhasil setelah batas hari tersebut. Kolom **Tahap kini** tetap menunjukkan posisi saat ini.

**Median waktu closing** menghitung nilai tengah dari jumlah hari kalender sejak masuk hingga Deal atau Client Aktif pertama. Lead yang belum berhasil tidak masuk median. Waktu menunggu sebelum lead dibuka kembali tetap termasuk selisih kalender menuju closing.

- Durasi tahap memakai selisih dua catatan perpindahan yang berurutan. Beberapa kunjungan yang selesai di tahap yang sama dijumlahkan per lead. Saat lead dibuka lagi pada tahap yang sama, hitungan kunjungan dimulai ulang. Tahap yang terlewat atau masih berjalan tidak menghasilkan durasi. Dua tahap pada tanggal yang sama menghasilkan 0 hari.
- Pengamatan memakai hari ini menurut WITA. Untuk periode berjalan, pembanding mengikuti jumlah hari yang telah berlalu dalam periode itu. Untuk periode yang selesai, pembanding mendapat jumlah hari pengamatan tambahan yang sama setelah akhir periodenya.
- Pilih angka pada kolom saat ini atau sebelumnya untuk memeriksa tanggal batas, median dan daftar lead. Median mengikuti filter channel, PJ dan layanan di seluruh halaman hasil. CSV memuat durasi setiap lead yang sesuai.

## Membandingkan performa channel

Di **Laporan Berkala → Leads**, buka **Performa channel** setelah grafik waktu closing. Setiap lead mengikuti channel masuknya. Batang menunjukkan hasil periode aktif dan garis tegak menandai periode sebelumnya. Kedua kelompok memakai batas pengamatan yang sama dengan grafik waktu closing di atas.

| Pilihan | Urutan dan cara membaca |
| --- | --- |
| Konversi | Persentase tertinggi lebih dulu. Perubahan dari 20% ke 25% berarti naik 5 poin persentase. Perhatikan jumlah lead di bawah angka. |
| Closing | Median hari terpendek lebih dulu. Lead yang belum berhasil tidak masuk median. Angka 0 hari berarti berhasil pada hari masuk. |
| Nilai | Total estimasi nilai lead yang berhasil, dari terbesar ke terkecil. Angka ini belum menunjukkan pembayaran atau laba. |

Pilih angka di salah satu periode untuk membuka daftar lead pada channel tersebut. Filter PJ, layanan dan channel menghitung ulang ringkasan. Pilihan **Berhasil**, **Belum** dan **Semua** menentukan baris yang tampil serta isi ekspor CSV. Kolom **Estimasi nilai konversi (Rp)** di CSV hanya memuat nilai lead yang berhasil sampai batas pengamatan.

Misalnya, lead yang masuk 28 Desember dan mencapai Deal 5 Januari ikut dihitung di Performa channel Desember jika laporan dibuka pada 5 Januari atau sesudahnya. Kartu Conversion Rate dan Kontribusi konten hanya menghitung keberhasilan dalam periode pilihan. **Asal lead** tetap menampilkan volume dan estimasi nilai seluruh lead masuk.

## Membandingkan performa tim

Buka **Laporan Berkala → Leads → Performa tim**. Kedua periode mengikuti **PJ lead saat ini**. Bila tanggung jawab berpindah, riwayat lead ikut berpindah. Lead tanpa penanggung jawab muncul di **Belum ada PJ**. Baris **Semua PJ** menghitung persentase dari jumlah seluruh lead atau jadwal, sehingga tiap lead atau jadwal punya bobot yang sama.

- **Konversi** memakai tanggal masuk lead dan batas pengamatan yang sama dengan Performa channel. Lead yang mencapai Deal lalu Client Aktif dihitung satu kali. Pilih persentase untuk melihat lead yang berhasil. Bila hasilnya 0%, daftar langsung menampilkan semua lead di kelompok itu.
- **Follow-up** memakai tanggal jadwal, termasuk untuk lead lama. Dua jadwal pada lead yang sama dihitung dua kali. Periode berjalan mencakup jadwal hingga hari ini di WITA. Pembanding mencakup jumlah hari yang sama sejak awal periode sebelumnya, paling jauh hingga akhir periode itu.
- Persentase selesai mengikuti **status saat laporan dibuka**. Pekerjaan yang diselesaikan setelah jadwalnya tetap dihitung selesai. Jadwal hari ini yang belum selesai baru termasuk **Terlambat** besok. Pada lead yang sudah ditutup, hanya jadwal selesai yang dipertahankan. Lead yang diarsipkan dikecualikan.
- **Ringkasan** memuat tabel Hasil per PJ sebelumnya. Kolom **Pernah jadi client** hanya mencakup lead yang pernah mencapai Client Aktif. Tab **Konversi** juga menghitung Deal.

Pilih angka di salah satu periode untuk membuka rinciannya. Tautan **terlambat** langsung membuka bagian dari **Belum** yang sudah melewati jadwal. **Semua**, **Selesai**, **Belum** dan **Terlambat** mengubah isi daftar serta CSV. Filter channel, PJ dan layanan juga menghitung ulang persentase. Rincian jadwal mencantumkan cara menghubungi, hasil, tanggal selesai dalam WITA dan nama pelaksana bila tersedia.

## Membaca Lead tidak lanjut

Di **Laporan Berkala → Leads**, panel **Lead tidak lanjut** ada di atas **Perjalanan lead**. Tanggal masuk menentukan kelompok lead. Laporan menghitung setiap lead yang masih berstatus Tidak lanjut satu kali, termasuk lead yang ditutup setelah akhir periode tetapi sebelum batas pengamatan. Lead yang dibuka kembali keluar dari hitungan. Jika ditutup lagi, tanggal dan alasan penutupan terakhir yang berlaku. Lead yang dihapus tidak dihitung.

| Angka | Cara membaca |
| --- | --- |
| Tidak lanjut | Jumlah lead dalam kelompok yang masih ditutup hingga batas pengamatan. |
| Tingkat kehilangan | Jumlah tidak lanjut dibagi semua lead masuk dalam kelompok tersebut. Perubahan dari 25% ke 30% berarti naik 5 poin persentase. |
| Estimasi nilai hilang | Jumlah estimasi nilai yang tercatat pada lead tidak lanjut. Ini ukuran potensi peluang. Pendapatan aktual tidak dihitung. |
| Porsi alasan | **Jumlah lead** membagi jumlah tiap alasan dengan seluruh lead tidak lanjut. **Estimasi nilai** membagi nilai tiap alasan dengan total estimasi nilai hilang. |

Batang menunjukkan porsi pada periode pilihan. Garis tegak menunjukkan porsi sebelumnya. Misalnya, 12 dari 40 lead masuk tidak lanjut. Tingkat kehilangan 30%. Jika 6 dari 12 lead itu hilang kontak, porsi **Hilang kontak** adalah 50%. Tanda **—** muncul saat tidak ada dasar pembanding atau persentase tidak bisa dihitung. Pilihan **Estimasi nilai** muncul jika salah satu periode punya nilai peluang hilang di atas nol.

- Lama pengamatan mengikuti **Performa channel**. Periode berjalan membandingkan hari yang sudah berlalu. Kedua periode memakai status terakhir yang tersimpan. Penutupan yang sudah dibatalkan tidak direkonstruksi dari catatan.
- Kategori mengikuti formulir penutupan lead. Harga dan pilihan kompetitor masih masuk **Ditolak**. Data lama tanpa alasan masuk **Tanpa alasan**, sedangkan kode yang sudah tidak dikenal masuk **Alasan lain**. Bila tanggal tutup kosong, status Tidak lanjut tetap dihitung dan tanggal di rincian tampil **—**.
- Pilih angka total untuk melihat semua alasan, atau pilih angka di baris alasan untuk memeriksa salah satu periode. Filter channel, PJ, dan layanan memperbarui jumlah lead dan estimasi nilai. Jika diizinkan, CSV mencakup seluruh hasil yang sesuai beserta tanggal masuk, tanggal ditutup, tahap terakhir, alasan, nilai, dan batas pengamatan.

## Menemukan titik kehilangan

Di tab **Leads**, lihat **Titik kehilangan** di bawah **Lead tidak lanjut**. Panel ini muncul ketika salah satu periode memiliki lead tidak lanjut. Tanggal masuk, status penutupan, dan batas pengamatan mengikuti ringkasan di atasnya.

| Tampilan | Lead yang dihitung sebagai kehilangan | Pembagi persentase |
| --- | --- | --- |
| Tahap | Lead yang ditutup pada tahap tersebut | Semua lead yang pernah mencapai atau melewati tahap itu hingga batas pengamatan |
| Channel | Lead tidak lanjut dari channel tersebut | Semua lead masuk lewat channel itu |
| PJ | Lead tidak lanjut milik PJ saat ini | Semua lead yang saat ini menjadi tanggung jawab PJ itu, termasuk kelompok **Belum ada PJ** untuk lead tanpa pemilik |
| Layanan | Lead tidak lanjut yang memilih layanan utama tersebut | Semua lead yang memilih layanan utama itu |

Lead yang pernah mencapai Proposal, kembali ke Kontak, lalu ditutup termasuk pembagi kedua tahap. Kehilangan hanya tercatat di Kontak. Satu lead dengan PPN dan PPh Badan dihitung satu kali di Pajak. Jika juga memilih Legal, lead dan nilai estimasinya ikut dihitung di Legal. Jangan menjumlahkan baris layanan untuk menghasilkan total keseluruhan.

- **Jumlah lead** mengurutkan dari jumlah kehilangan terbanyak dan menunjukkan selisih dalam lead. **Persentase** mengurutkan dari tingkat kehilangan tertinggi dan menunjukkan selisih dalam poin persentase. Tahap dimulai dengan jumlah, tiga tampilan lain dengan persentase.
- Bandingkan juga jumlah sampel. Misalnya, 6 dari 40 di Kontak berarti 15%, sedangkan 4 dari 20 di Proposal berarti 20%. Kontak kehilangan lebih banyak lead, tetapi tingkat kehilangan Proposal lebih tinggi.
- Batang menunjukkan periode terpilih. Garis tegak menunjukkan periode sebelumnya. **0%** berarti ada lead dan tidak ada yang hilang. **—** berarti tidak ada lead sebagai pembagi. Estimasi nilai hilang mengikuti periode terpilih.
- Tampilan awal memuat hingga enam kelompok yang mencatat kehilangan pada salah satu periode. **Lihat semua** juga menampilkan kelompok tanpa kehilangan. Pilih angka berpanah untuk membuka daftar yang ditutup di kelompok dan periode itu. Filter tambahan dan ekspor CSV tetap mengikuti kelompok yang dipilih.

## Peluang hubungi kembali

Di **Laporan Berkala → Leads → Lead tidak lanjut**, pilih salah satu kelompok di bawah ringkasan atau buka **Lihat semua**. Periode menyaring **tanggal masuk**. Daftar ini memakai **jadwal terkini** dan tanggal hari ini di WITA, termasuk ketika kamu memilih periode lama. Perbandingan antarperiode di atas tetap memakai batas pengamatan masing-masing.

Hanya lead yang masih ditutup dengan alasan **Belum butuh sekarang** yang masuk daftar. Setiap lead dihitung satu kali. Jumlah dan estimasi nilai ketiga kelompok jika dijumlahkan sama dengan baris alasan tersebut pada periode terpilih.

| Kelompok | Tanggal hubungi kembali |
| --- | --- |
| Sudah waktunya | Hari ini atau sudah lewat. Tanggal terlama tampil pertama. |
| Terjadwal | Setelah hari ini. Jadwal terdekat tampil pertama. |
| Tanpa jadwal | Tanggal masih kosong. Estimasi nilai terbesar tampil pertama. |

- Klik nama perusahaan untuk membuka detail lead. Periksa kontak terakhir, PJ, dan layanan. Filter channel, PJ, dan layanan berlaku juga untuk ekspor CSV. Ekspor memerlukan izin **Kelola Laporan**.
- Dengan izin **Kelola Leads**, pilih **Atur jadwal** atau **Ubah jadwal**, pilih tanggal setelah hari ini, lalu **Simpan jadwal**. Jika pengguna lain telah mengubah tanggal atau membuka kembali lead, muat ulang daftar sebelum melanjutkan.
- Lead tetap di arsip. Pengingat [Smart Follow-up](phase-1.md) mengikuti tanggal terbaru dan ditujukan kepada akun PJ yang aktif dan memiliki akses Leads. Menjadwalkan tidak mengirim pesan ke calon client. Saat lead dibuka lagi, jadwal dihapus dan lead keluar dari daftar.

## Riwayat dan hasil recovery

Di **Peluang hubungi kembali**, pengguna dengan izin **Kelola Leads** dapat memilih **Catat kontak** untuk mencatat hasil hari ini (WITA) dan [memilih langkah berikutnya](#hasil-kontak-dan-tindak-lanjut-recovery). Sistem menerima satu konfirmasi per jadwal dan menolak penyimpanan ulang dari tab yang sudah kedaluwarsa.

Di **Hasil recovery** setelah **Titik kehilangan**, periode memakai **tanggal penutupan** dengan alasan **Belum butuh sekarang**. Jadi lead yang masuk September dan ditutup Desember termasuk hasil Desember. Daftar kerja di atas tetap memakai tanggal masuk dan hanya memuat lead yang masih ditutup.

| Angka | Cara menghitung |
| --- | --- |
| Peluang recovery | Lead unik dengan penutupan yang memenuhi syarat pada periode tersebut, termasuk yang kemudian kembali aktif. |
| Ditindaklanjuti | Lead yang sudah dihubungi atau dibuka kembali. Jika keduanya terjadi, lead tetap dihitung sekali. |
| Dihubungi kembali | Lead dengan kontak yang dicatat langsung atau hasil follow-up yang mencatat respons setelah dibuka kembali. Jadwal, pengingat, dan panggilan tanpa jawaban saja tidak dihitung. |
| Kembali aktif | Lead yang pernah dibuka kembali dari penutupan tersebut. Pembukaan kembali tidak otomatis membuktikan ada kontak. |
| Deal & Client Aktif | Lead yang mencapai salah satu tahap tersebut setelah dibuka kembali. Pembukaan kembali di tahap yang sudah bertanda tangan tidak menghasilkan konversi baru. |
| Konversi recovery | Lead berhasil dibagi total peluang pada periode itu. Tanpa peluang, angka persentase ditampilkan sebagai tanda pisah. Perubahan dihitung dalam poin persentase. |
| Estimasi berhasil | Nilai lead ketika mencapai konversi pertama yang memenuhi syarat. Perubahan nilai berikutnya dan perpindahan Deal ke Client Aktif tidak menambah angka ini. |

Satu lead dihitung paling banyak sekali per metrik pada setiap periode, sekalipun beberapa kali ditutup pada hari yang sama. Setiap penutupan memulai siklus tersendiri. Closing pada siklus lain dengan alasan Ditolak atau Hilang kontak tidak dikaitkan ke peluang lama. Periode terpilih diamati hingga hari ini, periode sebelumnya mendapat waktu pengamatan yang setara. Lead yang dihapus berada di luar laporan sampai dipulihkan.

Pilih angka di salah satu kolom, lalu buka **Riwayat recovery** di baris perusahaan untuk melihat tanggal, perubahan jadwal dan hasil yang termasuk periode itu. Nama pelaku memerlukan akses Aktivitas. Ekspor CSV mengikuti kelompok, periode dan filter aktif pada semua halaman. Rincian dan CSV dibatasi oleh tanggal pengamatan yang sama.

Migrasi menyimpan penutupan yang masih ada beserta jadwal yang tersedia. Riwayat lama yang sudah terhapus saat pembukaan kembali tidak direka dari teks catatan. Penutupan tanpa tanggal tidak dapat dimasukkan ke periode tertentu. Pengujian tersedia di [RecoveryPerformanceTest.php](../tests/Feature/RecoveryPerformanceTest.php).

### Funnel dan hasil per PJ

**Funnel** terbuka lebih dulu. Panjang batang menunjukkan persentase dari seluruh peluang periode pilihan. Garis tegak menunjukkan persentase periode sebelumnya dengan penyebutnya sendiri. Misalnya, dari 10 peluang, 6 ditindaklanjuti, 4 kembali aktif, dan 2 berhasil. Persentase tahap terakhir adalah 20%.

Tautan di bawah grafik membuka tiga kelompok yang belum berhasil pada periode pilihan. Setiap lead hanya masuk satu kelompok berdasarkan tahap terjauh yang pernah dicapai sampai batas pengamatan.

| Kelompok | Contoh di atas |
| --- | --- |
| Belum ditindaklanjuti | 4 lead tanpa catatan kontak maupun pembukaan kembali |
| Dihubungi, belum aktif | 2 lead dengan kontak tercatat yang belum pernah dibuka kembali |
| Aktif, belum berhasil | 2 lead yang pernah dibuka kembali dan belum mencapai Deal atau Client Aktif |

**Per PJ** mengelompokkan lead menurut nama PJ saat penutupan pertama yang memenuhi syarat dalam masing-masing periode. Jika lead berpindah PJ atau ditutup beberapa kali pada periode itu, seluruh hasilnya tetap masuk ke PJ awal. Nama kosong masuk ke **Belum ada PJ**. Untuk penutupan lama yang dipindahkan saat migrasi, PJ yang tersedia adalah PJ saat migrasi. Perubahan sebelumnya mungkin belum terekam.

- Urutan awal mengikuti jumlah berhasil pada periode pilihan. Gunakan menu urutan untuk membandingkan konversi atau estimasi nilai. Baca konversi bersama jumlah peluang masing-masing PJ. Angka nol menunjukkan ada peluang dengan hasil nol. Tanda pisah berarti PJ tersebut tidak memiliki peluang pada periode itu.
- Buka angka per PJ untuk melihat lead sesuai PJ awal dan periodenya. Saat pemilik berubah, rincian memperlihatkan **PJ awal** dan **PJ kini**. Filter tambahan mencakup channel dan layanan. Di rincian umum dari Funnel, filter PJ mengikuti pemilik saat ini.
- CSV mencantumkan PJ saat ini, PJ saat penutupan pertama, status tindak lanjut dan riwayat. Perhitungan tahap dan urutan PJ diuji di [report-insights.test.mjs](../tests/js/report-insights.test.mjs).

### Waktu recovery

Di **Hasil recovery → Waktu**, tanggal penutupan pertama karena **Belum butuh sekarang** dalam periode yang dipilih adalah hari ke-0. Satu lead menyumbang paling banyak satu hasil per tahap. Jika lead ditutup lagi karena alasan yang sama dalam periode itu, hitungan hari tetap dimulai dari penutupan pertama. Hanya aktivitas yang terkait dengan siklus penutupan yang memenuhi syarat yang dihitung.

- **Median waktu recovery** menunjukkan nilai tengah hari kalender hingga kontak tercatat pertama, pembukaan kembali pertama, atau Deal maupun Client Aktif pertama. Setiap median hanya memakai lead yang mencapai tahap tersebut hingga batas pengamatan. Pembukaan kembali tanpa catatan kontak tetap dihitung pada tahap kembali aktif. Pilih angka untuk melihat tanggal dan durasi setiap lead. Median dihitung ulang saat filter berubah.
- **Konversi sejak ditutup** membagi jumlah lead yang berhasil paling lambat pada hari ke-7, 14, 30, 60, atau 90 dengan seluruh peluang di periode tersebut. Hasil pada batas tertentu tersedia setelah seluruh lead pada kolom itu cukup lama diamati. Periode sebelumnya mendapat waktu pengamatan yang setara. Tanda pisah berarti data belum tersedia. Angka 0% berarti pengamatan sudah cukup dan tidak ada yang berhasil dalam batas waktu itu.
- Misalnya, lead ditutup 1 September lalu mencapai Deal pada 9 September. Lead itu masuk **Belum** saat batasnya 7 hari dan **Berhasil** saat batasnya 14 hari. Pilih persentase untuk membuka **Berhasil**, **Belum**, atau **Semua**. Filter channel, PJ dan layanan memengaruhi penyebut. Pilihan hasil hanya mengubah daftar dan CSV.
- Rincian dan CSV membatasi riwayat serta estimasi nilai hingga tanggal pengamatan masing-masing lead. CSV memuat hari menuju tiap tahap yang tercapai. Kolom **Status kini** tetap menunjukkan keadaan lead saat ini.

### Recovery per channel

Buka **Hasil recovery → Per channel** untuk membandingkan peluang, kontak, pembukaan kembali, keberhasilan, konversi, dan estimasi nilai. Pengelompokan mengikuti channel asal yang tersimpan pada lead di CRM. Jika asal dikoreksi, hasil periode lama juga mengikuti koreksi itu. Cara tim menghubungi kembali lead tidak mengubah asalnya.

Urutan awal mengikuti persentase konversi tertinggi. Bandingkan juga jumlah peluang tiap channel. Pilih **Jumlah berhasil** atau **Estimasi nilai** untuk mengubah urutan. Batang tetap menunjukkan konversi, dengan garis tegak untuk periode sebelumnya. Channel yang hanya ada pada satu periode tetap tampil. Pilih angka berpanah untuk membuka rincian dan mengekspor CSV dengan filter yang sama.

### Prioritas recovery

Buka **Leads → Hasil recovery → Prioritas hari ini**. Angka pada tombol mencakup semua periode agar jadwal yang terlambat dari bulan lalu tetap terlihat. Pilih **Periode laporan** untuk membatasi daftar menurut tanggal penutupan terakhir. Kedua pilihan memakai kondisi lead hari ini menurut WITA.

Setiap lead muncul satu kali jika alasan penutupan terakhirnya **Belum butuh sekarang** dan masih perlu ditindaklanjuti. Lead yang dihapus, sudah Deal atau Client Aktif, atau memiliki jadwal hubungi kembali setelah hari ini tidak masuk daftar.

| Urutan | Kapan lead muncul |
| --- | --- |
| 1. Jatuh tempo | Jadwal sudah lewat atau hari ini dan kontak untuk jadwal itu belum dicatat. Tanggal terlama muncul dulu. |
| 2. Aktif tanpa follow-up | Lead sudah dibuka kembali dan tidak punya follow-up yang belum selesai. |
| 3. Dihubungi, belum aktif | Kontak sudah dicatat untuk jadwal terakhir dan lead masih di arsip. |
| 4. Tanpa jadwal | Lead masih di arsip tanpa jadwal atau catatan kontak pada siklus terakhir. |

Jika prioritas sama, estimasi nilai terbesar muncul dulu, diikuti lead tanpa riwayat kontak lalu yang paling lama belum dihubungi. Pilih **Nilai tertinggi** untuk mendahulukan nilai di seluruh kelompok. Jumlah lead dan estimasi nilai mengikuti pilihan kelompok dan filter channel, PJ serta layanan. **Ekspor CSV** memerlukan izin **Kelola Laporan** dan mengikuti urutan serta filter pada semua halaman.

Dengan izin **Kelola Leads**, pilih **Catat kontak** setelah menghubungi lead, **Atur jadwal** atau **Ubah jadwal** untuk tanggal setelah hari ini, atau **Jadwalkan** untuk membuat follow-up mulai hari ini bagi lead aktif. Daftar diperbarui setelah disimpan. Tindakan ini tidak mengirim pesan ke calon client.

### Insight recovery dan rekomendasi tindakan

Di **Leads → Hasil recovery**, pilih tampilan yang ingin dievaluasi. **Insight recovery** membandingkan periode penutupan pilihan dengan periode sebelumnya, mengikuti batas pengamatan masing-masing. Pilih **lainnya** untuk melihat hingga tiga perubahan pada tampilan tersebut.

| Tampilan | Yang dibandingkan | Hasil saat diklik |
| --- | --- | --- |
| Funnel | Persentase yang ditindaklanjuti dari seluruh peluang, kembali aktif dari yang ditindaklanjuti, atau berhasil dari yang kembali aktif. | Saat turun, periksa lead yang belum mencapai tahap berikutnya. Saat naik, pelajari lead yang mencapainya. |
| Waktu | Median hari sejak penutupan pertama hingga kontak, kembali aktif atau berhasil. Semakin singkat semakin baik. | Telusuri durasi dan riwayat lead yang membentuk median. |
| Per PJ | Konversi dari seluruh peluang milik PJ saat penutupan pertama. | Saat turun, tinjau seluruh peluang PJ tersebut. Saat naik, lihat yang berhasil. |
| Per channel | Konversi dari seluruh peluang pada channel asal. | Saat turun, tinjau seluruh peluang channel tersebut. Saat naik, lihat yang berhasil. |

Sebagai contoh, 6 dari 12 lead yang ditindaklanjuti kembali aktif (50%). Sebelumnya 12 dari 16 lead kembali aktif (75%). Insight menunjukkan penurunan **25 poin persentase**. Pilih **Tinjau 6 lead belum aktif** untuk memeriksa riwayatnya. Persentase pada grafik Funnel tetap memakai seluruh peluang sebagai penyebut.

Setiap perbandingan memerlukan minimal lima lead pada kedua periode di tahap atau kelompok yang dinilai. Untuk median, batas ini berlaku pada jumlah lead yang mencapai tahap tersebut. Angka yang tetap, sampel kecil dan periode tanpa pembanding tidak menghasilkan insight. Angka dasar tetap bisa dibuka dari grafik atau tabel. Penurunan kinerja muncul lebih dulu, diurutkan dari perubahan terbesar. Jika selisih sama, kelompok dengan lebih banyak lead pada periode pilihan didahulukan.

**Saran hari ini** memakai kelompok pertama yang masih punya pekerjaan di **Prioritas hari ini** dari semua periode. Baris ini memisahkan jadwal yang sudah terlambat dari yang jatuh tempo hari ini dan menampilkan estimasi nilai kelompok. Pilih baris untuk membuka daftar yang sesuai. Setelah tindakan disimpan, saran ikut diperbarui. Jika tidak ada pekerjaan, baris ini hilang. Izin melihat, mengubah dan mengekspor tetap mengikuti pengaturan tim.

### Recovery tim di Dashboard

**Recovery tim** mengikuti urutan **Prioritas hari ini** untuk seluruh tim dari semua periode. Panel muncul bila ada pekerjaan dan akun punya akses Leads. Tiga angka di atas menunjukkan jadwal terlambat, jadwal hari ini, serta lead kembali aktif tanpa follow-up terbuka. Jumlah lead dan estimasi nilai mencakup seluruh antrean, termasuk yang sudah dihubungi tetapi belum aktif dan yang belum punya jadwal.

Panel menampilkan lima lead teratas. Pilih nama perusahaan untuk membuka detailnya. Akun dengan izin **Kelola Leads** bisa mencatat kontak, mengatur ulang jadwal, atau menjadwalkan follow-up. **Catat kontak** menyimpan aktivitas yang sudah dilakukan tanpa mengirim pesan ke lead. Akun dengan akses Laporan dapat memilih **Lihat semua** untuk membuka antrean lengkap.

### Pengingat recovery dan Agenda kerja

Pilih **Recovery lead** di **Agenda kerja** atau **Tugas** dengan akses Tugas dan Leads. **Tugas saya** mengikuti PJ lead. **Tim** juga memuat lead yang belum punya PJ. Agenda membaca kondisi terbaru tanpa membuat tugas manual tambahan.

- Lead yang ditutup karena **Belum butuh sekarang** dan memiliki jadwal muncul di **Mendatang**, **Hari ini**, atau **Terlambat**. Pencatatan kontak mengakhiri pengingat jadwal itu. Mengubah tanggal memindahkan pengingat ke jadwal baru.
- Lead yang kembali aktif tanpa follow-up terbuka muncul di **Hari ini** sampai dijadwalkan. Setelah itu agenda menampilkan follow-up biasa sesuai tanggal yang dipilih.
- Lonceng aplikasi mengingatkan PJ sehari sebelum dan pada hari jadwal. Manager menerima eskalasi mulai hari kedua keterlambatan. Untuk lead kembali aktif tanpa follow-up, PJ mendapat satu pengingat per siklus penutupan. Pengingat memakai WITA dan hanya ditujukan kepada akun aktif dengan akses Leads.

Lihat [cara menjalankan scheduler](phase-1.md) dan [pengujian agenda serta notifikasi](../tests/Feature/SmartFollowUpTest.php).

### Jadwal massal di Prioritas recovery

Buka **Laporan Berkala → Leads → Hasil recovery → Prioritas hari ini** atau **Dashboard → Recovery tim → Lihat semua**. Fitur ini memerlukan akses **Lihat Laporan** dan **Kelola Leads**.

1. Atur filter dan urutan, lalu pilih **Jadwal massal**. Centang nama yang ingin ditangani atau gunakan **Pilih halaman ini** untuk mencentang semua lead yang terlihat, maksimal 20. Berpindah halaman atau mengubah filter, kelompok, cakupan, atau urutan menghapus pilihan.
2. Pilih **Jadwalkan**. Periksa nama, PJ, dan jadwal sebelumnya. Gunakan **Ubah pilihan** untuk kembali ke daftar.
3. Pilih satu tanggal untuk semua lead. Lead arsip mendapat jadwal hubungi kembali paling cepat besok dan tetap di arsip. Lead aktif mendapat tugas follow-up baru melalui cara kontak yang dipilih. Jika seluruh pilihan aktif, tanggal hari ini juga diperbolehkan. Batas tanggal mengikuti WITA.
4. Simpan jadwal. Agenda dan daftar prioritas mengikuti perubahan. Penjadwalan mempertahankan PJ setiap lead, tidak mencatat kontak dan tidak mengirim pesan ke lead.

**Ekspor CSV** mencakup semua hasil filter dan disembunyikan selama mode pilih aktif. Pilih **Batal** untuk kembali ke tindakan per lead dan ekspor sesuai izin.

Jika salah satu lead berubah siklus, sudah dijadwalkan, dihapus atau tidak lagi memenuhi syarat, tidak ada jadwal dalam pilihan itu yang disimpan. Pilih **Muat ulang daftar** dan periksa pilihan lagi. Pengujian tersedia di [RecoveryPerformanceTest.php](../tests/Feature/RecoveryPerformanceTest.php).

### Hasil kontak dan tindak lanjut recovery

Pilih **Catat kontak** dari **Recovery tim**, **Agenda kerja**, **Prioritas recovery**, atau **Peluang hubungi kembali**. Pilih cara menghubungi dan hasilnya. Catatan opsional hingga 500 karakter tampil di riwayat detail lead. Riwayat recovery di laporan dan CSV memuat cara dan hasil kontak tanpa isi catatan. Aplikasi tidak mengirim pesan ke lead.

| Langkah | Dampak saat disimpan |
| --- | --- |
| **Simpan saja** | Lead tetap di arsip dan pengingat jadwal itu berhenti. |
| **Hubungi lagi** | Lead tetap di arsip dan mendapat jadwal baru setelah hari ini. Sesuaikan tanggal yang disarankan dengan kesepakatan bersama lead. |
| **Buka kembali** | Lead kembali ke tahap terakhir. Hitungan waktu tahap dimulai lagi dan jadwal arsip dihapus. Centang **Jadwalkan follow-up** untuk memilih cara dan tanggal mulai hari ini. Tanpa follow-up terbuka, lead muncul di **Aktif tanpa follow-up**. |

**Tidak ada jawaban** memerlukan jadwal percobaan berikutnya. Saran awal dua hari lagi mengikuti [konfigurasi follow-up](../config/followups.php). Percobaan tersebut dicatat tanpa mengubah kontak terakhir atau menambah angka **Dihubungi kembali**. Untuk **Ditolak**, tombol **Akhiri recovery** mengubah alasan arsip menjadi Ditolak dan menghapus jadwal. Riwayat tetap menyimpan penutupan awal karena Belum butuh sekarang.

Hasil kontak dan langkah berikutnya disimpan bersama. Jika jadwal berubah di tab lain, pilih **Muat ulang** dan periksa data terbaru. Jika follow-up dengan tanggal dan cara yang sama sudah terbuka, ubah pilihan atau buka kembali tanpa membuat tugas tambahan.

Pada lingkungan lain, jalankan `php artisan migrate` untuk menambahkan [kolom hasil dan catatan](../database/migrations/2026_12_29_010000_add_recovery_contact_results.php). Riwayat lama tetap tersedia tanpa hasil rekaan.

### Aktivitas recovery

Buka **Laporan Berkala → Leads → Aktivitas recovery**, tepat di bawah **Hasil recovery**. Panel ini mencakup pekerjaan untuk lead yang ditutup karena **Belum butuh sekarang**, termasuk penutupan sebelum periode laporan. Pilih batang atau angka berpanah untuk melihat perusahaan, tanggal dan hasil. Angka di kolom pembanding membuka rincian periode sebelumnya. Filter channel, PJ saat ini dan layanan juga berlaku untuk **Ekspor CSV** sesuai izin. Catatan privat tetap di detail lead.

**Hasil kontak** menghitung setiap upaya pada tanggal kontak (WITA). Bila satu lead ditelepon dua kali, ada dua baris. Hasil terbanyak tampil lebih dulu. Pilih **Lihat semua** untuk membuka kategori lainnya. Kontak lama tanpa hasil terstruktur masuk **Hasil belum tercatat**. Respons follow-up biasa setelah lead kembali aktif tetap masuk riwayatnya.

**Kepatuhan jadwal** membagi jumlah jadwal yang ditangani tepat waktu dengan seluruh jadwal recovery yang jatuh tempo pada periode tersebut. Jadwal hari ini ikut dihitung. Jadwal mendatang belum masuk. Saat tidak ada jadwal jatuh tempo, persentase tampil sebagai **—**.

| Status | Cara menghitung |
| --- | --- |
| Tepat waktu | Ada upaya kontak sebelum atau pada tanggal jatuh tempo. |
| Ditangani terlambat | Upaya pertama untuk jadwal itu terjadi sesudah jatuh tempo dan masih dalam batas pengamatan. |
| Belum ditangani | Tidak ada upaya untuk jadwal itu hingga batas pengamatan, termasuk bila jadwal dipindah atau lead dibuka kembali pada atau setelah jatuh tempo tanpa kontak. |

Jika jadwal dipindah atau lead dibuka kembali **sebelum** jatuh tempo tanpa kontak, jadwal lama dibatalkan. Setiap upaya hanya dapat memenuhi satu jadwal. Pada periode berjalan, pembanding mengikuti jumlah hari yang telah berlalu. Untuk periode yang telah selesai, kedua kelompok jadwal mendapat waktu pengamatan tambahan yang sama agar upaya terlambat bisa tercatat.

Contoh untuk satu lead yang dijadwalkan 3 Desember. Tim menelepon tanggal 3 tanpa jawaban, lalu membuat jadwal baru tanggal 5. Lead menjawab pada tanggal 6 dan tertarik. Grafik mencatat dua upaya, satu **Tidak ada jawaban** dan satu **Tertarik**. Dari dua jadwal, satu tepat waktu dan satu terlambat, sehingga kepatuhan **50%**. Di funnel, hanya kontak dengan jawaban yang menambah **Dihubungi kembali**. Jika kepatuhan periode sebelumnya 40%, kenaikannya **10 poin persentase**.

### Performa recovery per PJ

Di **Aktivitas recovery**, pilih **Per PJ**. Urutan awal mendahulukan PJ dengan jadwal belum ditangani terbanyak pada periode pilihan. Pilih jumlah di bawah nama untuk membuka jadwal tersebut. Gunakan pilihan urutan untuk membandingkan persentase tertinggi. Jika persentasenya sama, kelompok dengan jumlah data lebih banyak muncul lebih dulu.

| Ukuran | Cara menghitung | PJ yang mendapat hitungan |
| --- | --- | --- |
| Tepat waktu | Upaya tepat waktu dibagi semua jadwal jatuh tempo dalam periode | PJ pada saat jadwal ditetapkan |
| Terjawab | Kontak yang mendapat jawaban dibagi semua upaya pada tanggal kontak dalam periode | PJ pada saat upaya dicatat |
| Konversi | Lead yang mencapai Deal atau Client Aktif dibagi lead unik yang ditutup karena Belum butuh sekarang dalam periode | PJ saat penutupan pertama yang memenuhi syarat, sama dengan **Hasil recovery → Per PJ** |

Misalnya Sari menjadwalkan satu lead, lalu Bayu mengambil alih dan menelepon tepat waktu. Jika tidak ada jawaban, jadwal Sari tetap tepat waktu dan Bayu mencatat satu upaya dengan nol jawaban. Kontak lama yang tercatat sebagai dihubungi tetap masuk jumlah terjawab, meskipun kategorinya belum tersedia. Respons follow-up biasa setelah lead kembali aktif tidak masuk hitungan upaya recovery.

Nama PJ mengikuti riwayat lead. Perpindahan PJ tidak mengubah hitungan sebelumnya. Data tanpa nama masuk **Belum ada PJ**. Tanda **—** menunjukkan tidak ada data untuk ukuran tersebut. Angka **0%** berarti ada data tetapi belum ada hasil yang memenuhi ukuran itu.

Pilih persentase di kolom **Kini** atau **Sebelumnya** untuk menelusuri seluruh jadwal, upaya, atau lead pembentuk persentase tersebut. PJ historis tetap dipilih saat memfilter channel dan layanan. Bila PJ berubah, rincian memperlihatkan nama saat kejadian dan nama saat ini. Ekspor mengikuti izin dan filter yang sama.

## Mencocokkan kontribusi dengan ringkasan

Pilih konten kalender di bagian **Asal lead** saat membuat atau mengubah lead. Laporan memakai tautan tersebut agar judul yang sama tetap terpisah. Satu konten yang tayang di beberapa channel hanya mendapat satu hitungan untuk setiap lead.

Contoh untuk laporan Desember dengan empat lead baru dari satu konten yang dijadwalkan pada November. Dua lead mencapai Deal pada Desember, lalu salah satunya menjadi Client Aktif. Satu lead lain baru mencapai Deal pada Januari. Hasil Desember tetap **2 dari 4 lead atau 50%**. Estimasi nilai konversi menjumlahkan nilai kedua lead yang berhasil pada Desember. Pembayaran aktual tidak dicatat di angka ini.

- Jumlahkan semua baris konten dan **Belum ditautkan** untuk mencocokkan total **Lead masuk**. Ringkasan di atas peringkat hanya mencakup lead tertaut.
- Untuk mencocokkan **Conversion Rate**, bagi total berhasil dari seluruh baris dengan total lead masuk. Kartu **Deal & Client Aktif** juga mencakup lead dari periode lebih awal sehingga angkanya bisa berbeda.
- Buka baris konten, pilih **Berhasil**, **Belum** atau **Semua**, lalu filter berdasarkan channel, PJ atau layanan. CSV dari panel mengikuti pilihan ini dan menyertakan ID serta judul konten jika tersedia.

Rincian perilaku halaman ada di [panduan Laporan Berkala](../.impeccable/surfaces/resources-js-pages-report-tsx.md). Pengujian perhitungan dan ekspor ada di [ReportTest.php](../tests/Feature/ReportTest.php).
