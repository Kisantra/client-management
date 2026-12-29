/**
 * Keep the two observation windows visible together. The meter and change
 * column follow the ordering. A group's count always opens closed leads only.
 */
import {
    ArrowDownWideNarrow,
    ChevronDown,
    ChevronRight,
    ChevronUp,
} from 'lucide-react';
import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import {
    dimensions,
    rankLossGroups,
} from '@/components/report/loss-comparison';
import type {
    LossGroup,
    LossDimension,
    LossOrder,
    Losses,
} from '@/components/report/loss-comparison';
import { ObservationLegend } from '@/components/report/observation-legend';
import type { Observation } from '@/components/report/observation-legend';
import {
    ComparisonMeter,
    nf,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { amount, format } from '@/components/report/report-trend';
import {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const options = (Object.keys(dimensions) as LossDimension[]).map((value) => ({
    value,
    label: dimensions[value],
}));
const description = {
    tahap: 'Lead ditutup di tiap tahap dari seluruh lead yang pernah mencapainya.',
    channel:
        'Lead tidak lanjut dari seluruh lead yang masuk lewat tiap channel.',
    pj: 'Lead tidak lanjut dari seluruh lead yang ditangani PJ saat ini.',
    layanan:
        'Satu lead dihitung sekali di setiap layanan utamanya. Jumlah antarbaris bisa melebihi total lead.',
};
const periods = ['current', 'previous'] as const;
const periodLabels = { current: 'Periode ini', previous: 'Sebelumnya' };
const grid =
    'grid grid-cols-[minmax(0,1fr)_30%_30%] items-center text-right @min-[26rem]:grid-cols-[minmax(0,1fr)_6.75rem_6.75rem] @min-[49rem]:grid-cols-[minmax(8.5rem,1.15fr)_minmax(9rem,1.6fr)_6.5rem_6.5rem_6rem_7.5rem] @min-[49rem]:gap-x-3 @min-[62rem]:gap-x-6';
const focus =
    'rounded-md hover:bg-neutral-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
const limit = 6;

function difference({ current, previous }: LossGroup, order: LossOrder) {
    if (!current || !previous) {
        return '—';
    }

    const delta = Math.round((current[order] - previous[order]) * 100) / 100;

    if (!delta) {
        return 'Tetap';
    }

    return (
        (delta > 0 ? '+' : '−') +
        nf.format(Math.abs(delta)) +
        (order === 'rate' ? ' poin' : ' lead')
    );
}

function Sort({
    value,
    change,
}: {
    value: LossOrder;
    change: (order: LossOrder) => void;
}) {
    return (
        <Select
            value={value}
            onValueChange={(next) => change(next as LossOrder)}
        >
            <SelectTrigger
                size="sm"
                aria-label="Urutkan titik kehilangan"
                className="gap-1.5 border-transparent px-1 text-xs font-bold text-primary-deep shadow-none hover:bg-neutral-soft"
            >
                <ArrowDownWideNarrow
                    className="size-4 text-primary-deep"
                    aria-hidden
                />
                <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
                <SelectItem value="count">Jumlah lead</SelectItem>
                <SelectItem value="rate">Persentase</SelectItem>
            </SelectContent>
        </Select>
    );
}

function Entry({
    row,
    dimension,
    order,
    scale,
    inspect,
}: {
    row: LossGroup;
    dimension: LossDimension;
    order: LossOrder;
    scale: number;
    inspect: Inspect;
}) {
    const est = row.current ? amount(row.current.value) : '—';

    return (
        <li
            className={cn(
                grid,
                'border-t text-[0.8438rem] tabular-nums @max-[49rem]:py-2',
            )}
        >
            <div className="pr-1 text-left wrap-anywhere">
                <span className="block font-semibold">{row.label}</span>
                <span className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground @min-[49rem]:hidden">
                    {row.current && row.previous && (
                        <span>{difference(row, order)}</span>
                    )}
                    {!!row.current?.count && <span>Est. {est}</span>}
                </span>
            </div>
            <ComparisonMeter
                current={row.current?.[order]}
                before={row.previous?.[order]}
                scale={scale}
                className="col-span-full row-start-2 mt-1.5 mb-1 @min-[49rem]:col-span-1 @min-[49rem]:row-start-auto"
            />
            {periods.map((side) => {
                const sample = row[side];

                if (!sample) {
                    return (
                        <span
                            className="pr-4 text-muted-foreground"
                            key={side}
                            aria-label="Tidak ada data"
                        >
                            —
                        </span>
                    );
                }

                const rate =
                    sample.rate > 0 && sample.rate < 0.1
                        ? '<0,1%'
                        : format('conversion', sample.rate);
                const counts =
                    nf.format(sample.count) +
                    ' dari ' +
                    nf.format(sample.leads);
                const caption = [
                    row.label,
                    periodLabels[side],
                    counts + ' lead',
                    rate,
                    'Estimasi ' + amount(sample.value, true),
                ].join(' · ');
                const numbers = (
                    <>
                        <strong
                            className={cn(
                                order === 'rate' &&
                                    'order-1 text-xs font-medium text-muted-foreground',
                            )}
                        >
                            {counts}
                        </strong>
                        <span
                            className={cn(
                                order === 'rate'
                                    ? 'font-bold'
                                    : 'text-xs font-medium text-muted-foreground',
                            )}
                        >
                            {rate}
                        </span>
                    </>
                );
                const style =
                    'relative flex min-h-12 w-full flex-col items-end justify-center pr-4 text-right wrap-anywhere';

                return sample.count === 0 ? (
                    <span
                        key={side}
                        className={cn(style, 'text-muted-foreground')}
                        title={caption}
                    >
                        {numbers}
                    </span>
                ) : (
                    <button
                        key={side}
                        type="button"
                        title={caption}
                        aria-label={caption}
                        aria-haspopup="dialog"
                        className={cn(
                            style,
                            focus,
                            'hover:underline',
                            side === 'current'
                                ? 'text-primary-deep'
                                : 'text-secondary-foreground',
                        )}
                        onClick={() =>
                            inspect({
                                metrik: 'leads',
                                alasan: 'semua',
                                titik: dimension,
                                kelompok: row.key,
                                geser: side === 'current' ? '0' : '-1',
                            })
                        }
                    >
                        {numbers}
                        <ChevronRight
                            aria-hidden
                            className="absolute right-0 size-3.5 text-muted-foreground"
                        />
                    </button>
                );
            })}
            <span className="hidden text-xs font-semibold text-secondary-foreground @min-[49rem]:block">
                {difference(row, order)}
            </span>
            <span
                title={
                    row.current ? amount(row.current.value, true) : undefined
                }
                className="hidden font-semibold @min-[49rem]:block"
            >
                {est}
            </span>
        </li>
    );
}

function Ranking({
    rows,
    dimension,
    inspect,
}: {
    rows: LossGroup[];
    dimension: LossDimension;
    inspect: Inspect;
}) {
    const [order, setOrder] = useState<LossOrder>(
        dimension === 'tahap' ? 'count' : 'rate',
    );
    const [expanded, setExpanded] = useState(false);
    const { ranked, scale } = rankLossGroups(rows, order);
    const visible = ranked
        .filter((row) => row.current?.count || row.previous?.count)
        .slice(0, limit);

    return (
        <>
            <div
                className={cn(
                    grid,
                    'pb-1.5 text-xs font-medium text-muted-foreground',
                )}
            >
                <span className="text-left">{dimensions[dimension]}</span>
                <div className="col-span-full row-start-1 mb-1 @min-[49rem]:col-span-1 @min-[49rem]:col-start-2 @min-[49rem]:mb-0">
                    <Sort value={order} change={setOrder} />
                </div>
                <span>Periode ini</span>
                <span>Sebelumnya</span>
                <span className="hidden @min-[49rem]:block">Perubahan</span>
                <span className="hidden @min-[49rem]:block">
                    Est. nilai hilang
                </span>
            </div>
            <ul aria-label={'Kehilangan per ' + dimensions[dimension]}>
                {(expanded ? ranked : visible).map((row) => (
                    <Entry
                        key={row.key}
                        row={row}
                        dimension={dimension}
                        order={order}
                        scale={scale}
                        inspect={inspect}
                    />
                ))}
            </ul>
            {ranked.length > visible.length && (
                <button
                    type="button"
                    className={cn(
                        focus,
                        'flex min-h-10 items-center justify-center gap-1 border-t text-xs font-bold text-primary-deep print:hidden',
                    )}
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                >
                    {expanded ? (
                        <>
                            Tampilkan lebih sedikit{' '}
                            <ChevronUp className="size-4" aria-hidden />
                        </>
                    ) : (
                        <>
                            Lihat semua {nf.format(ranked.length)}{' '}
                            {dimension === 'pj'
                                ? 'PJ'
                                : dimensions[dimension].toLowerCase()}
                            <ChevronDown className="size-4" aria-hidden />
                        </>
                    )}
                </button>
            )}
        </>
    );
}

export function LossBreakdown({
    groups,
    initial = 'tahap',
    inspect,
    ...observation
}: Observation & {
    groups: Losses['groups'];
    initial?: LossDimension;
    inspect: Inspect;
}) {
    const [dimension, setDimension] = useState(initial);

    return (
        <ReportSection
            title="Titik kehilangan"
            description={description[dimension]}
            className="@container break-inside-avoid px-3 sm:px-5 [&>header]:mb-2 [&>header]:gap-2"
            action={
                <div className="max-[370px]:[&_button]:px-2 max-sm:[&_button]:min-h-8 max-sm:[&_button]:grow max-sm:[&_button]:justify-center">
                    <Segmented
                        label="Titik kehilangan berdasarkan"
                        options={options}
                        value={dimension}
                        onChange={setDimension}
                    />
                </div>
            }
        >
            <Ranking
                key={dimension}
                dimension={dimension}
                rows={groups[dimension]}
                inspect={inspect}
            />
            <ObservationLegend {...observation} />
        </ReportSection>
    );
}
