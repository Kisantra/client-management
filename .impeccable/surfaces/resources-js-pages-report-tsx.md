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
- **Asal lead** dapat dilihat menurut jumlah atau nilai. Persentase client aktif menunjukkan bagian dari lead yang masuk pada periode itu dan kini berstatus Client aktif. **Perjalanan lead** dan **Ringkasan** di panel **Performa tim** mengikuti kelompok lead yang masuk pada periode itu.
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

## Konversi sejak lead masuk dan median waktu closing (fase 2.5.1 dan 2.5.2)

Hanya di tab **Leads**, kedua panel muncul setelah grafik utama dan sebelum **Kontribusi konten**. Keduanya berdampingan di layar lebar jika ada minimal empat baris periode. Di ponsel, konversi tampil di atas median.

- **Konversi sejak lead masuk** mengelompokkan lead dari enam periode laporan menurut tanggal masuk. Baris dimulai dari periode pertama yang berisi lead. Tiap kolom menunjukkan persentase lead yang pertama kali mencapai Deal atau Client Aktif hingga hari ke-7, 14, 30, 60, atau 90, termasuk setelah periode berakhir. Tanggal masuk adalah hari ke-0.
- Semakin pekat warna hijau kebiruan, semakin tinggi persentasenya. Tanda pisah berarti lead terakhir di baris itu belum mencapai batas hari tersebut. **0%** berarti waktu pengamatan sudah cukup dan belum ada yang berhasil hingga batas itu. Periode kosong bertuliskan **Tidak ada lead masuk**.
- **Median waktu closing** menunjukkan nilai tengah jumlah hari sejak lead masuk hingga pertama kali mencapai Deal atau Client Aktif. Hanya lead yang berhasil yang dihitung. Jika periode aktif baru memasuki hari ke-10, pengamatan periode sebelumnya juga berhenti pada hari ke-10. Jika periode aktif sudah berakhir, kedua periode mendapat jumlah hari pengamatan tambahan yang sama.
- **Median per tahap** memakai total waktu tiap lead selama kunjungan yang sudah selesai di tahap itu. Batang hijau kebiruan menunjukkan periode aktif dan garis tegak menunjukkan pembanding. Tanda pisah berarti belum ada durasi tercatat. Perpindahan pada hari yang sama bernilai 0 hari.
- Pilih periode untuk melihat semua lead masuk, persentase untuk melihat yang berhasil hingga batas hari itu (**Semua** jika 0%), atau median untuk melihat lead penyusunnya. Rincian menampilkan tanggal dan durasi yang tersedia. Jika diizinkan, **Ekspor CSV** mengikuti batas pengamatan dan filter aktif.

## Performa channel (fase 2.5.3)

Di tab **Leads**, peringkat setelah **Median waktu closing** memakai batas pengamatan yang sama untuk kedua periode. Setiap channel yang menerima lead di salah satu periode ikut tampil.

- **Konversi** menempatkan channel dengan persentase keberhasilan tertinggi di urutan pertama. Lead dianggap berhasil saat mencapai Deal atau Client Aktif. Pilih **Closing** untuk mengurutkan dari median waktu tersingkat atau **Nilai** dari total estimasi nilai tertinggi untuk lead yang berhasil.
- Urutan dan batang hijau kebiruan mengikuti metrik pilihan pada periode aktif. Garis tegak menandai hasil periode sebelumnya.
- Jika ada lead masuk tetapi belum ada yang berhasil, konversi **0%**, nilai **Rp 0**, dan median berupa tanda pisah. **0 hari** berarti closing pada hari masuk. Tanpa lead masuk, semua metrik periode itu bertanda pisah.
- Pilih angka di salah satu periode untuk melihat lead **Berhasil** dari channel tersebut, atau **Semua** jika belum ada yang berhasil. Gunakan **Filter** untuk mempersempit daftar. Jika diizinkan, **Ekspor CSV** mengikuti filter dan batas pengamatan periode pilihan.

## Performa tim (fase 2.5.4)

