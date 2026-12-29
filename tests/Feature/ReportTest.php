<?php

use App\Models\Content;
use App\Models\InstagramPost;
use App\Models\InstagramProfile;
use App\Models\Lead;
use App\Models\LeadStageEvent;
use App\Models\TiktokPost;
use App\Models\TiktokProfile;
use App\Models\User;
use App\Support\Report;
use Illuminate\Support\Carbon;

beforeEach(function () {
    // A Wednesday in September, so the week has days on both sides of today.
    Carbon::setTestNow('2026-09-09 09:00:00');
    $this->actingAs(User::factory()->create(['name' => 'Admin']));
});

afterEach(fn () => Carbon::setTestNow());

function scheduled(array $attributes = []): Content
{
    return Content::create([
        'title' => 'Konten '.fake()->unique()->numberBetween(1, 99999),
        'channels' => ['instagram'],
        'pillar' => 'informasi',
        'type' => 'carousel',
        'status' => 'review',
        'owner' => 'Sari',
        'scheduled_for' => '2026-09-10',
        'status_changed_at' => '2026-09-01',
        ...$attributes,
    ]);
}

function arrived(array $attributes = []): Lead
{
    return Lead::create([
        'entity' => 'PT',
        'company' => 'Bumi '.fake()->unique()->numberBetween(1, 99999),
        'pic' => 'Dewi',
        'channel' => 'instagram',
        'service' => 'PPh Badan',
        'stage' => 'lead',
        'value' => 10_000_000,
        'entered_at' => '2026-09-05',
        'stage_changed_at' => '2026-09-05',
        'last_contact_at' => '2026-09-05',
        'stalled_at' => '2026-09-20',
        ...$attributes,
    ]);
}

function postedOnInstagram(InstagramProfile $profile, string $on, int $likes, array $attributes = []): InstagramPost
{
    $code = 'IG'.fake()->unique()->numberBetween(1, 999999);

    return InstagramPost::create([
        'instagram_profile_id' => $profile->id,
        'short_code' => $code,
        'type' => 'Video',
        'product_type' => 'clips',
        'caption' => 'Konten pajak',
        'url' => 'https://www.instagram.com/p/'.($attributes['short_code'] ?? $code).'/',
        'likes' => $likes,
        'comments' => 0,
        'posted_at' => $on,
        'fetched_at' => '2026-09-09 08:00:00',
        ...$attributes,
    ]);
}

function postedOnTiktok(TiktokProfile $profile, string $on, int $likes): TiktokPost
{
    $id = 'TT'.fake()->unique()->numberBetween(1, 999999);

    return TiktokPost::create([
        'tiktok_profile_id' => $profile->id,
        'post_id' => $id,
        'caption' => 'Video pajak',
        'url' => 'https://www.tiktok.com/@kisantra.official/video/'.$id,
        'likes' => $likes,
        'comments' => 0,
        'plays' => 500,
        'shares' => 0,
        'saves' => 0,
        'is_slideshow' => false,
        'posted_at' => $on,
        'fetched_at' => '2026-09-09 08:00:00',
    ]);
}

test('guests are sent to the login page', function () {
    auth()->logout();
    $this->get(route('report'))->assertRedirect(route('login'));
});

it('names the month and the week it counted', function () {
    expect(Report::make('bulan', '2026-09-09')->label())->toBe('September 2026')
        ->and(Report::make('minggu', '2026-09-09')->label())->toBe('7–13 September 2026')
        // A week that straddles two months has to name both.
        ->and(Report::make('minggu', '2026-10-01')->label())->toBe('28 September–4 Oktober 2026')
        ->and(Report::make('bulan', '2026-09-09')->slug())->toBe('2026-09');
});

/*
 | A count on its own says what happened. The same count beside the period
 | before it says whether that is normal, which is the only question anybody
 | opens a report to ask.
 */
it('sets every figure beside the same figure over the period before', function () {
    arrived(['entered_at' => '2026-09-05']);
    arrived(['entered_at' => '2026-09-06']);
    arrived(['entered_at' => '2026-08-10']);

    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('report')
            ->where('period.label', 'September 2026')
            ->where('previous.label', 'Agustus 2026')
            ->where('summary.0.key', 'leads')
            ->where('summary.0.value', 2)
            ->where('summary.0.was', 1)
        );
});

/*
 | The tiles draw the last six periods beside each figure, so the series has
 | to end in the period on screen and step back one period at a time — a week
 | report plotting months would draw a shape that means nothing.
 */
it('gives every figure the six periods ending in this one, oldest first', function () {
    arrived(['entered_at' => '2026-09-05']);
    arrived(['entered_at' => '2026-09-06']);
    arrived(['entered_at' => '2026-08-10']);
    arrived(['entered_at' => '2026-04-01']);
    // Seven months back: outside the window, and must not be counted.
    arrived(['entered_at' => '2026-03-15']);

    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('historyLabels', ['April 2026', 'Mei 2026', 'Juni 2026', 'Juli 2026', 'Agustus 2026', 'September 2026'])
            ->where('summary.0.series', [1, 0, 0, 0, 1, 2])
            ->has('summary.3.series', 6)
        );

    // Week of 7–13 September: the fifth and sixth fall in the week before it,
    // and 10 August is four weeks back.
    $this->get(route('report', ['periode' => 'minggu', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('historyLabels.4', '31 Agustus–6 September 2026')
            ->where('historyLabels.5', '7–13 September 2026')
            ->where('summary.0.series', [0, 1, 0, 0, 2, 0])
        );
});

/*
 | Read from the stage history rather than from the lead's stage today: a
 | client won in July is not this month's work, and the lead row alone cannot
 | say when it happened.
 */
it('counts a client by the month it was won, not by what the lead is today', function () {
    $lead = arrived(['stage' => 'client', 'entered_at' => '2026-07-02']);

    LeadStageEvent::create([
        'lead_id' => $lead->id,
        'stage' => 'client',
        'entered_at' => '2026-07-20',
    ]);

    // July's report claims it.
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-07-10']))
        ->assertInertia(fn ($page) => $page->where('summary.1.value', 1));

    // September's does not, even though the lead is a client today.
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page->where('summary.1.value', 0));
});

