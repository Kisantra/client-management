<?php

namespace App\Support;

use Carbon\CarbonInterface;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use RuntimeException;
use SimpleXMLElement;
use Throwable;

/**
 * Searches Google News and returns what it found, one row per story.
 *
 * Three things about the feed were measured before this was written:
 *
 *  - An item carries a headline, a link, a date and a publisher, and nothing
 *    else. Its description only repeats the headline and the publisher, so
 *    there is no summary to be had from the feed itself.
 *  - The link is a Google News redirect, not the publisher's address, and it
 *    changes between searches. Stories are told apart by their headline, the
 *    same way the sheet's rows always were (see Headline).
 *  - One search answers with at most a hundred stories. "pajak" over a single
 *    day filled all hundred, so a search that comes back full is reported as
 *    such rather than trusted to be complete.
 */
final class GoogleNews
{
    private const ENDPOINT = 'https://news.google.com/rss/search';

    /** Where Google News's own pages trade an article id for its address. */
    private const DECODER = 'https://news.google.com/_/DotsSplashUi/data/batchexecute';

    /** Some publishers turn away anything that does not look like a browser. */
    public const AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

    /** What one search returns at most; a full answer may be a cut one. */
    public const CAP = 100;

    /** A past day to search instead of the last one, for comparing with the old sheet. */
    private ?CarbonInterface $day = null;

    /** @param array<string, mixed> $config */
    public function __construct(private readonly array $config) {}

    public static function make(): self
    {
        return new self(config('news.feed'));
    }

    /** The same searches, over one past day in the team's zone. */
    public function on(CarbonInterface $day): self
    {
        $bounded = clone $this;
        $bounded->day = $day;

        return $bounded;
    }

    /**
     * Gather the searches and keep each story once.
     *
     * A search that fails is reported and skipped: six good searches are
     * still a day's news.
     *
     * @param  array<int, string>  $queries
     * @return array{items: Collection<int, NewsStory>, counts: array<string, int>, failed: array<string, string>}
     */
    public function gather(array $queries): array
    {
        $items = [];
        $counts = [];
        $failed = [];
        $paused = false;

        foreach ($queries as $query) {
            if ($paused) {
                $failed[$query] = 'Pencarian ditunda atas permintaan Google News.';

                continue;
            }

            try {
                $found = $this->search($query);
            } catch (RuntimeException $e) {
                $failed[$query] = $e->getMessage();

                // All queries use the same endpoint. Don't bypass a remaining
                // wait by sending the next search straight away.
                $paused = $e instanceof NewsFeedBusy && $e->seconds !== 0;

                continue;
            }

            $counts[$query] = $found->count();

            foreach ($found as $story) {
                /* The first search to find a story keeps it; later ones only
                   add their name, which says which searches are pulling
                   their weight. */
                $items[$story->fingerprint] = isset($items[$story->fingerprint])
                    ? $items[$story->fingerprint]->alsoFoundBy($query)
                    : $story;
            }
        }

        return [
            'items' => collect($items)
                ->filter(fn (NewsStory $story) => $this->within($story))
                ->sortByDesc(fn (NewsStory $story) => $story->publishedAt->getTimestamp())
                ->values(),
            'counts' => $counts,
            'failed' => $failed,
        ];
    }

    /** @return Collection<int, NewsStory> */
    public function search(string $query): Collection
    {
        // Even a 200 can carry a truncated feed. Fetching and parsing share
        // the same two attempts so a bad body cannot restart the HTTP retries.
        try {
            return $this->fetch($query);
        } catch (RuntimeException $e) {
            $seconds = $e instanceof NewsFeedBusy ? $e->seconds : 0;
            if ($seconds === null) {
                throw $e;
            }

            Sleep::for(max(500, $seconds * 1000))->milliseconds();
        }

        return $this->fetch($query);
    }

    /** @return Collection<int, NewsStory> */
    private function fetch(string $query): Collection
    {
        try {
            $response = Http::timeout((int) $this->config['timeout'])
                ->get(self::ENDPOINT, [
                    'q' => trim($query).' '.$this->period(),
                    'hl' => $this->config['language'],
                    'gl' => $this->config['country'],
                    'ceid' => $this->config['country'].':'.$this->config['language'],
                ]);
        } catch (ConnectionException $e) {
            throw new RuntimeException('Google News tidak bisa dihubungi.', 0, $e);
        }

        $delay = trim($response->header('Retry-After'));
        if (in_array($response->status(), [429, 503], true) && $delay !== '') {
            throw new NewsFeedBusy($response->status(), $delay);
        }

        if (! $response->successful()) {
            throw new RuntimeException('Google News menjawab '.$response->status().'.');
        }

        return $this->read($response->body(), $query);
    }

