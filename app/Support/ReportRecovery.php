<?php

namespace App\Support;

use App\Models\Lead;
use Illuminate\Support\Carbon;

/** A live worklist within the selected arrivals, based on the current revisit date. */
final class ReportRecovery
{
    public const LABELS = [
        'jatuh-tempo' => 'Sudah waktunya',
        'terjadwal' => 'Terjadwal',
        'tanpa-jadwal' => 'Tanpa jadwal',
    ];

    /** @var array<string, array{count: int, value: int}> */
    private array $groups;

    public function __construct()
    {
        $this->groups = array_fill_keys(array_keys(self::LABELS), ['count' => 0, 'value' => 0]);
    }

    public static function group(Lead $lead, Carbon $today): ?string
    {
        if (ReportLosses::reason($lead, $today) !== 'belum_butuh') {
            return null;
        }

        return match (true) {
            $lead->revisit_on === null => 'tanpa-jadwal',
            $lead->revisit_on->lte($today) => 'jatuh-tempo',
            default => 'terjadwal',
        };
    }

    public function record(Lead $lead, Carbon $today): void
    {
        $group = self::group($lead, $today);
        if ($group === null) {
            return;
        }

        $totals = $this->groups[$group];
        $this->groups[$group] = [
            'count' => $totals['count'] + 1,
            'value' => $totals['value'] + (int) $lead->value,
        ];
    }

    /** @return array<string, array{count: int, value: int}> */
    public function summary(): array
    {
        return $this->groups;
    }
}
