import {
    ArrowDownRight,
    ArrowUpRight,
    ChevronRight,
    Minus,
} from 'lucide-react';
import type { Inspect } from '@/components/report/detail-sheet';
import { nf, nf1 } from '@/components/report/report-section';
import type { Figure } from '@/components/report/report-trend';
import { format, leadCount, linePath } from '@/components/report/report-trend';
import {
    ContentProgress,
    leadTarget,
    Progress,
} from '@/components/report/target-progress';
import type { ReportTargets } from '@/components/report/target-progress';
import { cn } from '@/lib/utils';

// Scheduling volume and work still waiting for its due date have no inherent target.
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

function compare(
    key: Figure['key'],
    now: number | null,
    before: number | null,
) {
    if (now === null || before === null) {
        return null;
    }

    const rate = key === 'conversion';
    const difference = rate
        ? Math.round((now - before) * 100) / 100
        : now - before;
    const result = difference * preferredDirection[key];
    const sign = difference > 0 ? '+' : difference < 0 ? '−' : '';
    const percent =
        rate || before === 0 ? null : (Math.abs(difference) / before) * 100;
    const points = sign + nf.format(Math.abs(difference)) + ' poin';
    const status =
        difference === 0
            ? 'Tetap'
            : result > 0
              ? 'Membaik'
              : result < 0
                ? 'Memburuk'
                : difference > 0
                  ? 'Bertambah'
                  : 'Berkurang';

    return {
        difference,
        change: rate ? points : sign + format(key, Math.abs(difference)),
        exactChange: rate
            ? points + ' persentase'
            : sign + format(key, Math.abs(difference), true),
        percent:
            percent === null
                ? null
                : percent > 0 && percent < 0.1
                  ? '<0,1%'
                  : sign + nf1.format(percent) + '%',
        status,
        icon:
            difference === 0
                ? Minus
                : difference > 0
                  ? ArrowUpRight
                  : ArrowDownRight,
        tone:
            result > 0
                ? 'text-primary-deep'
                : result < 0
                  ? 'text-destructive'
                  : 'text-secondary-foreground',
    };
}

type Comparison = NonNullable<ReturnType<typeof compare>>;

function Result({
    change,
    smallBase,
    showPoints = false,
}: {
    change: Comparison;
    smallBase: boolean;
    showPoints?: boolean;
}) {
    const Icon = change.icon;

    return (
        <span
            className={cn(
                'inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-bold',
                change.tone,
            )}
        >
            <span className="inline-flex items-center gap-1">
                <Icon
                    aria-hidden
                    className="size-4 shrink-0"
                    strokeWidth={2.25}
                />
                {change.status}
            </span>
            {showPoints && (
                <span className="whitespace-nowrap">{change.change}</span>
            )}
            {change.percent !== null && (
                <span
                    className={cn(
                        'whitespace-nowrap',
                        smallBase && 'font-medium text-secondary-foreground',
                    )}
                >
                    {change.percent}
                </span>
            )}
        </span>
    );
}

function ComparisonSummary({
    figure: { key, value, was },
    active,
    change,
    count,
}: {
    figure: Figure;
    active: boolean;
    change: Comparison | null;
    count: string | null;
}) {
    return (
        <span className="@container flex flex-wrap content-start items-center gap-x-3 gap-y-1 text-xs">
            {change ? (
                <Result
                    change={change}
                    smallBase={was !== null && was < 5}
                    showPoints={key === 'conversion'}
                />
            ) : (
                <span
                    className={
                        active ? 'text-primary-deep' : 'text-muted-foreground'
                    }
                >
                    {value === null
                        ? 'Tidak ada lead masuk'
                        : 'Tanpa pembanding'}
                </span>
            )}
            {was !== null && (
                <span
                    className={cn(
                        'flex flex-wrap items-baseline gap-x-1 gap-y-0.5 @max-[10rem]:basis-full',
                        (change?.percent || key === 'conversion') &&
                            '@max-[17rem]:basis-full',
                        active ? 'text-primary-deep' : 'text-muted-foreground',
                    )}
                >
                    <span>
                        Sebelumnya{' '}
                        <span className="font-semibold whitespace-nowrap">
                            {format(key, was)}
                        </span>
                    </span>
                    {change &&
                        change.difference !== 0 &&
                        key !== 'conversion' && (
                            <span
                                className={cn(
                                    'font-semibold whitespace-nowrap text-secondary-foreground',
                                    key === 'value' &&
                                        '@max-[13rem]:basis-full',
                                )}
                            >
                                <span
                                    aria-hidden
                                    className={
                                        key === 'value'
                                            ? '@max-[13rem]:hidden'
                                            : undefined
                                    }
                                >
                                    ·{' '}
                                </span>
                                <span
                                    className={
                                        key === 'value'
                                            ? '@min-[13rem]:sr-only'
                                            : 'sr-only'
                                    }
                                >
                                    Selisih{' '}
                                </span>
                                {change.change}
                            </span>
                        )}
                </span>
            )}

            {count && (
                <span className="basis-full font-medium text-secondary-foreground @min-[14.5rem]:hidden">
                    {count}
                </span>
            )}
        </span>
    );
}

