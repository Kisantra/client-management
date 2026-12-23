import { ChartColumn } from 'lucide-react';
import { useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import { nf } from '@/components/report/report-section';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';

type Metric =
    | 'leads'
    | 'signed'
    | 'conversion'
    | 'value'
    | 'planned'
    | 'published'
    | 'upcoming'
    | 'late';
type Cohort = { leads: number; converted: number };
export type Figure = {
    key: Metric;
    label: string;
    value: number | null;
    was: number | null;
    note: string;
    series: (number | null)[];
    cohorts?: Cohort[];
};
type Bucket = {
    from: string;
    to: string;
    conversion: number | null;
    dueToday?: number;
} & Cohort &
    Record<Exclude<Metric, 'conversion'>, number>;
export type Trend = { step: number; current: Bucket[]; previous: Bucket[] };

const chartTitles: Record<Metric, string> = {
    leads: 'Tren lead masuk',
    signed: 'Tren Deal & Client Aktif',
    conversion: 'Tren konversi lead',
    value: 'Tren estimasi nilai',
    planned: 'Tren jadwal konten',
    published: 'Tren konten tayang',
    upcoming: 'Jadwal yang belum tayang',
    late: 'Tren konten terlambat',
};

const date = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
});
const full = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

const nf2 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

export function amount(value: number, exact = false) {
    if (!exact) {
        for (const [unit, divisor] of [
            ['T', 1e12],
            ['M', 1e9],
            ['jt', 1e6],
            ['rb', 1e3],
        ] as const) {
            if (value >= divisor) {
                return `Rp ${nf2.format(Math.floor(value / (divisor / 100)) / 100)} ${unit}`;
            }
        }
    }

    return `Rp ${nf.format(value)}`;
}

export function format(metric: Metric, value: number | null, exact = false) {
    if (value === null) {
        return '—';
    }

    if (metric === 'conversion') {
        return nf2.format(value) + '%';
    }

    return metric === 'value' ? amount(value, exact) : nf.format(value);
}

export function leadCount({ converted, leads }: Cohort) {
    return leads === 0
        ? 'Tidak ada lead masuk'
        : `${nf.format(converted)} dari ${nf.format(leads)} lead`;
}

// Missing observations break a line instead of implying a drop to zero.
export function linePath(points: ({ x: number; y: number } | null)[]) {
    return points
        .map((point, i) =>
            point ? `${points[i - 1] ? 'L' : 'M'}${point.x},${point.y}` : '',
        )
        .join(' ')
        .trim();
}

export function tickStep(max: number) {
    const raw = Math.max(1, max / 4);
    const unit = 10 ** Math.floor(Math.log10(raw));

    return (
        ([1, 2, 3, 4, 5, 6, 8, 10].find((m) => m * unit >= raw) ?? 10) * unit
    );
}

function dateRange(row: Bucket) {
    return row.from === row.to
        ? full.format(asDate(row.from))
        : date.format(asDate(row.from)) + ' – ' + full.format(asDate(row.to));
}

