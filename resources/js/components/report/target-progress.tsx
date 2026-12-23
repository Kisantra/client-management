import { Check } from 'lucide-react';
import { nf, nf1 } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import type { Figure } from '@/components/report/report-trend';
import { cn } from '@/lib/utils';

type LeadMetric = 'leads' | 'signed' | 'conversion' | 'value';
export type Goal = LeadMetric | 'published' | 'on_time';

export type GoalSeries = {
    target: number[];
    current: (number | null)[];
    previous: (number | null)[];
};

export type MonthTargets = Record<Goal, number | null> & { revision: number };
export type ReportTargets = {
    month: string;
    eligible: boolean;
    canEdit: boolean;
    months: Record<string, MonthTargets>;
    chart: Partial<Record<Goal, GoalSeries>>;
    timeliness: {
        onTime: number;
        assessed: number;
        rate: number | null;
    } | null;
};

export function gapLabel(metric: Goal, gap: number) {
    if (metric === 'conversion' || metric === 'on_time') {
        return nf.format(Math.round(gap * 100) / 100) + ' poin';
    }

    if (metric === 'value') {
        return format('value', gap);
    }

    return nf.format(gap) + (metric === 'published' ? ' konten' : ' lead');
}

// Preserve which side of the target the actual falls on, even near 100%.
export function achievement(ratio: number) {
    if (ratio > 0 && ratio < 0.1) {
        return '<0,1%';
    }

    if (ratio > 99.9 && ratio < 100) {
        return '>99,9%';
    }

    if (ratio > 100 && ratio < 100.1) {
        return '>100%';
    }

    return nf1.format(ratio) + '%';
}

type ProgressProps = {
    metric: Goal;
    actual: number | null;
    target: number;
};

export function Progress({
    metric,
    actual,
    target,
    label,
}: ProgressProps & { label?: string }) {
    const key = metric === 'on_time' ? 'conversion' : metric;
    const percent = actual === null ? null : (actual / target) * 100;
    const reached = actual !== null && actual >= target;
    const gap = actual === null ? null : Math.abs(actual - target);
    const difference = gap === null ? '' : gapLabel(metric, gap);

    return (
        <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs tabular-nums">
            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                {label && (
                    <strong className="text-foreground underline-offset-4 group-hover:underline group-focus-visible:underline">
                        {label}
                    </strong>
                )}
                <span
                    className="font-medium text-secondary-foreground"
                    title={format(key, target, true)}
                >
                    Target{' '}
                    <strong className="whitespace-nowrap">
                        {format(key, target)}
                    </strong>
                </span>
            </span>
            {percent !== null && (
                <span
                    aria-hidden
                    className={cn(
                        'order-last h-1.5 w-full overflow-hidden rounded-sm bg-primary/15',
                        label &&
                            '@min-[27rem]:order-none @min-[27rem]:min-w-16 @min-[27rem]:flex-1',
                    )}
                >
                    <span
                        className="block h-full rounded-sm bg-primary"
                        style={{ width: Math.min(100, percent) + '%' }}
                    />
                </span>
            )}
            <span
                className={cn(
                    'inline-flex flex-wrap items-center gap-x-2 gap-y-0.5',
                    !label && '@max-[14rem]:contents',
                )}
            >
                {percent !== null && (
                    <strong className="text-primary-deep">
                        <span className="sr-only">Pencapaian </span>
                        {achievement(percent)}
                    </strong>
                )}
                <span
                    className="inline-flex items-center gap-1 text-secondary-foreground"
                    title={
                        metric === 'value' && gap !== null
                            ? format('value', gap, true)
                            : undefined
                    }
                >
                    {reached && (
                        <Check
                            aria-hidden
                            className="size-3.5 shrink-0 text-primary-deep"
                            strokeWidth={2.5}
                        />
                    )}
                    {actual === null
                        ? 'Belum bisa dinilai'
                        : gap === 0
                          ? 'Tercapai'
                          : (reached ? 'Lebih ' : 'Kurang ') + difference}
                </span>
            </span>
        </span>
    );
}

export function leadTarget(
    { key, value }: Figure,
    goals?: MonthTargets,
): ProgressProps | null {
    if (
        key !== 'leads' &&
        key !== 'signed' &&
        key !== 'conversion' &&
        key !== 'value'
    ) {
        return null;
    }

    const target = goals?.[key];

    return target == null ? null : { metric: key, actual: value, target };
}

// The two content goals span the strip. A deadline rate is independent of
// the current count of late items: a late publication still misses its date.
export function ContentProgress({
    published,
    goals,
    timing,
}: {
    published: Figure;
    goals: MonthTargets;
    timing: ReportTargets['timeliness'];
}) {
    if (goals.published === null && goals.on_time === null) {
        return null;
    }

    return (
        <div
            className="col-span-full grid gap-px bg-border @min-[32rem]:auto-cols-fr @min-[32rem]:grid-flow-col"
            data-numeric
        >
            {goals.published !== null && (
                <section className="flex flex-col justify-between gap-2 bg-card px-3 py-3.5 @min-[56rem]:px-5">
                    <h3 className="flex items-baseline justify-between gap-2 text-[0.8438rem] font-bold">
                        Konten tayang
                        <span className="text-xs font-semibold text-secondary-foreground">
                            {nf.format(published.value ?? 0)} konten
                        </span>
                    </h3>
                    <Progress
                        metric="published"
                        actual={published.value}
                        target={goals.published}
                    />
                </section>
            )}
            {goals.on_time !== null && timing && (
                <section className="flex flex-col justify-between gap-2 bg-card px-3 py-3.5 @min-[56rem]:px-5">
                    <h3 className="flex flex-wrap items-baseline justify-between gap-x-2 text-[0.8438rem] font-bold">
                        Ketepatan jadwal
                        <span className="text-xs font-semibold text-secondary-foreground">
                            {timing.assessed
                                ? nf.format(timing.onTime) +
                                  ' dari ' +
                                  nf.format(timing.assessed) +
                                  ' tepat waktu · ' +
                                  format('conversion', timing.rate)
                                : 'Belum ada konten yang dinilai'}
                        </span>
                    </h3>
                    <Progress
                        metric="on_time"
                        actual={timing.rate}
                        target={goals.on_time}
                    />
                </section>
            )}
        </div>
    );
}
