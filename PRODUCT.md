# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Tim digital marketing **in-house** pada **Kisantra**, firma konsultan perpajakan & bisnis. Tim berukuran 8–20 orang.

- **Akses tertutup untuk internal saja.** Client firma tidak pernah menyentuh sistem ini: tidak ada portal client, tidak ada share link publik, tidak ada akun eksternal. Semua yang login adalah anggota firma.
- **Dua situasi pemakaian yang bergantian, bukan terpisah:** aplikasi ini adalah tempat kerja harian tim (buka pagi, lihat yang harus dikerjakan, update status) *sekaligus* alat evaluasi (melihat konten mana yang menghasilkan, siapa mengerjakan apa, client mana yang berjalan).
- **Akses anggota.** Pendaftaran publik ditutup. Pengelola anggota dapat membuat akun melalui Anggota → Tambah Anggota. Tautan aktivasi disalin dan dibagikan secara pribadi, berlaku sekali pakai selama 60 menit. Pengelola juga bisa menentukan sandi awal.
- **Hak akses.** Akun tanpa role hanya mendapat dashboard kosong dan pengaturan akun. Admin mengatur izin per modul untuk Direktur, Manager, dan Staf. Staf paling tinggi bisa melihat daftar anggota. Pengelola hanya dapat memberikan role sesuai batas izinnya.

## Product Purpose

Melacak perjalanan client firma — dari lead sampai client aktif — sekaligus melacak dan mengevaluasi konten pemasaran yang diproduksi tim untuk firma itu sendiri.

Berhasil bila tim bisa menjawab, tanpa menyusun laporan terpisah: konten apa yang sudah kami keluarkan, konten mana yang menghasilkan lead, lead mana yang jadi client aktif, dan siapa di tim yang sedang mengerjakan apa.

## Positioning

Rantai **konten → lead → client aktif** dalam satu sistem. Itu pertanyaan yang tidak bisa dijawab oleh CRM generik maupun content calendar generik secara terpisah: CRM tahu leadnya ada tapi tidak tahu asalnya dari konten mana; content calendar tahu kontennya tayang tapi tidak tahu ujungnya jadi client atau tidak.

Konteksnya jasa profesional (konsultan pajak & bisnis), bukan e-commerce: satu client bernilai besar dan siklusnya panjang, sehingga jumlah konversi kecil dan tiap lead layak ditelusuri satu per satu — bukan dioptimasi secara agregat.

## Operating Context

**Pipeline client (tahapan resmi yang dikonfirmasi):**

`Lead → Kontak → Konsultasi → Proposal → Deal → Client aktif`

Tahap **Konsultasi** adalah bagian nyata dari alur jasa profesional ini dan tidak boleh dilebur ke dalam Proposal.

**Channel konten yang dikelola dan dievaluasi tim:**

- Instagram & TikTok — feed, reels, story, short video
- LinkedIn — konten profesional B2B
- Website / blog & SEO — artikel edukasi pajak, update regulasi, halaman layanan
- WhatsApp — jalur masuk langsung (chat, broadcast, referensi), dikonfirmasi
  kemudian. Bukan channel penerbitan konten, jadi ia muncul sebagai asal lead
  tetapi tidak masuk evaluasi performa konten.

Ads berbayar (Meta/Google) **tidak** termasuk lingkup yang dikonfirmasi saat ini. Tidak ada asumsi tentang budget, spend, atau ROAS sampai dinyatakan sebaliknya.

**Dashboard sudah membaca konten dari data sungguhan.** Panel "Konten minggu ini" berisi baris asli dari `contents` — yang lewat tanggal tayang, yang tertahan di satu status, dan yang akan tayang — bukan contoh. Task dan beban tim masih contoh karena modulnya belum punya model.

