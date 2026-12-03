<?php

use App\Models\ContentIdea;
use App\Models\NewsItem;
use App\Models\User;
use App\Support\Headline;
use App\Support\NewsReader;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;

/*
| The morning edition, stored. Google News and Claude are faked (see
| tests/Support/news.php). "Now" is 09:00 WITA on 3 December.
*/

beforeEach(function () {
    Carbon::setTestNow('2026-12-03 01:00:00');
    Http::preventStrayRequests();
    /* Rendering a page must not reach for the SSR server, which would be a
       stray request wherever a built bundle happens to be lying around. */
    config(['inertia.ssr.enabled' => false]);

    config([
        'news.queries' => ['pajak'],
        'services.anthropic.key' => 'test-key',
        'news.judge.batch' => 50,
        'news.daily_limit' => 10,
    ]);
});

const PTKP = 'Kaji Kenaikan PTKP, Pemerintah Pertimbangkan Itemized Deduction - DDTCNews';
const PTKP_AGAIN = 'Pemerintah Lirik Itemized Deduction untuk PTKP 2027 - Kontan';
const CORETAX = 'Jelang Tenggat, Ini Cara Bayar Kode Billing di Coretax - DDTCNews';
const VEHICLES = 'Pemutihan Pajak Kendaraan Jatim Diperpanjang - detikcom';

/** The usual morning: newest first, the batch reads PTKP_AGAIN, CORETAX, PTKP, VEHICLES. */
function usualMorning(): void
{
    fakeGoogleNews(['pajak' => [VEHICLES, PTKP, CORETAX, PTKP_AGAIN]]);
}

