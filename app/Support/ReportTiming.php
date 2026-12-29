<?php

namespace App\Support;

use App\Models\Lead;
use Illuminate\Support\Carbon;

/** Follow arrivals across period boundaries, separately from the in-period Conversion Rate. */
final class ReportTiming
{
    public const HORIZONS = [7, 14, 30, 60, 90];

    /** @return array<string, string> */
    public static function measures(): array
    {
        $stages = Pipeline::labels();
        unset($stages[Lead::GRADUATED]);

        return ['closing' => 'Waktu closing', ...$stages];
    }

    /** A stale link must not expose an incomplete horizon as a zero. */
    public static function mature(Report $period, Carbon $today, int $days): bool
    {
        return ! Lead::whereBetween('entered_at', [$period->start, $period->end])
            ->where('entered_at', '<=', $today->copy()->endOfDay())
            ->where('entered_at', '>', $today->copy()->subDays($days)->endOfDay())->exists();
    }

    /** Give the previous duration sample the same follow-up time after its period ends. */
    public static function previousCutoff(Report $report, Carbon $today): Carbon
    {
        $previous = $report->previous();
        if ($today->lt($report->end->copy()->startOfDay())) {
            $elapsed = (int) $report->start->diffInDays($today, false);

            return $previous->start->copy()->addDays($elapsed)->min($previous->end)->startOfDay();
        }

        return $previous->end->copy()->startOfDay()
            ->addDays((int) $report->end->copy()->startOfDay()->diffInDays($today));
    }

    /**
     * Events are ordered by date, then id. Only completed visits count. Reopening
     * resets the current visit. A return after a different stage adds another
     * completed visit to the same lead’s total. Stop at the terminal stage.
     *
     * @return array<string, int> Days by stage plus time to first signing, when observed.
     */
    public static function durations(Lead $lead, Carbon $until): array
    {
        $days = [];
        $last = null;
        foreach ($lead->stageEvents as $event) {
            if ($event->entered_at->lt($lead->entered_at)) {
                continue;
            }
            if ($event->entered_at->gt($until)) {
                break;
            }
            if ($last && $event->stage !== $last->stage) {
                $days[$last->stage] = ($days[$last->stage] ?? 0) + (int) $last->entered_at->diffInDays($event->entered_at);
            }
            if (in_array($event->stage, Lead::SIGNED, true)) {
                $days['closing'] ??= (int) $lead->entered_at->diffInDays($event->entered_at);
            }
            if ($event->stage === Lead::GRADUATED) {
                break;
            }
            $last = $event;
        }

        return $days;
    }

    /**
     * Select all six non-overlapping report periods in batches, not one query
     * per cell. Only the two latest periods need per-stage samples for medians.
     *
     * @return array<string, mixed>
     */
    public static function forPeriod(Report $report): array
    {
        $today = DayAgenda::today();
        $previousCutoff = self::previousCutoff($report, $today);
        $cohorts = [];
        foreach (range(-5, 0) as $shift) {
            $window = $report->shifted($shift);
            $cohorts[$shift] = [
                'shift' => $shift,
                'start' => $window->start->toDateString(),
                'end' => $window->end->toDateString(),
                'label' => $window->label(),
                'count' => 0,
                'latest' => null,
                'wins' => array_fill_keys(self::HORIZONS, 0),
            ];
        }

        $samples = [];
        $channels = [];
        $team = new ReportTeam;
        $losses = new ReportLosses;
        $arrivals = Lead::query()->select(['id', 'entered_at', 'channel', 'value', 'owner', 'status', 'closed_at', 'closed_reason',
            'stage', 'stage_changed_at', 'service', 'service_choices', 'revisit_on'])
            ->whereBetween('entered_at', [$report->shifted(-5)->start, $report->end])
            ->where('entered_at', '<=', $today->copy()->endOfDay())
            ->with('stageEvents:id,lead_id,stage,entered_at');
        foreach ($arrivals->lazyById(500) as $lead) {
            $date = $lead->entered_at->toDateString();
            $shift = -5;
            while ($shift < 0 && $date > $cohorts[$shift]['end']) {
                $shift++;
            }
            $cohorts[$shift]['count']++;
            $cohorts[$shift]['latest'] = max($date, $cohorts[$shift]['latest']);
            $days = self::durations($lead, $today);
            foreach (self::HORIZONS as $horizon) {
                if (isset($days['closing']) && $days['closing'] <= $horizon) {
                    $cohorts[$shift]['wins'][$horizon]++;
                }
            }

            // Exclude later arrivals as well as later signings in a partial comparison.
            if ($shift === 0 || ($shift === -1 && $lead->entered_at->lte($previousCutoff))) {
                $observed = $shift === 0 ? $days : self::durations($lead, $previousCutoff);
                $losses->record($lead, $shift, $shift === 0 ? $today : $previousCutoff);
                $team->arrival($lead->owner ?: 'Belum ada PJ', $shift, isset($observed['closing']));
                self::recordChannel($channels, $lead, $shift, $observed['closing'] ?? null);
                foreach ($observed as $key => $duration) {
                    $samples[$shift][$key][] = $duration;
                }
            }
        }

        $rows = [];
        foreach ($cohorts as $cohort) {
            $wins = $cohort['wins'];
            unset($cohort['wins']);
            $age = $cohort['latest'] ? Carbon::parse($cohort['latest'])->diffInDays($today) : -1;
            foreach (self::HORIZONS as $horizon) {
                // The entire denominator must have had this many days, even if
                // a few early wins would otherwise make a young group look good.
                $cohort['cells'][] = $age < $horizon ? null : [
                    'converted' => $wins[$horizon],
                    'rate' => ReportMetrics::conversionRate($wins[$horizon], $cohort['count']),
                ];
            }
            $rows[] = $cohort;
        }

        $timing = [];
        foreach (self::measures() as $key => $label) {
            $timing[] = [
                'key' => $key, 'label' => $label,
                'current' => self::sample($samples[0][$key] ?? []),
                'previous' => self::sample($samples[-1][$key] ?? []),
            ];
        }

        // Keep channels that stopped sending leads visible in the comparison.
        $performance = [];
        ksort($channels);
        foreach ($channels as $key => $periods) {
            $channel = (string) $key;
            $performance[] = [
                'key' => $channel,
                'label' => Pipeline::channels()[$channel] ?? ContentPlan::channelLabel($channel),
                'current' => isset($periods[0]) ? $periods[0]->summary() : null,
                'previous' => isset($periods[-1]) ? $periods[-1]->summary() : null,
            ];
        }

        return [
            'losses' => $losses->comparison(),
            'recoveryPerformance' => ReportRecoveryPerformance::comparison($report, $today, $previousCutoff),
            'recoveryActivity' => ReportRecoveryActivity::comparison($report, $today, $previousCutoff),
            'team' => $team->comparison($report, $today, $previousCutoff),
            'channels' => $performance,
            'horizons' => self::HORIZONS, 'cohorts' => $rows,
            'previousUntil' => $previousCutoff->toDateString(), 'durations' => $timing,
        ];
    }

    /** @param  array<string, array<int, ConversionSample>>  $channels */
    private static function recordChannel(array &$channels, Lead $lead, int $shift, ?int $closing): void
    {
        $key = (string) $lead->channel;
        $channels[$key][$shift] ??= new ConversionSample;
        $channels[$key][$shift]->record($closing, (int) $lead->value);
    }

    /**
     * @param  list<int>  $days
     * @return array{count: int, median: float|null}
     */
    public static function sample(array $days): array
    {
        return ['count' => count($days), 'median' => collect($days)->median()];
    }
}
