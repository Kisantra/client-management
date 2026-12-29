import {
    ArrowDownWideNarrow,
    ChevronDown,
    ChevronRight,
    ChevronUp,
} from 'lucide-react';
import { useState } from 'react';
import { ChannelIcon } from '@/components/leads/channel-icon';
import {
    rankRecoveryGroups,
    sides,
} from '@/components/report/recovery-comparison';
import type {
    OpenRecovery,
    RecoveryOrder,
    RecoveryGroupRow,
} from '@/components/report/recovery-comparison';
import { ComparisonMeter, nf } from '@/components/report/report-section';
import { amount, format } from '@/components/report/report-trend';
import {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
    SelectValue,
} from '@/components/ui/select';
import type { ChannelKey } from '@/data/dashboard';
import { CHANNEL_LABELS } from '@/data/dashboard';
import { cn } from '@/lib/utils';

const metrics = [
    ['count', 'Peluang', 'peluang'],
    ['contacted', 'Dihubungi', 'kontak'],
    ['reopened', 'Kembali aktif', 'aktif'],
    ['signed', 'Berhasil', 'berhasil'],
    ['rate', 'Konversi', 'berhasil'],
    ['value', 'Estimasi', 'berhasil'],
] as const;
const limit = 6;
const grid =
    'grid items-center @min-[51rem]:grid-cols-[minmax(8rem,1.6fr)_5rem_repeat(5,minmax(5rem,1fr))_minmax(7rem,1.2fr)] @min-[51rem]:gap-x-2';
const pair =
    'grid grid-cols-[1fr_33%_33%] items-center text-right @min-[51rem]:grid-cols-1';

function GroupRow({
    group,
    open,
}: {
    group: RecoveryGroupRow;
    open: OpenRecovery;
}) {
    return (
        <li
            className={cn(
                grid,
                'content-start border-t py-2 text-xs tabular-nums',
            )}
        >
            <div className="min-w-0 py-1 @min-[51rem]:pr-3">
                <h3 className="flex items-center gap-1.5 text-[0.8438rem] font-bold wrap-anywhere">
                    {group.key && Object.hasOwn(CHANNEL_LABELS, group.key) && (
                        <ChannelIcon
                            channel={group.key as ChannelKey}
                            className="size-4 shrink-0"
                        />
                    )}
                    {group.name}
                </h3>
                <ComparisonMeter
                    current={group.current?.rate}
                    before={group.previous?.rate}
                    className="mt-2"
                />
            </div>
            <div
                className={cn(
                    pair,
                    'mt-2 text-muted-foreground @min-[51rem]:mt-0 @min-[51rem]:text-left @min-[51rem]:leading-8',
                )}
            >
                <span className="@min-[51rem]:hidden" />
                <span>{sides.current}</span>
                <span>{sides.previous}</span>
            </div>
            {metrics.map(([key, label, filter]) => (
                <div key={key} className={pair}>
                    <span className="text-left text-secondary-foreground @min-[51rem]:hidden">
                        {label}
                    </span>
                    {(['current', 'previous'] as const).map((side) => {
                        const sample = group[side];

                        if (!sample) {
                            return (
                                <span
                                    key={side}
                                    className="py-2 pr-4 text-muted-foreground"
                                    aria-label={sides[side] + ' tanpa data'}
                                >
                                    —
                                </span>
                            );
                        }

                        const value = format(
                            key === 'value'
                                ? 'value'
                                : key === 'rate'
                                  ? 'conversion'
                                  : 'leads',
                            sample[key],
                        );
                        const canOpen =
                            key === 'value' || key === 'rate'
                                ? !!sample.signed
                                : !!sample[key];

                        return (
                            <button
                                key={side}
                                type="button"
                                aria-haspopup="dialog"
                                disabled={!canOpen}
                                aria-label={[
                                    group.name,
                                    label,
                                    sides[side],
                                    value,
                                ].join(' · ')}
                                title={
                                    key === 'value'
                                        ? amount(sample.value, true)
                                        : undefined
                                }
                                onClick={() =>
                                    open(
                                        filter,
                                        side,
                                        group.key !== undefined
                                            ? { channel: group.key }
                                            : { pj_pemulihan: group.name },
                                    )
                                }
                                className={cn(
                                    'relative flex min-h-8 items-center justify-end rounded-md pr-4 text-right wrap-anywhere focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary enabled:hover:bg-primary-soft enabled:hover:underline disabled:text-muted-foreground',
                                    side === 'current'
                                        ? 'text-[0.8438rem] font-bold text-primary-deep'
                                        : 'text-secondary-foreground',
                                )}
                            >
                                {value}
                                {canOpen && (
                                    <ChevronRight
                                        className="absolute right-0 size-3.5"
                                        aria-hidden
                                    />
                                )}
                            </button>
                        );
                    })}
                </div>
            ))}
        </li>
    );
}

export function RecoveryBreakdown({
    groups,
    byChannel,
    open,
}: {
    groups: RecoveryGroupRow[];
    byChannel: boolean;
    open: OpenRecovery;
}) {
    const [order, setOrder] = useState<RecoveryOrder>(
        byChannel ? 'rate' : 'signed',
    );
    const [expanded, setExpanded] = useState(false);
    const ranked = rankRecoveryGroups(groups, order);
    const Arrow = expanded ? ChevronUp : ChevronDown;

    return (
        <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <p className="max-w-[70ch] leading-relaxed">
                    {byChannel
                        ? 'Channel asal lead di CRM.'
                        : 'PJ saat penutupan pertama di tiap periode.'}{' '}
                    Batang menunjukkan tingkat konversi.
                </p>
                <Select
                    value={order}
                    onValueChange={(value) => setOrder(value as RecoveryOrder)}
                >
                    <SelectTrigger
                        aria-label={
                            byChannel
                                ? 'Urutkan hasil recovery per channel'
                                : 'Urutkan hasil recovery per PJ'
                        }
                        size="sm"
                        className="gap-1.5 border-transparent px-1 text-xs font-bold text-primary-deep shadow-none hover:bg-neutral-soft"
                    >
                        <ArrowDownWideNarrow
                            aria-hidden
                            className="size-4 text-primary-deep"
                        />
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="signed">Jumlah berhasil</SelectItem>
                        <SelectItem value="rate">Konversi</SelectItem>
                        <SelectItem value="value">Estimasi nilai</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div
                className={cn(
                    grid,
                    'hidden pb-2 text-right text-xs text-muted-foreground @min-[51rem]:grid',
                )}
            >
                <span className="text-left">
                    {byChannel ? 'Channel' : 'PJ'} · Konversi
                </span>
                <span className="text-left">Periode</span>
                {metrics.map(([key, label]) => (
                    <span className="pr-4" key={key}>
                        {label}
                    </span>
                ))}
            </div>
            <ul className="grid gap-x-6 @min-[37rem]:@max-[51rem]:grid-cols-2">
                {(expanded ? ranked : ranked.slice(0, limit)).map((group) => (
                    <GroupRow
                        key={group.key ?? group.name}
                        group={group}
                        open={open}
                    />
                ))}
            </ul>
            {groups.length > limit && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    className="mb-2 inline-flex min-h-10 items-center gap-1 self-start rounded-md text-xs font-bold text-primary-deep hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                    onClick={() => setExpanded(!expanded)}
                >
                    {expanded
                        ? 'Tampilkan lebih sedikit'
                        : 'Lihat semua (' + nf.format(groups.length) + ')'}
                    <Arrow className="size-4" aria-hidden />
                </button>
            )}
        </>
    );
}
