import { Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    ChevronDown,
    MessageCircle,
    Phone,
    Mail,
    MapPin,
    Video,
} from 'lucide-react';
import { useState } from 'react';
import { Panel } from '@/components/dashboard/panel';
import { STAGE_DOT } from '@/components/leads/stage-mark';
import { entryDate } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { tasks } from '@/routes';
import { show as leadShow } from '@/routes/leads';

/** One conversation the team owes, and how late it already is. */
export type FollowUp = {
    id: number;
    company: string;
    leadId: number;
    stage: string;
    stageLabel: string;
    owner: string | null;
    via: string;
    note: string | null;
    on: string;
    /** Zero on the day it is due; anything more is a promise already broken. */
    daysLate: number;
};

export type FollowUpQueue = {
    items: FollowUp[];
    overdue: number;
    today: number;
    /** How many more are owed beyond the ones shown. */
    rest: number;
};

const VIA = {
    WhatsApp: MessageCircle,
    Telepon: Phone,
    Email: Mail,
    Kunjungan: MapPin,
    'Meeting online': Video,
} as const;

const PREVIEW_SIZE = 3;

export function FollowUps({ queue }: { queue: FollowUpQueue }) {
    const can = usePermissions();
    const [expanded, setExpanded] = useState(false);

    const visible = expanded ? queue.items : queue.items.slice(0, PREVIEW_SIZE);
    const more = queue.items.length - PREVIEW_SIZE;

    return (
        <Panel
            id="follow-up"
            title="Follow-up tim"
            className="@container scroll-mt-4 p-4 sm:p-5"
            bodyClassName="-my-2"
        >
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                {(['late', 'today'] as const).map((tab) => {
                    const late = tab === 'late';
                    const count = late ? queue.overdue : queue.today;

                    if (!count) {
                        return null;
                    }

                    const text = `${count} ${late ? 'terlambat' : 'hari ini'}`;
                    const style = cn(
                        'inline-flex min-h-8 items-center gap-1 rounded-md px-2.5',
                        late
                            ? 'bg-destructive-soft text-destructive'
                            : 'bg-primary-soft text-primary-deep',
                    );

                    return can('tasks', 'view') ? (
                        <Link
                            key={tab}
                            className={cn(style, 'hover:underline')}
                            href={tasks({
                                query: {
                                    agenda: tab,
                                    kind: 'followup',
                                    view: 'daftar',
                                },
                            })}
                        >
                            {text}
                            <ArrowUpRight className="size-3.5" aria-hidden />
                        </Link>
                    ) : (
                        <span key={tab} className={style}>
                            {text}
                        </span>
                    );
                })}
            </div>
            <ul className="mt-2 divide-y divide-border">
                {visible.map((item) => (
                    <li key={item.id}>
                        <Row item={item} />
                    </li>
                ))}
            </ul>
            {more > 0 && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                    className="flex min-h-9 items-center gap-1 rounded text-xs font-bold text-primary-deep hover:underline"
                >
                    {expanded
                        ? 'Tampilkan lebih sedikit'
                        : `Tampilkan ${more} lagi`}
                    <ChevronDown
                        className={cn('size-4', expanded && 'rotate-180')}
                        aria-hidden
                    />
                </button>
            )}
            {expanded && queue.rest > 0 && (
                <p className="text-xs text-muted-foreground">
                    {queue.rest} follow-up lainnya belum ditampilkan.
                </p>
            )}
        </Panel>
    );
}

/**
 * One row, and the way to the lead it belongs to.
 *
 * A real link rather than a click handler on a div, so it keeps middle-click,
 * open-in-a-new-tab, the app's focus ring, and an announced destination.
 */
function Row({ item }: { item: FollowUp }) {
    const Icon = VIA[item.via as keyof typeof VIA] ?? MessageCircle;
    const late = item.daysLate > 0;

    return (
        <Link
            href={leadShow(item.leadId)}
            className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-md px-2 py-3 transition-colors hover:bg-neutral-soft @min-[26rem]:grid-cols-[4.5rem_minmax(0,1fr)_auto]"
        >
            <span className="col-span-2 row-start-2 flex flex-wrap items-center gap-2 self-center @min-[26rem]:col-span-1 @min-[26rem]:row-start-1 @min-[26rem]:block">
                <span
                    className={cn(
                        'block text-xs leading-tight font-semibold @min-[26rem]:text-[0.8438rem]',
                        late ? 'text-destructive' : 'text-foreground',
                    )}
                    data-numeric
                >
                    {entryDate(item.on)}
                </span>
                <span className="mt-0.5 flex items-center gap-1 text-[0.6875rem] text-muted-foreground">
                    <Icon
                        className="size-3 shrink-0"
                        strokeWidth={2.5}
                        aria-hidden
                    />
                    {item.via}
                </span>
            </span>

            <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[0.8438rem] leading-snug font-bold wrap-anywhere">
                    {item.company}
                </span>

                {item.note ? (
                    <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {item.note}
                    </span>
                ) : null}

                <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                    {/* The dot map is a plain constant; StageMark itself
                        reads the pipeline out of shared props the dashboard is
                        not given, and took the page down with it. The label is
                        on the row already. */}
                    <span
                        className={cn(
                            'size-1.5 shrink-0 rounded-full',
                            STAGE_DOT[item.stage] ?? 'bg-neutral-soft',
                        )}
                        aria-hidden
                    />
                    <span>{item.stageLabel}</span>
                    {item.owner ? (
                        <>
                            <span aria-hidden>·</span>
                            <span className="truncate">{item.owner}</span>
                        </>
                    ) : null}
                </span>
            </span>

            {late ? (
                <span className="mt-px shrink-0 rounded-full bg-destructive-soft px-2.5 py-1 text-[0.6875rem] font-bold whitespace-nowrap text-destructive">
                    Telat {item.daysLate} hari
                </span>
            ) : (
                <span className="mt-px shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[0.6875rem] font-extrabold whitespace-nowrap text-primary-deep">
                    Hari ini
                </span>
            )}
        </Link>
    );
}
