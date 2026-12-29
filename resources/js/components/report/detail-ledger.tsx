import {
    ArrowUpRight,
    CircleCheck,
    CircleDashed,
    Clock3,
    UserRound,
} from 'lucide-react';
import { ChannelIcon } from '@/components/leads/channel-icon';
import type { Priority } from '@/components/report/recovery-priority';
import { nf } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import type { Figure } from '@/components/report/report-trend';
import { CHANNEL_LABELS } from '@/data/dashboard';
import type { ChannelKey } from '@/data/dashboard';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';
import { show as showContent } from '@/routes/content';
import { show as showLead } from '@/routes/leads';

export type Row = {
    id: number;
    name: string;
    channels: Record<string, string>;
    owner: string;
    date: string;
    status: string;
    taskId?: number;
    via?: string;
    done?: boolean;
    actor?: string | null;
    completed?: string | null;
    outcome?: string | null;
    stage?: string;
    stageDays?: number;
    reason?: string | null;
    closed?: string | null;
    revisitOn?: string | null;
    lastContact?: string | null;
    eventId?: number;
    compliance?: string;
    change?: string | null;
    contactVia?: string | null;
    priority?: Priority;
    recoveryOwner?: string;
    activityOwner?: string;
    milestone?: string;
    observedThrough?: string;
    contacted?: string | null;
    reopened?: string | null;
    closures?: string[];
    history?: {
        id: number;
        date: string;
        label: string;
        actor: string | null;
    }[];
    service?: string;
    signed?: string | null;
    days?: number | null;
    duration?: number;
    value?: number;
    published?: string | null;
    late?: boolean;
    state?: 'published' | 'late' | 'upcoming';
    delay?: number | null;
};

const dateFormat = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});
export const date = (value: string) => dateFormat.format(asDate(value));

type Metric = Figure['key'];
const headings: Record<Metric, string> = {
    leads: 'Masuk',
    signed: 'Deal / Aktif',
    conversion: 'Konversi',
    value: 'Estimasi',
    planned: 'Tayang',
    published: 'Tayang',
    upcoming: 'Jadwal',
    late: 'Terlambat',
};

export function Source({ row }: { row: Row }) {
    const recorded = row.activityOwner ?? row.recoveryOwner;
    const attribution = row.activityOwner
        ? row.compliance
            ? 'PJ jadwal'
            : 'PJ kontak'
        : 'PJ awal';

    return (
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs wrap-anywhere text-secondary-foreground max-md:mt-1 md:flex-col md:items-start">
            {Object.entries(row.channels).map(([key, label]) => (
                <span
                    key={key}
                    className="inline-flex max-w-full items-center gap-1.5 font-medium md:text-[0.8438rem]"
                >
                    {Object.hasOwn(CHANNEL_LABELS, key) && (
                        <ChannelIcon
                            channel={key as ChannelKey}
                            className="text-secondary-foreground"
                        />
                    )}
                    {label}
                </span>
            ))}
            <span className="inline-flex max-w-full items-center gap-1 text-muted-foreground">
                <UserRound
                    aria-hidden
                    className="size-3.5 shrink-0 md:hidden"
                />
                {recorded && recorded !== row.owner ? (
                    <span>
                        {attribution} {recorded}
                        <span className="block">PJ kini {row.owner}</span>
                    </span>
                ) : (
                    <>
                        <span className="sr-only">PJ </span>
                        {row.owner}
                    </>
                )}
            </span>
        </span>
    );
}