it('counts a piece on two channels in both of them', function () {
    scheduled(['channels' => ['instagram', 'linkedin'], 'scheduled_for' => '2026-09-10']);
    scheduled(['channels' => ['instagram'], 'scheduled_for' => '2026-09-11']);

    $this->get(route('report', ['jenis' => 'konten', 'periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->has('channels', 2)
            ->where('channels.0.key', 'instagram')
            ->where('channels.0.planned', 2)
            ->where('channels.1.key', 'linkedin')
            ->where('channels.1.planned', 1)
        );
});

it('separates what went out from what slipped, per person', function () {
    scheduled(['owner' => 'Sari', 'scheduled_for' => '2026-09-01', 'status' => 'published']);
    scheduled(['owner' => 'Sari', 'scheduled_for' => '2026-09-02']); // past, not out
    scheduled(['owner' => 'Dimas', 'scheduled_for' => '2026-09-30']); // still ahead

    $this->get(route('report', ['jenis' => 'konten', 'periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('owners.0.name', 'Sari')
            ->where('owners.0.planned', 2)
            ->where('owners.0.published', 1)
            ->where('owners.0.late', 1)
            ->where('owners.1.name', 'Dimas')
            ->where('owners.1.late', 0)
        );
});

/*
 | The two accounts keep different books — TikTok counts shares and saves that
 | an Instagram scrape never sees — so the ranking is each post against its own
 | account's usual, not raw interactions against each other.
 */
it('ranks the period\'s posts by how far each rose above its own account', function () {
    $gram = InstagramProfile::create([
        'username' => config('services.apify.instagram.username'),
        'followers' => 10_000,
        'fetched_at' => '2026-09-09 08:00:00',
    ]);
    $tok = TiktokProfile::create([
        'username' => config('services.apify.tiktok.username'),
        'followers' => 2_000,
        'fetched_at' => '2026-09-09 08:00:00',
    ]);

    // The accounts' usual: Instagram 10, TikTok 100.
    foreach ([10, 10, 10] as $likes) {
        postedOnInstagram($gram, '2026-07-10', $likes);
    }
    foreach ([100, 100, 100] as $likes) {
        postedOnTiktok($tok, '2026-07-10', $likes);
    }

    // In September: an Instagram post at 4x its usual beats a TikTok clip at
    // 2x, even though the clip has five times the interactions.
    $reel = postedOnInstagram($gram, '2026-09-03', 40, ['short_code' => 'REEL1']);
    postedOnTiktok($tok, '2026-09-04', 200);
    postedOnInstagram($gram, '2026-09-05', 5);
    // August: another period entirely.
    postedOnInstagram($gram, '2026-08-30', 900);

    $piece = scheduled(['title' => 'Checklist SPT', 'status' => 'published']);
    $piece->links()->create(['channel' => 'instagram', 'url' => $reel->url]);
    arrived(['content_id' => $piece->id]);
    arrived(['content_id' => $piece->id]);

    $this->get(route('report', ['jenis' => 'konten', 'periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->has('top.posts', 3)
            ->where('top.posts.0.id', 'instagram:REEL1')
            ->where('top.posts.0.lift', 4)
            ->where('top.posts.0.interactions', 40)
            ->where('top.posts.0.href', '/performance/konten?platform=instagram&konten=REEL1')
            ->where('top.posts.0.content.title', 'Checklist SPT')
            ->where('top.posts.0.content.leads', 2)
            ->where('top.posts.1.platform', 'tiktok')
            ->where('top.posts.1.lift', 2)
            ->where('top.posts.1.content', null)
            ->where('top.posts.2.lift', 0.5)
            ->where('top.platforms.0.key', 'instagram')
            ->where('top.platforms.0.posts', 2)
            ->where('top.platforms.1.posts', 1)
        );
});

/*
 | Each group is read against its own account's typical post, as a median, so
 | a format is a winner only when its ordinary post beats the account's
 | ordinary post — not when one of its posts went far.
 */
it('says which kinds of content earn more than their account usually does', function () {
    $gram = InstagramProfile::create([
        'username' => config('services.apify.instagram.username'),
        'followers' => 10_000,
        'fetched_at' => '2026-09-09 08:00:00',
    ]);

    // The account's typical post: the median of 5,5,5,10,10,10,30,30,30 is 10.
    $reel = postedOnInstagram($gram, '2026-07-06 03:00:00', 30, ['video_duration' => 45, 'short_code' => 'R1']);
    // 20:00 UTC on a Friday is 03:00 on Saturday in Jakarta.
    postedOnInstagram($gram, '2026-07-10 20:00:00', 30, ['video_duration' => 45]);
    // The one post inside September.
    postedOnInstagram($gram, '2026-09-03 03:00:00', 30, ['video_duration' => 45]);

    foreach (range(1, 3) as $i) {
        postedOnInstagram($gram, '2026-07-06 03:00:00', 10, ['type' => 'Sidecar', 'product_type' => null]);
        postedOnInstagram($gram, '2026-07-06 03:00:00', 5, ['type' => 'Image', 'product_type' => null]);
    }

    // Pillar and type come from the calendar, so only a linked post has them.
    $piece = scheduled(['type' => 'short_video', 'pillar' => 'tips', 'status' => 'published']);
    $piece->links()->create(['channel' => 'instagram', 'url' => $reel->url]);

    $this->get(route('report', ['jenis' => 'konten', 'periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('patterns.baseline.0.typical', 10)
            ->where('patterns.all.posts', 9)
            ->where('patterns.all.linked', 1)
            // Format: ranked best first.
            ->where('patterns.all.dimensions.0.key', 'format')
            ->where('patterns.all.dimensions.0.groups.0.label', 'Reel')
            ->where('patterns.all.dimensions.0.groups.0.lift', 3)
            ->where('patterns.all.dimensions.0.groups.0.above', 3)
            ->where('patterns.all.dimensions.0.groups.1.label', 'Carousel')
            ->where('patterns.all.dimensions.0.groups.1.lift', 1)
            ->where('patterns.all.dimensions.0.groups.1.above', 0)
            ->where('patterns.all.dimensions.0.groups.2.label', 'Foto')
            ->where('patterns.all.dimensions.0.groups.2.lift', 0.5)
            // Length: only posts that have one.
            ->where('patterns.all.dimensions.1.posts', 3)
            ->where('patterns.all.dimensions.1.groups.0.label', '30–60 detik')
            // Calendar categories: the one linked post, and nothing guessed.
            ->where('patterns.all.dimensions.2.source', 'calendar')
            ->where('patterns.all.dimensions.2.posts', 1)
            ->where('patterns.all.dimensions.2.groups.0.label', 'Short Video')
            ->where('patterns.all.dimensions.3.groups.0.label', 'Tips')
            // Weekdays keep the week's order, in Jakarta time.
            ->where('patterns.all.dimensions.4.groups.0.label', 'Senin')
            ->where('patterns.all.dimensions.4.groups.1.label', 'Kamis')
            ->where('patterns.all.dimensions.4.groups.2.label', 'Sabtu')
            // Posting hours in two-hour slots, also in Jakarta time: 03:00 UTC
            // is ten in the morning, 20:00 UTC is three the next morning.
            ->where('patterns.all.dimensions.5.key', 'hour')
            ->where('patterns.all.dimensions.5.groups.0.label', '02.00–04.00')
            ->where('patterns.all.dimensions.5.groups.0.posts', 1)
            ->where('patterns.all.dimensions.5.groups.1.label', '10.00–12.00')
            ->where('patterns.all.dimensions.5.groups.1.posts', 8)
            // The period scope reads September alone.
            ->where('patterns.period.posts', 1)
            ->where('patterns.period.dimensions.0.groups.0.label', 'Reel')
            ->where('patterns.since', 'Jul 2026')
        );
});

it('ranks nothing when Performa follows no account yet', function () {
    $this->get(route('report', ['jenis' => 'konten', 'periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('top.posts', [])
            ->where('top.platforms', [])
        );
});

it('says when a period has not finished counting', function () {
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('period.open', true)
            /* Nowhere forward to step: a report of a month that has not begun
               counts nothing and reads as a fault. */
            ->where('steps.forward', null)
        );

    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-08-09']))
        ->assertInertia(fn ($page) => $page
            ->where('period.open', false)
            ->where('steps.forward.pada', '2026-09-01')
        );
});

it('exports the period rows as a spreadsheet can read them', function () {
    $piece = scheduled(['title' => 'Checklist dokumen pajak', 'scheduled_for' => '2026-09-10', 'owner' => 'Sari']);
    $piece->links()->create(['channel' => 'instagram', 'url' => 'https://www.instagram.com/p/CEK1/']);
    arrived(['company' => 'Bumi Mandiri', 'entered_at' => '2026-09-05']);

    $konten = $this->get(route('report.export', ['part' => 'konten', 'periode' => 'bulan', 'pada' => '2026-09-09']));
    $konten->assertOk()
        ->assertHeader('content-type', 'text/csv; charset=UTF-8')
        ->assertDownload('kisantra-konten-2026-09.csv');

    $body = $konten->streamedContent();

    /* Excel reads a UTF-8 file as the local codepage without the mark, and
       every accented name arrives as mojibake. */
    expect($body)->toStartWith("\xEF\xBB\xBF")
        ->and($body)->toContain('Tanggal tayang')
        ->and($body)->toContain('Checklist dokumen pajak')
        ->and($body)->toContain('Sari')
        ->and($body)->toContain('https://www.instagram.com/p/CEK1/');

    $lead = $this->get(route('report.export', ['part' => 'lead', 'periode' => 'bulan', 'pada' => '2026-09-09']));
    $lead->assertOk()->assertDownload('kisantra-lead-2026-09.csv');

    expect($lead->streamedContent())->toContain('PT Bumi Mandiri');
});

it('exports the week under its own date range', function () {
    scheduled(['scheduled_for' => '2026-09-10']);

    $this->get(route('report.export', ['part' => 'konten', 'periode' => 'minggu', 'pada' => '2026-09-09']))
        ->assertOk()
        ->assertDownload('kisantra-konten-2026-09-07-sd-2026-09-13.csv');
});

it('refuses a part it does not have', function () {
    $this->get('/laporan/ekspor/rahasia')->assertNotFound();
});

it('says so rather than sending an empty file', function () {
    $body = $this->get(route('report.export', ['part' => 'lead', 'periode' => 'bulan', 'pada' => '2026-01-09']))
        ->assertOk()
        ->streamedContent();

    expect($body)->toContain('Tidak ada data pada periode ini');
});

/*
 | A range of any length is compared with as many days immediately before it,
 | and steps by its own length — the only neighbour an arbitrary range has
 | that is a fair match.
 */
it('reports a custom range against the same number of days before it', function () {
    arrived(['entered_at' => '2026-08-05']);
    arrived(['entered_at' => '2026-08-20']);
    arrived(['entered_at' => '2026-08-21']); // the day after: outside
    arrived(['entered_at' => '2026-07-25']); // inside the 20 days before

    $this->get(route('report', ['periode' => 'khusus', 'dari' => '2026-08-01', 'sampai' => '2026-08-20']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('period.kind', 'khusus')
            ->where('period.label', '1–20 Agustus 2026')
            ->where('period.days', 20)
            ->where('period.query', ['periode' => 'khusus', 'dari' => '2026-08-01', 'sampai' => '2026-08-20'])
            ->where('previous.label', '12–31 Juli 2026')
            ->where('historyLabels.4', '12–31 Juli 2026')
            ->where('historyLabels.5', '1–20 Agustus 2026')
            ->where('summary.0.value', 2)
            ->where('summary.0.was', 1)
            ->has('summary.0.series', 6)
            ->where('steps.back', ['periode' => 'khusus', 'dari' => '2026-07-12', 'sampai' => '2026-07-31'])
            ->where('steps.forward', ['periode' => 'khusus', 'dari' => '2026-08-21', 'sampai' => '2026-09-09'])
        );
});

it('names a custom range across a year, and exports it under its dates', function () {
    expect(Report::between('2025-12-28', '2026-01-05')->label())->toBe('28 Desember 2025–5 Januari 2026')
        ->and(Report::between('2026-08-17', '2026-08-17')->label())->toBe('17 Agustus 2026')
        ->and(Report::between('2026-08-17', '2026-08-17')->days())->toBe(1);

    $this->get(route('report.export', ['part' => 'lead', 'periode' => 'khusus', 'dari' => '2026-08-01', 'sampai' => '2026-08-20']))
        ->assertOk()
        ->assertDownload('kisantra-lead-2026-08-01-sd-2026-08-20.csv');
});

it('falls back to the month when a custom range will not read', function () {
    foreach ([
        ['dari' => '2026-08-20', 'sampai' => '2026-08-01'], // backwards
        ['dari' => 'kemarin', 'sampai' => '2026-08-01'],     // not a date
        ['dari' => '2026-08-01'],                            // half a range
    ] as $query) {
        $this->get(route('report', ['periode' => 'khusus', ...$query]))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('period.kind', 'bulan')
                ->where('period.label', 'September 2026')
            );
    }
});

it('opens Leads month to date in WITA and combines deals and active clients', function () {
    Carbon::setTestNow('2026-09-10 16:05:00 UTC');
    $older = arrived(['entered_at' => '2026-08-31']);
    $lead = arrived(['entered_at' => '2026-09-11']);
    arrived(['entered_at' => '2026-09-11', 'channel' => 'web', 'value' => 3000000]);
    arrived(['entered_at' => '2026-09-12']);
    $lead->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-10']);
    $lead->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-11']);
    $older->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-09-11']);
    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('kind', 'leads')->missing('channels')->missing('patterns')
        ->where('period.start', '2026-09-01')->where('period.end', '2026-09-11')
        ->where('previous.start', '2026-08-21')->where('previous.end', '2026-08-31')
        ->where('summary.0.value', 2)->where('summary.0.was', 1)
        ->has('summary', 4)
        ->where('summary.1.key', 'signed')->where('summary.1.value', 2)
        ->where('summary.2.key', 'conversion')->where('summary.2.value', 50)
        ->where('summary.3.key', 'value')->where('summary.3.value', 13000000)
        ->where('funnel.0.count', 2)
        ->has('trend.current', 11)->where('trend.current.0.leads', 0)
        ->where('trend.current.9.signed', 1)->where('trend.current.10.signed', 1)
        ->where('trend.current.10.leads', 2)
        ->where('trend.current.10.value', 13000000));
});

it('counts each lead on its first signed day in each reporting window across both stages', function () {
    $lead = arrived(['entered_at' => '2026-08-01']);
    $lead->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-08-27'],
        ['stage' => 'client', 'entered_at' => '2026-08-28'],
        ['stage' => 'deal', 'entered_at' => '2026-08-30'],
        ['stage' => 'client', 'entered_at' => '2026-09-02'],
    ]);
    arrived()->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-05'],
        ['stage' => 'client', 'entered_at' => '2026-09-07'],
    ]);

    $this->get(route('report', ['dari' => '2026-09-01', 'sampai' => '2026-09-07']))
        ->assertInertia(fn ($page) => $page
            ->where('summary.1.label', 'Deal & Client Aktif')
            ->where('summary.1.series', [0, 0, 0, 0, 1, 2])
            ->where('summary.1.was', 1)->where('summary.1.value', 2)
            ->where('trend.previous.2.signed', 1)->where('trend.previous.3.signed', 0)
            ->where('trend.previous.5.signed', 0)
            ->where('trend.current.1.signed', 1)->where('trend.current.4.signed', 1)
            ->where('trend.current.6.signed', 0)
        );
});

it('measures conversion by arrival date, counting each lead once through the end of its own period', function () {
    $prior = arrived(['entered_at' => '2026-08-25']);
    $prior->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-02']);
    $won = arrived(['entered_at' => '2026-09-01']);
    $won->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-03'],
        ['stage' => 'client', 'entered_at' => '2026-09-07'],
    ]);
    arrived()->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-09-07']);
    arrived()->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-08']);
    $removed = arrived();
    $removed->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-05']);
    $removed->delete();

    $this->get(route('report', ['dari' => '2026-09-01', 'sampai' => '2026-09-07']))
        ->assertInertia(fn ($page) => $page
            ->where('summary.0.value', 3)->where('summary.1.value', 3)
            ->where('summary.2.label', 'Conversion Rate')
            ->where('summary.2.value', 66.67)->where('summary.2.was', 0)
            ->where('summary.2.series', [null, null, null, null, 0, 66.67])
            ->where('summary.2.cohorts.5.leads', 3)->where('summary.2.cohorts.5.converted', 2)
            ->where('trend.current.0.conversion', 100)
            ->where('trend.current.1.conversion', null)
            ->where('trend.current.4.conversion', 50)
            ->where('trend.previous.0.conversion', 0)
        );
});

it('has no conversion rate for a period without incoming leads even when a past lead signs', function () {
    arrived(['entered_at' => '2026-09-08'])->stageEvents()->create([
        'stage' => 'client', 'entered_at' => '2026-09-09',
    ]);

    $this->get(route('report', ['dari' => '2026-09-09', 'sampai' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page
            ->where('summary.1.value', 1)
            ->where('summary.2.value', null)->where('summary.2.was', 0)
            ->where('trend.current.0.conversion', null)
        );
});

it('compares conversions by arrival channel independently of current client status and matches the action list', function () {
    $before = arrived(['entered_at' => '2026-08-26']);
    $before->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-08-28']);
    $older = arrived(['entered_at' => '2026-08-25']);
    $older->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-02']);
    $won = arrived();
    $won->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-06'],
        ['stage' => 'client', 'entered_at' => '2026-09-07'],
    ]);
    $later = arrived(['stage' => 'client']);
    $later->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-09-10']);
    arrived();
    arrived(['channel' => 'web']);
    arrived()->delete();

    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('sources.0.key', 'instagram')
        ->where('sources.0.leads', 3)->where('sources.0.clients', 1)
        ->where('sources.0.value', 30_000_000)->where('sources.0.conversion', 33.33)
        ->where('sources.0.previousLeads', 2)->where('sources.0.previousConversion', 50)
        ->where('sources.1.key', 'web')->where('sources.1.previousLeads', 0)
        ->where('sources.1.previousConversion', null));
    $this->getJson(route('report.details', ['metrik' => 'conversion', 'hasil' => 'belum', 'channel' => 'instagram']))
        ->assertOk()->assertJsonPath('count', 3)->assertJsonPath('total', 2)
        ->assertJsonPath('conversion', 33.33);
});

it('attributes each arrival to its calendar ID once on both tabs and values only conversions in the window', function () {
    $title = 'Panduan PPh';
    $first = scheduled(['title' => $title, 'channels' => ['instagram', 'tiktok'], 'scheduled_for' => '2026-08-10']);
    $second = scheduled(['title' => $title]);
    $won = arrived(['content_id' => $first->id, 'entered_at' => '2026-09-01', 'value' => 14_500_000]);
    $won->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-08'],
        ['stage' => 'client', 'entered_at' => '2026-09-09'],
    ]);
    arrived(['content_id' => $first->id, 'channel' => 'tiktok', 'entered_at' => '2026-09-09'])
        ->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-10']);
    arrived(['content_id' => $first->id, 'entered_at' => '2026-08-21'])
        ->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-03']);
    arrived(['content_id' => $first->id])->delete();
    arrived(['content_id' => $second->id]);
    arrived(['source' => $title]);
    $period = ['dari' => '2026-09-01', 'sampai' => '2026-09-09'];
    foreach (['leads', 'konten'] as $kind) {
        $this->get(route('report', ['jenis' => $kind] + $period))
            ->assertInertia(fn ($page) => $page->has('contributions', 3)
                ->where('contributions.0.id', $first->id)->where('contributions.0.title', $title)
                ->where('contributions.0.scheduled', '2026-08-10')
                ->where('contributions.0.leads', 2)->where('contributions.0.converted', 1)
                ->where('contributions.0.conversion', 50)->where('contributions.0.value', 14_500_000)
                ->where('contributions', fn ($rows) => collect($rows)->sum('leads') === 4
                    && collect($rows)->firstWhere('id', $second->id)['value'] === 0
                    && collect($rows)->whereNull('id')->sum('leads') === 1));
    }
    $query = ['metrik' => 'conversion', 'asal_konten' => $first->id] + $period;
    $this->getJson(route('report.details', ['hasil' => 'berhasil'] + $query))
        ->assertOk()->assertJsonPath('count', 2)->assertJsonPath('total', 1)->assertJsonPath('value', 14_500_000)
        ->assertJsonPath('rows.0.id', $won->id)->assertJsonPath('conversion', 50);
    $this->getJson(route('report.details', ['hasil' => 'belum', 'channel' => 'tiktok'] + $query))
        ->assertOk()->assertJsonPath('count', 1)->assertJsonPath('total', 1)->assertJsonPath('converted', 0);
});