Di tab **Leads**, kedua periode mengikuti **PJ lead saat ini**. Tiap persentase disertai jumlah dan totalnya. Batang hijau kebiruan menunjukkan periode aktif, garis tegak menunjukkan pembanding. Tanda pisah berarti tidak ada lead atau jadwal yang bisa dihitung. **Semua PJ** memakai total seluruh tim.

- **Konversi** menghitung lead masuk yang mencapai Deal atau Client Aktif dengan batas pengamatan yang sama seperti **Performa channel**. Pilih angka di salah satu periode untuk melihat lead **Berhasil**, atau **Semua** jika hasilnya 0%.
- **Follow-up** menghitung persentase jadwal yang sudah selesai saat laporan dibuka. Setiap jadwal dihitung terpisah, termasuk untuk lead lama. Periode berjalan mencakup jadwal hingga hari ini di WITA. Pembanding memakai jumlah hari yang sama dari awal periode sebelumnya, tanpa melewati akhir periode itu.
- Pilih angka untuk melihat semua jadwal pada periode itu. Pilih angka merah **terlambat** untuk melihat jadwal yang sudah lewat dan belum selesai. Rincian menampilkan tanggal selesai dalam WITA dan nama pelaksana bila tersedia. Filter channel, PJ, dan layanan menghitung ulang persentase. Jika diizinkan, **Ekspor CSV** mengikuti periode, filter, dan status pilihan.
- **Ringkasan** memuat tabel **Hasil per PJ** sebelumnya. **Pernah jadi client** hanya menghitung lead yang pernah mencapai Client Aktif.

## Kontribusi konten (fase 2.4)

Di tab **Leads** dan **Konten**, peringkat di bawah grafik utama mengikuti tanggal masuk lead. Tautan `content_id` menghubungkan lead dengan satu konten kalender, termasuk konten yang dijadwalkan sebelum periode laporan.

- **Berhasil** menghitung lead yang masuk dan mencapai Deal atau Client Aktif dalam periode yang sama. **Konversi** menunjukkan persentase yang berhasil dari seluruh lead untuk konten itu. **Nilai** menjumlahkan estimasi nilai lead yang berhasil. Laporan ini tidak menghitung pendapatan aktual.
- Lima konten teratas diurutkan dari jumlah **Berhasil** terbesar. Pilih **Lead masuk** atau **Nilai** untuk mengubah urutan. Di desktop, batang pada kolom pilihan membandingkan tiap konten dengan angka tertinggi. **Belum ditautkan** tampil terpisah di bawah peringkat.
- Pilih baris konten untuk melihat lead yang berhasil. Jika belum ada yang berhasil atau jika memilih **Belum ditautkan**, panel menampilkan semua lead dalam kelompok itu. Jika diizinkan, **Buka konten** membuka entri kalender di tab baru.

## Lead tidak lanjut (fase 2.5.5.1 dan 2.5.5.2)

Di tab **Leads**, ringkasan dan peringkat alasan tampil berdampingan di atas **Perjalanan lead**. Di ponsel, ringkasan tampil lebih dulu. Kedua periode memakai lama pengamatan yang sama seperti **Performa channel**.

- **Ringkasan** membandingkan jumlah lead masuk yang masih berstatus **Tidak lanjut** hingga batas pengamatan, persentasenya dari seluruh lead masuk, dan **Estimasi nilai hilang**. Lead yang dibuka kembali keluar dari hitungan.
- Pilih **Jumlah lead** atau **Estimasi nilai** untuk mengurutkan alasan dari angka terbesar pada periode aktif. Batang hijau kebiruan menunjukkan porsi tiap alasan dari total jumlah atau nilai lead tidak lanjut pada periode itu. Garis tegak menandai porsi sebelumnya.
- Pilih batang untuk membuka rincian periode aktif, atau periode sebelumnya jika alasan itu hanya muncul di sana. Pilih angka pada kolom periode untuk melihat semua alasan di ringkasan atau satu alasan di peringkat. **Filter** menyaring daftar menurut channel, PJ, dan layanan. Jika diizinkan, **Ekspor CSV** mengikuti periode, alasan, dan filter pilihan.
- Jika belum ada lead yang ditutup, panel hanya menampilkan jumlah per periode, misalnya **0 dari 4 lead** atau **Belum ada lead**. Tanpa lead masuk di kedua periode, panel tidak muncul.

