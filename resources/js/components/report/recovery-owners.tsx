/**
 * Operate · Performa recovery per PJ. Compare the work behind three rates.
 * Use Lembut's shared teal bars, grey ticks and aligned counts with the base visible.
 * Review outstanding schedules first, then inspect either period at its original dates.
 * One ruled row per PJ, with the same three measurements stacked on phones.
 * Inherits the existing report panel, observation legend and detail sheet.
 */
import { ArrowDownWideNarrow, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Detail, Inspect } from '@/components/report/detail-sheet';
import { sides } from '@/components/report/recovery-comparison';
import type { RecoveryGroupRow } from '@/components/report/recovery-comparison';
import { rankRecoveryOwners } from '@/components/report/recovery-owner-comparison';
import type {
    ActivityOwner,
    OwnerComparison,
    OwnerOrder,
} from '@/components/report/recovery-owner-comparison';
import { ComparisonMeter, nf } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const metrics = [
    {
        key: 'compliance',
        label: 'Tepat waktu',
        unit: 'jadwal',
        target: { kepatuhan: 'semua' },
    },
    {
        key: 'response',
        label: 'Terjawab',
        unit: 'upaya',
        target: { hasil_kontak: 'semua' },
    },
    {
        key: 'conversion',
        label: 'Konversi',
        unit: 'lead',
        target: { pemulihan: 'peluang' },
    },
] as const;
const grid =
    'grid @min-[51rem]:grid-cols-[minmax(10rem,1fr)_repeat(3,minmax(0,1.15fr))] @min-[51rem]:gap-x-6';
const pair = 'grid grid-cols-2 text-right';
const focus =
    'rounded-md text-primary-deep hover:bg-primary-soft hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
const limit = 6;

function PeriodHeadings() {
    return (
        <div className={cn(pair, 'text-xs text-muted-foreground')}>
            <span className="pr-3.5">Kini</span>
            <span className="pr-3.5 @max-[22rem]:pr-0">Sebelumnya</span>
        </div>
    );
}

function OwnerRow({
    row,
    inspect,
}: {
    row: OwnerComparison;
    inspect: Inspect;
}) {
    const open = (filter: Partial<Detail>, shift = '0') =>
        inspect({
            metrik: 'leads',
            pj_aktivitas: row.name,
            geser: shift,
            ...filter,
        });
    const pending = row.current.pending;

    return (
        <li
            className={cn(
                grid,
                'items-center border-t py-3 text-xs tabular-nums',
            )}
        >
            <div className="min-w-0">
                <h3 className="text-sm font-bold wrap-anywhere">{row.name}</h3>
                {!!pending && (
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={
                            row.name +
                            ' · ' +
                            nf.format(pending) +
                            ' jadwal belum ditangani · Periode ini'
                        }
                        onClick={() => open({ kepatuhan: 'belum' })}
                        className={cn(
                            focus,
                            'inline-flex min-h-9 items-center gap-1 text-left font-semibold',
                        )}
                    >
                        {nf.format(pending)} belum ditangani{' '}
                        <ChevronRight
                            className="size-3.5 shrink-0"
                            aria-hidden
                        />
                    </button>
                )}
            </div>
            <div className="mt-2 ml-[35%] @min-[51rem]:hidden">
                <PeriodHeadings />
            </div>
            {metrics.map(({ key, label, unit, target }) => (
                <div
                    key={key}
                    className="grid min-w-0 grid-cols-[35%_1fr] items-center @min-[51rem]:grid-cols-1"
                >
                    <span className="pr-2 font-medium text-secondary-foreground @min-[51rem]:hidden">
                        {label}
                    </span>
                    <div className={pair}>
                        {(['current', 'previous'] as const).map((side) => {
                            const sample = row[side][key];

                            if (!sample) {
                                return (
                                    <span
                                        key={side}
                                        className="self-center py-3 pr-3.5 text-muted-foreground"
                                        aria-label={sides[side] + ' tanpa data'}
                                    >
                                        —
                                    </span>
                                );
                            }

                            const rate = format('conversion', sample.rate);
                            const base =
                                nf.format(sample.count) +
                                ' dari ' +
                                nf.format(sample.total);

                            return (
                                <button
                                    type="button"
                                    key={side}
                                    aria-haspopup="dialog"
                                    aria-label={[
                                        row.name,
                                        label,
                                        sides[side],
                                        rate,
                                        base + ' ' + unit,
                                    ].join(' · ')}
                                    onClick={() =>
                                        open(
                                            target,
                                            side === 'current' ? '0' : '-1',
                                        )
                                    }
                                    className={cn(
                                        focus,
                                        'relative flex min-h-12 min-w-0 flex-col items-end justify-center pr-3.5 text-right wrap-anywhere',
                                        side === 'previous' &&
                                            'text-secondary-foreground',
                                    )}
                                >
                                    <strong className="text-[0.8438rem]">
                                        {rate}
                                    </strong>
                                    <span className="text-muted-foreground">
                                        {base}
                                    </span>
                                    <ChevronRight
                                        className="absolute right-0 size-3.5"
                                        aria-hidden
                                    />
                                </button>
                            );
                        })}
                    </div>
                    <div className="col-span-full pb-2 @min-[51rem]:pt-1">
                        {(row.current[key] || row.previous[key]) && (
                            <ComparisonMeter
                                current={row.current[key]?.rate}
                                before={row.previous[key]?.rate}
                            />
                        )}
                    </div>
                </div>
            ))}
        </li>
    );
}

