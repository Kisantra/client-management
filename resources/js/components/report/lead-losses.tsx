/**
 * Compare closed leads with their arrival cohorts. Share bars switch units
 * together. The summary always keeps the arrival denominator in view.
 */
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import {
    rankLosses,
    recoveryLabels,
} from '@/components/report/loss-comparison';
import type {
    Losses,
    LossMetric,
    RecoveryGroup,
} from '@/components/report/loss-comparison';
import type { Observation } from '@/components/report/observation-legend';
import { ObservationLegend } from '@/components/report/observation-legend';
import {
    ComparisonMeter,
    nf,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { amount, format } from '@/components/report/report-trend';
import { entryDate } from '@/data/leads';
import { cn } from '@/lib/utils';

const periods = ['current', 'previous'] as const;
type Side = (typeof periods)[number];
type Metric = LossMetric | 'rate';
type Open = (side: Side, reason?: string) => void;
const periodLabels = { current: 'Periode ini', previous: 'Sebelumnya' };
const labels = {
    count: 'Tidak lanjut',
    rate: 'Tingkat kehilangan',
    value: 'Estimasi nilai hilang',
};
const focus =
    'rounded-md hover:bg-neutral-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

function display(metric: Metric, value: number | null, exact = false) {
    if (value === null) {
        return '—';
    }

    if (metric === 'value') {
        return amount(value, exact);
    }

    if (metric === 'count') {
        return nf.format(value);
    }

    return value > 0 && value < 0.1 ? '<0,1%' : format('conversion', value);
}

function change(data: Losses, metric: Metric) {
    const current = data.current[metric];
    const previous = data.previous[metric];

    if (
        !data.current.leads ||
        !data.previous.leads ||
        current === null ||
        previous === null
    ) {
        return null;
    }

    const delta = Math.round((current - previous) * 100) / 100;

    if (!delta) {
        return 'Tetap';
    }

    const magnitude =
        metric === 'rate'
            ? nf.format(Math.abs(delta)) + ' poin'
            : display(metric, Math.abs(delta));

    return (delta > 0 ? '+' : '−') + magnitude;
}

function Summary({ data, open }: { data: Losses; open: Open }) {
    return (
        <table className="w-full table-fixed text-right text-[0.8438rem] tabular-nums">
            <caption className="sr-only">Ringkasan lead tidak lanjut</caption>
            <thead className="text-xs text-muted-foreground">
                <tr>
                    <th
                        scope="col"
                        className="w-[40%] pb-2 text-left font-medium"
                    >
                        Ringkasan
                    </th>
                    {periods.map((side) => (
                        <th key={side} scope="col" className="pb-2 font-medium">
                            {periodLabels[side]}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {(['count', 'rate', 'value'] as const).map((metric) => (
                    <tr className="h-14 border-t" key={metric}>
                        <th
                            scope="row"
                            className="py-2 pr-1 text-left font-semibold"
                        >
                            {labels[metric]}
                            <span className="block text-xs font-medium text-muted-foreground">
                                {change(data, metric)}
                            </span>
                        </th>
                        {periods.map((side) => {
                            const sample = data[side];
                            const value = sample.leads ? sample[metric] : null;
                            const text = display(metric, value);

                            return (
                                <td
                                    key={side}
                                    className={cn(
                                        'pl-1 wrap-anywhere',
                                        side === 'current'
                                            ? 'font-extrabold text-primary-deep'
                                            : 'font-semibold text-secondary-foreground',
                                    )}
                                    title={display(metric, value, true)}
                                >
                                    {metric === 'count' && sample.count ? (
                                        <button
                                            type="button"
                                            className={cn(
                                                focus,
                                                'inline-flex min-h-10 min-w-12 items-center justify-end gap-1 text-base hover:underline',
                                            )}
                                            aria-label={
                                                'Semua alasan · ' +
                                                periodLabels[side] +
                                                ' · ' +
                                                text +
                                                ' lead'
                                            }
                                            aria-haspopup="dialog"
                                            onClick={() => open(side)}
                                        >
                                            {text}{' '}
                                            <ChevronRight
                                                aria-hidden
                                                className="size-3.5"
                                            />
                                        </button>
                                    ) : (
                                        text
                                    )}
                                    {metric === 'rate' && sample.leads > 0 && (
                                        <span className="block text-xs font-medium text-muted-foreground">
                                            dari {nf.format(sample.leads)} lead
                                        </span>
                                    )}
                                </td>
                            );
                        })}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function Reasons({
    data,
    metric,
    open,
}: {
    data: Losses;
    metric: LossMetric;
    open: Open;
}) {
    const grid =
        'grid grid-cols-[minmax(0,1fr)_30%_30%] items-center text-right @min-[26rem]:grid-cols-[minmax(0,1fr)_6.75rem_6.75rem]';

    return (
        <div className="@container min-w-0 tabular-nums">
            <div
                className={cn(
                    grid,
                    'pb-2 text-xs font-medium text-muted-foreground',
                )}
            >
                <span className="text-left">Alasan</span>
                <span>{periodLabels.current}</span>
                <span>{periodLabels.previous}</span>
            </div>
            <ul className="text-[0.8438rem]" aria-label="Alasan tidak lanjut">
                {rankLosses(data, metric).map((row) => {
                    const primary = row.current.count ? 'current' : 'previous';

                    return (
                        <li
                            key={row.key}
                            className={cn(grid, 'min-h-14 border-t')}
                        >
                            <button
                                type="button"
                                className={cn(
                                    focus,
                                    'mr-1 flex min-h-12 flex-col justify-center gap-2 py-2 pr-1 text-left font-semibold wrap-anywhere hover:text-primary-deep',
                                )}
                                aria-haspopup="dialog"
                                aria-label={
                                    row.label +
                                    ' · Lihat rincian ' +
                                    periodLabels[primary].toLowerCase()
                                }
                                onClick={() => open(primary, row.key)}
                            >
                                {row.label}
                                <ComparisonMeter
                                    className="self-stretch"
                                    current={row.currentShare}
                                    before={row.previousShare}
                                />
                            </button>
                            {periods.map((side) => {
                                const sample = row[side];
                                const share =
                                    side === 'current'
                                        ? row.currentShare
                                        : row.previousShare;
                                const value = sample[metric];

                                if (!sample.count) {
                                    return (
                                        <span
                                            key={side}
                                            className="pr-4 text-muted-foreground"
                                        >
                                            {data[side].leads
                                                ? display(metric, 0)
                                                : '—'}
                                        </span>
                                    );
                                }

                                const caption = [
                                    row.label,
                                    periodLabels[side],
                                    nf.format(sample.count) + ' lead',
                                    amount(sample.value, true),
                                    display('rate', share),
                                ].join(' · ');

                                return (
                                    <button
                                        key={side}
                                        type="button"
                                        aria-haspopup="dialog"
                                        aria-label={caption}
                                        title={caption}
                                        className={cn(
                                            focus,
                                            'relative flex min-h-12 flex-col items-end justify-center pr-4 wrap-anywhere hover:underline',
                                            side === 'current'
                                                ? 'font-extrabold text-primary-deep'
                                                : 'font-semibold text-secondary-foreground',
                                        )}
                                        onClick={() => open(side, row.key)}
                                    >
                                        {display(metric, value)}
                                        <span className="text-xs font-medium text-muted-foreground">
                                            {display('rate', share)}
                                        </span>
                                        <ChevronRight
                                            className="absolute right-0 size-3.5 text-muted-foreground"
                                            aria-hidden
                                        />
                                    </button>
                                );
                            })}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function Recovery({
    data,
    today,
    inspect,
}: {
    data: Losses;
    today: string;
    inspect: Inspect;
}) {
    const total = data.reasons.find(
        (row) => row.key === 'belum_butuh',
    )?.current;

    if (!total?.count) {
        return data.current.count ? (
            <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                Belum ada lead dengan alasan “Belum butuh sekarang” pada periode
                ini.
            </p>
        ) : null;
    }

    const open = (kembali: RecoveryGroup | 'semua') =>
        inspect({ metrik: 'leads', alasan: 'belum_butuh', kembali });

    return (
        <section
            aria-label="Peluang hubungi kembali"
            className="mt-4 grid items-center gap-x-4 border-t pt-3 @min-[52rem]:grid-cols-[minmax(14rem,1.1fr)_minmax(0,3fr)]"
        >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @max-[52rem]:pb-2">
                <div>
                    <h3 className="text-sm font-bold">
                        Peluang hubungi kembali
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Belum butuh sekarang · per {entryDate(today)}
                    </p>
                </div>
                <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => open('semua')}
                    className={cn(
                        focus,
                        'inline-flex min-h-8 items-center gap-1 text-xs font-bold text-primary-deep hover:underline',
                    )}
                >
                    Lihat semua ({nf.format(total.count)})
                    <ChevronRight className="size-3.5" aria-hidden />
                </button>
            </div>
            <div className="grid divide-y @max-[37rem]:-mx-2 @min-[37rem]:grid-cols-3 @min-[37rem]:divide-x @min-[37rem]:divide-y-0">
                {(Object.keys(recoveryLabels) as RecoveryGroup[]).map(
                    (group) => {
                        const { count, value } = data.recovery[group];
                        const due = group === 'jatuh-tempo' && count > 0;

                        return (
                            <button
                                key={group}
                                type="button"
                                disabled={!count}
                                aria-haspopup="dialog"
                                title={
                                    count
                                        ? recoveryLabels[group] +
                                          ' · Estimasi ' +
                                          amount(value, true)
                                        : undefined
                                }
                                onClick={() => open(group)}
                                className={cn(
                                    'grid min-h-12 grid-cols-[1fr_auto_1rem] items-center gap-x-2 px-2 py-2 text-left text-[0.8438rem] tabular-nums @min-[37rem]:grid-cols-[1fr_1rem] @min-[37rem]:px-4',
                                    count
                                        ? [focus, 'group text-primary-deep']
                                        : 'text-muted-foreground',
                                    due ? 'bg-primary-soft' : 'rounded-none',
                                )}
                            >
                                <span
                                    className={cn(
                                        'font-semibold group-hover:underline',
                                        !due &&
                                            count &&
                                            'text-secondary-foreground',
                                    )}
                                >
                                    {recoveryLabels[group]}
                                </span>
                                <span className="flex flex-wrap items-baseline justify-end gap-x-2 @min-[37rem]:col-start-1 @min-[37rem]:justify-start">
                                    <strong className="text-base font-bold">
                                        {nf.format(count)}{' '}
                                        <span className="text-xs font-medium">
                                            lead
                                        </span>
                                    </strong>
                                    {!!count && (
                                        <span
                                            className={cn(
                                                'text-xs',
                                                !due && 'text-muted-foreground',
                                            )}
                                        >
                                            Est. {amount(value)}
                                        </span>
                                    )}
                                </span>
                                {!!count && (
                                    <ChevronRight
                                        className="col-start-3 row-start-1 size-4 @min-[37rem]:col-start-2 @min-[37rem]:row-[1/3]"
                                        aria-hidden
                                    />
                                )}
                            </button>
                        );
                    },
                )}
            </div>
        </section>
    );
}

export function LeadLosses({
    data,
    inspect,
    ...observation
}: Observation & {
    data: Losses;
    inspect: Inspect;
}) {
    const [metric, setMetric] = useState<LossMetric>('count');

    if (!data.current.leads && !data.previous.leads) {
        return null;
    }

    const open: Open = (side, reason = 'semua') =>
        inspect({
            metrik: 'leads',
            alasan: reason,
            geser: side === 'current' ? '0' : '-1',
        });
    const hasValue = data.current.value > 0 || data.previous.value > 0;

    if (!data.reasons.length) {
        return (
            <ReportSection
                title="Lead tidak lanjut"
                description="Belum ada lead yang berstatus Tidak lanjut."
                className="px-3 sm:px-5 [&>header]:mb-0"
                action={
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground tabular-nums">
                        {periods.map((side) => (
                            <div key={side}>
                                {periodLabels[side]}
                                <strong className="mt-0.5 block text-sm font-semibold text-foreground">
                                    {data[side].leads
                                        ? '0 dari ' +
                                          nf.format(data[side].leads) +
                                          ' lead'
                                        : 'Belum ada lead'}
                                </strong>
                            </div>
                        ))}
                    </div>
                }
            >
                {null}
            </ReportSection>
        );
    }

    const sparse = data.reasons.length < 3;
    const legend = <ObservationLegend {...observation} />;

    return (
        <ReportSection
            title="Lead tidak lanjut"
            description={
                metric === 'count'
                    ? 'Porsi tiap alasan dari jumlah lead masuk yang masih berstatus Tidak lanjut.'
                    : 'Porsi tiap alasan dari estimasi nilai lead masuk yang masih berstatus Tidak lanjut.'
            }
            className="@container break-inside-avoid px-3 sm:px-5"
            action={
                hasValue && (
                    <Segmented<LossMetric>
                        label="Bandingkan alasan berdasarkan"
                        value={metric}
                        options={[
                            { value: 'count', label: 'Jumlah lead' },
                            { value: 'value', label: 'Estimasi nilai' },
                        ]}
                        onChange={setMetric}
                    />
                )
            }
        >
            <div className="grid items-start gap-4 @min-[52rem]:grid-cols-[minmax(22rem,0.85fr)_minmax(0,1.15fr)] @min-[52rem]:gap-6">
                <Summary data={data} open={open} />
                <div className="min-w-0 @min-[52rem]:border-l @min-[52rem]:pl-6">
                    <Reasons data={data} metric={metric} open={open} />
                    {sparse && <div className="mt-2">{legend}</div>}
                </div>
            </div>
            {!sparse && <div className="mt-2">{legend}</div>}
            <Recovery data={data} today={observation.today} inspect={inspect} />
        </ReportSection>
    );
}