    /**
     * Where a Google News link really leads: the publisher's own address.
     *
     * Google offers no documented way to ask. Its redirect page carries the
     * article's id with a timestamp and a signature, and the page's own script
     * trades those for the address at an internal endpoint; this does the
     * same. Because that endpoint is undocumented it can change without
     * notice, so every failure here is a null rather than an exception: a
     * story without its article is still a story.
     */
    public function resolve(string $url): ?string
    {
        if (! str_starts_with($url, 'https://news.google.com/')) {
            return $url;
        }

        try {
            $page = Http::timeout((int) $this->config['timeout'])
                ->withHeaders(['User-Agent' => self::AGENT])
                ->get($url);

            if (! $page->successful()
                || ! preg_match('/data-n-a-id="([^"]+)"/', $page->body(), $id)
                || ! preg_match('/data-n-a-ts="(\d+)"/', $page->body(), $at)
                || ! preg_match('/data-n-a-sg="([^"]+)"/', $page->body(), $signature)) {
                return null;
            }

            $ask = ['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], $id[1], (int) $at[1], $signature[1]];

            $answer = Http::asForm()
                ->timeout((int) $this->config['timeout'])
                ->withHeaders(['User-Agent' => self::AGENT])
                ->post(self::DECODER, [
                    'f.req' => json_encode([[['Fbv4je', json_encode($ask), null, 'generic']]]),
                ]);
        } catch (ConnectionException) {
            return null;
        }

        return $answer->successful() ? $this->address($answer->body()) : null;
    }

    /**
     * The address inside the endpoint's answer: JSON behind an anti-hijacking
     * prefix, with the useful part JSON-encoded a second time inside it.
     */
    private function address(string $body): ?string
    {
        $json = preg_replace('/^\)\]\}\'\s*/', '', trim($body)) ?? '';

        foreach (json_decode($json, true) ?: [] as $entry) {
            if (! is_array($entry) || ($entry[1] ?? null) !== 'Fbv4je' || ! is_string($entry[2] ?? null)) {
                continue;
            }

            $inner = json_decode($entry[2], true);
            $address = is_array($inner) && ($inner[0] ?? null) === 'garturlres' ? ($inner[1] ?? null) : null;

            return is_string($address) && preg_match('#^https?://#', $address) ? $address : null;
        }

        return null;
    }

    /**
     * How far back a search reaches, in Google News's own words.
     *
     * A past day is asked for with a day's margin either side, because Google
     * News reads `after:` and `before:` loosely and in a zone of its own; the
     * stories are trimmed to the day afterwards.
     */
    private function period(): string
    {
        if ($this->day === null) {
            return 'when:'.$this->config['window'];
        }

        $day = $this->day->toImmutable();

        return 'after:'.$day->subDay()->toDateString().' before:'.$day->addDay()->toDateString();
    }

    private function within(NewsStory $story): bool
    {
        return $this->day === null
            || $story->publishedAt->setTimezone(config('news.timezone'))->toDateString() === $this->day->toDateString();
    }

    /**
     * The stories in one RSS body.
     *
     * @return Collection<int, NewsStory>
     */
    public function read(string $xml, string $query): Collection
    {
        $previous = libxml_use_internal_errors(true);

        try {
            $feed = simplexml_load_string($xml, SimpleXMLElement::class, LIBXML_NONET);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }

        if ($feed === false || ! $feed->xpath('/rss/channel')) {
            throw new RuntimeException('Jawaban Google News bukan RSS yang bisa dibaca.');
        }

        return collect($feed->xpath('/rss/channel/item') ?: [])
            ->map(fn (SimpleXMLElement $item) => $this->story($item, $query))
            ->filter()
            ->values();
    }

    private function story(SimpleXMLElement $item, string $query): ?NewsStory
    {
        $raw = trim((string) $item->title);

        try {
            $at = Carbon::parse((string) $item->pubDate);
        } catch (Throwable) {
            $at = null;
        }

        /* The same rule the sheet had: a row without a title or a readable
           date is not a story, and guessing at either is worse than leaving
           it out. */
        if ($raw === '' || $at === null) {
            return null;
        }

        /* The feed names the publisher in its own element; the tail of the
           headline is only the fallback for an item that leaves it out. */
        $source = trim((string) $item->source);

        return new NewsStory(
            fingerprint: Headline::fingerprint($raw),
            title: Headline::title($raw),
            source: $source !== '' ? mb_substr($source, 0, 255) : Headline::publisher($raw),
            url: trim((string) $item->link) ?: null,
            publishedAt: $at,
            queries: [$query],
        );
    }
}