export function RecoveryOwners({
    owners,
    closures,
    inspect,
}: {
    owners: ActivityOwner[];
    closures: RecoveryGroupRow[];
    inspect: Inspect;
}) {
    const [order, setOrder] = useState<OwnerOrder>('pending');
    const [expanded, setExpanded] = useState(false);
    const rows = rankRecoveryOwners(owners, closures, order);

    return (
        <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                <span className="text-muted-foreground">
                    PJ saat penjadwalan, kontak, atau penutupan pertama
                </span>
                <Select
                    value={order}
                    onValueChange={(value) => setOrder(value as OwnerOrder)}
                >
                    <SelectTrigger
                        aria-label="Urutkan performa recovery per PJ"
                        className="h-9 gap-2 text-xs font-semibold text-primary-deep shadow-none"
                    >
                        <ArrowDownWideNarrow className="size-4" aria-hidden />
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="pending">Belum ditangani</SelectItem>
                        <SelectItem value="compliance">Tepat waktu</SelectItem>
                        <SelectItem value="response">
                            Kontak terjawab
                        </SelectItem>
                        <SelectItem value="conversion">Konversi</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div
                className={cn(
                    grid,
                    'hidden items-end pb-2 text-xs text-muted-foreground @min-[51rem]:grid',
                )}
            >
                <span>Penanggung jawab</span>
                {metrics.map(({ key, label, unit }) => (
                    <div key={key}>
                        <span className="mb-1.5 block text-center font-bold text-secondary-foreground">
                            {label} · {unit}
                        </span>
                        <PeriodHeadings />
                    </div>
                ))}
            </div>
            <ul className="mb-2 grid items-start gap-x-6 @min-[39rem]:@max-[51rem]:grid-cols-2">
                {(expanded ? rows : rows.slice(0, limit)).map((row) => (
                    <OwnerRow key={row.name} row={row} inspect={inspect} />
                ))}
            </ul>
            {rows.length > limit && (
                <button
                    type="button"
                    className={cn(
                        focus,
                        'mb-2 flex min-h-9 items-center gap-1 self-start text-xs font-semibold',
                    )}
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                >
                    {expanded
                        ? 'Ringkas daftar'
                        : 'Lihat semua ' + nf.format(rows.length) + ' PJ'}
                    <ChevronDown
                        className={cn('size-4', expanded && 'rotate-180')}
                        aria-hidden
                    />
                </button>
            )}
        </>
    );
}
