<?php

namespace App\Support;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** A team goal covers a calendar month, independent of the comparison period. */
final class ReportTargets
{
    public static function canEdit(): bool
    {
        return in_array(request()->user()?->access_role, ['admin', 'direktur', 'manager'], true)
            && RolePermissions::manages('reports');
    }

    /**
     * @param  array{current: list<array<string, mixed>>, previous: list<array<string, mixed>>}  $trend
     * @return array<string, mixed>
     */
    public static function forReport(Report $report, bool $content, array $trend): array
    {
        $month = $report->end->format('Y-m');
        $eligible = $report->start->day === 1 && $report->start->isSameMonth($report->end);
        $canEdit = self::canEdit();

        // Editors can plan next month without changing the open report.
        $months = [];
        $query = DB::table('report_targets');
        if (! $canEdit) {
            $query->where('month', $month);
        }
        foreach ($query->get() as $row) {
            $months[$row->month] = [
                'leads' => $row->leads,
                'signed' => $row->signed,
                'conversion' => $row->conversion === null ? null : (float) $row->conversion,
                'value' => $row->value,
                'published' => $row->published,
                'on_time' => $row->on_time === null ? null : (float) $row->on_time,
                'revision' => $row->revision,
            ];
        }

        $goals = $eligible ? array_intersect_key(
            $months[$month] ?? [],
            array_flip($content ? ['published', 'on_time'] : ['leads', 'signed', 'conversion', 'value']),
        ) : [];
        $goals = array_filter($goals, static fn ($value) => $value !== null);

        return [
            'month' => $month,
            'eligible' => $eligible,
            'canEdit' => $canEdit,
            'months' => $months,
            'timeliness' => isset($goals['on_time']) ? self::timeliness($trend['current']) : null,
            'chart' => $goals ? self::chart($report, $goals, $trend) : [],
        ];
    }

    /**
     * Only ranges starting on the first and contained in a month reach here.
     * Their current and comparison buckets are always one calendar day each.
     *
     * @param  array<string, int|float>  $goals
     * @param  array{current: list<array<string, mixed>>, previous: list<array<string, mixed>>}  $trend
     * @return array<string, array<string, list<int|float|null>>>
     */
    private static function chart(Report $report, array $goals, array $trend): array
    {
        $days = $report->start->daysInMonth;
        $today = DayAgenda::today()->toDateString();
        $chart = [];
        foreach ($goals as $key => $goal) {
            $rate = in_array($key, ['conversion', 'on_time'], true);
            $chart[$key] = ['current' => [], 'previous' => [], 'target' => []];
            for ($day = 1; $day <= $days; $day++) {
                // The pace is a fraction of the whole month, even for a short report.
                $chart[$key]['target'][] = $rate ? $goal : (int) round($goal * ($day / $days));
            }
        }

        $columns = ['leads', 'signed', 'value', 'converted', 'published', 'onTime', 'assessed'];
        foreach (['current', 'previous'] as $series) {
            $totals = array_fill_keys($columns, 0);
            foreach (array_slice($trend[$series], 0, $days) as $bucket) {
                if ($bucket['from'] > $today) {
                    break;
                }
                foreach ($columns as $column) {
                    $totals[$column] += (int) ($bucket[$column] ?? 0);
                }

                // Match the report's cohorts: the day is the arrival / scheduled
                // date. Divide accumulated counts, never average daily percentages.
                foreach ($goals as $key => $goal) {
                    $chart[$key][$series][] = match ($key) {
                        'conversion' => ReportMetrics::conversionRate($totals['converted'], $totals['leads']),
                        'on_time' => ReportMetrics::conversionRate($totals['onTime'], $totals['assessed']),
                        default => $totals[$key],
                    };
                }
            }
        }

        return $chart;
    }

    /**
     * @param  list<array<string, mixed>>  $days
     * @return array{onTime: int, assessed: int, rate: float|null}
     */
    private static function timeliness(array $days): array
    {
        $assessed = (int) array_sum(array_column($days, 'assessed'));
        $onTime = (int) array_sum(array_column($days, 'onTime'));

        return [
            'onTime' => $onTime,
            'assessed' => $assessed,
            'rate' => ReportMetrics::conversionRate($onTime, $assessed),
        ];
    }

    /** @param array<string, mixed> $data */
    public static function save(array $data, int $userId): void
    {
        $revision = (int) $data['revision'];
        $data['revision'] = $revision + 1;
        $data['updated_by'] = $userId;
        $data['updated_at'] = now();

        // A stale dialog must never overwrite a colleague's newer settings,
        // including when both were the first to configure this month.
        if ($revision === 0) {
            try {
                DB::table('report_targets')->insert([...$data, 'created_at' => now()]);

                return;
            } catch (UniqueConstraintViolationException) {
                // Another editor saved this month first.
            }
        } elseif (DB::table('report_targets')->where('month', $data['month'])
            ->where('revision', $revision)->update($data)) {
            return;
        }

        throw ValidationException::withMessages([
            'revision' => 'Target bulan ini baru saja diubah. Buka kembali pengaturan untuk melihat data terbaru.',
        ]);
    }
}
