<?php

namespace App\Console\Commands;

use App\Models\NewsItem;
use App\Support\GoogleNews;
use App\Support\NewsDesk;
use App\Support\NewsJudge;
use App\Support\NewsSheet;
use App\Support\NewsStory;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * The trial: the morning edition as the page would show it, written out for
 * the team to mark instead of stored.
 *
 * The CSV is short on purpose. It holds the edition and the near-misses under
 * it — the stories the team is most likely to say should have made it — with
 * three empty columns for them to fill in, and the score the old sheet gave
 * the same story where there was one. `--semua` adds everything else, for
 * whoever is tuning the rubric rather than reviewing the morning.
 *
 * The old sheet stopped being written on 15 November 2026, so a review of
 * today has nothing to compare against. `--date` runs the same searches over
 * a day the sheet still covered.
 *
 * @phpstan-import-type Edition from NewsDesk
 * @phpstan-import-type Verdict from NewsJudge
 *
 * @phpstan-type Row array{story: NewsStory, status: string, topic?: string, also?: list<NewsStory>, verdict?: Verdict}
 */
class ReviewNews extends Command
{
    protected $signature = 'news:review
        {--query=* : Kata kunci pengganti daftar di config/news.php}
        {--date= : Tanggal lampau (YYYY-MM-DD, WITA), untuk dibandingkan dengan sheet lama}
        {--limit=0 : Nilai paling banyak sekian berita terbaru, untuk uji coba murah}
        {--semua : Tulis juga semua berita yang tidak terpilih, untuk menyetel kriteria skor}
        {--no-judge : Hanya kumpulkan berita, tanpa Claude}';

    protected $description = 'Uji coba: susun berita pagi ini dengan Claude dan tulis CSV untuk direview tim, tanpa menyimpan';

    /** Near-misses listed under the edition. */
    private const RUNNERS_UP = 10;

    private const HEADINGS = [
        'Tampil', 'Peristiwa', 'Skor', 'Kategori', 'Judul', 'Sumber', 'Juga diberitakan',
        'Terbit (WITA)', 'Alasan Claude', 'Skor sheet lama', 'Link',
        'Setuju? (ya/tidak)', 'Skor menurut tim', 'Catatan',
    ];

