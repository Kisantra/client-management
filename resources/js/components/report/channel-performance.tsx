/**
 * Compare arrival channels with the same observation cutoffs as closing time.
 * The shared meter follows the sort, with a tick for the prior period. Each
 * figure opens its own period in the existing report sheet.
 */
import {
    ArrowDownWideNarrow,
    ArrowUpNarrowWide,
    ChevronRight,
    Globe2,
} from 'lucide-react';
import { useState } from 'react';
import { ChannelIcon } from '@/components/leads/channel-icon';
import {
    channelChange,
    compareChannels,
} from '@/components/report/channel-comparison';
import type {
    ChannelMetric,
    ChannelResult,
    ChannelSample,
} from '@/components/report/channel-comparison';
import type { Inspect } from '@/components/report/detail-sheet';
import { ObservationLegend } from '@/components/report/observation-legend';
import type { Observation } from '@/components/report/observation-legend';
import {
    nf,
    ComparisonMeter,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { amount, format } from '@/components/report/report-trend';
import { CHANNEL_LABELS } from '@/data/dashboard';
import type { ChannelKey } from '@/data/dashboard';
import { cn } from '@/lib/utils';

const choices: { value: ChannelMetric; label: string }[] = [
    { value: 'conversion', label: 'Konversi' },
    { value: 'median', label: 'Closing' },
    { value: 'value', label: 'Nilai' },
];
const titles = {
    conversion: 'Tingkat konversi',
    median: 'Median waktu closing',
    value: 'Est. nilai konversi',
};
const descriptions = {
    conversion: 'Persentase lead masuk yang mencapai Deal atau Client Aktif',
    median: 'Median hari dari lead masuk hingga Deal atau Client Aktif pertama',
    value: 'Total estimasi nilai lead yang mencapai Deal atau Client Aktif',
};
const periods = ['current', 'previous'] as const;
const labels = { current: 'Periode ini', previous: 'Sebelumnya' };
const grid =
    'grid items-center gap-x-3 @min-[41rem]:grid-cols-[minmax(7.5rem,1fr)_minmax(8rem,2fr)_7.5rem_7.5rem_7.5rem] @min-[56rem]:gap-x-6';
const focus =
    'rounded-md hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2';
function result(metric: ChannelMetric, value: number | null, exact = false) {
    if (value === null) {
        return '—';
    }

    return metric === 'median'
        ? nf.format(value) + ' hari'
        : format(metric, value, exact);
}

function sampleSize(metric: ChannelMetric, sample: ChannelSample) {
    return metric === 'conversion'
        ? nf.format(sample.converted) +
              ' dari ' +
              nf.format(sample.leads) +
              ' lead'
        : nf.format(sample.converted) + ' berhasil';
}

function Change({
    row,
    metric,
}: {
    row: ChannelResult;
    metric: ChannelMetric;
}) {
    const change = channelChange(row, metric);

    if (!change || !change.difference) {
        const text = change
            ? 'Tetap'
            : !row.current
              ? 'Tanpa lead'
              : !row.previous
                ? 'Tanpa pembanding'
                : '—';

        return (
            <span className="text-right text-xs font-medium text-muted-foreground">
                {text}
            </span>
        );
    }

    const { difference, improved, small } = change;
    const sign = difference > 0 ? '+' : '−';
    const size = Math.abs(difference);
    const value =
        metric === 'median'
            ? nf.format(size) + ' hari lebih ' + (improved ? 'cepat' : 'lama')
            : metric === 'conversion'
              ? sign + nf.format(size) + ' poin'
              : sign + amount(size);

    return (
        <span
            className={cn(
                'text-right text-xs font-semibold',
                improved && !small
                    ? 'text-primary-deep'
                    : 'text-secondary-foreground',
            )}
        >
            {value}
        </span>
    );
}

function ChannelRow({
    row,
    metric,
    scale,
    inspect,
}: {
    row: ChannelResult;
    metric: ChannelMetric;
    scale: number;
    inspect: Inspect;
}) {
    const open = (side: (typeof periods)[number]) =>
        inspect({
            metrik: 'conversion',
            performa_channel: '1',
            channel: row.key,
            geser: side === 'current' ? '0' : '-1',
            hasil: row[side]?.converted ? 'berhasil' : 'semua',
        });
    const primary = row.current ? 'current' : 'previous';

    return (
        <div
            className={cn(
                grid,
                'break-inside-avoid grid-cols-2 gap-y-1.5 border-t border-border py-1.5 text-[0.8438rem]',
            )}
        >
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => open(primary)}
                className={cn(
                    focus,
                    'inline-flex min-h-9 items-center gap-2 text-left font-bold text-primary-deep underline-offset-4 hover:underline @min-[41rem]:min-h-11',
                )}
            >
                {Object.hasOwn(CHANNEL_LABELS, row.key) ? (
                    <ChannelIcon
                        channel={row.key as ChannelKey}
                        className="size-4"
                    />
                ) : (
                    <Globe2 className="size-4 shrink-0" aria-hidden />
                )}
                <span className="min-w-0 wrap-anywhere">{row.label}</span>
                <ChevronRight
                    className="size-3.5 shrink-0 print:hidden"
                    aria-hidden
                />
                <span className="sr-only"> {labels[primary]}</span>
            </button>
            <span className="text-right @min-[41rem]:order-last">
                <Change row={row} metric={metric} />
            </span>
            <ComparisonMeter
                current={row.current?.[metric]}
                before={row.previous?.[metric]}
                scale={scale}
                className="@max-[41rem]:col-span-2"
            />
            {periods.map((side) => {
                const sample = row[side];
                const value = sample?.[metric] ?? null;
                const detail = sample
                    ? sampleSize(metric, sample)
                    : 'Tidak ada lead';
                const name =
                    row.label +
                    ' · ' +
                    labels[side] +
                    ' · ' +
                    result(metric, value, true) +
                    ' · ' +
                    detail;

                return (
                    <button
                        type="button"
                        key={side}
                        disabled={!sample}
                        aria-haspopup="dialog"
                        aria-label={name}
                        title={name}
                        onClick={() => open(side)}
                        className={cn(
                            focus,
                            'group min-h-11 py-1 text-right disabled:pointer-events-none disabled:text-muted-foreground',
                            side === 'current'
                                ? 'font-bold text-primary-deep @max-[41rem]:text-left'
                                : 'font-semibold text-secondary-foreground',
                        )}
                    >
                        <span className="mr-1.5 text-xs font-medium text-muted-foreground @min-[41rem]:hidden">
                            {side === 'current' ? 'Kini' : 'Lalu'}
                        </span>
                        <span className="underline-offset-4 group-hover:underline">
                            {result(metric, value)}
                        </span>
                        <span className="block text-xs font-normal text-muted-foreground">
                            {detail}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

export function ChannelPerformance({
    rows,
    inspect,
    ...observation
}: Observation & {
    rows: ChannelResult[];
    inspect: Inspect;
}) {
    const [metric, setMetric] = useState<ChannelMetric>('conversion');

    if (!rows.length) {
        return null;
    }

    const { ranked, longest } = compareChannels(rows, metric);
    const Icon = metric === 'median' ? ArrowUpNarrowWide : ArrowDownWideNarrow;

    return (
        <ReportSection
            title="Performa channel"
            className="@container px-3 sm:px-5"
            description={descriptions[metric]}
            action={
                <Segmented
                    label="Bandingkan channel berdasarkan"
                    value={metric}
                    options={choices}
                    onChange={setMetric}
                />
            }
        >
            <div data-numeric>
                <div
                    aria-hidden
                    className={cn(
                        grid,
                        'hidden pb-2 text-right text-xs font-semibold text-muted-foreground @min-[41rem]:grid',
                    )}
                >
                    <span className="text-left">Channel</span>
                    <span className="flex items-center gap-1 text-left text-primary-deep">
                        <Icon className="size-3.5 shrink-0" />
                        {titles[metric]}
                    </span>
                    <span>Periode ini</span>
                    <span>Sebelumnya</span>
                    <span>Perubahan</span>
                </div>
                {ranked.map((row) => (
                    <ChannelRow
                        key={row.key}
                        row={row}
                        metric={metric}
                        scale={longest}
                        inspect={inspect}
                    />
                ))}
            </div>
            <ObservationLegend {...observation} />
        </ReportSection>
    );
}