/** Each dot is one whole reporting window, oldest first. Only the last step is evaluated. */
function HistoryLine({
    values,
    tone,
}: {
    values: Figure['series'];
    tone?: string;
}) {
    const max = Math.max(...values.map((value) => value ?? 0), 1);
    const points = values.map((value, i) =>
        value === null
            ? null
            : {
                  x: 5 + (i * 98) / (values.length - 1),
                  y: 38 - (32 * value) / max,
              },
    );
    const last = points.length - 1;
    const path = linePath(points);
    const before = points[last - 1];
    const now = points[last];

    return (
        <svg
            aria-hidden
            viewBox="0 0 108 44"
            className={cn('w-full max-w-28 overflow-visible', tone)}
        >
            {points.every(Boolean) && (
                <path
                    d={`${path} L103 39 L5 39 Z`}
                    fill="currentColor"
                    opacity=".07"
                />
            )}
            <path
                d={path}
                fill="none"
                stroke="var(--muted-foreground)"
                strokeOpacity=".6"
                strokeWidth="1.8"
                strokeLinejoin="round"
            />
            {before && now && (
                <line
                    x1={before.x}
                    x2={now.x}
                    y1={before.y}
                    y2={now.y}
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                />
            )}
            {points.map(
                (point, i) =>
                    point && (
                        <circle
                            key={i}
                            cx={point.x}
                            cy={point.y}
                            r={i === last ? 3.7 : i === last - 1 ? 2.8 : 2.1}
                            fill={i === last ? 'currentColor' : 'var(--card)'}
                            stroke={
                                i >= last - 1
                                    ? 'currentColor'
                                    : 'var(--muted-foreground)'
                            }
                            strokeWidth="1.4"
                        />
                    ),
            )}
        </svg>
    );
}

export function MetricStrip({
    figures,
    selected,
    select,
    labels,
    targets,
}: {
    figures: Figure[];
    selected: Figure;
    select: (figure: Figure) => void;
    labels: string[];
    targets: ReportTargets;
}) {
    const goals = targets.eligible ? targets.months[targets.month] : undefined;
    const published = figures.find((figure) => figure.key === 'published');

    const items = figures.map((figure) => ({
        figure,
        goal: leadTarget(figure, goals),
    }));
    // A partial set needs its own row so untargeted metrics don't inherit empty space.
    const targeted = items.filter(({ goal }) => goal !== null);
    const inline = targeted.length === items.length;

    return (
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-lift">
            {/* Keep size containment on each row. Putting it on the button disables subgrid. */}
            <div
                role="group"
                aria-label="Pilih metrik grafik"
                className="grid min-w-0 grid-cols-2 gap-px @min-[47rem]:grid-cols-4"
            >
                {items.map(({ figure, goal }) => {
                    const { key, value, was, series } = figure;
                    const active = key === selected.key;
                    const change = compare(key, value, was);
                    const cohort = figure.cohorts?.at(-1);
                    const count =
                        cohort && cohort.leads > 0 ? leadCount(cohort) : null;

                    return (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={active}
                            aria-haspopup="dialog"
                            onClick={() => select(figure)}
                            data-numeric
                            title={`${figure.note} · ${format(key, value, true)} · sebelumnya ${format(key, was, true)}${change ? ' · selisih ' + change.exactChange : ''}`}
                            className={cn(
                                'group relative grid min-w-0 cursor-pointer grid-cols-1 grid-rows-subgrid gap-y-1 px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @min-[56rem]:px-5 @min-[56rem]:py-3.5',
                                inline ? 'row-span-4' : 'row-span-3',
                                active
                                    ? 'bg-primary-soft text-primary-deep'
                                    : 'bg-card hover:bg-neutral-soft',
                            )}
                        >
                            <span className="@container flex flex-wrap items-baseline justify-between gap-x-2 text-[0.8438rem] font-semibold">
                                <span className="inline-flex items-center gap-1 text-primary-deep underline-offset-4 group-hover:underline group-focus-visible:underline @max-[8.5rem]:gap-0.5 @max-[8.5rem]:text-xs">
                                    {figure.label}
                                    <ChevronRight
                                        aria-hidden
                                        strokeWidth={2.25}
                                        className="size-3.5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-focus-visible:translate-x-0.5 print:hidden"
                                    />
                                </span>
                                {count && (
                                    <span className="hidden text-xs font-medium text-secondary-foreground @min-[14.5rem]:block">
                                        {count}
                                    </span>
                                )}
                            </span>
                            <span className="@container flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                <span
                                    className={cn(
                                        'leading-tight font-extrabold tracking-[-0.035em] @min-[13rem]:text-[1.875rem]',
                                        key === 'value' || key === 'conversion'
                                            ? 'text-xl'
                                            : 'text-2xl',
                                    )}
                                >
                                    {format(key, value)}
                                </span>
                                <span
                                    className="flex min-w-8 flex-1 justify-end"
                                    title={series
                                        .map(
                                            (v, i) =>
                                                labels[i] +
                                                ' · ' +
                                                format(key, v, true),
                                        )
                                        .join('\n')}
                                >
                                    <HistoryLine
                                        values={series}
                                        tone={change?.tone}
                                    />
                                </span>
                            </span>
                            <ComparisonSummary
                                figure={figure}
                                active={active}
                                change={change}
                                count={count}
                            />
                            {inline && goal && (
                                <span className="@container mt-1.5 self-end">
                                    <Progress {...goal} />
                                </span>
                            )}
                            {active && (
                                <span
                                    aria-hidden
                                    className="absolute inset-x-0 bottom-0 h-[3px] bg-primary"
                                />
                            )}
                        </button>
                    );
                })}
            </div>
            {!inline && targeted.length > 0 && (
                <div
                    role="group"
                    aria-label="Target bulanan Leads"
                    className={cn(
                        'grid min-w-0 gap-px',
                        targeted.length === 3
                            ? '@min-[54rem]:auto-cols-fr @min-[54rem]:grid-flow-col'
                            : '@min-[36rem]:auto-cols-fr @min-[36rem]:grid-flow-col',
                    )}
                    data-numeric
                >
                    {targeted.map(
                        ({ figure, goal }) =>
                            goal && (
                                <button
                                    key={figure.key}
                                    type="button"
                                    aria-haspopup="dialog"
                                    onClick={() => select(figure)}
                                    title={`Lihat tren dan rincian ${figure.label}`}
                                    className="group @container flex min-h-11 min-w-0 cursor-pointer items-end bg-card px-3 py-3 text-left hover:bg-neutral-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @min-[56rem]:px-5"
                                >
                                    <Progress {...goal} label={figure.label} />
                                </button>
                            ),
                    )}
                </div>
            )}
            {published && goals && (
                <ContentProgress
                    published={published}
                    goals={goals}
                    timing={targets.timeliness}
                />
            )}
        </div>
    );
}

