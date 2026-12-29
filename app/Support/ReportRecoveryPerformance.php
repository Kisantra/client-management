<?php

namespace App\Support;

use App\Models\Lead;
use App\Models\LeadRecoveryEvent;
use Generator;
use Illuminate\Support\Carbon;

/** A lead can close more than once. Match milestones to the closure that actually led to them. */
final class ReportRecoveryPerformance
{
    public const FILTERS = [
        'peluang', 'kontak', 'ditindaklanjuti', 'aktif', 'berhasil',
        'belum-ditindaklanjuti', 'belum-aktif', 'belum-berhasil',
    ];

    private int $count = 0;

    private int $contacted = 0;

    private int $reopened = 0;

    private int $signed = 0;

    private int $value = 0;

    /** @param array<string, mixed> $row */
    private function record(array $row): void
    {
        $this->count++;
        $this->contacted += (int) isset($row['contacted']);
        $this->reopened += (int) isset($row['reopened']);
        $this->signed += (int) isset($row['signed']);
        $this->value += $row['value'];
    }

    /** @return array<string, int|float|null> */
    private function totals(): array
    {
        return [
            'count' => $this->count, 'contacted' => $this->contacted,
            'reopened' => $this->reopened, 'signed' => $this->signed, 'value' => $this->value,
            'rate' => ReportMetrics::conversionRate($this->signed, $this->count),
        ];
    }

    /**
     * Keep both denominators and every PJ on the same two batched reads.
     *
     * @return array<string, mixed>
     */
    public static function comparison(Report $report, Carbon $today, Carbon $previousCutoff): array
    {
        $result = $owners = $channels = [];
        foreach (['current' => [$report, $today], 'previous' => [$report->previous(), $previousCutoff]] as $side => [$period, $until]) {
            $total = new self;
            $timing = new ReportRecoveryTiming;
            $engaged = 0;
            foreach (self::samples($period, $until) as $row) {
                $total->record($row);
                $timing->record($row['closures'][0], $row['elapsed']);
                $channel = (string) $row['lead']->channel;
                $channels[$channel][$side] ??= new self;
                $channels[$channel][$side]->record($row);
                $engaged += (int) $row['engaged'];
                $owner = $row['recoveryOwner'];
                $owners[$owner][$side] ??= new self;
                $owners[$owner][$side]->record($row);
            }

            $result[$side] = $total->totals();
            $result['engaged'][$side] = $engaged;
            $result['timing'][$side] = $timing->summary($until, $total->count);
        }

        $result += ReportRecoveryPriority::summary($today);
        $result['owners'] = self::groups($owners);
        $result['channels'] = self::groups($channels, byChannel: true);

        return $result;
    }

    /**
     * @param  array<array-key, array<string, self>>  $groups
     * @return list<array<string, mixed>>
     */
    private static function groups(array $groups, bool $byChannel = false): array
    {
        $result = [];
        foreach ($groups as $name => $samples) {
            $key = (string) $name;
            $result[] = [
                ...($byChannel ? ['key' => $key] : []),
                'name' => $byChannel ? (Pipeline::channels()[$key] ?? ContentPlan::channelLabel($key)) : $key,
                'current' => isset($samples['current']) ? $samples['current']->totals() : null,
                'previous' => isset($samples['previous']) ? $samples['previous']->totals() : null,
            ];
        }

        return $result;
    }

    /** @param array<string, mixed> $row */
    public static function matches(array $row, string $filter): bool
    {
        return match ($filter) {
            'peluang' => true,
            'kontak' => isset($row['contacted']),
            'ditindaklanjuti' => $row['engaged'],
            'aktif' => isset($row['reopened']),
            'berhasil' => isset($row['signed']),
            'belum-ditindaklanjuti' => ! $row['engaged'],
            'belum-aktif' => $row['engaged'] && ! isset($row['reopened']),
            'belum-berhasil' => isset($row['reopened']) && ! isset($row['signed']),
            default => false,
        };
    }

    /** Reject a stale drill-down before streaming CSV. Repeat closures do not restart the clock. */
    public static function mature(Report $period, Carbon $until, int $days): bool
    {
        return ! LeadRecoveryEvent::query()->select('lead_id')
            ->where('kind', 'closed')->where('reason', 'belum_butuh')
            ->whereBetween('occurred_on', self::window($period, $until))
            ->groupBy('lead_id')
            ->havingRaw('MIN(occurred_on) > ?', [$until->copy()->subDays($days)->endOfDay()->toDateTimeString()])
            ->exists();
    }