## Titik kehilangan (fase 2.5.5.3)

Di tab **Leads**, panel ini muncul di bawah **Lead tidak lanjut** jika ada kehilangan di salah satu periode. Batas pengamatan mengikuti ringkasan di atasnya.

- **Tahap** membandingkan jumlah lead yang ditutup di tiap tahap dengan seluruh lead yang pernah mencapai atau melewati tahap itu. **Channel** memakai semua lead yang masuk lewat channel tersebut. **PJ** mengikuti penanggung jawab saat ini. **Layanan** menghitung setiap lead sekali per layanan utama yang dipilih, sehingga jumlah antarbaris bisa melebihi total lead.
- Pilih **Jumlah lead** atau **Persentase** untuk mengurutkan dari angka tertinggi pada periode aktif. **Tahap** dimulai dengan jumlah, tiga tampilan lain dengan persentase. Angka tebal dan selisih dalam lead atau poin persentase mengikuti pilihan ini. **0%** berarti tidak ada kehilangan. Tanda pisah berarti tidak ada lead sebagai pembagi.
- Batang hijau kebiruan menunjukkan periode aktif dan garis tegak menandai pembanding. Di desktop, perubahan dan estimasi nilai hilang periode aktif punya kolom sendiri. Di ponsel, keduanya tampil di bawah nama kelompok. Angka kedua periode tetap berdampingan dengan batang di bawahnya.
- Awalnya tampil hingga enam kelompok dengan kehilangan. **Lihat semua** menyertakan kelompok tanpa kehilangan. Pilih angka berpanah untuk melihat lead tidak lanjut di kelompok dan periode tersebut. Jika diizinkan, **Ekspor CSV** mengikuti kelompok, periode, dan filter aktif.

## Peluang hubungi kembali (fase 2.5.5.4)

Di bagian bawah **Lead tidak lanjut**, periode pilihan menyaring tanggal masuk lead yang masih ditutup dengan alasan **Belum butuh sekarang**. Kelompok mengikuti jadwal terkini dan tanggal hari ini di WITA, termasuk untuk periode lama.

- **Sudah waktunya** mencakup jadwal hari ini atau yang sudah lewat. **Terjadwal** berarti setelah hari ini. **Tanpa jadwal** berarti tanggal belum diisi. Ketiganya tampil berdampingan di layar lebar dan bertumpuk di ponsel. Jika ada lead yang sudah waktunya dihubungi, latar hijau kebiruan menyorot kelompok itu.
- Pilih kelompok yang berisi lead atau **Lihat semua** untuk memeriksa kontak terakhir dan jadwal tiap lead. Dengan izin **Kelola Laporan**, **Ekspor CSV** mengikuti kelompok dan filter channel, PJ, serta layanan.
- Tanpa izin **Kelola Leads**, jadwal hanya bisa dibaca. Dengan izin ini, pilih **Atur jadwal** atau **Ubah jadwal** di baris lead, pilih tanggal setelah hari ini, lalu **Simpan jadwal**. Lead tetap di arsip.

## Riwayat dan hasil recovery (fase 2.5.6.1 dan 2.5.6.2)

Di bawah **Titik kehilangan**, **Hasil recovery** mengelompokkan lead menurut **tanggal penutupan** dengan alasan **Belum butuh sekarang**. Kedua periode mendapat waktu pengamatan yang sama. Tiap lead dihitung sekali per metrik per periode, meski ditutup beberapa kali.

