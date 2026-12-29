<?php

namespace App\Support;

use App\Models\Lead;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

/** The current lead owner owns the portfolio, even if a colleague completed a task. */
final class ReportTeam
{
    /** @var array<string, array<string, array{total: int, done: int, overdue: int}>> */
    private array $arrivals = [];

    public function arrival(string $owner, int $shift, bool $converted): void
    {
        $side = $shift === 0 ? 'current' : 'previous';
        $this->arrivals[$owner][$side] ??= ['total' => 0, 'done' => 0, 'overdue' => 0];
        $this->arrivals[$owner][$side]['total']++;
        $this->arrivals[$owner][$side]['done'] += (int) $converted;
    }

    /**
     * Follow-up counts use the schedule, including work for older leads.
     * Done tasks remain history after closure. Unfinished ones on closed
     * leads are no longer actionable. Status is the current record.
     *
     * @return Builder<Lead>
     */
    public static function scheduled(Report $period, Carbon $through): Builder
    {
        return Lead::query()->join('lead_follow_ups as f', 'f.lead_id', '=', 'leads.id')
            ->whereBetween('f.scheduled_for', [$period->start, $period->end])
            ->where('f.scheduled_for', '<=', $through->copy()->endOfDay())
            ->where(fn (Builder $query) => $query->where('f.done', true)->orWhere('leads.status', Lead::ACTIVE));
    }

    /** @return array<string, mixed> */
    public function comparison(Report $report, Carbon $today, Carbon $previousUntil): array
    {
        $tasks = [];
        foreach (['current' => $report, 'previous' => $report->previous()] as $side => $period) {
            $through = $side === 'current' ? $today : $previousUntil;
            $groups = self::scheduled($period, $through)
                ->select(['leads.owner'])
                ->selectRaw('count(*) as total, sum(case when f.done then 1 else 0 end) as finished')
                ->selectRaw('sum(case when not f.done and f.scheduled_for < ? then 1 else 0 end) as overdue', [$today->toDateString()])
                ->groupBy('leads.owner')->toBase()->get();

            foreach ($groups as $group) {
                $owner = $group->owner ?: 'Belum ada PJ';
                $tasks[$owner][$side] ??= ['total' => 0, 'done' => 0, 'overdue' => 0];
                $tasks[$owner][$side]['total'] += (int) $group->total;
                $tasks[$owner][$side]['done'] += (int) $group->finished;
                $tasks[$owner][$side]['overdue'] += (int) $group->overdue;
            }
        }

        return ['conversion' => self::rows($this->arrivals), 'followUps' => self::rows($tasks)];
    }

    /**
     * @param  array<string, array<string, array{total: int, done: int, overdue: int}>>  $groups
     * @return list<array<string, mixed>>
     */
    private static function rows(array $groups): array
    {
        $rows = [];
        foreach ($groups as $owner => $samples) {
            $row = ['name' => (string) $owner, 'current' => null, 'previous' => null];
            foreach ($samples as $side => $sample) {
                $row[$side] = $sample + ['rate' => ReportMetrics::conversionRate($sample['done'], $sample['total'])];
            }
            $rows[] = $row;
        }

        return $rows;
    }
}
