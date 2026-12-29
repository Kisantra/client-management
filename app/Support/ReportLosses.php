<?php

namespace App\Support;

use App\Models\Lead;
use Illuminate\Support\Carbon;

/** Losses are a subset of arrivals. Reopening removes the current closure. */
final class ReportLosses
{
    /** @var array<int, int> */
    private array $arrivals = [0 => 0, -1 => 0];

    /** @var array<string, array<int, array{count: int, value: int}>> */
    private array $reasons = [];

    private ReportLossGroups $groups;

    private ReportRecovery $recovery;

    public function __construct()
    {
        $this->groups = new ReportLossGroups;
        $this->recovery = new ReportRecovery;
    }

    /** @return array<string, string> */
    public static function labels(): array
    {
        return array_map(fn (array $reason) => $reason['label'], Pipeline::closeReasons()) + [
            'tanpa' => 'Tanpa alasan',
            'lainnya' => 'Alasan lain',
        ];
    }

    /** Legacy closures can lack a date or a reason. Never infer one from a note. */
    public static function reason(Lead $lead, Carbon $until): ?string
    {
        if (! $lead->isClosed() || $lead->closed_at?->gt($until)) {
            return null;
        }

        $reason = $lead->closed_reason;

        return blank($reason) ? 'tanpa' : (isset(Pipeline::closeReasons()[$reason]) ? $reason : 'lainnya');
    }

    public function record(Lead $lead, int $shift, Carbon $until): void
    {
        $this->arrivals[$shift]++;
        $key = self::reason($lead, $until);
        $this->groups->record($lead, $shift, $until, $key !== null);
        if ($key === null) {
            return;
        }

        if ($shift === 0) {
            $this->recovery->record($lead, $until);
        }

        $this->reasons[$key][$shift] ??= ['count' => 0, 'value' => 0];
        $this->reasons[$key][$shift]['count']++;
        $this->reasons[$key][$shift]['value'] += (int) $lead->value;
    }

    /** @return array<string, mixed> */
    public function comparison(): array
    {
        $rows = [];
        $empty = ['count' => 0, 'value' => 0];
        foreach (self::labels() as $key => $label) {
            if (isset($this->reasons[$key])) {
                $rows[] = [
                    'key' => $key, 'label' => $label,
                    'current' => $this->reasons[$key][0] ?? $empty,
                    'previous' => $this->reasons[$key][-1] ?? $empty,
                ];
            }
        }

        $result = [
            'reasons' => $rows,
            'groups' => $this->groups->comparison(),
            'recovery' => $this->recovery->summary(),
        ];
        foreach ([0 => 'current', -1 => 'previous'] as $shift => $side) {
            $samples = array_column($rows, $side);
            $count = array_sum(array_column($samples, 'count'));
            $leads = $this->arrivals[$shift];
            $result[$side] = [
                'leads' => $leads,
                'count' => $count,
                'rate' => ReportMetrics::conversionRate($count, $leads),
                'value' => array_sum(array_column($samples, 'value')),
            ];
        }

        return $result;
    }
}
