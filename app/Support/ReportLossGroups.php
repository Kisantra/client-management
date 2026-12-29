<?php

namespace App\Support;

use App\Models\Lead;
use Illuminate\Support\Carbon;

/** Compare losses against the population exposed to each part of the pipeline. */
final class ReportLossGroups
{
    public const DIMENSIONS = ['tahap', 'channel', 'pj', 'layanan'];

    /** @var array<string, array<string, array<int, array{leads: int, count: int, value: int}>>> */
    private array $groups = [];

    /** @var array<string, int> */
    private array $positions;

    public function __construct()
    {
        $this->positions = array_flip(Pipeline::keys());
    }

    /**
     * Each closed lead belongs to exactly one closing stage but can have several main services.
     *
     * @return list<string>
     */
    public static function keys(Lead $lead, string $dimension): array
    {
        return match ($dimension) {
            'tahap' => [$lead->stage],
            'channel' => [$lead->channel ?: 'Tanpa channel'],
            'pj' => [$lead->owner ?: 'Belum ada PJ'],
            'layanan' => array_keys($lead->serviceChoices()) ?: [$lead->service ?: 'Tanpa layanan'],
            default => throw new \InvalidArgumentException('Unknown loss dimension.'),
        };
    }

    /** Like Perjalanan lead, advancing past a stage counts as reaching it, even after a move back. */
    private function reached(Lead $lead, Carbon $until, bool $lost): int
    {
        $last = 0;
        if ($lost || $lead->stage_changed_at->lte($until)) {
            $last = $this->positions[$lead->stage] ?? 0;
        }

        foreach ($lead->stageEvents as $event) {
            if ($event->entered_at->gt($until)) {
                break;
            }
            if ($event->entered_at->gte($lead->entered_at)) {
                $last = max($last, $this->positions[$event->stage] ?? 0);
            }
        }

        return $last;
    }

    public function record(Lead $lead, int $shift, Carbon $until, bool $lost): void
    {
        $value = (int) $lead->value;
        $reached = $this->reached($lead, $until, $lost);
        foreach ($this->positions as $stage => $position) {
            if ($position <= $reached) {
                $this->add('tahap', $stage, $shift, $lost && $lead->stage === $stage, $value);
            }
        }

        foreach (['channel', 'pj', 'layanan'] as $dimension) {
            foreach (self::keys($lead, $dimension) as $key) {
                $this->add($dimension, $key, $shift, $lost, $value);
            }
        }
    }

    private function add(string $dimension, string $key, int $shift, bool $lost, int $value): void
    {
        $this->groups[$dimension][$key][$shift] ??= ['leads' => 0, 'count' => 0, 'value' => 0];
        $this->groups[$dimension][$key][$shift]['leads']++;
        if ($lost) {
            $this->groups[$dimension][$key][$shift]['count']++;
            $this->groups[$dimension][$key][$shift]['value'] += $value;
        }
    }

    /** @return array<string, list<array<string, mixed>>> */
    public function comparison(): array
    {
        $result = [];
        foreach (self::DIMENSIONS as $dimension) {
            $rows = [];
            foreach ($this->groups[$dimension] ?? [] as $key => $samples) {
                $key = (string) $key;
                $label = match ($dimension) {
                    'tahap' => Pipeline::label($key),
                    'channel' => Pipeline::channels()[$key] ?? ContentPlan::channelLabel($key),
                    default => $key,
                };
                $row = ['key' => $key, 'label' => $label, 'current' => null, 'previous' => null];
                foreach ($samples as $shift => $sample) {
                    $row[$shift === 0 ? 'current' : 'previous'] = $sample + [
                        'rate' => ReportMetrics::conversionRate($sample['count'], $sample['leads']),
                    ];
                }
                $rows[] = $row;
            }
            $result[$dimension] = $rows;
        }

        return $result;
    }
}