it('keeps unlinked leads separate and preserves the content selection in filtered CSV exports', function () {
    $piece = scheduled(['title' => 'Tips pajak']);
    $other = scheduled();
    $detached = arrived(['company' => 'Lepas', 'content_id' => $other->id]);
    $other->delete();
    arrived(['company' => 'Terhubung', 'content_id' => $piece->id])
        ->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-09-09']);
    arrived(['company' => 'Belum', 'content_id' => $piece->id]);
    $this->getJson(route('report.details', ['metrik' => 'conversion', 'asal_konten' => 'tanpa']))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.id', $detached->id);
    $file = $this->get(route('report.export', ['part' => 'lead', 'metrik' => 'conversion',
        'asal_konten' => $piece->id, 'hasil' => 'berhasil']))->assertOk()->streamedContent();
    expect($file)->toContain('Tips pajak', 'Terhubung')->not->toContain('Lepas', 'PT Belum');
    foreach (['0', '-1', '1a', 'semua', ['1']] as $value) {
        $this->getJson(route('report.details', ['metrik' => 'conversion', 'asal_konten' => $value]))->assertUnprocessable();
    }
    foreach ([['metrik' => 'signed'], ['jenis' => 'konten', 'metrik' => 'planned']] as $invalid) {
        $this->getJson(route('report.details', ['asal_konten' => $piece->id] + $invalid))->assertUnprocessable();
    }
});

