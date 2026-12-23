import {
    ArrowUpRight,
    CircleCheck,
    CircleDashed,
    Clock3,
    UserRound,
} from 'lucide-react';
import { ChannelIcon } from '@/components/leads/channel-icon';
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
    stage?: string;
    stageDays?: number;
    reason?: string | null;
    service?: string;
    signed?: string | null;
    days?: number | null;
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
const date = (value: string) => dateFormat.format(asDate(value));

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

function Source({ row }: { row: Row }) {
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
                <span className="sr-only">PJ </span>
                {row.owner}
            </span>
        </span>
    );
}

function Status({ row, metric }: { row: Row; metric: Metric }) {
    const done =
        row.state === 'published' ||
        row.status === 'Deal' ||
        row.status === 'Client aktif';
    const Icon = row.late ? Clock3 : done ? CircleCheck : CircleDashed;
    let hint;

    if (row.stageDays !== undefined) {
        hint = [row.reason, nf.format(row.stageDays) + ' hari di ' + row.stage]
            .filter(Boolean)
            .join(' · ');
    } else if (metric === 'planned') {
        hint = row.late
            ? 'Terlambat'
            : done
              ? 'Sudah tayang'
              : 'Menunggu tayang';
    } else if (metric === 'value' || metric === 'leads') {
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

function Result({ row, metric }: { row: Row; metric: Metric }) {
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
    content,
}: {
    rows: Row[];
    metric: Metric;
    content: boolean;
}) {
    const timing = metric === 'conversion' || metric === 'signed';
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
                <span>{content ? 'Status' : 'Tahap kini'}</span>
                {timing && <span className="text-right">Masuk</span>}
                <span className="text-right">{headings[metric]}</span>
            </div>
            <ul className="divide-y divide-border">
                {rows.map((row) => (
                    <li key={row.id}>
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
                                <Status row={row} metric={metric} />
                                {timing && (
                                    <span className="hidden text-right text-secondary-foreground tabular-nums md:block">
                                        <span className="sr-only">Masuk </span>
                                        {date(row.date)}
                                    </span>
                                )}
                                <Result row={row} metric={metric} />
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
