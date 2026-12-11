<?php

namespace App\Support;

use App\Models\NewsItem;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * One morning's news, from search to edition.
 *
 * Google News is searched, what it returns is scored, what scored high is
 * handed to the editor, and the editor's few are the edition. The morning run
 * then opens each one's article for its picture and a summary, and stores it;
 * the trial review writes the edition out for the team instead. Both go
 * through here so the team reviews exactly what the page would show.
 *
 * @phpstan-import-type Verdict from NewsJudge
 * @phpstan-import-type Usage from NewsJudge
 * @phpstan-import-type Pick from NewsJudge
 *
 * @phpstan-type Lead array{url: string, title: string, source: string}
 * @phpstan-type Edition array{
 *     stories: Collection<int, NewsStory>,
 *     verdicts: array<string, Verdict>,
 *     shortlist: Collection<int, NewsStory>,
 *     picks: list<Pick>,
 *     counts: array<string, int>,
 *     searchFailures: array<string, string>,
 *     problems: list<string>,
 *     usage: Usage,
 *     known: int,
 * }
 */
final class NewsDesk
{
    /** Other outlets tried when a story's own article will not open. */
    private const ALTERNATIVES = 2;

    public function __construct(
        private readonly GoogleNews $feed,
        private readonly NewsJudge $judge,
        private readonly NewsReader $reader,
    ) {}

    public static function make(): self
    {
        return new self(GoogleNews::make(), NewsJudge::make(), NewsReader::make());
    }

    /**
     * The edition for one WITA morning.
     *
     * @param  list<string>  $queries
     * @param  bool  $fresh  Leave out stories the page already showed on an earlier morning.
     * @param  int  $limit  Judge only this many of the newest stories; zero for all.
     * @return Edition
     */
    public function edition(array $queries, CarbonInterface $day, bool $fresh = true, int $limit = 0): array
    {
        $day = $day->toImmutable()->startOfDay();
        $found = $this->feed->gather($queries);
        $stories = $found['items'];
        $known = 0;

        if ($fresh) {
            /* An earlier morning's story is not news again. This morning's
               own are kept, so a second run can still choose them. */
            $held = NewsItem::query()
                ->whereIn('fingerprint', $stories->map(fn (NewsStory $story) => $story->fingerprint))
                ->where(fn ($query) => $query->whereNull('picked_on')->orWhereDate('picked_on', '<', $day))
                ->pluck('fingerprint')
                ->flip();

            $before = $stories->count();
            $stories = $stories->reject(fn (NewsStory $story) => $held->has($story->fingerprint))->values();
            $known = $before - $stories->count();
        }

        if ($limit > 0) {
            $stories = $stories->take($limit)->values();
        }

        $judged = $this->judge->judge($stories);
        $verdicts = $judged['verdicts'];
        $minimum = (int) config('news.min_score');

        $shortlist = $stories
            ->filter(fn (NewsStory $story) => ($verdicts[$story->fingerprint]['score'] ?? -1) >= $minimum)
            ->sortBy([
                fn (NewsStory $a, NewsStory $b) => $verdicts[$b->fingerprint]['score'] <=> $verdicts[$a->fingerprint]['score'],
                fn (NewsStory $a, NewsStory $b) => $b->publishedAt <=> $a->publishedAt,
            ])
            ->take((int) config('news.shortlist'))
            ->values();

        $edited = $this->judge->pick(
            $shortlist,
            $verdicts,
            $this->recent($day),
            (int) config('news.daily_limit'),
        );

        return [
            'stories' => $stories,
            'verdicts' => $verdicts,
            'shortlist' => $shortlist,
            'picks' => $edited['picks'],
            'counts' => $found['counts'],
            'searchFailures' => $found['failed'],
            'problems' => array_values(array_filter([...$judged['failed'], $edited['failed']])),
            'usage' => NewsJudge::add($judged['usage'], $edited['usage']),
            'known' => $known,
        ];
    }

    /**
     * Opens each story's article and summarises the ones that could be read.
     *
     * Each story comes with its own link first and, where the editor folded
     * other outlets' coverage into it, theirs after: a story whose publisher
     * turns automated readers away is read from someone who does not, and
     * the result says whose link it was, so the page can link the story the
     * team will actually be able to open.
     *
     * @param  list<list<Lead>>  $stories  Per story: itself, then the same event elsewhere.
     * @return array{read: array<int, array{choice: int, article: NewsArticle, summary: string|null}>, problems: list<string>, usage: Usage}
     */
    public function read(array $stories): array
    {
        $read = [];

        foreach ($stories as $story => $candidates) {
            $fallback = null;

            foreach (array_slice($candidates, 0, 1 + self::ALTERNATIVES) as $choice => $candidate) {
                $article = $this->reader->read($candidate['url']);

                if ($article === null) {
                    continue;
                }

                if ($article->readable()) {
                    $read[$story] = ['choice' => $choice, 'article' => $article, 'summary' => null];

                    continue 2;
                }

                /* A page with a picture and no text still beats nothing. */
                $fallback ??= ['choice' => $choice, 'article' => $article, 'summary' => null];
            }

            if ($fallback !== null) {
                $read[$story] = $fallback;
            }
        }

        $readable = array_keys(array_filter($read, fn (array $entry) => $entry['article']->readable()));

        $summarised = $this->judge->summarize(array_map(fn (int $story) => [
            'title' => $stories[$story][$read[$story]['choice']]['title'],
            'source' => $stories[$story][$read[$story]['choice']]['source'],
            'text' => $read[$story]['article']->text,
        ], $readable));

        $result = [];

        foreach ($read as $story => $entry) {
            $position = array_search($story, $readable, true);

            $result[$story] = [
                'choice' => $entry['choice'],
                'article' => $entry['article'],
                'summary' => $position === false ? null : ($summarised['summaries'][$position] ?? null),
            ];
        }

        return [
            'read' => $result,
            'problems' => $summarised['failed'] !== null ? [$summarised['failed']] : [],
            'usage' => $summarised['usage'],
        ];
    }

    public function judge(): NewsJudge
    {
        return $this->judge;
    }

    public function feed(): GoogleNews
    {
        return $this->feed;
    }

    /** The same desk, searching one past day instead of the last one. */
    public function on(CarbonInterface $day): self
    {
        return new self($this->feed->on($day), $this->judge, $this->reader);
    }

    /**
     * Headlines the desk chose over the mornings before this one.
     *
     * @return list<string>
     */
    private function recent(CarbonInterface $day): array
    {
        $days = (int) config('news.recent_days');

        return array_values(NewsItem::query()
            ->whereNotNull('picked_on')
            ->whereDate('picked_on', '<', $day)
            ->whereDate('picked_on', '>=', $day->toImmutable()->subDays($days))
            ->orderByDesc('picked_on')
            ->get(['title'])
            ->map(fn (NewsItem $item) => $item->title)
            ->all());
    }
}
