<?php

namespace App\Support;

use App\Models\Lead;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Live work, one row per lead. The last event points to the only cycle still actionable. */
final class ReportRecoveryPriority
{
    public const LABELS = [
        'jatuh-tempo' => 'Jatuh tempo',
        'aktif' => 'Kembali aktif tanpa follow-up',
        'dihubungi' => 'Dihubungi, belum aktif',
        'tanpa-jadwal' => 'Tanpa jadwal',
    ];

    // Keep the recommendation and the worklist in the same order as LABELS.
    private const PRIORITY = "CASE
        WHEN latest.kind IN ('reopened', 'replied') THEN 1
        WHEN latest.kind = 'contacted' THEN 2
        WHEN leads.revisit_on IS NULL THEN 3
        ELSE 0 END AS priority_order";

    /** @return Builder<Lead> */
    private static function current(Carbon $today): Builder
    {
        $last = DB::table('lead_recovery_events')->selectRaw('lead_id, MAX(id) AS event_id')->groupBy('lead_id');
        $end = $today->copy()->endOfDay();

        return Lead::query()
            ->joinSub($last, 'recent', 'recent.lead_id', '=', 'leads.id')
            ->join('lead_recovery_events as latest', 'latest.id', '=', 'recent.event_id')
            ->join('lead_recovery_events as origin', 'origin.id', '=', DB::raw('COALESCE(latest.closure_id, latest.id)'))
            ->whereColumn('origin.lead_id', 'leads.id')
            ->where('origin.kind', 'closed')->where('origin.reason', 'belum_butuh')
            ->whereNotIn('leads.stage', Lead::SIGNED)
            ->where(fn ($q) => $q->whereNull('origin.occurred_on')->orWhere('origin.occurred_on', '<=', $end))
            ->where(function ($query) {
                $query->where(function ($closed) {
                    $closed->where('leads.status', Lead::CLOSED)->where('leads.closed_reason', 'belum_butuh')
                        ->whereIn('latest.kind', ['closed', 'scheduled', 'contacted']);
                })->orWhere(function ($active) {
                    $active->where('leads.status', Lead::ACTIVE)->whereIn('latest.kind', ['reopened', 'replied'])
                        ->whereDoesntHave('followUps', fn ($q) => $q->where('done', false));
                });
            });
    }

    /**
     * Dated work includes upcoming revisits. Contact already recorded for this
     * schedule ends the reminder, even when the archived date is still present.
     *
     * @return Builder<Lead>
     */
    public static function pending(Carbon $today): Builder
    {
        return self::current($today)->where(fn ($q) => $q->where('leads.status', Lead::ACTIVE)
            ->orWhere(fn ($closed) => $closed->whereNotNull('leads.revisit_on')->whereIn('latest.kind', ['closed', 'scheduled'])));
    }

    /** @return Builder<Lead> */
    private static function candidates(Carbon $today, ?Report $period = null): Builder
    {
        $query = self::current($today)->where(fn ($q) => $q->where('leads.status', Lead::ACTIVE)
            ->orWhereNull('leads.revisit_on')->orWhere('leads.revisit_on', '<=', $today->copy()->endOfDay()));
        if ($period) {
            $query->whereBetween('origin.occurred_on', [$period->start->toDateString(), $period->end]);
        }

        return $query;
    }

    /** @return Collection<int, \stdClass> */
    private static function totals(Carbon $today): Collection
    {
        return self::candidates($today)->toBase()
            ->selectRaw(self::PRIORITY)
            ->selectRaw('COUNT(*) AS total, SUM(leads.value) AS estimate')
            ->selectRaw('SUM(CASE WHEN leads.revisit_on < ? THEN 1 ELSE 0 END) AS overdue', [$today->toDateString()])
            ->groupBy('priority_order')->orderBy('priority_order')->get();
    }

