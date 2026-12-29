<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/** One clock per lead, starting at its first eligible closure in this period. */
final class ReportRecoveryTiming
{
    public const MILESTONES = ['kontak' => 'contacted', 'aktif' => 'reopened', 'berhasil' => 'signed'];

    /** @var array<string, list<int>> */
    private array $durations = [];

    private ?string $latest = null;

    /** @param array<string, int> $elapsed */
    public function record(string $first, array $elapsed): void
    {
        $this->latest = max($this->latest, $first);
        foreach ($elapsed as $key => $days) {
            $this->durations[$key][] = $days;
        }
    }

    /** @return array<string, mixed> */
    public function summary(Carbon $until, int $count): array
    {
        $medians = [];
        foreach (array_keys(self::MILESTONES) as $metric) {
            $medians[$metric] = ReportTiming::sample($this->durations[$metric] ?? []);
        }

        // Hold the denominator constant across the curve, even for early wins.
        $age = $this->latest ? (int) Carbon::parse($this->latest)->diffInDays($until) : null;
        $horizons = [];
        foreach (ReportTiming::HORIZONS as $days) {
            $converted = $age === null || $age < $days ? null : count(array_filter(
                $this->durations['berhasil'] ?? [], static fn (int $duration) => $duration <= $days,
            ));
            $horizons[] = [
                'days' => $days, 'converted' => $converted,
                'rate' => $converted === null ? null : ReportMetrics::conversionRate($converted, $count),
            ];
        }

        return ['medians' => $medians, 'age' => $age, 'horizons' => $horizons];
    }
}
