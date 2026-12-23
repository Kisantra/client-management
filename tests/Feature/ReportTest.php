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
