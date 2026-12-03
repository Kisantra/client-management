<?php

use App\Models\NewsItem;
use App\Support\Headline;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

/*
| The trial run: the morning edition as the page would show it, written to a
| CSV for the team instead of stored. Google News and Claude are faked (see
| tests/Support/news.php), so these tests never spend anything.
*/

beforeEach(function () {
    Carbon::setTestNow('2026-12-03 01:00:00');
    Storage::fake('local');
    Http::preventStrayRequests();

    config([
        'news.queries' => ['pajak', 'PTKP'],
        'services.anthropic.key' => 'test-key',
        'news.judge.batch' => 50,
        // Pinned: a developer's own .env may set a different limit.
        'news.daily_limit' => 10,
    ]);
});

it('writes the edition and its near-misses for the team, one story per event, storing nothing', function () {
    fakeGoogleNews([
        'pajak' => [
            'Pemutihan Pajak Kendaraan Jatim Diperpanjang - detikcom',
            'Kaji Kenaikan PTKP, Pemerintah Pertimbangkan Itemized Deduction - DDTCNews',
            'Jelang Tenggat, Ini Cara Bayar Kode Billing di Coretax - DDTCNews',
            'Pemerintah Lirik Itemized Deduction untuk PTKP 2027 - Kontan',
        ],
        // The same DDTCNews story, found again by the second search.
        'PTKP' => ['Kaji Kenaikan PTKP, Pemerintah Pertimbangkan Itemized Deduction - DDTCNews'],
    ]);

    /* The feed is newest first, so the batch reads Kontan, Coretax, DDTCNews,
       vehicles; the shortlist is the high scorers, best first: DDTCNews,
       Kontan, Coretax. */
    $sent = fakeClaude([
        claudeScores([
            ['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'Rencana PTKP, dari media lain.'],
            ['id' => 2, 'score' => 9, 'category' => 'DJP/Operasional', 'reason' => 'Tenggat pembayaran yang mengenai banyak WP.'],
            ['id' => 3, 'score' => 10, 'category' => 'Kebijakan', 'reason' => 'Rencana perubahan PTKP menyangkut semua karyawan.'],
            ['id' => 4, 'score' => 1, 'category' => 'Lainnya', 'reason' => 'Pemutihan pajak kendaraan daerah.'],
        ]),
        claudePicks([
            ['id' => 1, 'topic' => 'Kajian PTKP 2027', 'same_as' => [2]],
        ]),
    ]);

    $this->artisan('news:review')
        ->expectsOutputToContain('4 berita → 4 dinilai → 3 skor 9+ → 1 dipilih')
        ->expectsOutputToContain('CSV untuk direview')
        ->assertSuccessful();

    $rows = reviewRows();

    /* The PTKP coverage folded into one row, the Coretax story under it as a
       near-miss, and the vehicle amnesty nowhere. */
    expect($rows)->toHaveCount(2)
        ->and(array_column($rows, 'Tampil'))->toBe(['ya', 'cadangan'])
        ->and($rows[0]['Judul'])->toBe('Kaji Kenaikan PTKP, Pemerintah Pertimbangkan Itemized Deduction')
        ->and($rows[0]['Peristiwa'])->toBe('Kajian PTKP 2027')
        ->and($rows[0]['Sumber'])->toBe('DDTCNews')
        ->and($rows[0]['Juga diberitakan'])->toBe('Kontan')
        ->and($rows[0]['Skor'])->toBe('10')
        ->and($rows[0]['Kategori'])->toBe('Kebijakan')
        ->and($rows[0]['Alasan Claude'])->toContain('PTKP')
        ->and($rows[0]['Terbit (WITA)'])->toBe('2026-12-02 19:00')
        ->and($rows[1]['Judul'])->toBe('Jelang Tenggat, Ini Cara Bayar Kode Billing di Coretax');

    expect(NewsItem::count())->toBe(0);

    /* What went out: the headlines, the configured model, and a schema the
       answer has to fit — then only the high scorers, to the editor. */
    $scoring = claudeRequest($sent, 0);
    $editing = claudeRequest($sent, 1);

    expect($sent)->toHaveCount(2)
        ->and($scoring['model'])->toBe(config('news.judge.model'))
        ->and($scoring['output_config']['format']['type'])->toBe('json_schema')
        ->and($scoring['output_config']['effort'])->toBe(config('news.judge.effort'))
        ->and($scoring['messages'][0]['content'])->toContain('3. Kaji Kenaikan PTKP')
        ->and($scoring['system'][0]['cache_control']['type'])->toBe('ephemeral')
        ->and($scoring['fallbacks'])->toBe('default')
        ->and($sent[0]['request']->getHeaderLine('anthropic-beta'))->toContain('server-side-fallback-2026-07-01')
        ->and($editing['messages'][0]['content'])
        ->toContain('Pilih paling banyak 10 berita')
        ->toContain('1. [10 · Kebijakan] Kaji Kenaikan PTKP')
        ->not->toContain('Pemutihan');
});

it('keeps the stories a failed batch could not score, and lists them when asked for everything', function () {
    config(['news.judge.batch' => 2]);

    fakeGoogleNews(['pajak' => [
        'Satu - A',
        'Dua - B',
        'Tiga - C',
    ]]);

    /* Newest first: the first batch is Tiga and Dua, the second is Satu. */
    fakeClaude([
        claudeScores([
            ['id' => 1, 'score' => 9, 'category' => 'Regulasi', 'reason' => 'x'],
            ['id' => 2, 'score' => 9, 'category' => 'Regulasi', 'reason' => 'y'],
        ]),
        claudeIsDown(),
        claudePicks([
            ['id' => 1, 'topic' => 'Tiga', 'same_as' => []],
            ['id' => 2, 'topic' => 'Dua', 'same_as' => []],
        ]),
    ]);

    $this->artisan('news:review --semua')
        ->expectsOutputToContain('Claude:')
        ->assertSuccessful();

    $rows = reviewRows();

    expect(array_column($rows, 'Tampil'))->toBe(['ya', 'ya', 'tidak'])
        ->and($rows[2]['Judul'])->toBe('Satu')
        ->and($rows[2]['Skor'])->toBe('')
        ->and($rows[2]['Alasan Claude'])->toBe('Belum dinilai');
});

it('will not judge without a key, but can still gather', function () {
    config(['services.anthropic.key' => null]);
    fakeGoogleNews(['pajak' => ['Satu - A']]);

    $this->artisan('news:review')
        ->expectsOutputToContain('ANTHROPIC_API_KEY belum diisi')
        ->assertFailed();

    $this->artisan('news:review --no-judge')->assertSuccessful();

    expect(reviewRows())->toHaveCount(1);
});

it('shows the score the old sheet gave the same story, low scores included', function () {
    $kept = 'DJP Layangkan 564.514 SP2DK, Peserta PPS Juga Dapat? - DDTCNews';
    $passed = 'Gebyar Pajak Daerah 2026 Digelar - Kanal Kalimantan';

    fakeGoogleNews(['pajak' => [$kept, $passed]], sheet: [
        ['02 Des 2026, 10.00', $kept, 10],
        ['02 Des 2026, 11.00', $passed, 2],
    ]);

    $this->artisan('news:review --no-judge')->assertSuccessful();

    expect(collect(reviewRows())->pluck('Skor sheet lama', 'Judul')->all())->toBe([
        'Gebyar Pajak Daerah 2026 Digelar' => '2',
        'DJP Layangkan 564.514 SP2DK, Peserta PPS Juga Dapat?' => '10',
    ]);
});

it('falls back to the stories the app holds when the sheet cannot be read', function () {
    $title = 'DJP Layangkan 564.514 SP2DK, Peserta PPS Juga Dapat? - DDTCNews';

    NewsItem::create([
        'title' => Headline::title($title),
        'source' => 'DDTCNews',
        'url' => 'https://news.google.com/rss/articles/old',
        'published_at' => now()->subDay(),
        'score' => 10,
        'fingerprint' => Headline::fingerprint($title),
    ]);

    fakeGoogleNews(['pajak' => [$title]]);

    $this->artisan('news:review --no-judge')->assertSuccessful();

    expect(reviewRows()[0]['Skor sheet lama'])->toBe('10');
});

it('can search a past day the old sheet still covered', function () {
    /* 23:00 UTC on the 13th is 07:00 WITA on the 14th; the hours after it run
       on into the 15th, which is outside the day asked for. */
    fakeGoogleNews(['pajak' => array_map(fn (int $i) => "Berita {$i} - Media", range(0, 19))], from: '2026-11-13 23:00:00');

    $this->artisan('news:review --no-judge --date=2026-11-14')->assertSuccessful();

    Http::assertSent(fn ($request) => str_contains(urldecode($request->url()), 'pajak after:2026-11-13 before:2026-11-15'));

    /* 07:00 to 23:00 WITA on the 14th: seventeen of the twenty. */
    expect(reviewRows())->toHaveCount(17)
        ->and(collect(Storage::disk('local')->files('news-review'))->sole())->toStartWith('news-review/2026-11-14-');
});

it('refuses a day that has not happened yet', function () {
    $this->artisan('news:review --no-judge --date=2027-01-01')
        ->expectsOutputToContain('tanggal lampau')
        ->assertFailed();
});

it('says when a search came back full and may have been cut short', function () {
    fakeGoogleNews(['pajak' => array_map(fn (int $i) => "Berita {$i} - Media", range(1, 100))]);

    $this->artisan('news:review --no-judge')
        ->expectsOutputToContain('penuh, mungkin terpotong')
        ->assertSuccessful();
});