it('follows six arrival cohorts across months through inclusive deadlines without changing in-period conversion', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-05-01'];
    $start = Carbon::parse('2026-05-28');
    foreach ([0, 7, 14, 30, 60, 90, 91, null] as $i => $day) {
        $lead = arrived(['company' => 'Horizon '.($i + 1), 'channel' => $i % 2 ? 'web' : 'tiktok', 'entered_at' => $start]);
        if ($day !== null) {
            $lead->stageEvents()->createMany([
                ['stage' => 'deal', 'entered_at' => $start->copy()->addDays($day)],
                ['stage' => 'client', 'entered_at' => $start->copy()->addDays($day + 1)],
            ]);
        }
    }
    arrived(['entered_at' => '2026-05-10'])->delete();
    arrived(['entered_at' => '2026-04-20']);
    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('summary.2.value', 12.5)
        ->where('timing.horizons', [7, 14, 30, 60, 90])
        ->has('timing.cohorts', 6)
        ->where('timing.cohorts.0.start', '2025-12-01')
        ->where('timing.cohorts.0.cells.0', null)
        ->where('timing.cohorts.4.cells.0.rate', 0)
        ->where('timing.cohorts.5.count', 8)
        ->where('timing.cohorts.5.cells', fn ($cells) => collect($cells)->pluck('rate')->all() === [25, 37.5, 50, 62.5, 75])
        ->where('timing.durations.0.current.median', 30)
        ->where('timing.durations.0.current.count', 7));
    $query = ['metrik' => 'conversion', 'kohor' => 7] + $period;
    $this->getJson(route('report.details', ['hasil' => 'berhasil'] + $query))
        ->assertOk()->assertJsonPath('count', 8)->assertJsonPath('total', 2)->assertJsonPath('conversion', 25)
        ->assertJsonPath('rows.0.signed', '2026-06-04')->assertJsonPath('rows.0.days', 7);
    $this->getJson(route('report.details', ['hasil' => 'belum', 'channel' => 'web'] + $query))
        ->assertOk()->assertJsonPath('count', 4)->assertJsonPath('total', 3)->assertJsonPath('rows.0.signed', null);
    $this->getJson(route('report.details', ['geser' => -1] + $query))
        ->assertOk()->assertJsonPath('count', 1)->assertJsonPath('converted', 0);
    $csv = $this->get(route('report.export', ['part' => 'lead', 'hasil' => 'berhasil'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('hari ke-7', 'Horizon 2', '2026-06-04')->not->toContain('Horizon 3');
    $this->get(route('report', ['jenis' => 'konten'] + $period))->assertInertia(fn ($page) => $page->missing('timing'));
});

it('withholds immature cohorts including early wins and ignores future events and future arrivals', function () {
    arrived(['entered_at' => '2026-09-01'])->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-10']);
    arrived(['entered_at' => '2026-09-02'])->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-09-09']);
    arrived(['entered_at' => '2026-09-10']);
    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('timing.cohorts.5.count', 2)->where('timing.cohorts.5.cells.0.rate', 50)
        ->where('timing.cohorts.5.cells.1', null)->where('timing.durations.0.current.count', 1));
    arrived(['entered_at' => '2026-09-03']);
    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('timing.cohorts.5.cells.0', null)->where('timing.cohorts.5.latest', '2026-09-03'));
    $this->getJson(route('report.details', ['metrik' => 'conversion', 'kohor' => 7]))->assertUnprocessable();
    foreach ([
        ['metrik' => 'conversion', 'kohor' => 8], ['metrik' => 'leads', 'kohor' => 7],
        ['metrik' => 'leads', 'durasi' => 'client'], ['metrik' => 'leads', 'durasi' => 'lead', 'tahap' => 'lead'],
        ['metrik' => 'leads', 'durasi' => 'closing', 'geser' => -2],
        ['metrik' => 'planned', 'jenis' => 'konten', 'durasi' => 'lead'],
        ['metrik' => 'conversion', 'kohor' => 30, 'asal_konten' => 1],
    ] as $bad) {
        $this->getJson(route('report.details', $bad))->assertUnprocessable();
    }
});

it('measures completed stage visits per lead, resets on reopening and aligns previous observation time', function () {
    $lead = arrived(['company' => 'Maju', 'entered_at' => '2026-09-01']);
    foreach ([['lead', 1], ['kontak', 2], ['kontak', 4], ['proposal', 5], ['kontak', 6], ['deal', 8], ['client', 8]] as [$key, $day]) {
        $lead->stageEvents()->create(['stage' => $key, 'entered_at' => "2026-09-0$day"]);
    }
    arrived(['company' => 'Baru', 'entered_at' => '2026-09-08'])->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-07'],
        ['stage' => 'lead', 'entered_at' => '2026-09-08'],
        ['stage' => 'client', 'entered_at' => '2026-09-08'],
    ]);
    arrived(['entered_at' => '2026-09-09'])->stageEvents()->create(['stage' => 'kontak', 'entered_at' => '2026-09-09']);
    arrived(['entered_at' => '2026-08-25'])->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-01']);
    arrived(['entered_at' => '2026-08-26'])->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-08-29']);
    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('timing.previousUntil', '2026-08-31')
        ->where('timing.durations.0.current.median', 3.5)->where('timing.durations.0.previous.median', 3)
        ->where('timing.durations.1.current.median', 0.5)
        ->where('timing.durations.2.current.count', 1)->where('timing.durations.2.current.median', 3)
        ->where('timing.durations.3.current.median', null)
        ->where('timing.durations.4.current.median', 1)->where('timing.durations.5.current.median', 0));
    $query = ['metrik' => 'leads', 'durasi' => 'closing'];
    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('median', 3.5)
        ->assertJsonPath('total', 2)->assertJsonPath('rows.0.duration', 0);
    $this->getJson(route('report.details', ['geser' => -1] + $query))->assertOk()
        ->assertJsonPath('median', 3)->assertJsonPath('total', 1)->assertJsonPath('until', '2026-08-31');
    $query['durasi'] = 'kontak';
    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('total', 1)
        ->assertJsonPath('rows.0.id', $lead->id)->assertJsonPath('rows.0.duration', 3);
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('Kontak', 'Maju', 'Durasi (hari)')->not->toContain('Baru');
});

it('keeps the observation cutoff aligned across months and computes medians before pagination', function () {
    $month = ['periode' => 'bulan', 'pada' => '2026-09-15'];
    foreach (range(0, 20) as $index) {
        $when = Carbon::parse('2026-08-01')->addDays(min(8, $index));
        arrived(['entered_at' => '2026-08-01', 'company' => 'Contoh '.$index])
            ->stageEvents()->create(['stage' => 'deal', 'entered_at' => $when]);
    }
    arrived(['entered_at' => '2026-08-01'])->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-08-10']);
    $this->get(route('report', $month))->assertInertia(fn ($page) => $page
        ->where('timing.previousUntil', '2026-08-09')
        ->where('timing.durations.0.previous.count', 21)
        ->where('timing.durations.0.previous.median', 8)
        ->where('timing.cohorts.4.cells.2.converted', 22));
    $this->getJson(route('report.details', $month + ['metrik' => 'leads', 'durasi' => 'closing', 'geser' => -1, 'page' => 2]))
        ->assertOk()->assertJsonPath('total', 21)->assertJsonPath('rows.0.duration', 0)
        ->assertJsonPath('median', 8)->assertJsonCount(1, 'rows');
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-08-01']))->assertInertia(fn ($page) => $page
        ->where('timing.previousUntil', '2026-08-09'));
    $this->get(route('report', ['periode' => 'minggu', 'pada' => '2026-09-09']))->assertInertia(fn ($page) => $page
        ->where('timing.cohorts.5.start', '2026-09-07')
        ->where('timing.cohorts.4.end', '2026-09-06')
        ->where('timing.previousUntil', '2026-09-02'));
});

it('compares channels using first closing, equal observation time and estimates from wins only', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-08-01'];
    $first = arrived(['entered_at' => '2026-08-30', 'company' => 'Lintas', 'value' => 12_000_000, 'owner' => 'Bayu']);
    $first->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-02'],
        ['stage' => 'client', 'entered_at' => '2026-09-03'],
    ]);
    arrived(['entered_at' => '2026-08-31', 'company' => 'Langsung', 'value' => 4_000_000, 'owner' => 'Sari'])
        ->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-08-31']);
    arrived(['entered_at' => '2026-08-01', 'company' => 'Menunggu', 'value' => 200_000_000, 'owner' => 'Bayu'])
        ->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-10']);
    arrived(['entered_at' => '2026-08-30'])->delete();
    arrived(['entered_at' => '2026-08-04', 'channel' => 'web']);
    arrived(['entered_at' => '2026-07-03', 'channel' => 'linkedin']);
    arrived(['entered_at' => '2026-07-31', 'company' => 'Tepat waktu'])
        ->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-08-09']);
    arrived(['entered_at' => '2026-07-30', 'company' => 'Lewat batas'])
        ->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-08-10']);

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('sources.0.conversion', 33.33)
        ->has('timing.channels', 3)
        ->where('timing.channels.0.key', 'instagram')
        ->where('timing.channels.0.current.leads', 3)->where('timing.channels.0.current.converted', 2)
        ->where('timing.channels.0.current.conversion', 66.67)->where('timing.channels.0.current.median', 1.5)
        ->where('timing.channels.0.current.value', 16_000_000)
        ->where('timing.channels.0.previous.conversion', 50)->where('timing.channels.0.previous.median', 9)
        ->where('timing.channels.1.key', 'linkedin')->where('timing.channels.1.current', null)
        ->where('timing.channels.2.key', 'web')->where('timing.channels.2.previous', null)
        ->where('timing.channels.2.current.median', null)->where('timing.channels.2.current.conversion', 0));
    $query = $period + ['metrik' => 'conversion', 'performa_channel' => 1, 'channel' => 'instagram'];
    $this->getJson(route('report.details', $query + ['hasil' => 'berhasil']))->assertOk()
        ->assertJsonPath('performance.value', 16_000_000)->assertJsonPath('performance.median', 1.5)
        ->assertJsonPath('conversion', 66.67)->assertJsonPath('total', 2)->assertJsonPath('rows.0.days', 0);
    $this->getJson(route('report.details', $query + ['pj' => 'Bayu', 'hasil' => 'belum']))->assertOk()
        ->assertJsonPath('performance.value', 12_000_000)->assertJsonPath('performance.median', 3)
        ->assertJsonPath('conversion', 50)->assertJsonPath('total', 1)->assertJsonPath('rows.0.signed', null);
    $previous = $query + ['geser' => -1, 'hasil' => 'berhasil'];
    $this->getJson(route('report.details', $previous))->assertOk()
        ->assertJsonPath('until', '2026-08-09')->assertJsonPath('performance.median', 9)
        ->assertJsonPath('conversion', 50)->assertJsonPath('total', 1);
    $csv = $this->get(route('report.export', $previous + ['part' => 'lead']))->assertOk()->streamedContent();
    expect($csv)->toContain('Pengamatan hingga', 'Estimasi nilai konversi', '2026-08-09', 'Tepat waktu')
        ->not->toContain('Lewat batas', 'Lintas');
});

