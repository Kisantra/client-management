import type { Figure } from '@/components/report/report-trend';
import type {
    Goal,
    GoalSeries,
    ReportTargets,
} from '@/components/report/target-progress';

// Scheduling volume and work still waiting for its due date are neutral.
const preferredDirection: Record<Figure['key'], -1 | 0 | 1> = {
    leads: 1,
    signed: 1,
    conversion: 1,
    value: 1,
    planned: 0,
    published: 1,
    upcoming: 0,
    late: -1,
};

export function movement(key: Figure['key'], now: number, before: number) {
    const rate = key === 'conversion';
    const difference = rate
        ? Math.round((now - before) * 100) / 100
        : now - before;

    return {
        difference,
        impact: Math.sign(difference * preferredDirection[key]) || 0,
        percent:
            rate || before === 0 ? null : (Math.abs(difference) / before) * 100,
    };
}

// Surface deterioration first, then improvement, then changes in workload.
// Keep business outcomes ahead of volume without comparing incompatible units.
const priority: Figure['key'][] = [
    'conversion',
    'signed',
    'leads',
    'value',
    'late',
    'published',
    'planned',
    'upcoming',
];

export function changesFor(figures: Figure[]) {
    return figures
        .flatMap(({ key, label, value, was }) => {
            if (value === null || was === null || value === was) {
                return [];
            }

            return [{ key, label, value, was, ...movement(key, value, was) }];
        })
        .sort(
            (a, b) =>
                (a.impact || 2) - (b.impact || 2) ||
                priority.indexOf(a.key) - priority.indexOf(b.key),
        );
}

export const minimumDays = 3;

export function monthlyOutlook(targets: ReportTargets, today: string) {
    if (!targets.eligible || targets.month !== today.slice(0, 7)) {
        return null;
    }

    // The server clips every cumulative series at the selected date or today (WITA),
    // whichever comes first. Zero-activity days count towards the average.
    const series = Object.entries(targets.chart) as [Goal, GoalSeries][];
    const elapsed = series[0]?.[1].current.length;
    const days = series[0]?.[1].target.length;

    if (!elapsed || elapsed >= days) {
        return null;
    }

    const rows = series.map(([key, line]) => {
        const actual = line.current.at(-1);
        const target = line.target[days - 1];
        const rate = key === 'conversion' || key === 'on_time';
        const projected =
            actual == null || elapsed < minimumDays
                ? null
                : rate
                  ? actual
                  : Math.round((actual * days) / elapsed);

        return { key, target, projected, rate };
    });

    return {
        rows,
        elapsed,
        days,
        below: rows.filter(
            ({ projected, target }) => projected !== null && projected < target,
        ).length,
    };
}