export function TrendChart({
    inspect: openDetails,
    figure,
    trend,
    today,
    switcher,
}: {
    inspect: Inspect;
    figure: Figure;
    trend: Trend;
    today: string;
    switcher?: ReactNode;
}) {
    const { key, label } = figure;
    const { current, previous, step } = trend;
    const [focus, setFocus] = useState<number | null>(null);
    const n = Math.max(current.length, previous.length);
    const at = focus === null ? null : Math.min(focus, n - 1);
    const observations = [...current, ...previous]
        .map((row) => row[key])
        .filter((v) => v !== null);
    const max = Math.max(0, ...observations);
    const rate = key === 'conversion';
    const unit = rate && max > 80 ? 25 : tickStep(max);
    const ticks = Math.max(Math.ceil(max / unit), 2);
    const ceiling = unit * ticks;
    const x = (i: number) => ((i + 0.5) / n) * 100;
    const y = (v: number) => (v / ceiling) * 100;
    const points = linePath(
        previous.map((row, i) => {
            const value = row[key];

            return value === null ? null : { x: x(i), y: 100 - y(value) };
        }),
    );
    const axisMarks = (count: number) =>
        new Set(
            Array.from({ length: count }, (_, i) =>
                Math.round(((current.length - 1) * i) / (count - 1)),
            ),
        );
    const small = axisMarks(4);
    const large = axisMarks(6);
    const visible =
        current.length <= 6 ? new Set(current.map((_, i) => i)) : large;
    const indexAt = (clientX: number, bounds: DOMRect) =>
        Math.min(
            n - 1,
            Math.max(
                0,
                Math.floor(((clientX - bounds.left) / bounds.width) * n),
            ),
        );
    const inspect = (event: PointerEvent<HTMLDivElement>) => {
        setFocus(
            indexAt(event.clientX, event.currentTarget.getBoundingClientRect()),
        );
    };
    const openDate = (index: number, prior: boolean) => {
        const row = (prior ? previous : current)[index];

        if (row) {
            openDetails({
                metrik: key,
                awal: row.from,
                akhir: row.to,
                geser: prior ? '-1' : '0',
            });
        }
    };
    const reading = (row: Bucket) => {
        const value = format(key, row[key], true);

        if (!rate) {
            return value;
        }

        return row.leads ? `${value} · ${leadCount(row)}` : leadCount(row);
    };
    const selectedText = (row: Bucket) =>
        row ? `${dateRange(row)} · ${reading(row)}` : 'Di luar periode';

    return (
        <section
            aria-label="Tren"
            className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-lift sm:p-5"
        >
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 className="text-base font-extrabold tracking-[-0.02em]">
                    {chartTitles[key]}
                </h2>
                {switcher}
                <div
                    className={cn(
                        'flex items-center gap-3 text-xs text-muted-foreground',
                        switcher && 'basis-full',
                    )}
                >
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => openDetails({ metrik: key })}
                        className="flex items-center gap-1.5 py-1 hover:text-primary-deep hover:underline"
                    >
                        <span
                            aria-hidden
                            className="size-2.5 rounded-[2px] bg-primary"
                        />
                        Periode ini
                    </button>
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() =>
                            openDetails({ metrik: key, geser: '-1' })
                        }
                        className="flex items-center gap-1.5 py-1 hover:text-primary-deep hover:underline"
                    >
                        <span
                            aria-hidden
                            className={
                                n === 1
                                    ? 'size-2.5 rounded-[2px] bg-muted-foreground'
                                    : 'w-4 border-t-2 border-dashed border-muted-foreground'
                            }
                        />
                        Sebelumnya
                    </button>
                </div>
            </header>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {figure.note} · {step === 1 ? 'Harian' : `Per ${step} hari`}
            </p>
            {observations.length === 0 || (!rate && max === 0) ? (
                <div className="flex min-h-44 flex-1 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                    <ChartColumn className="size-6" aria-hidden />
                    <p className="font-semibold text-foreground">
                        {rate
                            ? 'Tidak ada lead masuk di kedua periode'
                            : key === 'value'
                              ? 'Belum ada estimasi nilai'
                              : 'Belum ada aktivitas untuk metrik ini'}
                    </p>
                    <p className="text-xs">Pilih metrik atau periode lain.</p>
                </div>
            ) : n === 1 ? (
                <div
                    className="my-auto flex min-h-44 flex-col justify-center gap-5 py-6"
                    data-numeric
                >
                    {[current[0], previous[0]].map((row, i) => (
                        <button
                            type="button"
                            key={row.from}
                            aria-haspopup="dialog"
                            onClick={() => openDate(0, i === 1)}
                            className="block w-full text-left hover:text-primary-deep"
                        >
                            <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                                <span>{dateRange(row)}</span>
                                <strong className="text-right">
                                    {reading(row)}
                                </strong>
                            </div>
                            <div className="h-5 overflow-hidden rounded bg-neutral-soft">
                                <div
                                    className={cn(
                                        'h-full rounded',
                                        i
                                            ? 'bg-muted-foreground'
                                            : 'bg-primary',
                                    )}
                                    style={{
                                        width: rate
                                            ? (row[key] ?? 0) + '%'
                                            : (100 * (row[key] ?? 0)) / max +
                                              '%',
                                    }}
                                />
                            </div>
                        </button>
                    ))}
                </div>
            ) : (
                <div
                    className={cn(
                        'relative mt-7 mb-7 min-h-44 flex-1 sm:min-h-52',
                        key === 'value' ? 'ml-20' : rate ? 'ml-12' : 'ml-8',
                    )}
                    data-numeric
                >
                    {Array.from({ length: ticks + 1 }, (_, i) => (
                        <div
                            key={i}
                            aria-hidden
                            className={cn(
                                'absolute inset-x-0 border-t border-border',
                                i && 'border-dashed',
                            )}
                            style={{ bottom: y(i * unit) + '%' }}
                        >
                            <span className="absolute right-full mr-2 -translate-y-1/2 text-[0.6875rem] whitespace-nowrap text-muted-foreground">
                                {format(key, i * unit)}
                            </span>
                        </div>
                    ))}
                    <div aria-hidden className="absolute inset-0 flex">
                        {current.map((row, i) => (
                            <div
                                key={row.from}
                                className="relative flex h-full shrink-0 items-end justify-center"
                                style={{ width: 100 / n + '%' }}
                            >
                                <div
                                    className={cn(
                                        'w-[64%] max-w-14 rounded-t-[3px] bg-primary transition-[height,opacity] duration-200 motion-reduce:transition-none',
                                        at !== null && i !== at && 'opacity-50',
                                        row.from <= today &&
                                            row.to >= today &&
                                            'border-t-2 border-dashed border-primary-deep bg-chart-1',
                                    )}
                                    style={{
                                        height:
                                            rate && row[key] === 0
                                                ? '2px'
                                                : y(row[key] ?? 0) + '%',
                                        display:
                                            row[key] === null ||
                                            (!rate && row[key] === 0)
                                                ? 'none'
                                                : 'block',
                                    }}
                                />
                                {(visible.has(i) || small.has(i)) && (
                                    <span
                                        className={cn(
                                            'absolute top-full mt-2 text-[0.6875rem] whitespace-nowrap text-muted-foreground',
                                            !small.has(i) && 'max-sm:hidden',
                                            !visible.has(i) && 'sm:hidden',
                                            i === 0 && n > 5
                                                ? 'left-0'
                                                : i === current.length - 1 &&
                                                    n > 5
                                                  ? 'right-0'
                                                  : '',
                                        )}
                                    >
                                        {date.format(asDate(row.from))}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                    <svg
                        className="pointer-events-none absolute inset-0 size-full overflow-visible"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden
                    >
                        <path
                            d={points}
                            fill="none"
                            stroke="var(--card)"
                            strokeWidth="3.5"
                            opacity="0.85"
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray="4 4"
                        />
                        <path
                            d={points}
                            fill="none"
                            stroke="var(--muted-foreground)"
                            strokeDasharray="4 4"
                            strokeWidth="1.6"
                            vectorEffect="non-scaling-stroke"
                        />
                    </svg>
                    {previous.map(
                        (row, i) =>
                            row[key] !== null && (
                                <span
                                    key={row.from}
                                    aria-hidden
                                    className="pointer-events-none absolute size-1.5 -translate-x-1/2 translate-y-1/2 rounded-full border-[1.5px] border-muted-foreground bg-card"
                                    style={{
                                        left: x(i) + '%',
                                        bottom: y(row[key]) + '%',
                                    }}
                                />
                            ),
                    )}
                    <div
                        role="slider"
                        tabIndex={0}
                        aria-label={`Tren ${label} per tanggal`}
                        aria-valuemin={1}
                        aria-valuemax={n}
                        aria-valuenow={(at ?? 0) + 1}
                        aria-valuetext={`${selectedText(current[at ?? 0])}. Sebelumnya ${selectedText(previous[at ?? 0])}`}
                        aria-description="Pilih tanggal dengan tombol panah. Enter membuka rincian periode ini, Shift dan Enter membuka pembanding."
                        className="absolute inset-0 cursor-pointer touch-pan-y rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
                        onClick={(event) => {
                            const bounds =
                                event.currentTarget.getBoundingClientRect();
                            const index = indexAt(event.clientX, bounds);
                            const prior = previous[index]?.[key];
                            const marker =
                                prior != null &&
                                Math.abs(
                                    event.clientX -
                                        bounds.left -
                                        (bounds.width * x(index)) / 100,
                                ) < 8 &&
                                Math.abs(
                                    bounds.bottom -
                                        event.clientY -
                                        (bounds.height * y(prior)) / 100,
                                ) < 8;
                            openDate(
                                index,
                                event.shiftKey || marker || !current[index],
                            );
                        }}
                        onPointerMove={inspect}
                        onPointerDown={inspect}
                        onPointerLeave={(e) => {
                            if (e.pointerType !== 'touch') {
                                setFocus(null);
                            }
                        }}
                        aria-orientation="horizontal"
                        onFocus={() => setFocus((v) => v ?? 0)}
                        onBlur={() => setFocus(null)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openDate(
                                    at ?? 0,
                                    e.shiftKey || !current[at ?? 0],
                                );

                                return;
                            }

                            if (
                                ![
                                    'ArrowLeft',
                                    'ArrowRight',
                                    'Home',
                                    'End',
                                    'Escape',
                                    'ArrowUp',
                                    'ArrowDown',
                                ].includes(e.key)
                            ) {
                                return;
                            }

                            e.preventDefault();
                            setFocus(
                                e.key === 'Escape'
                                    ? null
                                    : e.key === 'Home'
                                      ? 0
                                      : e.key === 'End'
                                        ? n - 1
                                        : Math.min(
                                              n - 1,
                                              Math.max(
                                                  0,
                                                  (at ?? 0) +
                                                      ([
                                                          'ArrowRight',
                                                          'ArrowUp',
                                                      ].includes(e.key)
                                                          ? 1
                                                          : -1),
                                              ),
                                          ),
                            );
                        }}
                    >
                        {at !== null && (
                            <div
                                className="pointer-events-none absolute top-2 z-10 w-48 -translate-x-1/2 rounded-lg bg-ink-panel px-3 py-2 text-xs text-ink-panel-foreground shadow-lift-lg print:hidden"
                                style={{
                                    left: `clamp(4.75rem, ${x(at)}%, 100% - 5.5rem)`,
                                }}
                            >
                                {[current[at], previous[at]].map((row, i) => (
                                    <div
                                        key={i}
                                        className={cn(
                                            'flex flex-col gap-0.5',
                                            i > 0 &&
                                                'mt-2 border-t border-current/20 pt-2',
                                        )}
                                    >
                                        <span>
                                            {i ? 'Sebelumnya' : 'Periode ini'}
                                            {row && ' · ' + dateRange(row)}
                                        </span>
                                        <strong>
                                            {row
                                                ? reading(row)
                                                : 'Di luar periode'}
                                        </strong>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}
