import { Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    ChevronDown,
    MessageCircle,
    MessagesSquare,
    Phone,
    Mail,
    MapPin,
    Video,
} from 'lucide-react';
import { useState } from 'react';
import { WidgetHeading } from '@/components/dashboard/panel';
import { STAGE_DOT } from '@/components/leads/stage-mark';
import { entryDate } from '@/data/leads';
import { useInitials } from '@/hooks/use-initials';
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
    unscheduled: number;
    revisits: number;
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
    const showTasks = can('tasks', 'view');
    const [expanded, setExpanded] = useState(false);
    const visible = expanded ? queue.items : queue.items.slice(0, PREVIEW_SIZE);
    const more = queue.items.length - PREVIEW_SIZE;

    return (
        <section
            id="follow-up"
            aria-label="Follow-up tim"
            className="@container min-w-0 scroll-mt-4 overflow-hidden rounded-xl border border-border bg-card p-4 pb-0 shadow-lift"
        >
            <header className="flex min-h-9 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border pb-2.5">
                <WidgetHeading icon={MessagesSquare}>
                    Follow-up tim
                </WidgetHeading>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    {(['late', 'today'] as const).map((tab) => {
                        const late = tab === 'late';
                        const count = late ? queue.overdue : queue.today;

                        if (!count) {
                            return null;
                        }

                        const label = `${count} ${late ? 'terlambat' : 'hari ini'}`;
                        const style = cn(
                            'inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 @min-[24rem]:px-2',
                            late
                                ? 'bg-destructive-soft text-destructive'
                                : 'bg-primary-soft text-primary-deep',
                        );

                        return showTasks ? (
                            <Link
                                key={tab}
                                className={cn(style, 'hover:underline')}
                                href={tasks({
                                    query: {
                                        agenda: tab,
                                        kind: 'followup',
                                        view: 'daftar',
                                        scope: 'team',
                                    },
                                })}
                            >
                                {label}
                                <ArrowUpRight
                                    className="hidden size-3.5 @min-[24rem]:block"
                                    aria-hidden
                                />
                            </Link>
                        ) : (
                            <span key={tab} className={style}>
                                {label}
                            </span>
                        );
                    })}
                </div>
            </header>
            <ul id="follow-up-list" className="divide-y divide-border">
                {visible.map((item) => (
                    <li key={item.id}>
                        <Row item={item} />
                    </li>
                ))}
            </ul>
            {(more > 0 || showTasks) && (
                <footer className="-mx-4 flex flex-wrap items-center justify-between gap-x-3 border-t border-border bg-neutral-soft/55 px-4 py-2 text-xs font-bold text-primary-deep @min-[22rem]:text-[0.8438rem]">
                    {more > 0 && (
                        <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls="follow-up-list"
                            onClick={() => setExpanded(!expanded)}
                            className="inline-flex min-h-8 items-center gap-1 rounded hover:underline"
                        >
                            {expanded
                                ? 'Lebih sedikit'
                                : `Tampilkan ${more} lagi`}
                            <ChevronDown
                                className={cn(
                                    'size-4',
                                    expanded && 'rotate-180',
                                )}
                                aria-hidden
                            />
                        </button>
                    )}
                    {showTasks && (
                        <Link
                            className="ml-auto inline-flex min-h-8 items-center gap-1 hover:underline"
                            href={tasks({
                                query: {
                                    kind: 'followup',
                                    scope: 'team',
                                    view: 'papan',
                                },
                            })}
                        >
                            Semua follow-up{' '}
                            <ArrowUpRight className="size-4" aria-hidden />
                        </Link>
                    )}
                    {expanded && queue.rest > 0 && (
                        <p className="w-full text-xs font-medium text-muted-foreground">
                            {queue.rest} follow-up lainnya belum ditampilkan.
                        </p>
                    )}
                </footer>
            )}
        </section>
    );
}

function Row({ item }: { item: FollowUp }) {
    const Icon = VIA[item.via as keyof typeof VIA] ?? MessageCircle;
    const late = item.daysLate > 0;
    const initials = useInitials();
    const [day, ...month] = entryDate(item.on).split(' ');

    return (
        <Link
            href={leadShow(item.leadId)}
            className="group -mx-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md px-2 py-2 transition-colors hover:bg-neutral-soft/60 @min-[24rem]:grid-cols-[2.875rem_minmax(0,1fr)_auto]"
        >
            <time
                dateTime={item.on}
                className="hidden overflow-hidden rounded-md border border-border text-center @min-[24rem]:row-span-3 @min-[24rem]:block"
                data-numeric
            >
                <span className="block bg-neutral-soft py-0.5 text-[0.6875rem] font-bold text-secondary-foreground">
                    {month.join(' ')}
                </span>
                <span className="block py-0.5 text-lg font-extrabold tracking-tight">
                    {day}
                </span>
            </time>
            <span className="line-clamp-2 text-sm leading-snug font-extrabold tracking-[-0.01em] wrap-anywhere group-hover:text-primary-deep">
                {item.company}
            </span>
            <span
                className={cn(
                    'inline-flex items-center gap-1.5 justify-self-end text-xs font-bold whitespace-nowrap',
                    late ? 'text-destructive' : 'text-primary-deep',
                )}
            >
                <span
                    className={cn(
                        'size-1.5 rounded-full',
                        late ? 'bg-destructive' : 'bg-primary',
                    )}
                    aria-hidden
                />
                {late ? `Telat ${item.daysLate} hari` : 'Hari ini'}
            </span>
            {item.note && (
                <span
                    className="col-span-2 truncate text-xs text-secondary-foreground"
                    title={item.note}
                >
                    {item.note}
                </span>
            )}
            <span className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                <time
                    dateTime={item.on}
                    className="font-semibold @min-[24rem]:hidden"
                >
                    {entryDate(item.on)} ·
                </time>
                <Icon className="size-3.5 shrink-0" aria-hidden />
                {item.via}
                <span
                    className={cn(
                        'ml-1 size-1.5 shrink-0 rounded-full',
                        STAGE_DOT[item.stage] ?? 'bg-neutral-soft',
                    )}
                    aria-hidden
                />
                {item.stageLabel}
                <span className="ml-auto inline-flex min-w-0 items-center gap-1.5 font-semibold">
                    {item.owner && (
                        <span
                            className="grid size-5 shrink-0 place-items-center rounded-full bg-primary-soft text-[0.6875rem] font-bold text-primary-deep"
                            aria-hidden
                        >
                            {initials(item.owner)}
                        </span>
                    )}
                    <span className="truncate">
                        {item.owner || 'Belum ditugaskan'}
                    </span>
                </span>
            </span>
        </Link>
    );
}