- **Konversi recovery** menunjukkan persentase peluang yang mencapai Deal atau Client Aktif setelah dibuka kembali. **Estimasi berhasil** menjumlahkan nilai tiap lead saat konversi pertama dalam siklus yang memenuhi syarat. Kedua angka tampil dalam warna hijau kebiruan di kiri tabel pada desktop dan di atasnya pada ponsel.
- Pilih angka berpanah di salah satu kolom periode, lalu buka **Riwayat recovery** di baris perusahaan untuk menelusuri penutupan, perubahan jadwal, kontak, pembukaan kembali, dan konversi. Nama pelaksana hanya terlihat dengan akses **Aktivitas**. Dengan izin **Kelola Laporan**, **Ekspor CSV** mengikuti kelompok, periode, batas pengamatan, dan filter aktif.
- **Peluang hubungi kembali** tetap mengikuti **tanggal masuk** dan jadwal terkini. Dengan izin **Kelola Leads**, pilih **Catat kontak** di baris lead, pilih cara menghubungi, lalu **Simpan kontak**. Formulir mencatat kontak yang sudah dilakukan hari ini (WITA) tanpa mengirim pesan, mengubah jadwal, atau membuka kembali lead.

## Funnel dan hasil recovery per PJ (fase 2.5.6.3 dan 2.5.6.4)

Di **Hasil recovery**, **Funnel** terbuka lebih dulu. Batang hijau kebiruan menunjukkan periode pilihan dan garis tegak menandai periode sebelumnya. Legenda di bawah kedua tampilan memuat rentang tanggal penutupan masing-masing periode dan batas pengamatan jika berbeda dari tanggal akhir.

- **Funnel** menyandingkan jumlah lead dan persentase dari seluruh peluang di tiap periode. Lead yang dihubungi atau dibuka kembali masuk tahap **Ditindaklanjuti**. Tiap lead dihitung sekali meski keduanya terjadi. **Dihubungi kembali** tampil terpisah karena lead bisa **Kembali aktif** tanpa catatan kontak.
- Tautan di bawah grafik membuka lead periode pilihan menurut tahap terjauh. Setiap lead yang belum berhasil masuk satu kelompok, yaitu **Belum ditindaklanjuti**, **Dihubungi, belum aktif**, atau **Aktif, belum berhasil**.
- **Per PJ** memakai PJ saat penutupan pertama dengan alasan **Belum butuh sekarang** di tiap periode. Urutan awal mengikuti **Jumlah berhasil**. Pilih **Konversi** atau **Estimasi nilai** untuk mengubah urutan. Batang tetap menunjukkan konversi. Di ponsel, angka kedua periode berdampingan di bawah nama PJ.
- Pilih angka berpanah untuk melihat lead pada tahap dan periode tersebut. Jika PJ berubah, rincian menampilkan **PJ awal** dan **PJ kini**. Rincian per PJ mempertahankan PJ awal saat disaring menurut channel atau layanan. Dengan izin **Kelola Laporan**, **Ekspor CSV** mengikuti kelompok, periode, batas pengamatan, dan filter aktif.

## Waktu recovery dan hasil per channel (fase 2.5.7.1 dan 2.5.7.2)

Di **Leads → Hasil recovery → Waktu**, penutupan pertama karena **Belum butuh sekarang** di tiap periode menjadi hari ke-0. Median dan konversi tampil berdampingan di layar lebar. Di ponsel, median tampil lebih dulu dan angka kedua periode tetap berdampingan.

- **Median waktu recovery** menghitung hari hingga kontak pertama, pembukaan kembali pertama, atau keberhasilan pertama. Tiap median hanya mencakup lead yang mencapai tahap itu. **0 hari** berarti pada hari penutupan. Pilih median untuk memeriksa durasi tiap lead.
- **Konversi sejak ditutup** menunjukkan persentase peluang yang berhasil hingga hari ke-7, 14, 30, 60, atau 90. Tanda pisah berarti data belum tersedia atau waktu pengamatan belum cukup untuk semua lead. Pilih persentase untuk melihat **Berhasil**. Jika belum ada yang berhasil hingga batas itu, **0%** membuka **Semua**.
- **Per channel** mengurutkan channel asal lead di CRM dari **Konversi** tertinggi pada periode aktif. Pilih **Jumlah berhasil** atau **Estimasi nilai** untuk mengubah urutan. Batang hijau kebiruan tetap menunjukkan konversi dan garis tegak menandai pembanding. Periode tanpa peluang bertanda pisah.
- Pilih angka berpanah untuk melihat lead sesuai tahap, channel, dan periode. Dengan izin **Kelola Laporan**, **Ekspor CSV** mengikuti batas pengamatan dan filter aktif.

