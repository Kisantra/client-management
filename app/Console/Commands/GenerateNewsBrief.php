<?php

namespace App\Console\Commands;

use App\Models\NewsBrief;
use App\Models\NewsItem;
use App\Support\DailyBrief;
use App\Support\NewsJudge;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class GenerateNewsBrief extends Command
{
    protected $signature = 'news:brief {--dry-run : Tampilkan brief tanpa menyimpan}';

    protected $description = 'Susun Brief Harian dengan OpenAI dari berita pilihan hari ini (WITA)';

    public function handle(DailyBrief $writer): int
    {
        $now = now(config('news.timezone'));
        $day = $now->toDateString();
        $fingerprint = sha1('news:brief|'.$day);

        // One generated edition per WITA day. Retries leave ideas already taken intact.
        if (! $this->option('dry-run') && NewsBrief::where('fingerprint', $fingerprint)->exists()) {
            $this->info("Brief {$day} sudah tersimpan.");

            return self::SUCCESS;
        }

        $stories = NewsItem::query()
            ->whereDate('picked_on', $day)
            ->orderByDesc('score')
            ->orderByDesc('published_at')
            ->limit(config('news.daily_limit'))
            ->get();

        if ($stories->isEmpty()) {
            $this->warn("Belum ada berita pilihan untuk {$day}. Jalankan news:collect terlebih dahulu.");

            return self::FAILURE;
        }

        try {
            $draft = $writer->write($stories, $day);
        } catch (RuntimeException $e) {
            $this->error('Brief gagal disusun. '.$e->getMessage());
            Log::warning('news:brief gagal', ['day' => $day, 'reason' => $e->getMessage()]);

            return self::FAILURE;
        }

        if ($this->option('dry-run')) {
            $this->line($draft['raw']);

            return self::SUCCESS;
        }

        DB::transaction(function () use ($draft, $fingerprint, $now) {
            $brief = NewsBrief::firstOrCreate(['fingerprint' => $fingerprint], [
                // The archive displays the local wall clock, like the sheet imports.
                'published_at' => $now->toDateTimeString(),
                'raw' => $draft['raw'],
                'topics' => $draft['topics'],
                'extras' => [],
            ]);

            if ($brief->wasRecentlyCreated) {
                foreach ($draft['ideas'] as $position => $idea) {
                    $brief->ideas()->create($idea + [
                        'position' => $position,
                        'fingerprint' => sha1($fingerprint.'|'.$idea['title']),
                    ]);
                }
            }
        });

        $this->info(sprintf(
            'Brief %s tersimpan · %d topik, %d ide · perkiraan biaya $%.4f',
            $day, count($draft['topics']), count($draft['ideas']), NewsJudge::make()->cost($draft['usage']),
        ));

        return self::SUCCESS;
    }
}