it('limits channel comparisons to elapsed days and disallows unrelated report filters', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-09-01'];
    arrived(['entered_at' => '2026-09-01']);
    arrived(['entered_at' => '2026-08-09'])->stageEvents()->create(['stage' => 'client', 'entered_at' => '2026-08-09']);
    arrived(['entered_at' => '2026-08-10']);
    arrived(['entered_at' => '2026-09-10']);
    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('timing.channels.0.current.leads', 1)->where('timing.channels.0.previous.leads', 1)
        ->where('timing.channels.0.previous.median', 0)->where('timing.channels.0.previous.conversion', 100));
    foreach ([
        ['metrik' => 'leads'], ['jenis' => 'konten', 'metrik' => 'planned'], ['geser' => -2],
        ['kohor' => 30], ['asal_konten' => 'tanpa'], ['performa_channel' => 'all'], ['aktif' => 1],
    ] as $bad) {
        $this->getJson(route('report.details', $bad + ['performa_channel' => 1, 'metrik' => 'conversion']))->assertUnprocessable();
    }
});

it('attributes first conversion to the current lead owner and keeps comparison-only owners visible', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-08-01'];
    $won = arrived(['entered_at' => '2026-08-31', 'owner' => 'Bayu']);
    $won->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-01'],
        ['stage' => 'client', 'entered_at' => '2026-09-02'],
    ]);
    $won->update(['owner' => 'Sari']);
    arrived(['entered_at' => '2026-08-02', 'owner' => 'Sari']);
    arrived(['entered_at' => '2026-07-30', 'owner' => 'Bayu'])
        ->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-08-10']);

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->has('timing.team.conversion', 2)
        ->where('timing.team.conversion', function ($rows) {
            $byOwner = collect($rows)->keyBy('name');

            return $byOwner['Sari']['current']['rate'] === 50 && $byOwner['Sari']['previous'] === null
                && $byOwner['Bayu']['current'] === null && $byOwner['Bayu']['previous']['rate'] === 0;
        }));
    $query = $period + ['metrik' => 'conversion', 'performa_pj' => 1];
    $this->getJson(route('report.details', $query + ['pj' => 'Sari', 'hasil' => 'berhasil']))->assertOk()
        ->assertJsonPath('count', 2)->assertJsonPath('total', 1)->assertJsonPath('rows.0.id', $won->id)
        ->assertJsonPath('conversion', 50)->assertJsonPath('performance.median', 1);
    $this->getJson(route('report.details', $query + ['geser' => -1, 'pj' => 'Bayu']))->assertOk()
        ->assertJsonPath('until', '2026-08-09')->assertJsonPath('count', 1)->assertJsonPath('conversion', 0);
});

it('compares elapsed schedules and drills into current task state independently of arrival and actor', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-09-01'];
    $old = arrived(['entered_at' => '2026-07-02', 'owner' => 'Sari', 'company' => 'Jaya']);
    $old->followUps()->createMany([
        ['scheduled_for' => '2026-09-01', 'via' => 'Telepon', 'done' => true, 'completed_at' => '2026-09-08 17:00:00', 'completed_by' => 'Ayu', 'outcome' => 'tertarik'],
        ['scheduled_for' => '2026-09-08', 'via' => 'Email'],
        ['scheduled_for' => '2026-09-09', 'via' => 'WhatsApp'],
        ['scheduled_for' => '2026-09-10', 'via' => 'WhatsApp'],
        ['scheduled_for' => '2026-08-09', 'via' => 'Telepon', 'done' => true],
        ['scheduled_for' => '2026-08-10', 'via' => 'Telepon'],
    ]);
    $closed = arrived(['owner' => 'Sari', 'status' => Lead::CLOSED, 'channel' => 'web']);
    $closed->followUps()->createMany([
        ['scheduled_for' => '2026-09-02', 'via' => 'Telepon', 'done' => true],
        ['scheduled_for' => '2026-09-03', 'via' => 'Email'],
    ]);
    $deleted = arrived(['owner' => 'Sari']);
    $deleted->followUps()->create(['scheduled_for' => '2026-09-06', 'via' => 'Email']);
    $deleted->delete();
    arrived()->followUps()->create(['scheduled_for' => '2026-09-07', 'via' => 'Email']);

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->has('timing.team.followUps', 2)
        ->where('timing.team.followUps', function ($rows) {
            $byOwner = collect($rows)->keyBy('name');

            return $byOwner['Sari']['current'] === ['total' => 4, 'done' => 2, 'overdue' => 1, 'rate' => 50]
                && $byOwner['Sari']['previous']['total'] === 1 && $byOwner['Sari']['previous']['rate'] === 100
                && $byOwner['Belum ada PJ']['current']['overdue'] === 1;
        }));
    $query = $period + ['metrik' => 'leads', 'pj' => 'Sari'];
    $this->getJson(route('report.details', $query + ['tindak_lanjut' => 'belum']))->assertOk()
        ->assertJsonPath('selection', '1–9 September 2026')
        ->assertJsonPath('count', 4)->assertJsonPath('total', 2)->assertJsonPath('tasks.rate', 50)
        ->assertJsonPath('tasks.overdue', 1)->assertJsonPath('rows.0.status', 'Terlambat')
        ->assertJsonPath('rows.1.status', 'Hari ini')->assertJsonPath('rows.1.id', $old->id);
    $this->getJson(route('report.details', $query + ['tindak_lanjut' => 'terlambat']))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('rows.0.via', 'Email');
    $done = $query + ['tindak_lanjut' => 'selesai', 'channel' => 'instagram', 'layanan' => 'PPh Badan'];
    $this->getJson(route('report.details', $done))->assertOk()
        ->assertJsonPath('tasks.rate', 33.33)->assertJsonPath('total', 1)
        ->assertJsonPath('rows.0.completed', '2026-09-09')->assertJsonPath('rows.0.actor', 'Ayu');
    $this->getJson(route('report.details', $query + ['tindak_lanjut' => 'semua', 'geser' => -1]))->assertOk()
        ->assertJsonPath('selection', '1–9 Agustus 2026')->assertJsonPath('rows.0.completed', null)
        ->assertJsonPath('count', 1)->assertJsonPath('tasks.rate', 100);
    $this->getJson(route('report.details', ['pj' => 'Belum ada PJ', 'tindak_lanjut' => 'terlambat'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('tasks.rate', 0)->assertJsonPath('rows.0.owner', 'Belum ada PJ');
    $csv = $this->get(route('report.export', $done + ['part' => 'lead']))->assertOk()->streamedContent();
    expect($csv)->toContain('Diselesaikan oleh', 'Jaya', 'Sari', 'Ayu', 'Tertarik', '2026-09-09')
        ->not->toContain('WhatsApp', 'Email', 'Estimasi');
});

it('rejects unrelated report dimensions and offsets for team drill-downs', function () {
    foreach ([['geser' => -2], ['hasil' => 'belum'], ['tindak_lanjut' => 'invalid'], ['metrik' => 'signed'], ['durasi' => 'closing'], ['jalur' => 'aktif', 'tahap' => 'lead']] as $bad) {
        $this->getJson(route('report.details', $bad + ['metrik' => 'leads', 'tindak_lanjut' => 'semua']))->assertUnprocessable();
    }
    foreach ([['geser' => -2], ['metrik' => 'leads'], ['performa_channel' => 1], ['kohor' => 30], ['performa_pj' => 2]] as $bad) {
        $this->getJson(route('report.details', $bad + ['metrik' => 'conversion', 'performa_pj' => 1]))->assertUnprocessable();
    }
});

it('counts lost arrivals once, including later closures, with the same observation time in both periods', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-08-01'];
    $closed = ['status' => Lead::CLOSED, 'entered_at' => '2026-08-31', 'closed_at' => '2026-09-09', 'closed_reason' => 'ditolak'];
    $lost = arrived(['owner' => 'Sari', 'company' => 'Cendana', 'stage' => 'proposal'] + $closed);
    $lost->stageEvents()->createMany([
        ['stage' => 'kontak', 'entered_at' => '2026-08-31'],
        ['stage' => 'proposal', 'entered_at' => '2026-09-04'],
    ]);
    arrived(['owner' => 'Bayu', 'value' => 3_000_000] + $closed);
    arrived(['closed_reason' => 'hilang_kontak', 'value' => 2_000_000] + $closed);
    arrived(['entered_at' => '2026-08-01', 'value' => 500_000_000]);
    arrived($closed)->delete();
    arrived(['entered_at' => '2026-07-31', 'closed_at' => '2026-08-09', 'closed_reason' => 'belum_butuh'] + $closed);
    arrived(['entered_at' => '2026-07-30', 'closed_at' => '2026-08-10'] + $closed);
    arrived(['entered_at' => '2026-05-01'] + $closed);

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('timing.losses.current', ['leads' => 4, 'count' => 3, 'rate' => 75, 'value' => 15_000_000])
        ->where('timing.losses.previous', ['leads' => 2, 'count' => 1, 'rate' => 50, 'value' => 10_000_000])
        ->has('timing.losses.reasons', 3)
        ->where('timing.losses.reasons.0.key', 'ditolak')
        ->where('timing.losses.reasons.0.current', ['count' => 2, 'value' => 13_000_000])
        ->where('timing.losses.reasons.0.previous.count', 0)
        ->where('timing.losses.reasons.2.label', 'Belum butuh sekarang')
        ->where('timing.losses.reasons.2.current.count', 0)
        ->where('timing.losses.reasons.2.previous.count', 1));
    $query = $period + ['metrik' => 'leads'];
    $this->getJson(route('report.details', $query + ['alasan' => 'semua']))->assertOk()
        ->assertJsonPath('total', 3)->assertJsonPath('value', 15_000_000);
    $this->getJson(route('report.details', $query + ['alasan' => 'semua', 'geser' => -1]))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('until', '2026-08-09')->assertJsonPath('rows.0.reason', 'Belum butuh sekarang');
    $filter = $query + ['alasan' => 'ditolak', 'channel' => 'instagram', 'pj' => 'Sari', 'layanan' => 'PPh Badan'];
    $this->getJson(route('report.details', $filter))->assertOk()->assertJsonPath('total', 1)
        ->assertJsonPath('value', 10_000_000)->assertJsonPath('rows.0.id', $lost->id)
        ->assertJsonPath('rows.0.closed', '2026-09-09')->assertJsonPath('rows.0.reason', 'Ditolak');
    $csv = $this->get(route('report.export', $filter + ['part' => 'lead']))->assertOk()->streamedContent();
    expect($csv)->toContain('Tanggal ditutup', 'Alasan tidak lanjut', 'Cendana', '2026-09-09', 'Ditolak', '10000000')
        ->not->toContain('Bayu', 'Hilang kontak', 'Durasi');
});