**Volume yang harus ditampung:** ratusan lead per bulan. Daftar dan tabel harus tetap terbaca dan cepat dipakai dalam keadaan padat; pencarian, filter, dan pagination adalah kebutuhan sejak awal, bukan penyempurnaan belakangan.

## Capabilities and Constraints

**Lingkup versi pertama — empat modul, semuanya dikonfirmasi:**

1. **CRM & pipeline client** — data client, kontak, status kerja sama, catatan, riwayat interaksi.
2. **Kalender & alur produksi konten** — rencana konten, jadwal tayang per channel, status draft → review → approved → published. **Review dan approval sepenuhnya internal.** Tidak ada langkah persetujuan client di mana pun dalam alur ini.
3. **Performa & evaluasi konten** — metrik per konten dan per channel, dievaluasi terhadap konten yang diproduksi tim untuk firma.
4. **Task & workload tim** — assignment, deadline, siapa mengerjakan apa, sebaran beban kerja.

**Sumber data metrik:** input manual dan import CSV sebagai dasar. **Instagram sudah tersambung sungguhan** lewat scraper Apify untuk akun firma sendiri (`@kisantra.official`): profil, jumlah pengikut, dan konten terakhir ditarik atas permintaan dan disimpan lengkap di `instagram_profiles`, `instagram_snapshots`, dan `instagram_posts` — termasuk payload mentahnya, supaya pertanyaan baru tidak perlu membayar penarikan ulang. **TikTok juga sudah tersambung** (`@kisantra.official`) lewat satu actor Apify yang mengembalikan akun dan videonya sekaligus; disimpan di `tiktok_profiles`, `tiktok_snapshots`, dan `tiktok_posts`. Tabelnya terpisah dari Instagram karena mata uangnya berbeda — TikTok menghitung share dan simpan, Instagram menghitung play dan reach — dan keduanya bertemu di lapisan penyajian, bukan di lapisan penyimpanan. LinkedIn dan Web/SEO belum punya sumber data. Struktur data harus dirancang sejak awal agar integrasi API platform bisa ditambahkan belakangan **tanpa migrasi ulang**. Platform mana yang diintegrasikan lebih dulu belum diputuskan.

**Bahasa antarmuka:** Bahasa Indonesia untuk navigasi, aksi, label, dan pesan sistem; istilah domain marketing dibiarkan dalam Bahasa Inggris karena itu yang dipakai tim sehari-hari (Reach, Engagement, Pipeline, Lead, Deal, Draft, Published).

**Stack yang sudah terpasang di repo** (bukan keputusan terbuka): Laravel 12 + Inertia, React 19 + TypeScript, Tailwind v4, shadcn/ui (style `new-york`, base color `neutral`), ikon Lucide. Autentikasi sudah lengkap via Fortify termasuk two-factor dan passkeys. Layout app shell (sidebar + header) dan halaman settings sudah ada. Domain model modul Leads sudah berjalan (`leads`, `lead_stage_events`, `lead_notes`, `lead_attachments`, `lead_follow_ups`), dengan tahap, batas mandek, dan aturan dokumen wajib dibaca dari `config/pipeline.php`. Halaman Client membaca lead di tahap Client aktif dari tabel yang sama. Modul Konten sudah berjalan (`contents`, `content_status_events`, dan `leads.content_id` yang menautkan lead ke konten yang membawanya), dengan daftar channel penerbit, content pillar, content type, status QA, dan batas tertahan dibaca dari `config/content.php`. Satu konten bisa tayang di beberapa channel sekaligus, jadi `contents.channels` adalah daftar, bukan satu nilai. Modul task dan tim belum punya model sama sekali.

**Penanggung jawab.** Lead dan konten menyimpan ID akun PJ jika nama cocok dengan tepat satu akun. Nama historis tetap terbaca. Agenda pribadi dan pengingat menggunakan ID akun.