    /** @return array<string, mixed> */
    public static function dashboard(Carbon $today): array
    {
        $groups = self::totals($today)->keyBy('priority_order');
        $overdue = (int) ($groups->get(0)->overdue ?? 0);
        $items = [];
        if ($groups->isNotEmpty()) {
            foreach (self::rows($today, null, false, 5) as $row) {
                $lead = $row['lead'];
                $items[] = [
                    'id' => $lead->id, 'name' => $lead->displayName(), 'owner' => $lead->owner,
                    'value' => $row['value'], 'priority' => $row['priority'], 'eventId' => $row['eventId'],
                    'revisitOn' => $row['revisitOn'], 'closed' => $row['closed'],
                ];
            }
        }

        return [
            'total' => (int) $groups->sum('total'), 'value' => (int) $groups->sum('estimate'),
            'overdue' => $overdue, 'today' => (int) ($groups->get(0)->total ?? 0) - $overdue,
            'active' => (int) ($groups->get(1)->total ?? 0),
            'contacted' => (int) ($groups->get(2)->total ?? 0),
            'unscheduled' => (int) ($groups->get(3)->total ?? 0),
            'items' => $items,
        ];
    }

    /** @return array{priorityCount: int, recommendation: array{priority: string, count: int, value: int, overdue: int}|null} */
    public static function summary(Carbon $today): array
    {
        // One grouped read replaces the header count. Only the first non-empty
        // group is suggested, even when an older cycle falls in the report.
        $groups = self::totals($today);
        $first = $groups->first();

        return [
            'priorityCount' => (int) $groups->sum('total'),
            'recommendation' => $first ? [
                'priority' => array_keys(self::LABELS)[(int) $first->priority_order],
                'count' => (int) $first->total,
                'value' => (int) $first->estimate,
                'overdue' => (int) $first->priority_order === 0 ? (int) $first->overdue : 0,
            ] : null,
        ];
    }

    /** Recheck while holding the lead lock, including any new follow-up from another tab. */
    public static function canSchedule(Lead $lead, int $eventId): bool
    {
        return self::candidates(DayAgenda::today())->whereKey($lead->id)
            ->where('latest.id', $eventId)->where('leads.status', Lead::ACTIVE)->exists();
    }

    /**
     * Recheck the entire selection in one read after locking the parent leads.
     *
     * @param  list<int>  $ids
     * @return array<int, int>
     */
    public static function currentEvents(Carbon $today, array $ids): array
    {
        return self::candidates($today)->whereKey($ids)->toBase()->pluck('latest.id as event_id', 'leads.id as lead_id')->all();
    }

    /** @return Generator<int, array<string, mixed>> */
    public static function rows(Carbon $today, ?Report $period, bool $byValue, ?int $limit = null): Generator
    {
        $query = self::candidates($today, $period)
            ->select(['leads.id', 'leads.company', 'leads.entity', 'leads.owner', 'leads.channel', 'leads.service',
                'leads.service_choices', 'leads.stage', 'leads.status', 'leads.value', 'leads.revisit_on',
                'leads.last_contact_at', 'latest.id as event_id', 'latest.via', 'origin.occurred_on as cycle_date'])
            ->selectRaw(self::PRIORITY);
        if ($byValue) {
            $query->orderByRaw('COALESCE(leads.value, 0) DESC');
        }
        $query->orderBy('priority_order')
            ->orderByRaw("CASE WHEN latest.kind IN ('closed', 'scheduled') THEN leads.revisit_on END");
        if (! $byValue) {
            $query->orderByRaw('COALESCE(leads.value, 0) DESC');
        }
        $query->orderByRaw('CASE WHEN leads.last_contact_at IS NULL THEN 0 ELSE 1 END')
            ->orderBy('leads.last_contact_at')->orderBy('origin.occurred_on')->orderBy('leads.id');

        if ($limit !== null) {
            $query->limit($limit);
        }

        $groups = array_keys(self::LABELS);
        foreach ($query->cursor() as $lead) {
            $attributes = $lead->getAttributes();
            $key = $groups[(int) $attributes['priority_order']];
            $closed = $attributes['cycle_date'] ? substr($attributes['cycle_date'], 0, 10) : null;
            yield [
                'lead' => $lead, 'priority' => $key, 'date' => $closed, 'closed' => $closed,
                'eventId' => (int) $attributes['event_id'], 'contactVia' => $key === 'dihubungi' ? $attributes['via'] : null,
                'revisitOn' => $lead->revisit_on?->toDateString(), 'lastContact' => $lead->last_contact_at?->toDateString(),
                'status' => $lead->isClosed() ? 'Tidak lanjut' : Pipeline::label($lead->stage),
                'value' => (int) $lead->value,
            ];
        }
    }
}
