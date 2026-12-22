<?php

namespace App\Support;

use App\Models\Content;
use App\Models\Lead;
use App\Models\LeadStageEvent;
use Illuminate\Support\Carbon;

/** The headline and the plotted buckets share one count, including zero-activity days. */
final class ReportMetrics
{
    private const LEADS = [
        'leads' => ['Lead masuk', 'Lead baru berdasarkan tanggal masuk'],
        'clients' => ['Jadi client', 'Lead yang masuk tahap Client aktif, termasuk lead dari periode sebelumnya'],
        'deals' => ['Deal', 'Lead yang masuk tahap Deal, termasuk lead dari periode sebelumnya'],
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
            $series = array_map(
                fn (array $rows) => array_sum(array_column($rows, $key)),
                array_values($history),
            );
            $last = count($series) - 1;
            $summary[] = [
                'key' => $key, 'label' => $label, 'note' => $note,
                'value' => $series[$last], 'was' => $series[$last - 1], 'series' => $series,
            ];
        }

        return [
            'summary' => $summary,
            'historyLabels' => $labels,
            'trend' => ['step' => $step, 'current' => $history[0], 'previous' => $history[-1]],
        ];
    }

    /** @return list<array<string, int|string>> */
    private static function buckets(Report $period, bool $content, int $step): array
    {
        $range = [$period->start, $period->end];
        /** @var array<string, int> $empty */
        $empty = array_fill_keys(array_keys($content ? self::CONTENT : self::LEADS), 0);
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

        // A move backwards and another visit count once, on the first visit in this window.
        $events = LeadStageEvent::whereIn('stage', ['deal', 'client'])
            ->whereBetween('entered_at', $range)
            ->selectRaw('stage, min(entered_at) as first_visit')
            ->groupBy('stage', 'lead_id')->toBase()->get();
        foreach ($events as $event) {
            $rows[$index($event->first_visit)][$event->stage === 'client' ? 'clients' : 'deals']++;
        }

        return $rows;
    }
}
