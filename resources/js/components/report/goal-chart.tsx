import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import { format, linePath, tickStep } from '@/components/report/report-trend';
import type { Trend } from '@/components/report/report-trend';
import { gapLabel } from '@/components/report/target-progress';
import type { Goal, GoalSeries } from '@/components/report/target-progress';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';

export const goalNames: Record<Goal, string> = {
    leads: 'Lead masuk',
    signed: 'Deal & Client Aktif',
    conversion: 'Conversion Rate',
    value: 'Estimasi nilai',
    published: 'Konten tayang',
    on_time: 'Ketepatan jadwal',
};
const labels = { current: 'Aktual', target: 'Target', previous: 'Sebelumnya' };
const colors = {
    current: 'text-primary',
    target: 'text-info',
    previous: 'text-muted-foreground',
};
const strokes = { current: undefined, target: '7 4', previous: '2 5' };
const date = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
});

type Series = keyof GoalSeries;

function difference(goal: Goal, series: GoalSeries, index: number) {
    const actual = series.current[index];

    if (actual == null) {
        return index < series.current.length
            ? 'Belum bisa dinilai'
            : 'Belum ada data aktual';
    }

    const gap = actual - series.target[index];

    if (gap === 0) {
        return 'Sesuai target';
    }

    return (
        gapLabel(goal, Math.abs(gap)) +
        (gap > 0 ? ' di atas target' : ' di bawah target')
    );
}

