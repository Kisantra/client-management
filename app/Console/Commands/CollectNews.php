<?php

namespace App\Console\Commands;

use App\Models\NewsItem;
use App\Support\NewsDesk;
use App\Support\NewsJudge;
use App\Support\NewsStory;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * The morning edition: today's news searched, scored and edited by OpenAI,
 * and stored for the Berita page.
 *
 * Only the editor's few are kept — not the two hundred it read to choose them —
 * each with its publisher's cover picture and a summary of its article, where
 * the article could be opened.
 * Running it twice in a morning replaces that morning's choices rather than
 * adding to them, except a story somebody already turned into an idea, which
 * stays because the idea remembers it came from there.
 */
class CollectNews extends Command
{
    protected $signature = 'news:collect
        {--brief : Susun juga Brief Harian setelah menyimpan berita}
        {--dry-run : Tampilkan pilihan pagi ini tanpa menyimpan}';

    protected $description = 'Susun berita pagi ini: cari di Google News, nilai dan pilih dengan OpenAI, simpan';

    public function handle(): int
    {
        $desk = NewsDesk::make();

        if (! $desk->judge()->configured()) {
            return $this->failedEdition('configuration', 'OPENAI_API_KEY belum diisi di .env; berita tidak bisa dinilai.');
        }

        $day = now(config('news.timezone'))->startOfDay();
        $edition = $desk->edition(config('news.queries'), $day);

        foreach ($edition['searchFailures'] as $query => $problem) {
            $this->warn("Gagal mencari \"{$query}\": {$problem}");
        }

        foreach (array_unique($edition['problems']) as $problem) {
            $this->warn('OpenAI: '.$problem);
        }

        /* Nothing judged means nothing learned about today; the page keeps
           what it has rather than being emptied by an outage. */
        if ($edition['stories']->isNotEmpty() && $edition['verdicts'] === []) {
            return $this->failedEdition('scoring', 'Tidak ada berita yang berhasil dinilai. Pilihan kemarin dibiarkan.', $edition['problems']);
        }

        $stories = $edition['stories']->keyBy(fn (NewsStory $story) => $story->fingerprint);

        $this->line(sprintf(
            '%d berita baru (%d sudah pernah tampil) → %d skor %d+ → %d dipilih',
            $edition['stories']->count(),
            $edition['known'],
            $edition['shortlist']->count(),
            config('news.min_score'),
            count($edition['picks']),
        ));

        if ($this->option('dry-run')) {
            $this->table(
                ['#', 'Skor', 'Judul', 'Sumber', 'Media lain'],
                collect($edition['picks'])->map(fn (array $pick, int $i) => [
                    $i + 1,
                    $edition['verdicts'][$pick['fingerprint']]['score'],
                    Str::limit($stories[$pick['fingerprint']]->title, 70),
                    Str::limit($stories[$pick['fingerprint']]->source, 24),
                    count($pick['also']) ?: '',
                ])->all(),
            );

            $this->info('Dry run: artikel tidak dibuka dan tidak ada yang disimpan.');

            return self::SUCCESS;
        }

        if ($edition['picks'] === []) {
            // A previous run may have committed today's stories before the brief failed.
            if ($this->option('brief')
                && $edition['searchFailures'] === []
                && $edition['problems'] === []
                && NewsItem::whereDate('picked_on', $day)->exists()) {
                $this->info('Tidak ada pilihan baru. Brief memakai berita yang sudah dipilih hari ini.');

                return $this->call('news:brief');
            }

            $this->warn('Tidak ada pilihan baru. Berita dan brief sebelumnya tetap tersimpan.');

            if ($edition['problems'] !== []) {
                return $this->failedEdition('scoring', 'Penilaian berita tidak lengkap.', $edition['problems']);
            }

            return $edition['searchFailures'] === []
                ? self::SUCCESS
                : $this->failedEdition('search', 'Sebagian atau seluruh pencarian Google News gagal.', array_values($edition['searchFailures']));
        }

        /* Per pick: its own story, then the coverage folded into it, for the
           reader to fall back on when the first will not open. */
        $keys = array_map(
            fn (array $pick) => array_values(array_filter(
                [$pick['fingerprint'], ...$pick['also']],
                fn (string $key) => $stories[$key]->url !== null,
            )),
            $edition['picks'],
        );

        $reading = $desk->read(array_map(
            fn (array $options) => array_map(fn (string $key) => [
                'url' => (string) $stories[$key]->url,
                'title' => $stories[$key]->title,
                'source' => $stories[$key]->source,
            ], $options),
            $keys,
        ));

        foreach ($reading['problems'] as $problem) {
            $this->warn('OpenAI: '.$problem);
        }

        /* The story stored for each pick: the one whose article opened. */
        $final = [];

        foreach ($edition['picks'] as $i => $pick) {
            $entry = $reading['read'][$i] ?? null;

            $final[] = [
                'pick' => $pick,
                'story' => $stories[$entry !== null ? $keys[$i][$entry['choice']] : $pick['fingerprint']],
                'read' => $entry,
            ];
        }

        $this->table(
            ['#', 'Skor', 'Judul', 'Sumber', 'Foto', 'Ringkasan'],
            collect($final)->map(fn (array $row, int $i) => [
                $i + 1,
                $edition['verdicts'][$row['pick']['fingerprint']]['score'],
                Str::limit($row['story']->title, 64),
                Str::limit($row['story']->source, 22),
                $row['read']['article']->image ?? null ? 'ya' : '–',
                $row['read']['summary'] ?? null ? 'ya' : '–',
            ])->all(),
        );

        DB::transaction(function () use ($edition, $final, $day) {
            NewsItem::query()
                ->whereDate('picked_on', $day)
                ->whereNull('content_idea_id')
                ->whereNotIn('fingerprint', array_map(fn (array $row) => $row['story']->fingerprint, $final))
                ->delete();

            foreach ($final as $row) {
                $story = $row['story'];
                $verdict = $edition['verdicts'][$row['pick']['fingerprint']];

                $values = [
                    'title' => $story->title,
                    'source' => $story->source,
                    'url' => $story->url,
                    'published_at' => $story->publishedAt,
                    'category' => $verdict['category'],
                    'score' => $verdict['score'],
                    'picked_on' => $day->toDateString(),
                    'topic' => Str::limit($row['pick']['topic'], 117) ?: null,
                ];

                /* What this run could not read is left as an earlier run of
                   the same morning found it, rather than blanked. */
                if ($row['read'] !== null) {
                    $values['article_url'] = $row['read']['article']->url;
                    $values['image_url'] = $row['read']['article']->image;
                }

                if (($row['read']['summary'] ?? null) !== null) {
                    $values['summary'] = $row['read']['summary'];
                }

                NewsItem::query()->updateOrCreate(['fingerprint' => $story->fingerprint], $values);
            }
        });

        $this->info(sprintf(
            '%d berita disimpan untuk %s · %d dengan foto, %d dengan ringkasan · perkiraan biaya $%.2f',
            count($final),
            $day->settings(['locale' => 'id'])->translatedFormat('d F Y'),
            collect($final)->filter(fn (array $row) => ($row['read']['article']->image ?? null) !== null)->count(),
            collect($final)->filter(fn (array $row) => ($row['read']['summary'] ?? null) !== null)->count(),
            $desk->judge()->cost(NewsJudge::add($edition['usage'], $reading['usage'])),
        ));

        return $this->option('brief') ? $this->call('news:brief') : self::SUCCESS;
    }

    /** @param list<string> $problems Safe messages from the feed or news judge, never raw HTTP responses. */
    private function failedEdition(string $stage, string $message, array $problems = []): int
    {
        $this->error($message);
        Log::warning('news:collect gagal', [
            'stage' => $stage,
            'reason' => $problems === [] ? $message : implode(' ', array_unique($problems)),
        ]);

        return self::FAILURE;
    }
}