function Status({ row, metric }: { row: Row; metric: Metric }) {
    if (row.eventId !== undefined) {
        return (
            <span className="block text-xs wrap-anywhere max-md:text-right md:text-[0.8438rem]">
                <strong>{row.compliance ?? row.outcome}</strong>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                    {row.compliance ? (row.outcome ?? row.change) : row.via}
                </span>
            </span>
        );
    }

    if (row.closed !== undefined) {
        return (
            <span className="block text-xs wrap-anywhere max-md:text-right md:text-[0.8438rem]">
                <strong>{row.reason}</strong>
                <span className="block text-xs text-muted-foreground">
                    {row.stage}
                </span>
            </span>
        );
    }

    const done =
        row.done ||
        row.state === 'published' ||
        row.status === 'Deal' ||
        row.status === 'Client aktif';
    const Icon = row.late ? Clock3 : done ? CircleCheck : CircleDashed;
    let hint;

    if (row.taskId !== undefined) {
        hint = row.outcome;
    } else if (row.stageDays !== undefined) {
        hint = [row.reason, nf.format(row.stageDays) + ' hari di ' + row.stage]
            .filter(Boolean)
            .join(' · ');
    } else if (metric === 'planned') {
        hint = row.late
            ? 'Terlambat'
            : done
              ? 'Sudah tayang'
              : 'Menunggu tayang';
    } else if (
        row.duration === undefined &&
        (metric === 'value' || metric === 'leads')
    ) {
        hint = row.signed ? 'Berhasil' : 'Belum konversi';
    }

    return (
        <span className="block min-w-0 text-xs wrap-anywhere max-md:text-right md:text-[0.8438rem]">
            <span
                className={cn(
                    'flex items-center gap-1.5 font-semibold max-md:justify-end max-md:leading-5',
                    done && 'text-primary-deep',
                )}
            >
                <Icon
                    className={cn(
                        'size-3.5 shrink-0',
                        row.late
                            ? 'text-destructive'
                            : done
                              ? 'text-primary'
                              : 'text-muted-foreground',
                    )}
                    aria-hidden
                />
                {row.status}
            </span>
            {hint && (
                <span
                    className={cn(
                        'mt-0.5 block text-xs',
                        row.late
                            ? 'font-semibold text-destructive'
                            : 'text-muted-foreground',
                    )}
                >
                    {hint}
                </span>
            )}
        </span>
    );
}

function Result({
    row,
    metric,
    duration,
}: {
    row: Row;
    metric: Metric;
    duration?: string;
}) {
    if (row.eventId !== undefined) {
        return (
            <span className="block text-right text-xs wrap-anywhere tabular-nums max-md:mt-1 md:text-[0.8438rem]">
                <strong className="block">
                    <span className="md:sr-only">
                        {row.compliance ? 'Jatuh tempo ' : 'Kontak '}
                    </span>
                    {date(row.date)}
                </strong>
                <span className="block text-xs text-muted-foreground">
                    {row.compliance
                        ? row.contacted &&
                          'Kontak ' +
                              date(row.contacted) +
                              (row.via ? ' · ' + row.via : '')
                        : row.revisitOn
                          ? 'Jatuh tempo ' + date(row.revisitOn)
                          : 'Tanpa jadwal'}
                </span>
            </span>
        );
    }

    if (row.closed !== undefined) {
        return (
            <span className="block text-right text-xs wrap-anywhere tabular-nums max-md:mt-1 md:text-[0.8438rem]">
                <span className="block text-xs text-muted-foreground md:hidden">
                    Masuk {date(row.date)}
                </span>
                <span className="block font-semibold">
                    <span className="md:sr-only">Ditutup </span>
                    {row.closed ? date(row.closed) : '—'}
                </span>
                <span
                    className="block text-xs text-muted-foreground"
                    title={format('value', row.value ?? 0, true)}
                >
                    {format('value', row.value ?? 0)}
                </span>
            </span>
        );
    }

    if (row.taskId !== undefined) {
        return (
            <span className="block text-right text-xs wrap-anywhere tabular-nums md:text-[0.8438rem]">
                <span className="block font-semibold">
                    <span className="md:sr-only">Jadwal </span>
                    {date(row.date)}
                </span>
                <span className="block text-xs text-muted-foreground">
                    {row.via}
                </span>
            </span>
        );
    }

    if (row.duration !== undefined) {
        return (
            <span className="block text-right text-xs tabular-nums md:text-[0.8438rem]">
                <span className="block text-muted-foreground md:hidden">
                    Masuk {date(row.date)}
                </span>
                <strong>{nf.format(row.duration)} hari</strong>
                {duration === 'closing' && row.signed && (
                    <span className="block text-xs text-muted-foreground">
                        {date(row.signed)}
                    </span>
                )}
            </span>
        );
    }

    const timing = metric === 'conversion' || metric === 'signed';
    const sameDay = timing && row.days === 0;
    let result;

    if (timing) {
        result = row.signed ? date(row.signed) : '—';
    } else if (metric === 'leads' || metric === 'upcoming') {
        result = date(row.date);
    } else if (metric === 'value') {
        result = (
            <span title={format('value', row.value ?? 0, true)}>
                {format('value', row.value ?? 0)}
            </span>
        );
    } else if (metric === 'late' && row.delay != null) {
        result = nf.format(row.delay) + ' hari';
    } else {
        result = row.published ? date(row.published) : '—';
    }

    return (
        <span className="block min-w-0 text-right text-xs font-semibold wrap-anywhere tabular-nums max-md:mt-0.5 md:text-[0.8438rem]">
            {timing && (
                <span className="block font-normal text-muted-foreground md:hidden">
                    Masuk {date(row.date)}
                </span>
            )}
            <span
                className={cn(
                    (sameDay || (timing && !row.signed)) && 'max-md:hidden',
                    row.late && 'text-destructive',
                )}
            >
                <span className="md:sr-only">{headings[metric]} </span>
                {result}
            </span>
            {timing && row.days != null && (
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    {sameDay ? (
                        <>
                            <span className="font-medium text-secondary-foreground md:hidden">
                                Konversi hari itu
                            </span>
                            <span className="hidden md:inline">
                                Hari yang sama
                            </span>
                        </>
                    ) : (
                        nf.format(row.days) + ' hari'
                    )}
                </span>
            )}
        </span>
    );
}

