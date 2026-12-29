<?php

namespace App\Support;

use App\Models\LeadRecoveryEvent;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

/** Work is counted per attempt or due appointment, independently of the closure cohort. */
final class ReportRecoveryActivity
{
    public const COMPLIANCE = [
        'tepat' => 'Tepat waktu',
        'terlambat' => 'Ditangani terlambat',
        'belum' => 'Belum ditangani',
    ];

    /** @var array<string, int> */
    private array $contacts;

    /** @var array<string, int> */
    private array $schedules;

    /** @param array<string, string> $labels */
    private function __construct(array $labels)
    {
        $this->contacts = array_fill_keys(array_keys($labels), 0);
        $this->schedules = array_fill_keys(array_keys(self::COMPLIANCE), 0);
    }

    /** @param array<string, mixed> $row */
    private function record(array $row): void
    {
        if (isset($row['compliance'])) {
            $this->schedules[$row['compliance']]++;
        } else {
            $this->contacts[$row['outcome']]++;
        }
    }

    /** @return array<string, int|float|null> */
    private function totals(): array
    {
        $due = array_sum($this->schedules);
        $attempts = array_sum($this->contacts);
        $answered = $attempts - $this->contacts['tidak_ada_jawaban'];

        return [
            'due' => $due, 'onTime' => $this->schedules['tepat'], 'pending' => $this->schedules['belum'],
            'rate' => ReportMetrics::conversionRate($this->schedules['tepat'], $due),
            'attempts' => $attempts, 'answered' => $answered,
            'responseRate' => ReportMetrics::conversionRate($answered, $attempts),
        ];
    }

    /** @return array<string, string> */
    public static function outcomes(): array
    {
        return array_map(static fn ($option) => $option['label'], config('followups.outcomes'))
            + ['tanpa_hasil' => 'Hasil belum tercatat'];
    }

    /** @return array<string, mixed> */
    public static function comparison(Report $report, Carbon $today, Carbon $previousCutoff): array
    {
        $result = ['outcomes' => self::outcomes(), 'compliance' => self::COMPLIANCE];
        $owners = [];
        foreach (['current' => [$report, $today], 'previous' => [$report->previous(), $previousCutoff]] as $side => [$period, $until]) {
            $total = new self($result['outcomes']);
            foreach (self::rows($period, $until) as $row) {
                $total->record($row);
                $name = $row['activityOwner'];
                $owners[$name][$side] ??= new self($result['outcomes']);
                $owners[$name][$side]->record($row);
            }

            $result[$side] = [
                ...$total->totals(), 'outcomes' => $total->contacts, 'compliance' => $total->schedules,
            ];
        }
        $result['owners'] = [];
        foreach ($owners as $name => $samples) {
            $result['owners'][] = [
                'name' => (string) $name,
                'current' => isset($samples['current']) ? $samples['current']->totals() : null,
                'previous' => isset($samples['previous']) ? $samples['previous']->totals() : null,
            ];
        }

        return $result;
    }

    /** A later reassignment must not move an earlier appointment or attempt. */
    private static function owner(LeadRecoveryEvent $event): string
    {
        return trim((string) $event->owner) ?: 'Belum ada PJ';
    }

    /**
     * Read only cycles with work in the window, but replay them from the start. An
     * early contact or a date changed before the window can settle a schedule in it.
     *
     * @return Generator<int, array<string, mixed>>
     */
    public static function rows(Report $period, Carbon $until, bool $withLead = false): Generator
    {
        $from = $period->start->toDateString();
        $through = min($period->end->toDateString(), $until->toDateString());
        if ($through < $from) {
            return;
        }
        $range = [$from, $through.' 23:59:59'];
        $cutoff = $until->toDateString().' 23:59:59';
        $labels = self::outcomes();
        $cycles = LeadRecoveryEvent::query()
            ->select(['id', 'lead_id', 'occurred_on', 'revisit_on', 'owner'])
            ->where('kind', 'closed')->where('reason', 'belum_butuh')
            ->where(fn (Builder $q) => $q->whereNull('occurred_on')->orWhere('occurred_on', '<=', $cutoff))
            ->where(fn (Builder $q) => $q->whereBetween('revisit_on', $range)
                ->orWhereHas('actions', fn (Builder $actions) => $actions
                    ->where(fn (Builder $a) => $a->where('kind', 'scheduled')->whereBetween('revisit_on', $range))
                    ->orWhere(fn (Builder $a) => $a->whereIn('kind', ['contacted', 'attempted'])->whereBetween('occurred_on', $range))))
            ->with(['actions' => static fn ($actions) => $actions
                ->select(['id', 'lead_id', 'closure_id', 'kind', 'occurred_on', 'revisit_on', 'outcome', 'via', 'owner'])
                ->whereIn('kind', ['scheduled', 'contacted', 'attempted', 'reopened'])
                ->where('occurred_on', '<=', $cutoff)]);
        if ($withLead) {
            $cycles->with('lead:id,company,entity,owner,channel,service,service_choices,stage,status');
        }

        foreach ($cycles->lazyById(300) as $cycle) {
            $lead = $withLead ? $cycle->lead : null;
            if ($withLead && ! $lead) {
                continue;
            }
            $schedule = $cycle;
            // Actions are ordered by ID. A contact and the new schedule it creates
            // can share a date, but the contact can only settle the old appointment.
            foreach ($cycle->actions as $event) {
                $on = $event->occurred_on?->toDateString();
                if (! $on || ($cycle->occurred_on && $on < $cycle->occurred_on->toDateString())) {
                    continue;
                }
                $due = $schedule?->revisit_on?->toDateString();
                $contact = in_array($event->kind, ['attempted', 'contacted'], true);
                $key = $event->kind === 'attempted' ? 'tidak_ada_jawaban' : $event->outcome;
                $outcome = $contact ? (isset($labels[$key]) ? $key : 'tanpa_hasil') : null;
                $row = [
                    'lead' => $lead, 'revisitOn' => $due, 'contacted' => $contact ? $on : null,
                    'via' => $contact ? $event->via : null, 'outcome' => $outcome,
                ];
                if ($contact && $on >= $from && $on <= $through) {
                    yield $row + ['eventId' => $event->id, 'date' => $on, 'activityOwner' => self::owner($event)];
                }
                // A pre-due replacement cancels the appointment. Moving it on or
                // after the due date cannot erase a missed attempt.
                if ($due && $due >= $from && $due <= $through && ($contact || $on >= $due)) {
                    yield $row + [
                        'eventId' => $schedule->id, 'date' => $due, 'activityOwner' => self::owner($schedule),
                        'compliance' => ! $contact ? 'belum' : ($on <= $due ? 'tepat' : 'terlambat'),
                        'change' => $contact ? null : ($event->kind === 'scheduled' ? 'Jadwal diubah' : 'Dibuka kembali'),
                    ];
                }
                $schedule = $event->kind === 'scheduled' ? $event : null;
            }
            $due = $schedule?->revisit_on?->toDateString();
            if ($due && $due >= $from && $due <= $through) {
                yield [
                    'lead' => $lead, 'eventId' => $schedule->id, 'date' => $due, 'activityOwner' => self::owner($schedule),
                    'revisitOn' => $due, 'contacted' => null, 'via' => null,
                    'outcome' => null, 'compliance' => 'belum', 'change' => null,
                ];
            }
        }
    }
}