    public function handle(): int
    {
        $zone = config('news.timezone');
        $day = now($zone)->startOfDay();

        if ($this->option('date')) {
            $day = CarbonImmutable::createFromFormat('!Y-m-d', (string) $this->option('date'), $zone);

            if ($day === null || $day->isFuture()) {
                $this->error('--date harus tanggal lampau dengan format YYYY-MM-DD.');

                return self::FAILURE;
            }
        }

        $desk = $this->option('date') ? NewsDesk::make()->on($day) : NewsDesk::make();
        $queries = $this->option('query') ?: config('news.queries');
        $limit = (int) $this->option('limit');

        if ($this->option('no-judge')) {
            return $this->gatherOnly($desk, $queries, $limit, $day->format('Y-m-d'));
        }

        if (! $desk->judge()->configured()) {
            $this->error('ANTHROPIC_API_KEY belum diisi di .env.');
            $this->line('Jalankan dengan --no-judge untuk hanya mengumpulkan berita.');

            return self::FAILURE;
        }

        /* Not fresh: a review of a past day has to see the stories the app
           already holds, or there would be nothing to compare. */
        $edition = $desk->edition($queries, $day, fresh: false, limit: $limit);

        $this->searches($edition['counts'], $edition['searchFailures']);

        foreach (array_unique($edition['problems']) as $problem) {
            $this->warn('Claude: '.$problem);
        }

        if ($edition['stories']->isEmpty()) {
            $this->warn('Tidak ada berita yang ditemukan.');

            return self::FAILURE;
        }

        $path = $this->write($this->rows($edition, (bool) $this->option('semua')), $day->format('Y-m-d'));

        $this->summary($edition);

        $usage = $edition['usage'];
        $this->line(sprintf(
            'Token: %s masuk (%s dari cache), %s keluar · perkiraan biaya $%.2f',
            number_format($usage['input'] + $usage['cache_write'] + $usage['cache_read']),
            number_format($usage['cache_read']),
            number_format($usage['output']),
            $desk->judge()->cost($usage),
        ));

        $this->newLine();
        $this->info('CSV untuk direview: '.Storage::disk('local')->path($path));

        return $edition['verdicts'] === [] ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @param  list<string>  $queries
     */
    private function gatherOnly(NewsDesk $desk, array $queries, int $limit, string $day): int
    {
        $found = $desk->feed()->gather($queries);
        $this->searches($found['counts'], $found['failed']);

        $stories = $limit > 0 ? $found['items']->take($limit) : $found['items'];

        if ($stories->isEmpty()) {
            $this->warn('Tidak ada berita yang ditemukan.');

            return self::FAILURE;
        }

        $path = $this->write(
            array_values(array_map(fn (NewsStory $story) => ['story' => $story, 'status' => ''], $stories->all())),
            $day,
        );

        $this->info('CSV untuk direview: '.Storage::disk('local')->path($path));

        return self::SUCCESS;
    }

    /**
     * The edition first, in the editor's order, then the near-misses.
     *
     * @param  Edition  $edition
     * @return list<Row>
     */
    private function rows(array $edition, bool $everything): array
    {
        $stories = $edition['stories']->keyBy(fn (NewsStory $story) => $story->fingerprint);
        $verdicts = $edition['verdicts'];
        $placed = [];
        $rows = [];

        foreach ($edition['picks'] as $pick) {
            $placed[$pick['fingerprint']] = true;

            foreach ($pick['also'] as $also) {
                $placed[$also] = true;
            }

            $rows[] = [
                'story' => $stories[$pick['fingerprint']],
                'status' => 'ya',
                'topic' => $pick['topic'],
                'also' => array_values($stories->only($pick['also'])->all()),
                'verdict' => $verdicts[$pick['fingerprint']],
            ];
        }

        $nearMisses = $edition['shortlist']
            ->reject(fn (NewsStory $story) => isset($placed[$story->fingerprint]))
            ->take(self::RUNNERS_UP);

        foreach ($nearMisses as $story) {
            $placed[$story->fingerprint] = true;
            $rows[] = ['story' => $story, 'status' => 'cadangan', 'verdict' => $verdicts[$story->fingerprint]];
        }

        if (! $everything) {
            return $rows;
        }

        $rest = $edition['stories']
            ->reject(fn (NewsStory $story) => isset($placed[$story->fingerprint]))
            ->sortByDesc(fn (NewsStory $story) => $verdicts[$story->fingerprint]['score'] ?? -1);

        foreach ($rest as $story) {
            $rows[] = isset($verdicts[$story->fingerprint])
                ? ['story' => $story, 'status' => 'tidak', 'verdict' => $verdicts[$story->fingerprint]]
                : ['story' => $story, 'status' => 'tidak'];
        }

        return $rows;
    }

    /**
     * What each search brought back, and which ones may have been cut short.
     *
     * @param  array<string, int>  $counts
     * @param  array<string, string>  $failed
     */
    private function searches(array $counts, array $failed): void
    {
        $this->table(
            ['Kata kunci', 'Ditemukan'],
            collect($counts)->map(fn (int $count, string $query) => [
                $query,
                $count >= GoogleNews::CAP ? $count.' (penuh, mungkin terpotong)' : $count,
            ])->values()->all(),
        );

        foreach ($failed as $query => $problem) {
            $this->warn("Gagal mencari \"{$query}\": {$problem}");
        }
    }

    /**
     * @param  list<Row>  $rows
     */
    private function write(array $rows, string $day): string
    {
        $zone = config('news.timezone');
        $before = $this->previous(collect($rows)->map(fn (array $row) => $row['story']));

        $handle = fopen('php://temp', 'r+');

        if ($handle === false) {
            throw new RuntimeException('Tidak bisa menyiapkan berkas CSV.');
        }

        /* The byte-order mark is for Excel, which otherwise reads the em
           dashes and accented names in these headlines as mojibake. */
        fwrite($handle, "\u{FEFF}");
        fputcsv($handle, self::HEADINGS);

        foreach ($rows as $row) {
            $story = $row['story'];
            $verdict = $row['verdict'] ?? null;

            fputcsv($handle, [
                $row['status'],
                $row['topic'] ?? '',
                $verdict['score'] ?? '',
                $verdict['category'] ?? '',
                $story->title,
                $story->source,
                collect($row['also'] ?? [])->map(fn (NewsStory $also) => $also->source)->unique()->implode(', '),
                $story->publishedAt->setTimezone($zone)->format('Y-m-d H:i'),
                $verdict['reason'] ?? 'Belum dinilai',
                $before[$story->fingerprint] ?? '',
                $story->url,
                '',
                '',
                '',
            ]);
        }

        rewind($handle);
        $csv = stream_get_contents($handle);
        fclose($handle);

        $path = 'news-review/'.$day.'-dibuat-'.now($zone)->format('Hi').'.csv';
        Storage::disk('local')->put($path, $csv);

        return $path;
    }

    /**
     * What the old sheet scored the same stories.
     *
     * The whole sheet, not only what the feed kept: a story it scored 4 says
     * as much about where the two disagree as one it scored 10. When the sheet
     * cannot be read, the stories the app already holds — the sheet's 9s and
     * 10s — are the next best thing, and a blank then means only that the old
     * feed did not show it.
     *
     * @param  Collection<int, NewsStory>  $stories
     * @return array<string, int|null>
     */
    private function previous(Collection $stories): array
    {
        $wanted = $stories->map(fn (NewsStory $story) => $story->fingerprint)->all();

        try {
            $sheet = new NewsSheet([...config('services.news_sheet'), 'days' => 0, 'min_score' => 0]);

            return $sheet->rows()
                ->whereIn('fingerprint', $wanted)
                ->mapWithKeys(fn (array $row) => [$row['fingerprint'] => $row['score']])
                ->all();
        } catch (RuntimeException) {
            return NewsItem::query()
                ->whereIn('fingerprint', $wanted)
                ->pluck('score', 'fingerprint')
                ->all();
        }
    }

    /**
     * From two hundred to a handful, said in one line and one table.
     *
     * @param  Edition  $edition
     */
    private function summary(array $edition): void
    {
        $stories = $edition['stories']->keyBy(fn (NewsStory $story) => $story->fingerprint);

        $this->newLine();
        $this->line(sprintf(
            '%d berita → %d dinilai → %d skor %d+ → %d dipilih (paling banyak %d)',
            $edition['stories']->count(),
            count($edition['verdicts']),
            $edition['shortlist']->count(),
            config('news.min_score'),
            count($edition['picks']),
            config('news.daily_limit'),
        ));

        if ($edition['picks'] === []) {
            return;
        }

        $this->table(
            ['#', 'Skor', 'Peristiwa', 'Judul', 'Sumber', 'Media lain'],
            collect($edition['picks'])->map(fn (array $pick, int $i) => [
                $i + 1,
                $edition['verdicts'][$pick['fingerprint']]['score'],
                Str::limit($pick['topic'], 28),
                Str::limit($stories[$pick['fingerprint']]->title, 60),
                Str::limit($stories[$pick['fingerprint']]->source, 22),
                count($pick['also']) ?: '',
            ])->all(),
        );
    }
}