**Bukti perubahan tahap.** Tahap Proposal memerlukan dokumen proposal dan tahap Deal memerlukan kontrak. Aturan berlaku saat membuat lead, mengubah tahap di formulir, dan memindahkan kartu. Mengedit data lain pada tahap yang sama tidak memerlukan unggahan ulang.

**Pemulihan client.** Pengelola modul Leads dan Client dapat membuka Client → Terhapus untuk mengembalikan data beserta riwayat, lampiran, dan draf surat. Client dengan surat bernomor atau serah terima yang masih mengikat tetap terlindungi dari penghapusan.

**Status penutup (dikonfirmasi):** selain enam tahap di atas, sebuah lead bisa **berhenti**. Ini bukan tahap ketujuh — lead yang berhenti tetap menyimpan tahap terakhirnya, supaya bisa dibaca di tahap mana lead biasanya gugur. Alasannya dicatat dan dibedakan karena maknanya berbeda: **ditolak** (client bilang tidak), **hilang kontak** (tidak ada kabar — ini juga sinyal soal tim, bukan cuma soal client), dan **belum butuh sekarang** (bisa dihubungi lagi nanti). Lead yang berhenti keluar dari papan, berhenti dihitung mandek, dan bisa dibuka lagi dengan hitungan hari mulai dari nol.

**Cara membaca angka performa (dikonfirmasi oleh data):** sebaran interaksi akun ini sangat timpang — satu konten giveaway menguasai 70% dari seluruh interaksi dua bulan. Karena itu angka utama di halaman Performa adalah **median**, bukan rata-rata, dan rata-ratanya ditampilkan di sebelahnya. Jarak antara keduanya adalah temuannya, bukan gangguan yang perlu disembunyikan.

**Belum diputuskan (jangan diisi dengan tebakan):**

- Jenis layanan firma yang dijual dan apakah perlu dicatat per client.
- Field spesifik data client (mis. NPWP, badan usaha, periode kontrak).
- Urutan prioritas integrasi API.

## Brand Commitments

Belum ada. Nama, logo, warna, dan identitas visual untuk tool ini belum ditentukan dan bebas disusun. Firma induknya bergerak di konsultan perpajakan & bisnis — nama firma belum diberikan dan tidak boleh dikarang.

## Evidence on Hand

Tidak ada aset atau data nyata yang diserahkan sejauh ini: tidak ada logo, tidak ada data client atau lead sungguhan, tidak ada angka performa konten, tidak ada nama firma.

Pengguna mengirim empat screenshot dashboard produk lain (Donezo, Coursue, Pivora, Uxerflow) sebagai referensi. Itu materi rujukan visual, bukan bukti produk — belum dikonfirmasi mengikat, dan penanganannya milik tahap arah visual, bukan catatan produk ini.

Angka, testimoni, nama client, dan metrik apa pun yang muncul di pekerjaan mendatang adalah **data contoh** dan harus jelas terbaca demikian sampai data asli tersedia.

## Product Principles

1. **Rantai konten → lead → client harus selalu bisa ditelusuri.** Kalau satu keputusan desain memutus rantai itu, keputusan itu salah, sekalipun layarnya jadi lebih rapi.
2. **Evaluasi lahir dari pekerjaan harian, bukan dari laporan terpisah.** Angka yang dibahas saat evaluasi harus berasal dari data yang sudah tercatat karena tim bekerja di sini setiap hari.
3. **Input manual harus semurah mungkin.** Seluruh nilai sistem ini bergantung pada data yang benar-benar diisi. Setiap friksi tambahan saat mengisi adalah risiko langsung terhadap kegunaannya.
4. **Siap padat sejak hari pertama.** Ratusan lead per bulan adalah keadaan normal, bukan kasus ekstrem. Tampilan harus tetap terbaca dan terarah saat penuh.
5. **Internal berarti internal.** Tidak ada permukaan yang menghadap client. Nada, kepadatan informasi, dan istilah boleh sepenuhnya mengikuti kebiasaan orang dalam tim.
