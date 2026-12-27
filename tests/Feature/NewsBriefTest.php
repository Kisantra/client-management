<?php

use App\Models\BriefIdea;
use App\Models\ContentIdea;
use App\Models\NewsBrief;
use App\Models\NewsItem;
use App\Models\User;
use App\Support\BriefSheet;
use App\Support\NewsJudge;
use App\Support\OpenAiNews;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Sleep;

beforeEach(function () {
    // Still the previous date in UTC.
    Carbon::setTestNow('2026-12-02 22:15:00');
    Http::preventStrayRequests();
    config([
        'inertia.ssr.enabled' => false,
        'news.queries' => ['pajak'],
        'services.openai.key' => 'test-key',
    ]);
});

function briefSource(?string $day = '2026-12-03'): NewsItem
{
    return NewsItem::create([
        'title' => 'Berita '.($day ?? 'arsip'),
        'source' => 'DDTCNews',
        'url' => 'https://news.google.com/rss/articles/example',
        'published_at' => now()->subHour(),
        'score' => 10,
        'summary' => 'Ringkasan tentang PTKP.',
        'picked_on' => $day,
        'fingerprint' => sha1('berita|'.$day),
    ]);
}

function dailyDraft(int $source = 1): array
{
    return [
        'topics' => [['title' => 'Rencana PTKP', 'body' => 'Pemerintah mengkaji PTKP.', 'source_id' => $source]],
        'ideas' => [['title' => 'Apa itu PTKP?', 'body' => 'Buat video singkat.', 'source_id' => $source]],
    ];
}

