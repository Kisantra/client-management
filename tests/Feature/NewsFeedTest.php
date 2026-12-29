<?php

use App\Models\BriefIdea;
use App\Models\NewsBrief;
use App\Models\NewsItem;
use App\Support\GoogleNews;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;

beforeEach(function () {
    Carbon::setTestNow('2026-12-02 22:00:00');
    Sleep::fake();
    Http::preventStrayRequests();
    config(['news.queries' => ['pajak'], 'services.openai.key' => 'test-key']);
});

it('recovers the morning edition and brief after an unreadable search response', function (string $body) {
    Http::fake([
        'news.google.com/rss/search*' => Http::sequence()->push($body)->push(rss(['Kajian PTKP - Media'])),
        'news.google.com/rss/articles/*' => Http::response('', 404),
    ]);
    $sent = fakeOpenAI([
        openAiScores([['id' => 1, 'score' => 10, 'category' => 'Kebijakan', 'reason' => 'PTKP.']]),
        openAiPicks([['id' => 1, 'topic' => 'PTKP', 'same_as' => []]]),
        openAiSays([
            'topics' => [['title' => 'Kajian PTKP', 'body' => 'Pemerintah mengkaji PTKP.', 'source_id' => 1]],
            'ideas' => [['title' => 'Apa itu PTKP?', 'body' => 'Video singkat.', 'source_id' => 1]],
        ]),
    ]);

    $this->artisan('news:collect --brief')->assertSuccessful();

    expect($sent)->toHaveCount(3)
        ->and(NewsItem::sole()->title)->toBe('Kajian PTKP')
        ->and(NewsBrief::sole()->published_at->toDateString())->toBe('2026-12-03')
        ->and(BriefIdea::sole()->url)->toBe(NewsItem::sole()->url);
})->with([
    'truncated RSS' => '<rss><channel><item>',
    'HTML with status 200' => '<html><body>Temporarily unavailable</body></html>',
]);

it('preserves saved news and fails after two unusable responses in total', function (int $status) {
    $saved = NewsItem::create([
        'title' => 'Berita tersimpan', 'source' => 'Media', 'published_at' => now(),
        'picked_on' => '2026-12-03', 'fingerprint' => sha1('saved'),
    ]);
    Http::fake([
        'news.google.com/rss/search*' => Http::sequence()
            ->push('unavailable', $status)
            ->push('<rss/>'),
    ]);

    $this->artisan('news:collect --brief')
        ->expectsOutputToContain('Jawaban Google News bukan RSS')
        ->assertFailed();

    Http::assertSentCount(2);
    expect(NewsItem::sole()->is($saved))->toBeTrue()
        ->and(NewsBrief::count())->toBe(0);
})->with([200, 503]);

it('accepts an empty RSS channel without retrying or requesting a draft', function () {
    Http::fake(['news.google.com/rss/search*' => Http::response(rss([]))]);

    $this->artisan('news:collect --brief')->assertSuccessful();

    Http::assertSentCount(1);
    expect(NewsItem::count())->toBe(0)->and(NewsBrief::count())->toBe(0);
});

it('keeps other results and retries only the search that failed', function () {
    Http::fake([
        'news.google.com/rss/search*' => Http::sequence()
            ->push(rss(['Berita tersimpan - Media']))
            ->push('<html/>')->pushStatus(503)
            ->pushFailedConnection()->push(rss(['Panduan Coretax - Media'])),
    ]);

    $results = GoogleNews::make()->gather(['pajak', 'PPN', 'Coretax']);

    expect($results['counts'])->toBe(['pajak' => 1, 'Coretax' => 1])
        ->and($results['failed'])->toBe(['PPN' => 'Google News menjawab 503.'])
        ->and($results['items'])->toHaveCount(2);
    Http::assertSentCount(5);
});