## Prioritas recovery (fase 2.5.7.3)

Di **Leads → Hasil recovery**, pilih **Prioritas hari ini** untuk melihat urutan lead yang perlu ditindaklanjuti hari ini (WITA). Setiap lead hanya muncul sekali dan alasan penutupan terakhirnya harus **Belum butuh sekarang**. **Semua periode** terpilih saat panel dibuka agar jadwal lama tetap terlihat. Pilih **Periode laporan** untuk menyaring berdasarkan tanggal penutupan terakhir.

- **Jatuh tempo** mendahulukan jadwal terlama. Berikutnya **Aktif tanpa follow-up**, **Dihubungi, belum aktif**, lalu **Tanpa jadwal**. Hanya jadwal yang sudah lewat ditandai merah. Pilih **Nilai tertinggi** untuk mengurutkan semua kelompok menurut estimasi nilai.
- Jumlah lead dan estimasi nilai mengikuti kelompok dan filter aktif. Di ponsel, tab kelompok menjadi menu pilihan dan tombol tindakan pindah ke bawah rincian tiap lead.
- Dengan izin **Kelola Leads**, pilih **Catat kontak**, **Atur jadwal**, atau **Ubah jadwal** langsung di baris lead. Untuk lead yang kembali aktif, pilih **Jadwalkan** untuk membuat follow-up. Daftar diperbarui setelah disimpan.
- Dengan izin **Kelola Laporan**, **Ekspor CSV** mengunduh semua halaman sesuai cakupan, kelompok, filter, dan urutan pilihan.

## Jadwal massal di Prioritas recovery (fase 2.5.8.3)

Dengan izin **Kelola Leads**, pilih **Jadwal massal** untuk mengganti tindakan per lead dengan kotak centang. Baris terpilih berlatar hijau kebiruan muda. **Ekspor CSV** tersembunyi hingga keluar dari mode pilih.

- Saat daftar digulir, bilah di atasnya tetap menampilkan **Pilih halaman ini**, jumlah pilihan, **Batal**, dan tombol utama **Jadwalkan**. Pilihan terbatas pada halaman ini, maksimal 20 lead. Berpindah halaman atau mengubah filter, kelompok, cakupan, atau urutan menghapus pilihan.
- Pilih **Jadwalkan** untuk memeriksa nama, PJ, dan jadwal sebelumnya. Pilih satu tanggal untuk semua lead, paling cepat besok jika ada lead di arsip atau hari ini jika semuanya aktif (WITA). **Cara follow-up** hanya muncul dan wajib diisi jika ada lead aktif.
- Jika jadwal salah satu lead berubah atau lead itu tidak lagi memenuhi syarat, tidak ada jadwal yang disimpan. Pilih **Muat ulang daftar** lalu pilih kembali lead yang akan dijadwalkan.

## Hasil kontak dan tindak lanjut recovery (fase 2.5.8.4)

**Catat kontak** membuka dialog ringkas yang sama di laporan dan dashboard. Pilih **Cara menghubungi** dan **Hasil kontak**. Keduanya tampil berdampingan di layar lebar dan bertumpuk di ponsel. **Catatan** bersifat opsional dan hanya tampil di riwayat detail lead.

- **Langkah berikutnya** menandai saran sesuai hasil kontak. Pilih **Simpan saja** agar lead tetap di arsip, **Hubungi lagi** untuk memilih tanggal mulai besok, atau **Buka kembali** untuk mengembalikan lead ke tahap terakhir. Centang **Jadwalkan follow-up** jika perlu.
- **Tidak ada jawaban** mewajibkan jadwal percobaan berikutnya tanpa mengubah kontak terakhir. Untuk **Ditolak**, pilih **Akhiri recovery** agar lead tetap di arsip dengan alasan tersebut.
- Tombol utama menyebut tindakan yang akan disimpan bersama hasil kontak. Penjelasan tentang penghentian pengingat atau penghapusan jadwal hanya muncul jika lead sudah punya jadwal.