function usualScores(): array
{
    return [
        ['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'PTKP, media lain.'],
        ['id' => 2, 'score' => 9, 'category' => 'DJP/Operasional', 'reason' => 'Tenggat Coretax.'],
        ['id' => 3, 'score' => 10, 'category' => 'Kebijakan', 'reason' => 'PTKP.'],
        ['id' => 4, 'score' => 1, 'category' => 'Lainnya', 'reason' => 'Kendaraan.'],
    ];
}

function storedStory(string $title, array $attributes = []): NewsItem
{
    return NewsItem::create([
        'title' => Headline::title($title),
        'source' => Headline::publisher($title),
        'url' => 'https://news.google.com/rss/articles/old',
        'published_at' => now()->subDay(),
        'score' => 10,
        'fingerprint' => Headline::fingerprint($title),
        ...$attributes,
    ]);
}

it('stores the morning edition, one story per event, and nothing else', function () {
    usualMorning();

    /* The shortlist reads PTKP, PTKP_AGAIN, CORETAX. */
    fakeClaude([
        claudeScores(usualScores()),
        claudePicks([
            ['id' => 1, 'topic' => 'Kajian PTKP 2027', 'same_as' => [2]],
            ['id' => 3, 'topic' => 'Tenggat billing Coretax', 'same_as' => []],
        ]),
    ]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('2 berita disimpan')
        ->assertSuccessful();

    expect(NewsItem::orderByDesc('score')->pluck('title')->all())->toBe([
        Headline::title(PTKP),
        Headline::title(CORETAX),
    ]);

    $ptkp = NewsItem::firstWhere('fingerprint', Headline::fingerprint(PTKP));

    expect($ptkp->picked_on->toDateString())->toBe('2026-12-03')
        ->and($ptkp->topic)->toBe('Kajian PTKP 2027')
        ->and($ptkp->score)->toBe(10)
        ->and($ptkp->category)->toBe('Kebijakan')
        ->and($ptkp->source)->toBe('DDTCNews')
        ->and($ptkp->url)->toStartWith('https://news.google.com/rss/articles/')
        ->and($ptkp->summary)->toBeNull();
});

it('keeps to the daily limit even when the editor offers more', function () {
    config(['news.daily_limit' => 1]);
    usualMorning();

    fakeClaude([
        claudeScores(usualScores()),
        claudePicks([
            ['id' => 1, 'topic' => 'PTKP', 'same_as' => []],
            ['id' => 3, 'topic' => 'Coretax', 'same_as' => []],
        ]),
    ]);

    $this->artisan('news:collect')->assertSuccessful();

    expect(NewsItem::pluck('title')->all())->toBe([Headline::title(PTKP)]);
});

it('leaves out what an earlier morning showed, and tells the editor what that was', function () {
    storedStory(PTKP, ['picked_on' => '2026-12-02', 'topic' => 'Kajian PTKP 2027']);
    usualMorning();

    /* Without the stored story the batch reads PTKP_AGAIN, CORETAX, VEHICLES. */
    $sent = fakeClaude([
        claudeScores([
            ['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'PTKP lagi.'],
            ['id' => 2, 'score' => 9, 'category' => 'DJP/Operasional', 'reason' => 'Coretax.'],
            ['id' => 3, 'score' => 1, 'category' => 'Lainnya', 'reason' => 'Kendaraan.'],
        ]),
        claudePicks([['id' => 2, 'topic' => 'Tenggat billing Coretax', 'same_as' => []]]),
    ]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('(1 sudah pernah tampil)')
        ->assertSuccessful();

    expect(claudeRequest($sent, 0)['messages'][0]['content'])->not->toContain('Kaji Kenaikan PTKP')
        ->and(claudeRequest($sent, 1)['messages'][0]['content'])
        ->toContain("Sudah tampil beberapa hari terakhir:\n- Kaji Kenaikan PTKP");

    expect(NewsItem::count())->toBe(2);
});

it('replaces the morning\'s choices on a second run, but keeps one turned into an idea and the old sheet\'s rows', function () {
    $dropped = storedStory('Berita Pagi yang Tergeser - Media', ['picked_on' => '2026-12-03']);
    $idea = ContentIdea::create(['title' => 'Ide dari berita']);
    $kept = storedStory('Berita yang Sudah Jadi Ide - Media', ['picked_on' => '2026-12-03', 'content_idea_id' => $idea->id]);
    $sheet = storedStory('Berita dari Sheet Lama - Media');

    usualMorning();

    fakeClaude([
        claudeScores(usualScores()),
        claudePicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => [2]]]),
    ]);

    $this->artisan('news:collect')->assertSuccessful();

    expect(NewsItem::find($dropped->id))->toBeNull()
        ->and(NewsItem::find($kept->id))->not->toBeNull()
        ->and(NewsItem::find($sheet->id))->not->toBeNull()
        ->and(NewsItem::where('fingerprint', Headline::fingerprint(PTKP))->exists())->toBeTrue();
});

it('falls back to the highest scores when the editor cannot be reached', function () {
    config(['news.daily_limit' => 2]);
    usualMorning();

    fakeClaude([claudeScores(usualScores()), claudeIsDown()]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('Claude:')
        ->assertSuccessful();

    /* Unedited, so the same event can appear twice — worse than an edited
       page, better than an empty one. */
    expect(NewsItem::orderByDesc('score')->orderByDesc('published_at')->pluck('title')->all())->toBe([
        Headline::title(PTKP),
        Headline::title(PTKP_AGAIN),
    ]);
});

it('keeps the page as it was when nothing could be judged', function () {
    $earlier = storedStory('Pilihan Pagi Ini - Media', ['picked_on' => '2026-12-03']);
    usualMorning();

    fakeClaude([claudeIsDown()]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('Tidak ada berita yang berhasil dinilai')
        ->assertFailed();

    expect(NewsItem::find($earlier->id))->not->toBeNull()
        ->and(NewsItem::count())->toBe(1);
});

it('will not run without a key', function () {
    config(['services.anthropic.key' => null]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('ANTHROPIC_API_KEY belum diisi')
        ->assertFailed();

    Http::assertNothingSent();
});

it('stores nothing on a dry run', function () {
    usualMorning();

    fakeClaude([
        claudeScores(usualScores()),
        claudePicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => [2]]]),
    ]);

    $this->artisan('news:collect --dry-run')
        ->expectsOutputToContain('Dry run')
        ->assertSuccessful();

    expect(NewsItem::count())->toBe(0);
});

it('runs every morning at six WITA, an hour before the team opens the app', function () {
    $this->artisan('schedule:list')->assertSuccessful();

    $event = collect(app(Schedule::class)->events())
        ->first(fn ($event) => str_contains((string) $event->command, 'news:collect'));

    expect($event)->not->toBeNull()
        ->and($event->expression)->toBe('0 6 * * *')
        ->and($event->timezone)->toBe('Asia/Makassar');
});

it('opens each pick\'s article for its picture and a summary', function () {
    fakeGoogleNews(['pajak' => [VEHICLES, PTKP, CORETAX, PTKP_AGAIN]], articles: [
        PTKP => articlePage(articleText('kajian PTKP'), 'https://img.test/ptkp.jpg'),
        CORETAX => articlePage(articleText('billing Coretax'), 'https://img.test/coretax.jpg'),
    ]);

    $sent = fakeClaude([
        claudeScores(usualScores()),
        claudePicks([
            ['id' => 1, 'topic' => 'Kajian PTKP 2027', 'same_as' => [2]],
            ['id' => 3, 'topic' => 'Tenggat billing Coretax', 'same_as' => []],
        ]),
        claudeSummaries([
            ['id' => 1, 'summary' => 'Pemerintah mengkaji PTKP. Karyawan perlu memantau.'],
            ['id' => 2, 'summary' => 'Tenggat billing Coretax mendekat. Wajib pajak perlu membayar.'],
        ]),
    ]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('2 dengan foto, 2 dengan ringkasan')
        ->assertSuccessful();

    $ptkp = NewsItem::firstWhere('fingerprint', Headline::fingerprint(PTKP));

    expect($ptkp->article_url)->toBe('https://publisher.test/'.articleId(PTKP))
        ->and($ptkp->image_url)->toBe('https://img.test/ptkp.jpg')
        ->and($ptkp->summary)->toBe('Pemerintah mengkaji PTKP. Karyawan perlu memantau.')
        ->and($ptkp->url)->toStartWith('https://news.google.com/rss/articles/');

    $asked = claudeRequest($sent, 2)['messages'][0]['content'];

    expect($asked)->toContain('Artikel 1: Kaji Kenaikan PTKP')
        ->toContain('Paragraf 1 berita tentang kajian PTKP')
        ->not->toContain('Menu');
});

it('reads the same event from another outlet when the pick\'s own article will not open', function () {
    /* DDTCNews leads nowhere; Kontan, folded into the same pick, opens. */
    fakeGoogleNews(['pajak' => [VEHICLES, PTKP, CORETAX, PTKP_AGAIN]], articles: [
        PTKP_AGAIN => articlePage(articleText('PTKP dari Kontan')),
    ]);

    fakeClaude([
        claudeScores(usualScores()),
        claudePicks([['id' => 1, 'topic' => 'Kajian PTKP 2027', 'same_as' => [2]]]),
        claudeSummaries([['id' => 1, 'summary' => 'Ringkasan dari Kontan.']]),
    ]);

    $this->artisan('news:collect')->assertSuccessful();

    $stored = NewsItem::sole();

    expect($stored->fingerprint)->toBe(Headline::fingerprint(PTKP_AGAIN))
        ->and($stored->source)->toBe('Kontan')
        ->and($stored->summary)->toBe('Ringkasan dari Kontan.')
        ->and($stored->topic)->toBe('Kajian PTKP 2027')
        ->and($stored->score)->toBe(10);
});

it('keeps the picture of an article with nothing in it to summarise', function () {
    fakeGoogleNews(['pajak' => [VEHICLES, PTKP, CORETAX, PTKP_AGAIN]], articles: [
        PTKP => articlePage('Foto saja.', 'https://img.test/galeri.jpg'),
    ]);

    /* No third request: there was nothing worth summarising. */
    $sent = fakeClaude([
        claudeScores(usualScores()),
        claudePicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
    ]);

    $this->artisan('news:collect')->assertSuccessful();

    expect($sent)->toHaveCount(2)
        ->and(NewsItem::sole()->image_url)->toBe('https://img.test/galeri.jpg')
        ->and(NewsItem::sole()->summary)->toBeNull();
});

it('keeps the pictures when the summaries cannot be written', function () {
    fakeGoogleNews(['pajak' => [VEHICLES, PTKP, CORETAX, PTKP_AGAIN]], articles: [
        PTKP => articlePage(articleText('kajian PTKP'), 'https://img.test/ptkp.jpg'),
    ]);

    fakeClaude([
        claudeScores(usualScores()),
        claudePicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
        claudeIsDown(),
    ]);

    $this->artisan('news:collect')
        ->expectsOutputToContain('Claude:')
        ->assertSuccessful();

    expect(NewsItem::sole()->image_url)->toBe('https://img.test/ptkp.jpg')
        ->and(NewsItem::sole()->summary)->toBeNull();
});

it('fills in a stored morning\'s missing pictures and summaries without choosing again', function () {
    $missing = storedStory(PTKP, [
        'picked_on' => '2026-12-03',
        'url' => 'https://news.google.com/rss/articles/'.articleId(PTKP).'?oc=5',
    ]);
    $done = storedStory(CORETAX, ['picked_on' => '2026-12-03', 'summary' => 'Sudah ada.', 'image_url' => 'https://img.test/x.jpg']);

    fakeGoogleNews([], articles: [PTKP => articlePage(articleText('kajian PTKP'), 'https://img.test/ptkp.jpg')]);

    $sent = fakeClaude([claudeSummaries([['id' => 1, 'summary' => 'Ringkasan PTKP.']])]);

    $this->artisan('news:summarize')
        ->expectsOutputToContain('1 berita dicoba · 1 dengan foto, 1 dengan ringkasan')
        ->assertSuccessful();

    expect($sent)->toHaveCount(1)
        ->and($missing->fresh()->summary)->toBe('Ringkasan PTKP.')
        ->and($missing->fresh()->image_url)->toBe('https://img.test/ptkp.jpg')
        ->and($missing->fresh()->article_url)->toBe('https://publisher.test/'.articleId(PTKP))
        ->and($done->fresh()->summary)->toBe('Sudah ada.');
});

it('will not open an address inside the network', function () {
    Http::fake();

    expect(NewsReader::make()->read('http://127.0.0.1/admin'))->toBeNull()
        ->and(NewsReader::make()->read('http://localhost/x'))->toBeNull()
        ->and(NewsReader::make()->read('file:///etc/passwd'))->toBeNull();

    Http::assertNothingSent();
});

it('makes a relative cover picture whole', function () {
    $article = NewsReader::make()->parse(
        articlePage(articleText('apa saja'), '/images/cover.jpg'),
        'https://media.test/berita/1',
    );

    expect($article->image)->toBe('https://media.test/images/cover.jpg')
        ->and($article->readable())->toBeTrue();
});

it('shows the picture and links the publisher\'s page once the desk has opened it', function () {
    $this->actingAs(User::factory()->create());

    storedStory(PTKP, [
        'picked_on' => '2026-12-03',
        'published_at' => now(),
        'article_url' => 'https://publisher.test/ptkp',
        'image_url' => 'https://img.test/ptkp.jpg',
        'summary' => 'Ringkasan PTKP.',
    ]);

    $this->get(route('content.news'))
        ->assertInertia(fn ($page) => $page
            ->where('days.0.items.0.url', 'https://publisher.test/ptkp')
            ->where('days.0.items.0.image', 'https://img.test/ptkp.jpg')
            ->where('days.0.items.0.summary', 'Ringkasan PTKP.')
        );
});
