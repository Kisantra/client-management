<?php

namespace App\Support;

use App\Models\Content;
use App\Models\Lead;
use Illuminate\Support\Carbon;

/** The headline and the plotted buckets share one count, including zero-activity days. */
final class ReportMetrics
{
    private const LEADS = [
        'leads' => ['Lead masuk', 'Lead baru berdasarkan tanggal masuk'],
        'signed' => ['Deal & Client Aktif', 'Setiap lead dihitung sekali saat pertama masuk Deal atau Client Aktif dalam periode ini'],
        'conversion' => ['Conversion Rate', 'Persentase lead masuk yang mencapai Deal atau Client Aktif dalam periode yang sama, berdasarkan tanggal masuk'],
        'value' => ['Estimasi nilai', 'Total estimasi dari lead yang masuk'],
    ];

    private const CONTENT = [
        'planned' => ['Dijadwalkan', 'Konten berdasarkan tanggal di kalender, setiap konten dihitung sekali'],
        'published' => ['Sudah tayang', 'Dari jadwal periode ini, sudah dipublikasikan'],
        'upcoming' => ['Menunggu tayang', 'Belum tayang, jadwal hari ini atau setelahnya'],
        'late' => ['Terlambat', 'Belum tayang dan sudah melewati tanggal di kalender'],
    ];

    /** @return array<string, mixed> */
    public static function forPeriod(Report $report, bool $content): array
    {
        $definitions = $content ? self::CONTENT : self::LEADS;
        $previous = $report->previous();
        $days = max($report->days(), $previous->days());
        // Bound the payload even when a custom selection spans several years.
        $step = match (true) {
            $days <= 31 => 1,
            $days <= 126 => 7,
            default => (int) ceil($days / 24),
        };

        $history = [];
        $labels = [];
        foreach (range(-5, 0) as $offset) {
            $period = $report->shifted($offset);
            $labels[] = $period->label();
            $buckets = self::buckets($period, $content, $offset < -1 ? $period->days() : $step);
            $history[$offset] = $buckets;
        }

        $summary = [];
        foreach ($definitions as $key => [$label, $note]) {
            $detail = [];
            if ($key === 'conversion') {
                // Divide totals for the whole period instead of averaging daily rates.
                $cohorts = array_map(fn (array $rows) => [
                    'leads' => (int) array_sum(array_column($rows, 'leads')),
                    'converted' => (int) array_sum(array_column($rows, 'converted')),
                ], array_values($history));
                $series = array_map(fn (array $counts) => self::conversionRate($counts['converted'], $counts['leads']), $cohorts);
                $detail['cohorts'] = $cohorts;
            } else {
                $series = array_map(
                    fn (array $rows) => array_sum(array_column($rows, $key)),
                    array_values($history),
                );
            }
            $last = count($series) - 1;
            $summary[] = [
                'key' => $key, 'label' => $label, 'note' => $note,
                'value' => $series[$last], 'was' => $series[$last - 1], 'series' => $series,
                ...$detail,
            ];
        }

        return [
            'summary' => $summary,
            'historyLabels' => $labels,
            'trend' => ['step' => $step, 'current' => $history[0], 'previous' => $history[-1]],
        ];
    }

    private static function conversionRate(int $converted, int $leads): ?float
    {
        return $leads > 0 ? round(100 * $converted / $leads, 2) : null;
    }

    /** @return list<array<string, int|float|string|null>> */
    private static function buckets(Report $period, bool $content, int $step): array
    {
        $range = [$period->start, $period->end];
        /** @var array<string, int> $empty */
        $empty = array_fill_keys(array_keys($content ? self::CONTENT : self::LEADS), 0);
        if (! $content) {
            $empty['converted'] = 0;
        }
        $rows = [];
        for ($date = $period->start->copy(); $date->lte($period->end); $date->addDays($step)) {
            $rows[] = [
                'from' => $date->toDateString(),
                'to' => min($date->copy()->addDays($step - 1), $period->end)->toDateString(),
                ...$empty,
            ];
        }

        $single = $step >= $period->days();
        $index = fn (string $date): int => $single
            ? 0 : intdiv((int) $period->start->diffInDays(Carbon::parse($date)->startOfDay()), $step);

        if ($content) {
            $today = DayAgenda::today()->toDateString();
            $schedule = Content::whereBetween('scheduled_for', $range)
                ->selectRaw('scheduled_for, status, count(*) as total')
                ->groupBy('scheduled_for', 'status')->toBase()->get();
            foreach ($schedule as $slot) {
                $at = $index($slot->scheduled_for);
                $state = $slot->status === Content::PUBLISHED ? 'published'
                    : ($slot->scheduled_for < $today ? 'late' : 'upcoming');
                $rows[$at]['planned'] += (int) $slot->total;
                $rows[$at][$state] += (int) $slot->total;
            }

            return $rows;
        }

        $arrivals = Lead::whereBetween('entered_at', $range)
            ->selectRaw('entered_at, count(*) as total, sum(value) as estimate')
            ->groupBy('entered_at')->toBase()->get();
        foreach ($arrivals as $day) {
            $at = $index($day->entered_at);
            $rows[$at]['leads'] += (int) $day->total;
            $rows[$at]['value'] += (int) $day->estimate;
        }

        // The signing chart follows the event date. Conversion follows the arrival date
        // and only considers leads that entered during this same reporting window.
        $events = Lead::query()
            ->join('lead_stage_events as events', 'events.lead_id', '=', 'leads.id')
            ->whereIn('events.stage', Lead::SIGNED)
            ->whereBetween('events.entered_at', $range)
            ->selectRaw('leads.entered_at as arrival, min(events.entered_at) as first_visit')
            ->groupBy('leads.id', 'leads.entered_at')->toBase()->get();
        foreach ($events as $event) {
            $rows[$index($event->first_visit)]['signed']++;
            if (Carbon::parse($event->arrival)->betweenIncluded($period->start, $period->end)) {
                $rows[$index($event->arrival)]['converted']++;
            }
        }
        foreach ($rows as $at => $row) {
            $rows[$at]['conversion'] = self::conversionRate($row['converted'], $row['leads']);
        }

        return $rows;
    }
}