## Insight recovery dan rekomendasi tindakan (fase 2.5.7.4)

Di **Leads → Hasil recovery**, baris **Insight recovery** di atas grafik mengikuti tampilan aktif. Setiap perbandingan memerlukan sedikitnya lima lead di tiap periode untuk tahap atau kelompok yang dinilai. Jika tidak ada perubahan yang memenuhi syarat, baris ini tidak muncul.

- Penurunan kinerja terbesar muncul lebih dulu. Pilih **1 lainnya** atau **2 lainnya** untuk melihat hingga tiga perubahan. Di ponsel, tautan tindakan tampil di bawah angka kedua periode. Pilih baris untuk membuka lead terkait pada periode aktif.
- **Funnel** menghitung persentase dari tahap sebelumnya. **Per PJ** dan **Per channel** membandingkan konversi tiap kelompok. Selisihnya memakai poin persentase. **Waktu** membandingkan median hari untuk lead yang mencapai tahap terkait.
- Di bagian bawah panel, **Saran hari ini · Semua periode** menampilkan kelompok prioritas teratas yang masih perlu ditindaklanjuti, meski kedua periode laporan kosong. Pilih baris untuk membuka **Prioritas hari ini** dengan filter kelompok tersebut. Saran diperbarui setelah tindakan disimpan dan hilang saat semua pekerjaan selesai.

## Aktivitas recovery (fase 2.5.9.1 dan 2.5.9.2)

Di tab **Leads**, tepat di bawah **Hasil recovery**, **Kepatuhan jadwal** dan **Hasil kontak** tampil berdampingan. Di ponsel, kepatuhan tampil lebih dulu. Angka kedua periode tetap berdampingan, dengan persentase di bawah jumlah. Batang hijau kebiruan menunjukkan porsi periode aktif dan garis tegak menandai porsi sebelumnya.

- **Kepatuhan jadwal** menunjukkan persentase jadwal yang ditangani tepat waktu dari seluruh jadwal yang jatuh tempo dalam periode itu. Upaya sebelum atau pada tanggal jatuh tempo (WITA) dihitung tepat waktu, termasuk jika tidak ada jawaban. Jumlah **Ditangani terlambat** pada periode aktif ditandai merah.
- **Hasil kontak** menghitung setiap upaya menurut tanggal kontak, termasuk beberapa upaya pada lead yang sama. Tiga hasil terbanyak pada periode aktif tampil lebih dulu. Pilih **Lihat semua** untuk melihat hasil lainnya.
- Pilih angka berpanah di salah satu periode untuk melihat rincian jadwal atau upaya kontak. **Filter** menyaring keduanya menurut channel, PJ saat ini, dan layanan. Dengan izin **Kelola Laporan**, **Ekspor CSV** mengikuti periode, kelompok, dan filter aktif.

## Performa recovery per PJ (fase 2.5.9.3)

Di **Leads → Aktivitas recovery → Per PJ**, satu tabel membandingkan tiga ukuran per PJ. Urutan awal mendahulukan PJ dengan jadwal **Belum ditangani** terbanyak pada periode aktif. Pilih jumlah di bawah nama untuk memeriksa jadwal tersebut.

- **Tepat waktu** mengikuti PJ saat jadwal dibuat, **Terjawab** mengikuti PJ saat kontak, dan **Konversi** mengikuti PJ saat penutupan pertama yang memenuhi syarat dalam periode itu. Pergantian PJ tidak mengubah hitungan sebelumnya.
- Di bawah setiap persentase, jumlah hasil tampil bersama total jadwal jatuh tempo, upaya kontak, atau lead unik sesuai ukuran. Tanda **—** berarti tidak ada data. Di ponsel, ketiga ukuran tersusun vertikal dengan kolom **Kini** dan **Sebelumnya** tetap berdampingan.
- Pilih persentase di salah satu periode untuk melihat seluruh jadwal, upaya, atau lead yang mendasari hitungan. Filter channel dan layanan tetap mempertahankan PJ saat kejadian.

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