it('keeps undated and uncategorized closures, excluding reopened leads and unelapsed dates', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-09-01'];
    $closed = ['status' => Lead::CLOSED, 'value' => 0];
    arrived($closed);
    arrived(['closed_reason' => 'lama', 'closed_at' => '2026-09-08'] + $closed);
    $lead = arrived(['closed_reason' => 'ditolak', 'closed_at' => '2026-09-08'] + $closed);
    $lead->update(['status' => Lead::ACTIVE, 'closed_at' => null, 'closed_reason' => null]);
    arrived(['entered_at' => '2026-09-10'] + $closed);
    arrived(['entered_at' => '2026-08-09', 'closed_at' => '2026-08-10'] + $closed);
    arrived(['entered_at' => '2026-08-10'] + $closed);

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('timing.losses.current', ['leads' => 3, 'count' => 2, 'rate' => 66.67, 'value' => 0])
        ->where('timing.losses.previous', ['leads' => 1, 'count' => 0, 'rate' => 0, 'value' => 0])
        ->has('timing.losses.reasons', 2));
    foreach (['tanpa' => 'Tanpa alasan', 'lainnya' => 'Alasan lain'] as $reason => $label) {
        $this->getJson(route('report.details', $period + ['metrik' => 'leads', 'alasan' => $reason]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.reason', $label);
    }
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-03-01']))->assertInertia(fn ($page) => $page
        ->where('timing.losses.current.rate', null)->where('timing.losses.reasons', []));
    $this->get(route('report', ['jenis' => 'konten']))->assertInertia(fn ($page) => $page->missing('timing'));
});

it('restricts loss details to two lead cohorts with a known reason and compatible filters', function () {
    foreach ([['alasan' => 'unknown'], ['geser' => -2], ['metrik' => 'signed'], ['jenis' => 'konten', 'metrik' => 'planned'],
        ['durasi' => 'closing'], ['tindak_lanjut' => 'semua'], ['hasil' => 'belum'], ['berhenti' => 1], ['tahap' => 'lead'],
        ['awal' => '2026-09-01', 'akhir' => '2026-09-05']] as $bad) {
        $this->getJson(route('report.details', $bad + ['metrik' => 'leads', 'alasan' => 'semua']))->assertUnprocessable();
    }
});

it('attributes a loss once at its final stage and divides by distinct leads reaching each stage', function () {
    $period = ['periode' => 'bulan', 'pada' => '2026-09-01'];
    $closed = ['status' => Lead::CLOSED, 'closed_at' => '2026-09-09', 'closed_reason' => 'ditolak'];
    $back = arrived(['company' => 'Kembali', 'stage' => 'kontak', 'stage_changed_at' => '2026-09-08'] + $closed);
    $back->stageEvents()->createMany([
        ['stage' => 'kontak', 'entered_at' => '2026-09-05'],
        ['stage' => 'proposal', 'entered_at' => '2026-09-06'],
        ['stage' => 'proposal', 'entered_at' => '2026-09-07'],
        ['stage' => 'kontak', 'entered_at' => '2026-09-08'],
    ]);
    arrived(['stage' => 'proposal', 'company' => 'Terhenti', 'value' => 12_000_000] + $closed);
    arrived(['stage' => 'deal']);
    arrived(['stage' => 'lead']);
    arrived(['stage' => 'proposal'] + $closed)->delete();
    $prior = arrived(['stage' => 'proposal', 'entered_at' => '2026-08-01', 'stage_changed_at' => '2026-08-10', 'closed_at' => '2026-08-11'] + $closed);
    $prior->stageEvents()->createMany([
        ['stage' => 'kontak', 'entered_at' => '2026-08-06'],
        ['stage' => 'proposal', 'entered_at' => '2026-08-10'],
    ]);

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('timing.losses.current.count', 2)
        ->where('timing.losses.groups.tahap', function ($rows) {
            $stages = collect($rows)->keyBy('key');

            return $stages['lead']['current']['leads'] === 4 && $stages['lead']['current']['count'] === 0
                && $stages['kontak']['current']['count'] === 1 && $stages['kontak']['current']['leads'] === 3
                && $stages['kontak']['previous']['leads'] === 1 && $stages['kontak']['previous']['count'] === 0
                && $stages['proposal']['previous'] === null
                && $stages['proposal']['current'] === ['leads' => 3, 'count' => 1, 'value' => 12_000_000, 'rate' => 33.33]
                && $stages['deal']['current']['count'] === 0;
        }));
    $query = $period + ['metrik' => 'leads', 'alasan' => 'semua', 'titik' => 'tahap', 'kelompok' => 'proposal'];
    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('total', 1)
        ->assertJsonPath('rows.0.name', 'PT Terhenti')->assertJsonPath('value', 12_000_000);
    $this->getJson(route('report.details', $query + ['geser' => -1]))->assertOk()->assertJsonPath('total', 0);
    $csv = $this->get(route('report.export', $query + ['part' => 'lead']))->assertOk()->streamedContent();
    expect($csv)->toContain('Terhenti', 'Proposal', 'Ditolak')->not->toContain('Kembali');
});

it('compares channel, owner and main service loss rates with filtered details and exports', function () {
    $closed = ['status' => Lead::CLOSED, 'closed_at' => '2026-09-08', 'closed_reason' => 'hilang_kontak'];
    arrived(['company' => 'Bersama', 'owner' => 'Sari', 'service_choices' => ['Pajak' => ['PPN', 'PPh Badan'], 'Legal' => ['Pendirian PT']]] + $closed);
    arrived(['company' => 'Warisan', 'owner' => 'Sari', 'service' => 'PPh Badan', 'channel' => 'web', 'value' => 2_000_000] + $closed);
    arrived(['owner' => 'Sari', 'service' => 'PPN']);
    arrived(['company' => 'Mandiri', 'service' => 'Layanan lama'] + $closed);
    arrived(['company' => 'Dahulu', 'owner' => 'Dewi', 'entered_at' => '2026-08-31', 'closed_at' => '2026-08-31', 'channel' => 'linkedin'] + $closed);

    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('timing.losses.current.count', 3)
        ->where('timing.losses.groups.channel', function ($rows) {
            $channels = collect($rows)->keyBy('key');

            return $channels['instagram']['current']['rate'] === 66.67 && $channels['web']['current']['rate'] === 100
                && $channels['linkedin']['current'] === null && $channels['linkedin']['previous']['rate'] === 100;
        })
        ->where('timing.losses.groups.pj', function ($rows) {
            $owners = collect($rows)->keyBy('key');

            return $owners['Sari']['current']['rate'] === 66.67 && $owners['Belum ada PJ']['current']['count'] === 1
                && $owners['Dewi']['current'] === null;
        })
        ->has('timing.losses.groups.layanan', 3)
        ->where('timing.losses.groups.layanan', function ($rows) {
            $services = collect($rows)->keyBy('key');

            return $services['Pajak']['current'] === ['leads' => 3, 'count' => 2, 'value' => 12_000_000, 'rate' => 66.67]
                && $services['Legal']['current']['count'] === 1 && $services['Layanan lama']['current']['count'] === 1;
        }));
    $query = ['metrik' => 'leads', 'alasan' => 'semua'];
    foreach ([['channel', 'instagram', 2], ['pj', 'Sari', 2], ['pj', 'Belum ada PJ', 1], ['layanan', 'Pajak', 2], ['layanan', 'Legal', 1], ['layanan', 'Layanan lama', 1]] as [$dimension,$group,$count]) {
        $this->getJson(route('report.details', $query + ['titik' => $dimension, 'kelompok' => $group]))->assertOk()->assertJsonPath('total', $count);
    }
    $this->getJson(route('report.details', $query + ['titik' => 'pj', 'kelompok' => 'Dewi', 'geser' => -1]))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.name', 'PT Dahulu');
    $csv = $this->get(route('report.export', $query + ['part' => 'lead', 'titik' => 'layanan', 'kelompok' => 'Pajak', 'channel' => 'web']))->assertOk()->streamedContent();
    expect($csv)->toContain('Warisan', '2000000')->not->toContain('Mandiri', 'Bersama', 'Dahulu');
});

it('rejects loss groups without a matching dimension and loss report', function () {
    foreach ([['titik' => 'pj'], ['kelompok' => 'Sari'], ['titik' => 'unknown', 'kelompok' => 'Sari'],
        ['titik' => 'channel', 'kelompok' => 'web', 'alasan' => 'ditolak'], ['titik' => 'pj', 'kelompok' => ['Sari']]] as $bad) {
        $this->getJson(route('report.details', $bad + ['metrik' => 'leads', 'alasan' => 'semua']))->assertUnprocessable();
    }
    $this->getJson(route('report.details', ['metrik' => 'leads', 'titik' => 'pj', 'kelompok' => 'Sari']))->assertUnprocessable();
});

