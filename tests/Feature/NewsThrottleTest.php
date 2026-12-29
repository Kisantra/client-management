<?php

use App\Models\BriefIdea;
use App\Models\NewsBrief;
use App\Models\NewsItem;
use App\Support\GoogleNews;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Sleep;

beforeEach(function () {
    Carbon::setTestNow('2026-12-02 22:00:00 UTC');
    Sleep::fake(syncWithCarbon: true);
    Http::preventStrayRequests();
    config(['news.queries' => ['pajak'], 'services.openai.key' => 'test-key']);
});

it('waits until the feed reopens before spending the last search attempt', function (int $status, string $delay) {
    $available = now()->addSeconds(3);
    Http::fake([
        'news.google.com/rss/search*' => fn () => now()->lt($available)
            ? Http::response('busy', $status, ['Retry-After' => $delay])
            : Http::response(rss(['Panduan Coretax - Media'])),
        'news.google.com/rss/articles/*' => Http::response('', 404),
    ]);
    $sent = fakeOpenAI([
        openAiScores([['id' => 1, 'score' => 10, 'category' => 'Regulasi', 'reason' => 'Panduan.']]),
        openAiPicks([['id' => 1, 'topic' => 'Coretax', 'same_as' => []]]),
        openAiSays([
            'topics' => [['title' => 'Panduan Coretax', 'body' => 'Cara membaca panduan.', 'source_id' => 1]],
            'ideas' => [['title' => 'Mengenal Coretax', 'body' => 'Buat video singkat.', 'source_id' => 1]],
        ]),
    ]);

    $this->artisan('news:collect --brief')->assertSuccessful();

    Sleep::assertSequence([Sleep::for(3)->seconds()]);
    Http::assertSentCount(6);
    expect($sent)->toHaveCount(3)
        ->and(NewsItem::sole()->title)->toBe('Panduan Coretax')
        ->and(NewsBrief::sole()->published_at->toDateString())->toBe('2026-12-03')
        ->and(BriefIdea::sole()->url)->toBe(NewsItem::sole()->url);
})->with([
    'rate limit in seconds' => [429, '3'],
    'maintenance until an HTTP date' => [503, 'Wed, 02 Dec 2026 22:00:03 GMT'],
]);

it('keeps the saved edition and logs only the status for long or invalid waits', function (string $delay) {
    Log::spy();
    $saved = NewsItem::create([
        'title' => 'Edisi pagi', 'source' => 'Media', 'published_at' => now(),
        'picked_on' => '2026-12-03', 'fingerprint' => sha1('pagi'),
    ]);
    Http::fake(['news.google.com/rss/search*' => Http::response('private', 429, ['Retry-After' => $delay])]);

    $this->artisan('news:collect --brief')
        ->expectsOutputToContain('Google News menjawab 429.')
        ->doesntExpectOutputToContain('private')
        ->assertFailed();

    Sleep::assertNeverSlept();
    Http::assertSentCount(1);
    Log::shouldHaveReceived('warning')->once()->with('news:collect gagal', [
        'stage' => 'search',
        'reason' => 'Google News menjawab 429.',
    ]);
    expect(NewsItem::sole()->is($saved))->toBeTrue()
        ->and(NewsBrief::count())->toBe(0);
})->with(['61', 'Wed, 02 Dec 2026 23:00:00 GMT', 'later', '-1']);

it('preserves earlier results and defers remaining queries when the endpoint is still busy', function () {
    Http::fake(['news.google.com/rss/search*' => Http::sequence()
        ->push(rss(['Panduan Coretax - Media']))
        ->push('', 429, ['Retry-After' => '60'])
        ->push('', 429, ['Retry-After' => '5']),
    ]);

    $result = GoogleNews::make()->gather(['Coretax', 'pajak', 'PPN']);

    expect($result['items']->sole()->title)->toBe('Panduan Coretax')
        ->and($result['counts'])->toBe(['Coretax' => 1])
        ->and($result['failed'])->toBe([
            'pajak' => 'Google News menjawab 429.',
            'PPN' => 'Pencarian ditunda atas permintaan Google News.',
        ]);
    Sleep::assertSequence([Sleep::for(60)->seconds()]);
    Http::assertSentCount(3);
});

it('omits transport details from the scheduler log', function () {
    Log::spy();
    Http::fake(['news.google.com/rss/search*' => Http::failedConnection('private network details')]);

    $this->artisan('news:collect --brief')->doesntExpectOutputToContain('private')->assertFailed();

    Log::shouldHaveReceived('warning')->once()->with('news:collect gagal', [
        'stage' => 'search',
        'reason' => 'Google News tidak bisa dihubungi.',
    ]);
});

it('keeps the usual delay without a usable future deadline and never makes a third attempt', function (?string $delay) {
    Http::fake(['news.google.com/rss/search*' => Http::response('', 503, $delay === null ? [] : ['Retry-After' => $delay])]);

    $result = GoogleNews::make()->gather(['pajak']);

    expect($result['failed'])->toBe(['pajak' => 'Google News menjawab 503.']);
    Sleep::assertSequence([Sleep::for(500)->milliseconds()]);
    Http::assertSentCount(2);
})->with([null, '0', 'Wed, 02 Dec 2026 21:59:59 GMT']);