    /** @return array{string, string} */
    private static function window(Report $period, Carbon $until): array
    {
        // SQL date columns and legacy SQLite timestamps must both include the first day.
        return [$period->start->toDateString(), min($period->end->toDateTimeString(), $until->copy()->endOfDay()->toDateTimeString())];
    }

    /** @return Generator<int, array{lead: Lead, recoveryOwner: string, engaged: bool, closures: list<string>, elapsed: array<string, int>, observedThrough: string, history: list<array<string, mixed>>, contacted: ?string, reopened: ?string, signed: ?string, value: int}> */
    public static function samples(Report $period, Carbon $until, bool $withHistory = false, ?int $horizon = null): Generator
    {
        $cutoff = $until->copy()->endOfDay()->toDateTimeString();
        $closures = static fn ($query) => $query->where('kind', 'closed')->where('reason', 'belum_butuh')
            ->whereBetween('occurred_on', self::window($period, $until));
        $leads = Lead::query()->select(['id', 'company', 'entity', 'owner', 'channel', 'service', 'service_choices', 'stage', 'status'])
            ->whereHas('recoveryEvents', $closures)
            ->with(['recoveryEvents' => static fn ($query) => $closures($query)->orderBy('occurred_on')->orderBy('id')
                ->with(['actions' => static fn ($events) => $events->where('occurred_on', '<=', $cutoff)])]);

        foreach ($leads->lazyById(500) as $lead) {
            $dates = $history = $elapsed = [];
            $first = null;
            $limit = $until;
            $owner = null;
            $contacted = $reopened = $signed = null;
            $value = 0;
            foreach ($lead->recoveryEvents as $closure) {
                if ($closure->occurred_on === null) {
                    continue;
                }
                if ($first === null) {
                    $first = $closure->occurred_on;
                    if ($horizon !== null) {
                        $limit = $first->copy()->addDays($horizon)->min($until);
                    }
                }
                if ($closure->occurred_on->gt($limit)) {
                    break;
                }
                // Attribute once, including a missing owner. Later handoffs must not reassign earlier cohorts.
                $owner ??= trim((string) $closure->owner) ?: 'Belum ada PJ';
                $dates[] = $closure->occurred_on->toDateString();
                if ($withHistory) {
                    $history[] = self::entry($closure);
                }
                foreach ($closure->actions as $event) {
                    if (! $event->occurred_on || $event->occurred_on->lt($closure->occurred_on) || $event->occurred_on->gt($limit)) {
                        continue;
                    }
                    if ($withHistory) {
                        $history[] = self::entry($event);
                    }
                    $on = $event->occurred_on->toDateString();
                    if (in_array($event->kind, ['contacted', 'replied'], true) && ($contacted === null || $on < $contacted)) {
                        $contacted = $on;
                        $elapsed['kontak'] = (int) $first->diffInDays($event->occurred_on);
                    } elseif ($event->kind === 'reopened' && ($reopened === null || $on < $reopened)) {
                        $reopened = $on;
                        $elapsed['aktif'] = (int) $first->diffInDays($event->occurred_on);
                    } elseif ($event->kind === 'signed' && ($signed === null || $on < $signed)) {
                        $signed = $on;
                        $elapsed['berhasil'] = (int) $first->diffInDays($event->occurred_on);
                        $value = (int) $event->value;
                    }
                }
            }

            if ($owner !== null) {
                yield [
                    'lead' => $lead, 'recoveryOwner' => $owner,
                    'elapsed' => $elapsed, 'observedThrough' => $limit->toDateString(),
                    // A reopening can precede the first confirmed contact.
                    'engaged' => $contacted !== null || $reopened !== null,
                    'closures' => $dates, 'history' => $history, 'contacted' => $contacted, 'reopened' => $reopened,
                    'signed' => $signed, 'value' => $value,
                ];
            }
        }
    }

    /** @return array<string, mixed> */
    private static function entry(LeadRecoveryEvent $event): array
    {
        return [
            'id' => $event->id, 'date' => $event->occurred_on?->toDateString(),
            'label' => $event->description(),
            'actor' => RolePermissions::visible('activity') ? $event->actor : null,
        ];
    }
}