it('separates the furthest stage reached from current stalls and closed leads in one arrival cohort', function () {
    $dates = ['entered_at' => '2026-09-01', 'stage_changed_at' => '2026-09-01'];
    $back = arrived(['stage' => 'kontak', 'owner' => 'Ana', 'company' => 'Kembali'] + $dates);
    $back->stageEvents()->createMany([
        ['stage' => 'proposal', 'entered_at' => '2026-09-06'],
        ['stage' => 'proposal', 'entered_at' => '2026-09-07'],
        ['stage' => 'kontak', 'entered_at' => '2026-09-08'],
    ]);
    arrived(['stage' => 'kontak', 'stage_changed_at' => '2026-09-02'] + $dates); // Exactly seven days.
    $closed = arrived(['stage' => 'kontak', 'company' => 'Selesai', 'owner' => 'Dian'] + $dates);
    $closed->closeWithReason('ditolak', 'Private note', null);
    arrived(['stage' => 'client'] + $dates);
    arrived(['stage' => 'kontak', 'entered_at' => '2026-08-30'] + $dates);
    $range = ['dari' => '2026-09-01', 'sampai' => '2026-09-05'];
    $this->get(route('report', $range))->assertInertia(fn ($page) => $page
        ->where('funnel.0.count', 4)->where('funnel.1.count', 4)
        ->where('funnel.1.active', 2)->where('funnel.1.stalled', 1)
        ->where('funnel.1.closed', 1)->where('funnel.1.threshold', 7)
        ->where('funnel.2.count', 2)->where('funnel.2.dropped', 2)
        ->where('funnel.3.count', 2)->where('funnel.3.active', 0)
        ->where('funnel.4.count', 1)->where('funnel.5.count', 1)
        ->where('funnel.5.threshold', null)->where('funnel.5.stalled', 0));

    $scope = $range + ['metrik' => 'leads', 'tahap' => 'kontak'];
    foreach (['belum' => 2, 'aktif' => 2, 'mandek' => 1, 'berhenti' => 1] as $path => $count) {
        $this->getJson(route('report.details', $scope + ['jalur' => $path]))
            ->assertOk()->assertJsonPath('total', $count);
    }
    $this->getJson(route('report.details', ['tahap' => 'proposal', 'jalur' => 'belum'] + $scope))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.id', $back->id)
        ->assertJsonPath('rows.0.stage', 'Kontak');
    $this->getJson(route('report.details', $scope + ['jalur' => 'mandek', 'pj' => 'Ana']))
        ->assertOk()->assertJsonPath('rows.0.stageDays', 8);
    $this->getJson(route('report.details', $scope + ['jalur' => 'berhenti']))
        ->assertOk()->assertJsonPath('rows.0.reason', 'Ditolak')->assertJsonMissingPath('rows.0.closed_note');
    $csv = $this->get(route('report.export', $scope + ['part' => 'lead', 'jalur' => 'berhenti', 'pj' => 'Dian']))
        ->assertOk()->streamedContent();
    expect($csv)->toContain('Selesai', 'Ditolak')->not->toContain('Kembali', 'Private note');
});

it('keeps invalid stage paths out of the report detail and export queries', function () {
    $query = ['metrik' => 'leads', 'jalur' => 'belum'];
    foreach ([[], ['tahap' => 'client'], ['tahap' => 'other'], ['tahap' => 'deal', 'aktif' => 1],
        ['tahap' => 'deal', 'jalur' => 'lain'], ['tahap' => 'lead', 'metrik' => 'signed'],
        ['tahap' => 'lead', 'jenis' => 'konten', 'metrik' => 'published']] as $bad) {
        $this->getJson(route('report.details', $bad + $query))->assertUnprocessable();
    }
    $this->getJson(route('report.export', $query + ['part' => 'lead']))->assertUnprocessable();
});

it('drills into the original conversion cohort even when only one arrival day is selected', function () {
    $won = arrived(['company' => 'Andalan', 'owner' => 'Sri', 'entered_at' => '2026-09-01']);
    $won->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-06'],
        ['stage' => 'client', 'entered_at' => '2026-09-07'],
    ]);
    $open = arrived(['company' => 'Maju', 'entered_at' => '2026-09-01', 'channel' => 'web']);
    $open->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-08']);
    arrived(['entered_at' => '2026-08-15'])->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-02']);
    arrived();
    $scope = ['dari' => '2026-09-01', 'sampai' => '2026-09-07'];
    $focus = $scope + ['metrik' => 'conversion', 'awal' => '2026-09-01', 'akhir' => '2026-09-01'];
    $this->getJson(route('report.details', $focus + ['hasil' => 'berhasil']))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('count', 2)
        ->assertJsonPath('conversion', 50)->assertJsonPath('converted', 1)
        ->assertJsonPath('rows.0.id', $won->id)->assertJsonPath('rows.0.days', 5)
        ->assertJsonPath('rows.0.signed', '2026-09-06')->assertJsonMissingPath('rows.0.pic');
    $this->getJson(route('report.details', $focus + ['hasil' => 'belum']))
        ->assertOk()->assertJsonPath('rows.0.id', $open->id)->assertJsonPath('rows.0.signed', null);
    $this->getJson(route('report.details', $scope + ['metrik' => 'signed']))
        ->assertOk()->assertJsonPath('total', 2);
    $this->getJson(route('report.details', $scope + ['metrik' => 'signed', 'awal' => '2026-09-07', 'akhir' => '2026-09-07']))
        ->assertOk()->assertJsonPath('total', 0);
    $this->getJson(route('report.details', $scope + ['metrik' => 'leads', 'tahap' => 'client']))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.id', $won->id);
});

it('filters by service, channel and owner before paging, and exports all matching rows', function () {
    foreach (range(1, 21) as $i) {
        arrived(['company' => 'Prima '.$i, 'owner' => 'Sri', 'service_choices' => ['Pajak' => ['PPN', 'Audit']]]);
    }
    arrived(['company' => 'Beda layanan', 'owner' => 'Sri']);
    arrived(['company' => 'Beda PJ', 'owner' => 'Andi', 'service' => 'Audit']);
    arrived(['company' => 'Beda channel', 'owner' => 'Sri', 'service' => 'Audit', 'channel' => 'web']);
    $filters = ['metrik' => 'value', 'channel' => 'instagram', 'pj' => 'Sri', 'layanan' => 'Audit', 'page' => 2];
    $this->getJson(route('report.details', $filters))
        ->assertOk()->assertJsonPath('total', 21)->assertJsonPath('value', 210000000)
        ->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.name', 'PT Prima 1');
    $file = $this->get(route('report.export', ['part' => 'lead'] + $filters))->assertOk()->streamedContent();
    expect(substr_count($file, 'PT Prima'))->toBe(21)->and($file)->not->toContain('Beda');
    $this->getJson(route('report.details', ['metrik' => 'leads', 'geser' => -1]))
        ->assertOk()->assertJsonPath('total', 0);
});

it('keeps multi-channel content unique, including late, published and upcoming details', function () {
    scheduled(['title' => 'Terlewat', 'scheduled_for' => '2026-09-08', 'channels' => ['instagram', 'web']]);
    scheduled(['title' => 'Sudah', 'scheduled_for' => '2026-09-08', 'status' => 'published']);
    scheduled(['title' => 'Segera', 'scheduled_for' => '2026-09-09']);
    $query = ['jenis' => 'konten', 'pj' => 'Sari', 'channel' => 'instagram'];
    foreach (['planned' => 3, 'late' => 1, 'published' => 1, 'upcoming' => 1] as $metric => $total) {
        $this->getJson(route('report.details', $query + ['metrik' => $metric]))
            ->assertOk()->assertJsonPath('total', $total);
    }
    $file = $this->get(route('report.export', ['part' => 'konten', 'metrik' => 'late'] + $query))
        ->assertOk()->streamedContent();
    expect($file)->toContain('Terlewat')->not->toContain('Sudah', 'Segera');
});

it('rejects mismatched metrics, invalid pages, and chart selections outside the report', function () {
    foreach ([['metrik' => 'late'], ['jenis' => 'konten', 'metrik' => 'leads'], ['page' => 0],
        ['awal' => '2026-09-02'], ['awal' => '2026-09-02', 'akhir' => '2026-09-12'], ['geser' => -6]] as $bad) {
        $this->getJson(route('report.details', $bad + ['metrik' => 'leads']))->assertUnprocessable();
    }
});

