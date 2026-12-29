/** The team totals cover the full queue. The preview shows only the first five actionable leads. */
import { Link } from '@inertiajs/react';
import { ArrowUpRight, ChevronRight, ListRestart } from 'lucide-react';
import { Panel } from '@/components/dashboard/panel';
import { RecoveryAction } from '@/components/leads/recovery-form';
import type { RecoveryTarget } from '@/components/leads/recovery-form';
import { revisitTiming } from '@/components/report/loss-comparison';
import { amount } from '@/components/report/report-trend';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { report } from '@/routes';
import { show } from '@/routes/leads';

export type RecoveryQueueData = {
    total: number;
    overdue: number;
    today: number;
    active: number;
    contacted: number;
    unscheduled: number;
    value: number;
    items: (RecoveryTarget & { owner: string | null; value: number })[];
};

function reason(item: RecoveryTarget, today: string) {
    switch (item.priority) {
        case 'aktif':
            return 'Kembali aktif';
        case 'dihubungi':
            return 'Sudah dihubungi';
        case 'jatuh-tempo':
            return revisitTiming(item.revisitOn ?? null, today);
        default:
            return 'Tanpa jadwal';
    }
}

export function RecoveryQueue({
    queue,
    today,
}: {
    queue: RecoveryQueueData;
    today: string;
}) {
    const can = usePermissions();
    const link = can('reports', 'view');
    const otherGroups = [
        queue.contacted > 0 &&
            `${queue.contacted.toLocaleString('id-ID')} sudah dihubungi`,
        queue.unscheduled > 0 &&
            `${queue.unscheduled.toLocaleString('id-ID')} tanpa jadwal`,
    ]
        .filter(Boolean)
        .join(' dan ');

    return (
        <Panel
            id="recovery"
            title="Recovery tim"
            icon={ListRestart}
            className="@container p-4 pb-1"
            action={
                link ? (
                    <Link
                        href={report({
                            query: {
                                jenis: 'leads',
                                metrik: 'leads',
                                prioritas: 'semua',
                            },
                        })}
                        className="inline-flex min-h-7 items-center gap-1 text-xs font-bold text-primary-deep hover:underline"
                    >
                        Lihat semua{' '}
                        <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                ) : undefined
            }
        >
            <div className="grid grid-cols-[1fr_1fr_1.35fr] divide-x border-y py-3 text-xs text-secondary-foreground tabular-nums">
                {(
                    [
                        ['overdue', 'Terlambat'],
                        ['today', 'Hari ini'],
                        ['active', 'Aktif tanpa follow-up'],
                    ] as const
                ).map(([key, label]) => (
                    <div
                        key={key}
                        className="flex min-w-0 flex-col gap-0.5 px-2 first:pl-0 last:pr-0 @min-[25rem]:px-4"
                    >
                        <strong
                            className={cn(
                                'text-xl font-extrabold',
                                key === 'overdue' && queue.overdue > 0
                                    ? 'text-destructive'
                                    : 'text-foreground',
                            )}
                        >
                            {queue[key].toLocaleString('id-ID')}
                        </strong>
                        {label}
                    </div>
                ))}
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-xs font-semibold text-muted-foreground tabular-nums">
                <span>
                    {queue.total > queue.items.length
                        ? `${queue.items.length} dari `
                        : ''}
                    {queue.total.toLocaleString('id-ID')} lead prioritas
                </span>
                <span title={amount(queue.value, true)}>
                    Estimasi total{' '}
                    <strong className="ml-1 text-sm font-extrabold text-primary-deep">
                        {amount(queue.value)}
                    </strong>
                </span>
            </div>
            {otherGroups && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                    Termasuk {otherGroups}
                </p>
            )}
            <ol className="mt-1 divide-y">
                {queue.items.map((item) => (
                    <li
                        key={item.id}
                        className="flex flex-wrap items-center gap-x-3 py-2.5"
                    >
                        <Link
                            href={show(item.id)}
                            className="group grid min-w-0 flex-1 gap-1 @min-[26rem]:grid-cols-[minmax(0,1fr)_auto] @min-[26rem]:items-center @min-[26rem]:gap-x-3"
                        >
                            <span className="flex min-w-0 items-center gap-1 text-[0.875rem] font-bold group-hover:text-primary-deep">
                                <span className="truncate" title={item.name}>
                                    {item.name}
                                </span>
                                <ArrowUpRight
                                    className="size-3.5 shrink-0 text-primary-deep"
                                    aria-hidden
                                />
                            </span>
                            <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground @min-[26rem]:row-start-2">
                                <span className="max-w-full truncate">
                                    {item.owner || 'Belum ada PJ'}
                                </span>
                                <span title={amount(item.value, true)}>
                                    · {amount(item.value)}
                                </span>
                            </span>
                            <span
                                className={cn(
                                    'text-xs font-semibold @min-[26rem]:col-start-2 @min-[26rem]:row-span-2 @min-[26rem]:row-start-1',
                                    item.priority === 'jatuh-tempo' &&
                                        item.revisitOn &&
                                        item.revisitOn < today
                                        ? 'text-destructive'
                                        : 'text-secondary-foreground',
                                )}
                            >
                                {reason(item, today)}
                            </span>
                        </Link>
                        <RecoveryAction row={item} today={today} />
                    </li>
                ))}
            </ol>
        </Panel>
    );
}