export function MetricHistory({
    inspect,
    figure,
    labels,
}: {
    inspect: Inspect;
    figure: Figure;
    labels: string[];
}) {
    const { key, label, series } = figure;
    const max = Math.max(1, ...series.map((v) => v ?? 0));

    return (
        <section
            id="metric-history"
            aria-label={`Riwayat ${label}`}
            className="rounded-xl border border-border bg-card px-4 py-4 shadow-lift sm:px-5"
        >
            <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-base font-extrabold tracking-[-0.02em]">
                    {label} · {labels.length} periode
                </h2>
                <p className="text-xs text-muted-foreground">
                    Selisih terhadap periode sebelumnya
                </p>
            </header>
            <ol
                data-numeric
                className="divide-y divide-border text-[0.8438rem]"
            >
                {series.map((value, i) => {
                    const current = i === series.length - 1;
                    const cohort = figure.cohorts?.[i];
                    const change =
                        i > 0 ? compare(key, value, series[i - 1]) : null;

                    return (
                        <li key={labels[i]}>
                            <button
                                type="button"
                                aria-haspopup="dialog"
                                onClick={() =>
                                    inspect({
                                        metrik: key,
                                        geser: String(i + 1 - series.length),
                                    })
                                }
                                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-md py-2.5 text-left hover:bg-neutral-soft focus-visible:outline-primary @min-[48rem]:grid-cols-[15rem_1fr_7rem_6rem_10rem]"
                            >
                                <span
                                    className={cn(
                                        current
                                            ? 'font-bold text-primary-deep'
                                            : 'text-secondary-foreground',
                                    )}
                                >
                                    {labels[i]}
                                </span>
                                <span
                                    aria-hidden
                                    className="col-span-2 row-start-2 h-2 overflow-hidden rounded-sm bg-neutral-soft @min-[48rem]:col-span-1 @min-[48rem]:row-start-auto"
                                >
                                    <span
                                        style={{
                                            width:
                                                (100 * (value ?? 0)) / max +
                                                '%',
                                        }}
                                        className={cn(
                                            'block h-full rounded-sm',
                                            current
                                                ? 'bg-primary'
                                                : 'bg-muted-foreground/50',
                                        )}
                                    />
                                </span>
                                <strong
                                    className="text-right"
                                    title={format(key, value, true)}
                                >
                                    {format(key, value)}
                                    {cohort && (
                                        <span className="block text-xs font-normal text-muted-foreground">
                                            {leadCount(cohort)}
                                        </span>
                                    )}
                                </strong>
                                <span
                                    className="text-xs text-muted-foreground @min-[48rem]:text-right"
                                    title={change?.exactChange}
                                >
                                    {change ? (
                                        <>
                                            <span className="sr-only">
                                                Selisih{' '}
                                            </span>
                                            {change.change}
                                        </>
                                    ) : null}
                                </span>
                                <span className="text-right">
                                    {change ? (
                                        <Result
                                            change={change}
                                            smallBase={(series[i - 1] ?? 0) < 5}
                                        />
                                    ) : (
                                        <span className="text-xs text-muted-foreground">
                                            {value === null
                                                ? '—'
                                                : i === 0
                                                  ? 'Acuan awal'
                                                  : 'Tanpa pembanding'}
                                        </span>
                                    )}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
