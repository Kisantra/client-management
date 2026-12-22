<?php

namespace Database\Seeders;

use App\Models\Lead;
use App\Models\User;
use App\Support\DayAgenda;
use App\Support\Pipeline;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Run explicitly after the demo accounts, then run followups:remind to populate the bell. */
class SmartFollowUpSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            return;
        }

        $admin = User::where('email', 'admin@gmail.com')->firstOrFail()->name;
        $member = User::where('email', 'anggota@example.test')->firstOrFail()->name;
        $manager = User::where('email', 'manager@example.test')->firstOrFail()->name;

        DB::transaction(function () use ($admin, $member, $manager) {
            $this->sample('PT Lontara Rasa', 'Rani Yusuf', $admin, 'Pendirian PT', 'kontak',
                result: [1, 'Telepon', 'tertarik', 'Rani siap konsultasi soal pendirian anak usaha.'],
                next: [0, 'WhatsApp', 'Konfirmasi jam konsultasi dan nama calon direktur.']);
            $this->sample('CV Teluk Reka', 'Dimas Putra', $admin, 'Sistem Finance', 'konsultasi',
                result: [1, 'Meeting online', 'minta_penawaran', 'Minta rincian biaya untuk tiga cabang.'],
                next: [0, 'Email', 'Kirim perbandingan paket untuk tiga cabang.'], started: true);
            $this->sample('PT Rona Pesisir', 'Yulia Salim', $manager, 'Branding', 'kontak',
                next: [0, 'Telepon', 'Bahas perubahan merek sebelum pembukaan gerai.']);

            $this->sample('PT Bumi Arunika', 'Arif Basri', $admin, 'SPT Tahunan', 'kontak',
                result: [1, 'Telepon', 'tidak_ada_jawaban', 'Panggilan pertama belum diangkat.'],
                next: [1, 'WhatsApp', 'Tanyakan waktu yang pas untuk membahas dokumen SPT.']);
            $this->sample('CV Awan Niaga', 'Dewi Halim', $admin, 'Sistem Attendance', 'konsultasi',
                result: [7, 'Meeting online', 'menunggu_keputusan', 'Tim HR menunggu persetujuan uji coba.'],
                next: [-2, 'Telepon', 'Tanyakan keputusan direksi tentang uji coba absensi.']);
            $this->sample('PT Jalur Timur', 'Ayu Karim', $member, 'Payroll & PPh 21', 'kontak',
                result: [4, 'WhatsApp', 'minta_waktu', 'Ayu sedang menutup laporan penggajian.'],
                next: [-1, 'WhatsApp', 'Cek kesiapan data pegawai untuk simulasi PPh 21.']);
            $this->sample('PT Karsa Bahari', 'Ari Latif', $member, 'Perizinan Usaha', 'konsultasi',
                next: [4, 'Kunjungan', 'Periksa dokumen izin gudang bersama tim operasional.']);

            $this->sample('CV Anyam Loka', 'Maya Wijaya', $admin, 'Pendaftaran Merek', 'kontak',
                result: [3, 'Email', 'lainnya', 'PIC beralih ke bagian legal. Tentukan jadwal perkenalan.']);
            $this->sample('PT Pagi Rimbun', 'Dian Gani', null, 'Google Ads', 'lead');

            $this->sample('PT Sagara Kemasan', 'Rizal Arif', $admin, 'Audit Internal', 'konsultasi',
                result: [90, 'Telepon', 'belum_butuh', 'Hubungi lagi saat anggaran audit dibuka.'], revisit: 0);
            $this->sample('CV Pelangi Tenun', 'Ina Setiawan', $member, 'Produksi Konten', 'kontak',
                result: [83, 'WhatsApp', 'belum_butuh', 'Tunggu koleksi baru siap difoto.'], revisit: 7);
            $this->sample('PT Taman Kirana', 'Nina Sawitri', $admin, 'Sistem Marketing', 'konsultasi',
                result: [6, 'Email', 'ditolak', 'Tim memilih melanjutkan sistem internal.']);
        });
    }

    /**
     * @param  array{int, string, string, string}|null  $result  Days ago, channel, outcome, response.
     * @param  array{int, string, string}|null  $next  Days from today, channel, action.
     */
    private function sample(
        string $name,
        string $pic,
        ?string $owner,
        string $service,
        string $stage,
        ?array $result = null,
        ?array $next = null,
        bool $started = false,
        ?int $revisit = null,
    ): void {
        [$entity, $company] = explode(' ', $name, 2);
        $email = Str::slug($company).'@followup.example.test';
        if (Lead::withTrashed()->where('email', $email)->exists()) {
            return; // Keep any progress made while trying the demo.
        }

        $today = DayAgenda::today();
        $completed = $result ? $today->copy()->subDays($result[0])->setTime(2, 0) : null; // 10:00 WITA
        $outcome = $result[2] ?? null;
        $closed = in_array($outcome, ['belum_butuh', 'ditolak'], true);
        $changed = ($completed ?? $today)->copy()->startOfDay()->subDays(2);
        $entered = $changed->copy()->subDays(Pipeline::index($stage));
        $lastContact = $outcome === 'tidak_ada_jawaban' ? $changed : ($completed ?? $changed);
        $choices = Pipeline::legacyService($service);
        $lead = Lead::create([
            'entity' => $entity, 'company' => $company, 'pic' => $pic, 'owner' => $owner,
            'phone' => '+62 000 '.sprintf('%07d', crc32($email) % 10000000), 'email' => $email,
            'channel' => 'web', 'source' => 'Demo Smart Follow-up',
            'service' => array_key_first($choices), 'service_choices' => $choices,
            'stage' => $stage, 'entered_at' => $entered, 'stage_changed_at' => $changed,
            'last_contact_at' => $stage === 'lead' ? null : $lastContact,
            'status' => $closed ? Lead::CLOSED : Lead::ACTIVE,
            'closed_at' => $closed ? $completed : null, 'closed_reason' => $closed ? $outcome : null,
            'closed_note' => $closed ? $result[3] : null,
            'revisit_on' => $revisit === null ? null : $today->copy()->addDays($revisit),
            'created_at' => $entered,
        ]);
        foreach (array_slice(Pipeline::keys(), 0, Pipeline::index($stage) + 1) as $index => $key) {
            $lead->stageEvents()->create(['stage' => $key, 'entered_at' => $entered->copy()->addDays($index)]);
        }

        if ($result !== null) {
            $lead->followUps()->create([
                'scheduled_for' => $completed, 'via' => $result[1], 'note' => 'Bahas kebutuhan '.$service.'.',
                'done' => true, 'outcome' => $outcome, 'result_note' => $result[3],
                'completed_by' => $owner, 'completed_at' => $completed,
                'created_at' => $changed, 'updated_at' => $completed,
            ]);
        }
        if ($next) {
            $lead->followUps()->create([
                'scheduled_for' => $today->copy()->addDays($next[0]), 'via' => $next[1], 'note' => $next[2],
                'started_at' => $started ? now() : null, 'created_at' => $completed ?? $changed,
            ]);
        }
    }
}
