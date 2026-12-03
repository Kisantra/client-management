<?php

namespace App\Console\Commands;

use App\Models\NewsItem;
use App\Support\NewsDesk;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

/**
 * A second try at a morning's articles: opens the stored picks that still
 * lack a picture or a summary, and fills in what it can.
 *
 * `news:collect` already reads every article as it stores the edition. This
 * is for what it could not — a publisher that was down at six, or a morning
 * stored before the desk read articles at all — without choosing the news
 * again, which is the expensive part.
 */
class SummarizeNews extends Command
{
    protected $signature = 'news:summarize {--date= : Pagi yang mana (YYYY-MM-DD, WITA); bawaan hari ini}';

    protected $description = 'Lengkapi foto dan ringkasan berita pilihan yang sudah tersimpan';

    public function handle(): int
    {
        $desk = NewsDesk::make();

        if (! $desk->judge()->configured()) {
            $this->error('ANTHROPIC_API_KEY belum diisi di .env; ringkasan tidak bisa ditulis.');

            return self::FAILURE;
        }

        $zone = config('news.timezone');
        $day = $this->option('date')
            ? CarbonImmutable::createFromFormat('!Y-m-d', (string) $this->option('date'), $zone)
            : CarbonImmutable::now($zone)->startOfDay();

        if ($day === null) {
            $this->error('--date harus berformat YYYY-MM-DD.');

            return self::FAILURE;
        }

        $rows = NewsItem::query()
            ->whereDate('picked_on', $day)
            ->where(fn ($query) => $query->whereNull('summary')->orWhereNull('image_url'))
            ->where(fn ($query) => $query->whereNotNull('article_url')->orWhereNotNull('url'))
            ->get()
            ->values();

        if ($rows->isEmpty()) {
            $this->info('Semua berita pagi itu sudah punya foto dan ringkasan.');

            return self::SUCCESS;
        }

        $reading = $desk->read(array_values($rows->map(fn (NewsItem $row) => [[
            'url' => (string) ($row->article_url ?: $row->url),
            'title' => $row->title,
            'source' => $row->source,
        ]])->all()));

        foreach ($reading['problems'] as $problem) {
            $this->warn('Claude: '.$problem);
        }

        $pictured = 0;
        $summarised = 0;

        foreach ($rows as $i => $row) {
            $entry = $reading['read'][$i] ?? null;

            if ($entry === null) {
                continue;
            }

            $row->article_url = $entry['article']->url;
            $row->image_url = $row->image_url ?: $entry['article']->image;
            $row->summary = $row->summary ?: $entry['summary'];
            $row->save();

            $pictured += $row->image_url !== null ? 1 : 0;
            $summarised += $row->summary !== null ? 1 : 0;
        }

        $this->info(sprintf(
            '%d berita dicoba · %d dengan foto, %d dengan ringkasan · perkiraan biaya $%.2f',
            $rows->count(),
            $pictured,
            $summarised,
            $desk->judge()->cost($reading['usage']),
        ));

        return self::SUCCESS;
    }
}