it('uses scheduled dates for the content chart and counts a multi-channel piece once', function () {
    scheduled(['scheduled_for' => '2026-09-08', 'channels' => ['instagram', 'tiktok']]);
    scheduled(['scheduled_for' => '2026-09-08', 'status' => 'published']);
    scheduled(['scheduled_for' => '2026-09-09']);
    scheduled(['scheduled_for' => '2026-09-10']);
    $this->get(route('report', ['jenis' => 'konten', 'dari' => '2026-09-08', 'sampai' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page->where('kind', 'konten')->missing('sources')->missing('funnel')
            ->where('summary.0.value', 3)->where('summary.1.value', 1)
            ->where('summary.2.value', 1)->where('summary.3.value', 1)
            ->has('trend.current', 2)->where('trend.current.0.planned', 2)
            ->where('trend.current.1.upcoming', 1)->where('channels.0.planned', 3)
            ->where('channels.1.planned', 1)->where('owners.0.late', 1));
});

it('keeps work due today distinct from future and published posts in a weekly bucket', function () {
    scheduled(['scheduled_for' => '2026-09-09', 'channels' => ['instagram', 'tiktok']]);
    scheduled(['scheduled_for' => '2026-09-09', 'status' => 'published']);
    scheduled(['scheduled_for' => '2026-09-10']);
    $query = ['jenis' => 'konten', 'dari' => '2026-09-01', 'sampai' => '2026-10-12'];
    $this->get(route('report', $query))
        ->assertInertia(fn ($page) => $page->where('trend.step', 7)
            ->where('trend.current.1.upcoming', 2)->where('trend.current.1.dueToday', 1));
    $this->getJson(route('report.details', $query + [
        'metrik' => 'upcoming', 'awal' => '2026-09-09', 'akhir' => '2026-09-09',
    ]))->assertOk()->assertJsonPath('total', 1);
});

it('bounds wide charts and accepts an inclusive single day', function () {
    arrived(['entered_at' => '2026-09-09']);
    $this->get(route('report', ['dari' => '2026-09-09', 'sampai' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page->has('trend.current', 1)->where('trend.current.0.leads', 1));
    $this->get(route('report', ['dari' => '2025-01-01', 'sampai' => '2026-09-09']))
        ->assertInertia(fn ($page) => $page->where('trend.current', fn ($rows) => count($rows) <= 24 && collect($rows)->sum('leads') === 1 && collect($rows)->last()['to'] === '2026-09-09'));
    expect(Report::between('2026-02-30', '2026-03-06')->kind)->toBe('bulan');
});

it('keeps the six content totals aligned with the date labels and the previous period across New Year', function () {
    Carbon::setTestNow('2027-01-10 09:00:00');
    foreach (['2026-12-30', '2026-12-31', '2027-01-01'] as $day) {
        scheduled(['scheduled_for' => $day]);
    }
    scheduled(['scheduled_for' => '2027-01-02', 'status' => 'published', 'channels' => ['instagram', 'tiktok']]);

    $this->get(route('report', ['jenis' => 'konten', 'dari' => '2027-01-01', 'sampai' => '2027-01-02']))
        ->assertInertia(fn ($page) => $page
            ->has('historyLabels', 6)
            ->where('historyLabels.4', '30–31 Desember 2026')
            ->where('historyLabels.5', '1–2 Januari 2027')
            ->where('summary.0.series', [0, 0, 0, 0, 2, 2])
            ->where('summary.1.series', [0, 0, 0, 0, 0, 1])
            ->where('summary.3.series', [0, 0, 0, 0, 2, 1])
            ->where('summary.3.was', 2)
            ->where('summary.3.value', 1));
});

it('compares cumulative arrivals, first signings, whole-cohort rates and values against calendar targets', function () {
    $this->actingAs(User::factory()->create(['access_role' => 'manager']))->put(route('report.targets'), [
        'month' => '2026-09', 'revision' => 0, 'leads' => 60, 'signed' => 30,
        'conversion' => 40, 'value' => 45_000_000, 'published' => null, 'on_time' => null,
    ])->assertSessionHasNoErrors();
    arrived(['entered_at' => '2026-08-29'])->stageEvents()->createMany([
        ['stage' => 'deal', 'entered_at' => '2026-09-01'],
        ['stage' => 'client', 'entered_at' => '2026-09-02'],
    ]);
    arrived(['entered_at' => '2026-09-02'])->stageEvents()->create(['stage' => 'deal', 'entered_at' => '2026-09-03']);
    arrived(['entered_at' => '2026-09-03']);
    arrived(['entered_at' => '2026-09-03']);

    $this->get(route('report', ['dari' => '2026-09-01', 'sampai' => '2026-09-03']))->assertInertia(fn ($page) => $page
        ->where('targets.chart.leads.current', [0, 1, 3])
        ->where('targets.chart.leads.previous', [1, 1, 1])
        ->where('targets.chart.signed.current', [1, 1, 2])
        ->where('targets.chart.conversion.current', [null, 100, 33.33])
        ->where('targets.chart.conversion.previous', [0, 0, 0])
        ->where('targets.chart.conversion.target.2', 40)
        ->where('targets.chart.value.target.2', 4_500_000)
        ->where('targets.chart.value.current.2', 30_000_000)
        ->where('targets.chart.leads.target.2', 6)
        ->where('targets.chart.leads.target.29', 60));
});

it('uses leap years and never extends a short comparison month with artificial zeros', function () {
    foreach (['2024-02', '2024-03'] as $month) {
        $this->actingAs(User::factory()->create(['access_role' => 'admin']))->put(route('report.targets'), [
            'month' => $month, 'revision' => 0, 'leads' => 58, 'signed' => null,
            'conversion' => null, 'value' => null, 'published' => null, 'on_time' => null,
        ])->assertSessionHasNoErrors();
    }
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2024-02-01']))->assertInertia(fn ($page) => $page
        ->has('targets.chart.leads.target', 29)
        ->where('targets.chart.leads.target.0', 2)
        ->where('targets.chart.leads.target.28', 58));
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2024-03-01']))->assertInertia(fn ($page) => $page
        ->has('targets.chart.leads.current', 31)
        ->has('targets.chart.leads.previous', 29));
});

it('groups only currently postponed arrivals using the WITA calendar even for a past report', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-08 16:01:00 UTC'));
    $period = ['dari' => '2026-08-22', 'sampai' => '2026-08-31'];
    $closed = ['entered_at' => '2026-08-31', 'status' => Lead::CLOSED, 'closed_at' => '2026-09-06', 'closed_reason' => 'belum_butuh'];
    $today = arrived(['revisit_on' => '2026-09-09'] + $closed);
    $late = arrived(['revisit_on' => '2026-09-07', 'value' => 4_000_000] + $closed);
    $next = arrived(['revisit_on' => '2026-09-10', 'value' => 0] + $closed);
    $missing = arrived(['closed_at' => null] + $closed);
    foreach (['ditolak', 'hilang_kontak', 'lainnya', null] as $other) {
        arrived(['closed_reason' => $other, 'revisit_on' => '2026-09-08'] + $closed);
    }
    arrived(['entered_at' => '2026-08-21'] + $closed);
    arrived(['status' => Lead::ACTIVE] + $closed);
    arrived(['closed_at' => '2026-09-10'] + $closed);
    arrived($closed)->delete();

    $this->get(route('report', $period))->assertInertia(fn ($page) => $page
        ->where('timing.losses.current.count', 8)
        ->where('timing.losses.recovery.jatuh-tempo', ['count' => 2, 'value' => 14_000_000])
        ->where('timing.losses.recovery.terjadwal', ['count' => 1, 'value' => 0])
        ->where('timing.losses.recovery.tanpa-jadwal', ['count' => 1, 'value' => 10_000_000]));

    $query = $period + ['metrik' => 'leads', 'alasan' => 'belum_butuh'];
    foreach (['jatuh-tempo' => [$late, $today], 'terjadwal' => [$next], 'tanpa-jadwal' => [$missing],
        'semua' => [$late, $today, $next, $missing]] as $group => $expected) {
        $rows = $this->getJson(route('report.details', $query + ['kembali' => $group]))->assertOk()
            ->assertJsonPath('until', '2026-09-09')->assertJsonPath('total', count($expected))->json('rows');
        expect(array_column($rows, 'id'))->toBe(array_column($expected, 'id'));
    }

    $this->delete(route('leads.closure.destroy', $today))->assertRedirect();
    $this->getJson(route('report.details', $query + ['kembali' => 'jatuh-tempo']))->assertJsonPath('total', 1);
    $this->get(route('report', $period))->assertInertia(fn ($page) => $page->where('timing.losses.recovery.jatuh-tempo.count', 1));
});

it('keeps schedule dates, filtered rows and recovery exports in sync across pages', function () {
    $closed = ['status' => Lead::CLOSED, 'closed_at' => '2026-09-06', 'closed_reason' => 'belum_butuh', 'revisit_on' => '2026-09-08'];
    foreach (range(1, 21) as $i) {
        arrived(['company' => "Kantor $i", 'value' => $i, 'owner' => 'Sari'] + $closed);
    }
    arrived(['company' => 'Terlambat', 'owner' => 'Lina'] + $closed);
    arrived(['company' => 'Nanti', 'owner' => 'Sari', 'revisit_on' => '2026-09-11'] + $closed);
    $query = ['metrik' => 'leads', 'alasan' => 'belum_butuh', 'kembali' => 'jatuh-tempo',
        'pj' => 'Sari', 'channel' => 'instagram', 'layanan' => 'PPh Badan', 'page' => 2];

    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('total', 21)
        ->assertJsonPath('value', 231)->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.name', 'PT Kantor 1')
        ->assertJsonPath('rows.0.lastContact', '2026-09-05')->assertJsonPath('rows.0.revisitOn', '2026-09-08')
        ->assertJsonPath('rows.0.recovery', 'jatuh-tempo');
    $csv = $this->get(route('report.export', $query + ['part' => 'lead']))->assertOk()->streamedContent();
    expect($csv)->toContain('Kontak terakhir', 'Hubungi kembali', 'Status jadwal', 'Sudah waktunya', '2026-09-08', 'Kantor 21')
        ->not->toContain('Terlambat', 'Nanti');
    expect(substr_count($csv, 'PT Kantor '))->toBe(21);
});

it('rejects inconsistent recovery filters, including comparisons that would imply a historical schedule', function () {
    $base = ['metrik' => 'leads', 'kembali' => 'semua'];
    $this->getJson(route('report.details', $base))->assertUnprocessable();
    foreach ([['kembali' => 'invalid'], ['alasan' => 'semua'], ['alasan' => 'hilang_kontak'], ['geser' => -1],
        ['metrik' => 'signed'], ['jenis' => 'konten'], ['titik' => 'pj', 'kelompok' => 'Sari'], ['hasil' => 'belum']] as $bad) {
        $this->getJson(route('report.details', $bad + $base + ['alasan' => 'belum_butuh']))->assertUnprocessable();
    }
    $this->getJson(route('report.export', $base + ['part' => 'lead', 'alasan' => 'ditolak']))->assertUnprocessable();
});
