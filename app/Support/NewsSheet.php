<?php

namespace App\Support;

use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use RuntimeException;

/**
 * Reads the "Berita" tab of the team's news sheet.
 *
 * The sheet is the output of a pipeline that runs every morning and writes
 * down everything it finds: around fifty stories a day, scored nought to ten.
 * This class is the filter between that and the app. One rule, the team's:
 * only what the pipeline scored 9 or 10, and all of it — the whole sheet, not
 * a recent slice of it. A window can be put back by setting NEWS_SHEET_DAYS.
 *
 * Four things about the sheet had to be measured rather than assumed, and all
 * four are handled here because none of them announce themselves:
 *
 *  - The dates carry Indonesian month names. `Agu`, not `Aug`. A parser that
 *    does not know that drops every August row without a word — 40% of the
 *    sheet, silently — and 21 rows use a second format entirely.
 *  - The links are Google News redirects. A story that arrives twice arrives
 *    under two different URLs, so the link cannot identify anything; the
 *    fingerprint of a normalised title can (see Headline).
 *  - The publisher exists only as the tail of the title, after the last dash.
 *  - The pipeline's scores are not stable. The same story has been scored 7
 *    one day and 10 the next, so a row is refreshed on every sync rather than
 *    written once and trusted.
 */
class NewsSheet
{
    /** Indonesian month abbreviations that differ from the English ones. */
    private const MONTHS = [
        'Mei' => 'May',
        'Agu' => 'Aug',
        'Ags' => 'Aug',
        'Okt' => 'Oct',
        'Des' => 'Dec',
    ];

    /* The bare-date fallback is anchored with "!" so the missing time comes
       out as midnight rather than as whatever o'clock the sync happened to
       run at. */
    private const FORMATS = ['d M Y, H.i', 'Y-m-d H:i', '!Y-m-d'];

    /** @param array<string, mixed> $config */
    public function __construct(private readonly array $config) {}

    public static function make(): self
    {
        return new self(config('services.news_sheet'));
    }

    public function configured(): bool
    {
        return filled($this->config['id'] ?? null);
    }

    /**
     * The first moment a story may have been published and still be shown,
     * or null when the feed reads the whole sheet.
     */
    public function since(): ?Carbon
    {
        $days = (int) $this->config['days'];

        return $days > 0 ? Carbon::now()->subDays($days)->startOfDay() : null;
    }

    /**
     * Every story in the window that clears the score, newest first.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function rows(): Collection
    {
        if (! $this->configured()) {
            throw new RuntimeException('Sheet berita belum dikonfigurasi.');
        }

        return $this->select(GoogleSheet::csv(
            $this->config['id'],
            $this->config['gid'],
            (int) $this->config['timeout'],
        ));
    }

    /**
     * Every story in a CSV body that clears the window and the score.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function select(string $csv): Collection
    {
        $since = $this->since();
        $minimum = (int) $this->config['min_score'];

        return GoogleSheet::rows($csv)
            ->map(fn (array $cells) => $this->row($cells))
            ->filter()
            ->filter(fn (array $row) => $since === null || $row['published_at']->gte($since))
            ->filter(fn (array $row) => $row['score'] >= $minimum)
            /* Newest wins: the same story is re-scored every morning, and the
               latest reading is the one the sheet stands behind. */
            ->sortBy(fn (array $row) => $row['published_at']->timestamp)
            ->keyBy('fingerprint')
            ->sortByDesc(fn (array $row) => $row['published_at']->timestamp)
            ->values();
    }

    /**
     * @param  array<string, string|null>  $cells
     * @return array<string, mixed>|null
     */
    private function row(array $cells): ?array
    {
        $title = trim((string) ($cells['Judul'] ?? ''));
        $at = $this->date((string) ($cells['Tanggal'] ?? ''));

        /* A row with no title or no readable date is not a story. Rather than
           guess at either, it is left out and counted. */
        if ($title === '' || $at === null) {
            return null;
        }

        return [
            'fingerprint' => Headline::fingerprint($title),
            'title' => Headline::title($title),
            'source' => Headline::publisher($title),
            'category' => $this->clean($cells['Kategori'] ?? null, 48),
            'score' => (int) ($cells['Skor'] ?? 0),
            'url' => $this->clean($cells['Link'] ?? null),
            'summary' => $this->clean($cells['Ringkasan'] ?? null),
            'published_at' => $at,
        ];
    }

    private function date(string $value): ?Carbon
    {
        $value = trim($value);

        if ($value === '') {
            return null;
        }

        $value = strtr($value, self::MONTHS);

        foreach (self::FORMATS as $format) {
            try {
                return Carbon::createFromFormat($format, $value)->startOfMinute();
            } catch (\Throwable) {
                continue;
            }
        }

        return null;
    }

    private function clean(?string $value, ?int $limit = null): ?string
    {
        $value = trim((string) $value);

        if ($value === '') {
            return null;
        }

        return $limit === null ? $value : mb_substr($value, 0, $limit);
    }
}