export function DetailLedger({
    rows,
    metric,
    duration,
    content,
}: {
    rows: Row[];
    duration?: string;
    metric: Metric;
    content: boolean;
}) {
    const followUp = rows[0]?.taskId !== undefined;
    const activity = rows[0]?.eventId !== undefined;
    const schedules = !!rows[0]?.compliance;
    const loss = rows[0]?.closed !== undefined;
    const timing =
        loss || !!duration || metric === 'conversion' || metric === 'signed';
    const columns = cn(
        'gap-x-4 px-4 sm:px-6 md:items-baseline',
        timing
            ? 'md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_6.5rem_1rem]'
            : 'md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(6.5rem,0.85fr)_1rem]',
    );

    return (
        <>
            <div
                className={cn(
                    columns,
                    'sticky top-0 z-10 hidden border-b bg-neutral-soft py-2.5 text-[0.6875rem] font-bold tracking-[0.06em] text-secondary-foreground uppercase md:grid',
                )}
            >
                <span>{content ? 'Konten' : 'Perusahaan'}</span>
                <span>Channel / PJ</span>
                <span>
                    {activity
                        ? schedules
                            ? 'Kepatuhan / hasil'
                            : 'Hasil / cara'
                        : loss
                          ? 'Alasan / tahap'
                          : followUp
                            ? 'Hasil'
                            : content
                              ? 'Status'
                              : 'Tahap kini'}
                </span>
                {timing && <span className="text-right">Masuk</span>}
                <span className="text-right">
                    {activity
                        ? schedules
                            ? 'Jatuh tempo'
                            : 'Kontak'
                        : loss
                          ? 'Ditutup / Est.'
                          : followUp
                            ? 'Jadwal'
                            : duration
                              ? 'Durasi'
                              : headings[metric]}
                </span>
            </div>
            <ul className="divide-y divide-border">
                {rows.map((row) => (
                    <li key={row.eventId ?? row.taskId ?? row.id}>
                        <a
                            href={
                                content
                                    ? showContent.url(row.id)
                                    : showLead.url(row.id)
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                                columns,
                                'group grid scroll-mt-11 grid-cols-[minmax(0,1fr)_fit-content(45%)] items-start py-3.5 text-[0.8438rem] hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary max-md:gap-x-2',
                            )}
                        >
                            <span className="min-w-0 md:contents">
                                <span className="block min-w-0 wrap-anywhere">
                                    <strong className="flex items-start gap-1 group-hover:text-primary-deep">
                                        {row.name}
                                        <ArrowUpRight
                                            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground md:hidden"
                                            aria-hidden
                                        />
                                    </strong>
                                    {metric !== 'upcoming' && (
                                        <span className="mt-0.5 block text-xs text-muted-foreground">
                                            {content
                                                ? 'Jadwal ' + date(row.date)
                                                : row.service}
                                        </span>
                                    )}
                                </span>
                                <Source row={row} />
                            </span>
                            <span className="min-w-0 md:contents">
                                <span className="block min-w-0 wrap-anywhere">
                                    <Status row={row} metric={metric} />
                                    {followUp &&
                                        (row.completed || row.actor) && (
                                            <span className="mt-0.5 block text-xs text-muted-foreground max-md:text-right">
                                                {[
                                                    row.completed &&
                                                        date(row.completed),
                                                    row.actor &&
                                                        'oleh ' + row.actor,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' ')}
                                            </span>
                                        )}
                                </span>
                                {timing && (
                                    <span className="hidden text-right text-secondary-foreground tabular-nums md:block">
                                        <span className="sr-only">Masuk </span>
                                        {date(row.date)}
                                    </span>
                                )}
                                <Result
                                    row={row}
                                    metric={metric}
                                    duration={duration}
                                />
                            </span>
                            <ArrowUpRight
                                className="hidden size-4 self-center text-muted-foreground group-hover:text-primary-deep md:block"
                                aria-hidden
                            />
                            <span className="sr-only">
                                Buka detail di tab baru
                            </span>
                        </a>
                    </li>
                ))}
            </ul>
        </>
    );
}
