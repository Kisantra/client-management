<?php

return [
    'remind_before_days' => 1,
    'escalate_after_days' => 2,
    'outcomes' => [
        'tidak_ada_jawaban' => ['label' => 'Tidak ada jawaban', 'days' => 2, 'action' => 'Coba hubungi kembali.'],
        'minta_waktu' => ['label' => 'Minta waktu', 'days' => null, 'action' => 'Hubungi pada tanggal yang disepakati.'],
        'tertarik' => ['label' => 'Tertarik', 'days' => 1, 'action' => 'Konfirmasi jadwal konsultasi.'],
        'minta_penawaran' => ['label' => 'Minta penawaran', 'days' => 1, 'action' => 'Siapkan dan kirim penawaran.'],
        'menunggu_keputusan' => ['label' => 'Menunggu keputusan', 'days' => 5, 'action' => 'Tanyakan keputusan terkait penawaran.'],
        'belum_butuh' => ['label' => 'Belum butuh sekarang', 'days' => 90, 'action' => 'Tanyakan kembali kebutuhan client.'],
        'ditolak' => ['label' => 'Ditolak', 'days' => null, 'action' => 'Pertimbangkan untuk menutup lead.'],
        'lainnya' => ['label' => 'Lainnya', 'days' => null, 'action' => 'Hubungi kembali.'],
    ],
];