/** The chart always spans the calendar month. Only the pace continues into the future. */
export function GoalChart({
    goal,
    options,
    series,
    trend,
    switcher,
    choose,
    inspect,
}: {
    goal: Goal;
    options: Goal[];
    series: GoalSeries;
    trend: Trend;
    switcher: ReactNode;
    choose: (next: Goal) => void;
    inspect: Inspect;
}) {
    const [focus, setFocus] = useState<number | null>(null);
    const [hover, setHover] = useState<number | null>(null);
    const days = series.target.length;
    const latest = Math.max(0, series.current.length - 1);
    const at = Math.min(hover ?? focus ?? latest, days - 1);
    const from = asDate(trend.current[0].from);
    const labelDate = (i: number) =>
        date.format(new Date(from.getFullYear(), from.getMonth(), i + 1));
    const prior = trend.previous[at];
    const metric = goal === 'on_time' ? 'conversion' : goal;
    const rate = metric === 'conversion';
    const read = (key: Series, exact = false) =>
        format(metric, series[key][at] ?? null, exact);
    const max = Math.max(
        ...series.target,
        ...[...series.current, ...series.previous].map((v) => v ?? 0),
    );
    const unit = rate && max > 80 ? 25 : tickStep(max);
    const ticks = Math.max(2, Math.ceil(max / unit));
    const x = (day: number) => (day * 100) / (days - 1);
    const y = (value: number) => 100 - (100 * value) / (unit * ticks);
    const path = (key: Series) =>
        linePath(
            series[key].map((value, i) =>
                value === null ? null : { x: x(i), y: y(value) },
            ),
        );
    const first = series.current.findIndex((value) => value !== null);
    const last = series.current[latest];
    const ticksX = metric === 'value' ? 3 : 4;
    const milestones = Array.from({ length: ticksX }, (_, i) =>
        Math.round((i * (days - 1)) / (ticksX - 1)),
    );
    const comparisonDate =
        prior && at < series.previous.length
            ? date.format(asDate(prior.to))
            : null;
    const when = 'Hingga ' + labelDate(at);
    const gap = difference(goal, series, at);
    const actual = series.current[at];
    const description =
        goal === 'conversion'
            ? 'Menurut tanggal masuk, dengan konversi hingga akhir periode.'
            : goal === 'on_time' || goal === 'published'
              ? 'Menurut tanggal jadwal konten.'
              : null;

    const reading = (key: Series) => {
        const value = series[key][at];
        const canOpen = key !== 'target' && goal !== 'on_time' && value != null;
        const number = (
            <strong
                title={read(key, true)}
                className={cn(
                    'text-base font-extrabold tracking-[-0.025em] tabular-nums sm:text-xl',
                    metric === 'value' && 'text-[0.8438rem] sm:text-base',
                    key === 'current' ? 'text-primary-deep' : 'text-foreground',
                )}
            >
                {read(key)}
            </strong>
        );

        return (
            <div key={key} className="min-w-0">
                <dt className="flex items-center gap-1 text-xs font-medium text-secondary-foreground sm:gap-1.5">
                    <svg
                        aria-hidden
                        className={cn('h-2 w-4 shrink-0 sm:w-5', colors[key])}
                    >
                        <line
                            x1="0"
                            x2="100%"
                            y1="4"
                            y2="4"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeDasharray={strokes[key]}
                            strokeLinecap="round"
                        />
                    </svg>
                    {labels[key]}
                </dt>
                <dd className="mt-1">
                    {canOpen ? (
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            className="inline-flex cursor-pointer items-center gap-0.5 rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                            onClick={() => {
                                const rows = trend[key];
                                inspect({
                                    metrik: goal,
                                    awal: rows[0].from,
                                    akhir: rows[at].to,
                                    geser: key === 'previous' ? '-1' : '0',
                                });
                            }}
                        >
                            {number}
                            <ChevronRight
                                className="size-3.5 shrink-0 text-primary-deep"
                                aria-hidden
                            />
                            <span className="sr-only">
                                Buka rincian {labels[key]}
                            </span>
                        </button>
                    ) : (
                        number
                    )}
                </dd>
            </div>
        );
    };

    return (
        <section
            id="goal-chart"
            tabIndex={-1}
            aria-label="Target vs aktual"
            className="flex min-w-0 scroll-mt-4 flex-col rounded-xl border border-border bg-card p-4 shadow-lift focus-visible:outline-2 focus-visible:outline-primary sm:p-5"
            data-numeric
        >
            <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <h2 className="relative inline-flex items-center gap-1 rounded-sm text-base font-extrabold tracking-[-0.02em] outline-offset-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
                    {goalNames[goal]}
                    {options.length > 1 && (
                        <>
                            <ChevronDown
                                aria-hidden
                                className="size-4 text-primary-deep print:hidden"
                            />
                            <select
                                aria-label="Pilih metrik target"
                                value={goal}
                                onChange={(e) => choose(e.target.value as Goal)}
                                className="absolute inset-0 w-full cursor-pointer opacity-0 print:hidden"
                            >
                                {options.map((option) => (
                                    <option key={option} value={option}>
                                        {goalNames[option]}
                                    </option>
                                ))}
                            </select>
                        </>
                    )}
                </h2>
                {switcher}
            </header>
            <p className="mt-2 text-xs text-muted-foreground">
                <span className="font-semibold text-secondary-foreground">
                    {when}
                </span>
                {comparisonDate && ' · Pembanding hingga ' + comparisonDate}
            </p>
            <dl className="mt-4 grid grid-cols-[1fr_1fr_auto] items-start gap-2 sm:grid-cols-3">
                {reading('current')}
                {reading('target')}
                {reading('previous')}
            </dl>
            <div
                className={cn(
                    'relative mt-6 mr-1 mb-7 min-h-44 flex-1 rounded-sm outline-offset-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary sm:min-h-48',
                    metric === 'value' ? 'ml-20' : rate ? 'ml-12' : 'ml-8',
                )}
            >
                {Array.from({ length: ticks + 1 }, (_, i) => (
                    <div
                        key={i}
                        aria-hidden
                        className={cn(
                            'absolute inset-x-0 border-t border-border',
                            i > 0 && 'border-dashed',
                        )}
                        style={{ top: y(i * unit) + '%' }}
                    >
                        <span className="absolute right-full mr-2 -translate-y-1/2 text-[0.6875rem] whitespace-nowrap text-muted-foreground">
                            {format(metric, i * unit)}
                        </span>
                    </div>
                ))}
                {milestones.map((day, index) => (
                    <span
                        key={day}
                        aria-hidden
                        className={cn(
                            'absolute top-full mt-2 text-[0.6875rem] whitespace-nowrap text-muted-foreground',
                            index === 0
                                ? ''
                                : index === ticksX - 1
                                  ? '-translate-x-full'
                                  : '-translate-x-1/2',
                        )}
                        style={{ left: x(day) + '%' }}
                    >
                        {labelDate(day)}
                    </span>
                ))}
                <svg
                    aria-hidden
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 size-full overflow-visible"
                    fill="none"
                >
                    {first >= 0 && last != null && (
                        <path
                            d={
                                path('current') +
                                ' L' +
                                x(latest) +
                                ',100 L' +
                                x(first) +
                                ',100 Z'
                            }
                            fill="var(--primary)"
                            opacity=".07"
                        />
                    )}
                    {(['previous', 'target', 'current'] as const).map((key) => (
                        <path
                            key={key}
                            d={path(key)}
                            className={colors[key]}
                            stroke="currentColor"
                            strokeWidth={key === 'current' ? 3 : 2}
                            strokeDasharray={strokes[key]}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                        />
                    ))}
                </svg>
                <span
                    aria-hidden
                    className="absolute inset-y-0 border-l border-dashed border-muted-foreground/60"
                    style={{ left: x(at) + '%' }}
                />
                {(['previous', 'target', 'current'] as const).map((key) => {
                    const value = series[key][at];

                    return value == null ? null : (
                        <span
                            key={key}
                            aria-hidden
                            className={cn(
                                'pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 border-2 border-current bg-card',
                                colors[key],
                                key === 'target'
                                    ? 'rotate-45 rounded-[1px]'
                                    : 'rounded-full',
                                key === 'current' &&
                                    'size-3 border-card bg-primary',
                            )}
                            style={{ left: x(at) + '%', top: y(value) + '%' }}
                        />
                    );
                })}
                <input
                    type="range"
                    min={1}
                    max={days}
                    value={at + 1}
                    aria-label={'Target vs aktual ' + goalNames[goal]}
                    aria-valuetext={
                        when +
                        ', aktual ' +
                        read('current', true) +
                        ', target ' +
                        read('target', true) +
                        ', ' +
                        gap +
                        (comparisonDate
                            ? ', pembanding hingga ' +
                              comparisonDate +
                              ' ' +
                              read('previous', true)
                            : '')
                    }
                    className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
                    onPointerMove={(event) => {
                        if (event.pointerType !== 'mouse') {
                            return;
                        }

                        const bounds =
                            event.currentTarget.getBoundingClientRect();
                        setHover(
                            Math.max(
                                0,
                                Math.min(
                                    days - 1,
                                    Math.round(
                                        ((event.clientX - bounds.left) /
                                            bounds.width) *
                                            (days - 1),
                                    ),
                                ),
                            ),
                        );
                    }}
                    onPointerLeave={(event) => {
                        if (event.pointerType === 'mouse') {
                            setHover(null);
                        }
                    }}
                    onChange={(event) => {
                        setHover(null);
                        setFocus(event.target.valueAsNumber - 1);
                    }}
                    onClick={(event) =>
                        setFocus(event.currentTarget.valueAsNumber - 1)
                    }
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                            setHover(null);
                            setFocus(null);
                        }
                    }}
                />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                <strong
                    className={cn(
                        'text-secondary-foreground',
                        actual != null &&
                            actual >= series.target[at] &&
                            'text-primary-deep',
                    )}
                >
                    {gap}
                </strong>
                <span>
                    Target {labelDate(days - 1)} ·{' '}
                    {format(metric, series.target[days - 1])}
                </span>
                {focus !== null && at !== latest && (
                    <button
                        type="button"
                        className="font-semibold text-primary-deep hover:underline print:hidden"
                        onClick={() => setFocus(null)}
                    >
                        Kembali ke {labelDate(latest)}
                    </button>
                )}
            </div>
            {description && (
                <p className="mt-1 text-xs text-muted-foreground">
                    {description}
                </p>
            )}
        </section>
    );
}