it('runs the full morning in order and uses the publisher link for the brief and the backlog', function () {
    $title = 'Pemerintah mengkaji PTKP - DDTCNews';
    fakeGoogleNews(['pajak' => [$title]], articles: [$title => articlePage(articleText('PTKP'))]);
    $sent = fakeOpenAI([
        openAiScores([['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'PTKP.']]),
        openAiPicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
        openAiSummaries([['id' => 1, 'summary' => 'Kajian terkini tentang PTKP.']]),
        openAiSays(dailyDraft()),
    ]);

    $this->artisan('news:collect --brief')->assertSuccessful();

    $url = 'https://publisher.test/'.articleId($title);
    $brief = NewsBrief::with('ideas')->sole();
    expect($sent)->toHaveCount(4)
        ->and($sent[3]['text']['format']['name'])->toBe('daily_brief')
        ->and($sent[3]['input'])->toContain('Kajian terkini tentang PTKP.')->not->toContain('https://')
        ->and($brief->published_at->toDateTimeString())->toBe('2026-12-03 06:15:00')
        ->and($brief->topics[0]['url'])->toBe($url)
        ->and($brief->ideas->sole()->url)->toBe($url)
        ->and(BriefSheet::make()->sections($brief->raw)['topics'])->toEqual($brief->topics);

    $this->actingAs(User::factory()->create())->get(route('content.brief'))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->where('brief.topics.0.title', 'Rencana PTKP')
        ->where('brief.ideas.0.url', $url));

    $this->post(route('content.brief.idea', $brief->ideas->sole()))->assertRedirect();
    $this->artisan('news:brief')->expectsOutputToContain('sudah tersimpan')->assertSuccessful();

    expect($sent)->toHaveCount(4)
        ->and(NewsBrief::count())->toBe(1)
        ->and(BriefIdea::sole()->content_idea_id)->toBe(ContentIdea::sole()->id)
        ->and(ContentIdea::sole()->source_url)->toBe($url);
});

it('uses only this WITA morning and resolves source IDs even when the article did not open', function () {
    briefSource(null);
    briefSource('2026-12-02');
    $today = briefSource();
    $sent = fakeOpenAI([openAiSays(dailyDraft())]);

    $this->artisan('news:brief')->assertSuccessful();

    expect($sent[0]['input'])->toContain($today->title)->not->toContain('arsip', '2026-12-02')
        ->and(BriefIdea::sole()->url)->toBe($today->url);
});

it('skips the API when there are no picks or no key', function () {
    briefSource(null);
    $this->artisan('news:brief')->assertFailed();
    briefSource();
    config(['services.openai.key' => null]);
    $this->artisan('news:brief')->expectsOutputToContain('OPENAI_API_KEY')->assertFailed();

    Http::assertNothingSent();
});

it('can preview a brief without publishing it', function () {
    briefSource();
    fakeOpenAI([openAiSays(dailyDraft())]);

    $this->artisan('news:brief --dry-run')->expectsOutputToContain('Apa itu PTKP?')->assertSuccessful();
    expect(NewsBrief::count())->toBe(0)->and(BriefIdea::count())->toBe(0);
});

it('recovers the morning edition and brief without repeating successful stages', function () {
    Sleep::fake();
    fakeGoogleNews(['pajak' => ['PTKP - Media']]);
    $sent = fakeOpenAI([
        Http::response([], 503),
        openAiScores([['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'PTKP.']]),
        openAiPicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
        Http::response(['error' => ['code' => 'rate_limit_exceeded']], 429, ['Retry-After' => '7']),
        openAiSays(dailyDraft()),
    ]);

    $this->artisan('news:collect --brief')->assertSuccessful();

    Sleep::assertSequence([Sleep::for(2)->seconds(), Sleep::for(7)->seconds()]);
    expect($sent)->toHaveCount(5)
        ->and($sent[0]->data())->toBe($sent[1]->data())
        ->and($sent[3]->data())->toBe($sent[4]->data())
        ->and(NewsItem::count())->toBe(1)
        ->and(NewsBrief::count())->toBe(1)
        ->and(BriefIdea::count())->toBe(1);
});

it('keeps the previous edition and logs a safe reason when scoring cannot continue', function (string $code, string $delay) {
    Log::spy();
    $previous = briefSource('2026-12-02');
    fakeGoogleNews(['pajak' => ['PTKP - Media']]);
    $sent = fakeOpenAI([
        Http::response(['error' => ['code' => $code, 'message' => 'private value']], 429, ['Retry-After' => $delay]),
    ]);

    $this->artisan('news:collect --brief')->assertFailed();

    expect($sent)->toHaveCount(1)
        ->and(NewsItem::sole()->id)->toBe($previous->id)
        ->and(NewsBrief::count())->toBe(0);
    Log::shouldHaveReceived('warning')->once()->withArgs(fn ($message, $context) => str_contains($message, 'news:collect')
        && $context['stage'] === 'scoring'
        && str_contains($context['reason'], 'OpenAI')
        && ! str_contains(json_encode($context), 'private value'));
})->with([
    'exhausted quota' => ['insufficient_quota', '2'],
    'long retry window' => ['rate_limit_exceeded', '3600'],
]);

it('keeps the chosen news when writing fails and retries only the brief', function () {
    Log::spy();
    fakeGoogleNews(['pajak' => ['PTKP - Media']]);
    $sent = fakeOpenAI([
        openAiScores([['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'PTKP.']]),
        openAiPicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
        ...openAiOutage(),
        openAiSays(dailyDraft()),
    ]);

    $this->artisan('news:collect --brief')->assertFailed();
    expect(NewsItem::count())->toBe(1)->and(NewsBrief::count())->toBe(0);
    Log::shouldHaveReceived('warning')->once()->with('news:brief gagal', [
        'day' => '2026-12-03',
        'reason' => 'Permintaan gagal (HTTP 500).',
    ]);
    $this->artisan('news:brief')->assertSuccessful();
    expect($sent)->toHaveCount(5)->and(NewsBrief::count())->toBe(1);
});

it('distinguishes an unavailable feed from a quiet morning', function (bool $available) {
    Sleep::fake();
    Log::spy();
    Http::fake(['news.google.com/rss/search*' => $available ? Http::response(rss([])) : Http::response('', 503)]);

    $this->artisan('news:collect --brief')->assertExitCode($available ? 0 : 1);

    if ($available) {
        Log::shouldNotHaveReceived('warning');
    } else {
        Log::shouldHaveReceived('warning')->once()->withArgs(fn ($message, $context) => $context['stage'] === 'search');
    }
    expect(NewsItem::count())->toBe(0)->and(NewsBrief::count())->toBe(0);
})->with([true, false]);

it('never stores incomplete, refused or ungrounded briefs', function () {
    briefSource();
    $invalid = dailyDraft();
    $invalid['ideas'][0]['body'] = null;
    $sent = fakeOpenAI([
        Http::response(['status' => 'incomplete']),
        Http::response(['status' => 'completed', 'output' => [['type' => 'message', 'content' => [['type' => 'refusal']]]]]),
        openAiSays(dailyDraft(99)),
        openAiSays($invalid),
        openAiSays([...dailyDraft(), 'ideas' => []]),
    ]);

    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->artisan('news:brief')->assertFailed();
    }
    expect($sent)->toHaveCount(5)->and(NewsBrief::count())->toBe(0)->and(BriefIdea::count())->toBe(0);
});

it('does not expose provider error bodies or repeat rejected credentials', function () {
    config(['news.judge.batch' => 1]);
    fakeGoogleNews(['pajak' => ['A - Media', 'B - Media']]);
    $sent = fakeOpenAI([Http::response(['error' => ['message' => 'private value']], 401)]);

    $this->artisan('news:collect --brief')->expectsOutputToContain('OPENAI_API_KEY ditolak')
        ->doesntExpectOutputToContain('private value')->assertFailed();
    expect($sent)->toHaveCount(1);
});

it('prices cached input only once', function () {
    fakeOpenAI([openAiScores([])]);
    [, $usage] = (new OpenAiNews)->request('news_scores', 'test', 'test', ['items' => ['id' => ['type' => 'integer']]]);

    expect($usage)->toEqual(['input' => 176, 'output' => 300, 'cache_read' => 1024])
        ->and(NewsJudge::make()->cost($usage))->toEqualWithDelta(0.0015588, 0.0000001);
});

it('finishes a failed brief from the saved edition when a rerun finds no new picks', function () {
    fakeGoogleNews(['pajak' => ['PTKP - Media']]);
    $scores = [['id' => 1, 'score' => 9, 'category' => 'Kebijakan', 'reason' => 'PTKP.']];
    $sent = fakeOpenAI([
        openAiScores($scores),
        openAiPicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
        Http::response(['status' => 'incomplete']),
        openAiScores($scores),
        openAiPicks([]),
        openAiSays(dailyDraft()),
    ]);

    $this->artisan('news:collect --brief')->assertFailed();
    $story = NewsItem::sole();
    expect(NewsBrief::count())->toBe(0);

    $this->artisan('news:collect --brief')->assertSuccessful();

    expect($sent)->toHaveCount(6)
        ->and($sent[5]['text']['format']['name'])->toBe('daily_brief')
        ->and(NewsItem::sole()->id)->toBe($story->id)
        ->and(NewsBrief::sole()->published_at->toDateString())->toBe('2026-12-03')
        ->and(BriefIdea::sole()->url)->toBe($story->url);
});

it('propagates a failed draft on a quiet rerun and writes the recovered brief only once', function () {
    briefSource();
    fakeGoogleNews(['pajak' => []]);
    $sent = fakeOpenAI([Http::response(['status' => 'incomplete']), openAiSays(dailyDraft())]);

    $this->artisan('news:collect --brief')->assertFailed();
    expect(NewsBrief::count())->toBe(0);
    $this->artisan('news:collect --brief')->assertSuccessful();
    $this->artisan('news:collect --brief')->assertSuccessful();

    expect($sent)->toHaveCount(2)
        ->and(NewsBrief::count())->toBe(1)
        ->and(BriefIdea::count())->toBe(1);
});

it('never drafts from the archive, during a preview or without the brief option', function () {
    briefSource(null);
    briefSource('2026-12-02');
    fakeGoogleNews(['pajak' => []]);
    $sent = fakeOpenAI([]);

    $this->artisan('news:collect --brief')->assertSuccessful();
    briefSource();
    $this->artisan('news:collect --brief --dry-run')->assertSuccessful();
    $this->artisan('news:collect')->assertSuccessful();

    expect($sent)->toHaveCount(0)->and(NewsBrief::count())->toBe(0);
});

it('keeps reporting a failed search even with saved news for today', function () {
    briefSource();
    Http::fake(['news.google.com/rss/search*' => Http::response('unreadable feed')]);
    $sent = fakeOpenAI([]);

    $this->artisan('news:collect --brief')->assertFailed();

    expect($sent)->toHaveCount(0)->and(NewsBrief::count())->toBe(0);
});

it('does not mistake incomplete scoring for a quiet rerun', function () {
    briefSource();
    config(['news.judge.batch' => 1]);
    fakeGoogleNews(['pajak' => ['A - Media', 'B - Media']]);
    $sent = fakeOpenAI([
        Http::response(['status' => 'incomplete']),
        openAiScores([['id' => 1, 'score' => 1, 'category' => 'Lainnya', 'reason' => 'Lokal.']]),
    ]);

    $this->artisan('news:collect --brief')->assertFailed();

    expect($sent)->toHaveCount(2)->and(NewsBrief::count())->toBe(0);
});
