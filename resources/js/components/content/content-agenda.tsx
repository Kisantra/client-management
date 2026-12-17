import { Link } from '@inertiajs/react';
import type { InertiaLinkProps } from '@inertiajs/react';
import { ChevronRight, GripVertical } from 'lucide-react';
import { ChannelMarks } from '@/components/content/channel-marks';
import { CommentBadge } from '@/components/content/comment-badge';
import {
    LateMark,
    STATUS_DOT,
    StatusPill,
} from '@/components/content/status-mark';
import type { CalendarDrag } from '@/components/content/use-calendar-drag';
import type { ContentRow, SpecialDay } from '@/data/content';
import { dayLabel, timeLabel } from '@/data/content';
import { CHANNEL_LABELS } from '@/data/dashboard';
import { cn } from '@/lib/utils';

/**
 * The month as a list, grouped by day: what the calendar shows in cells,
 * stacked. The phone's only view, and the desktop's "Daftar".
 */
type Href = NonNullable<InertiaLinkProps['href']>;

export function ContentAgenda({
    drag,
    items,
    today,
    hrefFor,
    specialDays,
}: {
    drag: CalendarDrag;
    items: ContentRow[];
    today: string;
    /** The calendar with this piece's panel open. */
    hrefFor: (id: number) => Href;
    /** Key dates of the month, keyed by date. */
    specialDays: Record<string, SpecialDay[]>;
}) {
    const days = new Map<string, ContentRow[]>();

    for (const item of items) {
        days.set(item.scheduledFor, [
            ...(days.get(item.scheduledFor) ?? []),
            item,
        ]);
    }

    /* A key date is worth a line even when nothing is scheduled on it — on a
       phone this list is the whole calendar, and a plan that hides the SPT
       deadline invites silence in the week the audience needs it. */
    for (const date of Object.keys(specialDays)) {
        if (!days.has(date)) {
            days.set(date, []);
        }
    }

    const ordered = Array.from(days.entries()).sort(([a], [b]) =>
        a.localeCompare(b),
    );

    return (
        <ol className="flex flex-col gap-5">
            {ordered.map(([date, rows]) => {
                const isToday = date === today;

                return (
                    <li key={date}>
                        <h3 className="mb-1 flex items-center gap-2.5 text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground uppercase">
                            <span
                                className={cn(isToday && 'text-primary-deep')}
                            >
                                {dayLabel(date)}
                            </span>
                            {(specialDays[date] ?? []).map((day) => (
                                <span
                                    key={day.name}
                                    title={
                                        day.note
                                            ? `${day.name} — ${day.note}`
                                            : day.name
                                    }
                                    className={cn(
                                        'max-w-full min-w-0 truncate rounded-full px-1.5 py-px text-[0.6875rem] font-bold tracking-normal normal-case',
                                        day.kind === 'libur'
                                            ? 'bg-info-soft text-info'
                                            : 'bg-primary-soft/70 text-primary-deep',
                                    )}
                                >
                                    {day.name}
                                </span>
                            ))}
                            {isToday ? (
                                <span className="rounded-full bg-primary px-1.5 py-px text-[0.6875rem] font-extrabold text-primary-foreground">
                                    Hari ini
                                </span>
                            ) : null}
                            <span
                                className="h-px flex-1 bg-border"
                                aria-hidden
                            />
                        </h3>

                        <ul className="flex flex-col gap-1.5">
                            {rows.map((item) => (
                                <li key={item.id}>
                                    <AgendaRow
                                        drag={drag}
                                        item={item}
                                        href={hrefFor(item.id)}
                                    />
                                </li>
                            ))}
                        </ul>
                    </li>
                );
            })}
        </ol>
    );
}

function AgendaRow({
    item,
    href,
    drag,
}: {
    item: ContentRow;
    href: Href;
    drag: CalendarDrag;
}) {
    return (
        <Link
            href={href}
            only={['selected', 'commentActivity']}
            preserveState
            preserveScroll
            draggable={false}
            onPointerDown={(event) => drag.start(event, item, true)}
            onClickCapture={drag.preventClick}
            data-agenda-item={item.id}
            className={cn(
                '-mx-2 flex items-center gap-2 rounded-md px-2 py-2.5 transition-colors hover:bg-neutral-soft sm:gap-3',
                item.late && 'bg-destructive-soft/60 hover:bg-destructive-soft',
                !!item.discussion?.unread.length &&
                    'bg-primary-soft/60 ring-1 ring-primary/35 ring-inset hover:bg-primary-soft',
                drag.enabled && 'select-none',
                drag.pending?.id === item.id && 'opacity-60',
            )}
        >
            {drag.enabled && (
                <span
                    data-calendar-grip
                    aria-hidden
                    className="-my-2.5 -mr-2 -ml-2 grid h-12 w-8 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground [-webkit-touch-callout:none]"
                >
                    <GripVertical className="size-4" />
                </span>
            )}
            <span
                className={cn(
                    'size-2.5 shrink-0 rounded-full',
                    STATUS_DOT[item.status],
                )}
                aria-hidden
            />

            {/* A day read as a list is a running order, so the hour leads it.
                The slot holds its width either way, so titles stay aligned. */}
            <span
                className={cn(
                    'w-11 shrink-0 text-xs font-bold tabular-nums',
                    item.scheduledTime
                        ? 'text-secondary-foreground'
                        : 'text-muted-foreground',
                )}
                data-numeric
            >
                {timeLabel(item.scheduledTime) ?? '—'}
            </span>

            <span className="@container min-w-0 flex-1">
                <span className="line-clamp-2 text-[0.8438rem] leading-snug font-bold wrap-anywhere">
                    {item.title}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    {/* One channel is worth naming; a set of them is already
                        said by its marks, and the words would crowd the row. */}
                    <span className="inline-flex items-center gap-1">
                        <ChannelMarks channels={item.channels} />
                        {item.channels.length === 1
                            ? CHANNEL_LABELS[item.channels[0]]
                            : null}
                    </span>
                    <span aria-hidden>·</span>
                    <span>{item.typeLabel}</span>
                    <span aria-hidden>·</span>
                    <span>{item.owner ?? 'Belum ada PJ'}</span>
                    {item.leads ? (
                        <>
                            <span aria-hidden>·</span>
                            <span
                                className="font-semibold text-secondary-foreground"
                                data-numeric
                            >
                                {item.leads} lead
                            </span>
                        </>
                    ) : null}
                    {item.stuck && !item.late ? (
                        <>
                            <span aria-hidden>·</span>
                            <span className="font-semibold text-destructive">
                                tertahan {item.daysInStatus} hari
                            </span>
                        </>
                    ) : null}
                </span>
                {(item.discussion || item.late) && (
                    <span
                        className={cn(
                            'mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground',
                            !item.discussion && 'sm:hidden',
                        )}
                    >
                        <CommentBadge discussion={item.discussion} />
                        {item.late && (
                            <span className="inline-flex sm:hidden">
                                <LateMark days={item.daysLate} />
                            </span>
                        )}
                    </span>
                )}
            </span>

            <span className="hidden shrink-0 sm:block">
                {item.late ? (
                    <LateMark days={item.daysLate} />
                ) : (
                    <StatusPill status={item.status} />
                )}
            </span>
            <ChevronRight
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={2}
                aria-hidden
            />
        </Link>
    );
}
