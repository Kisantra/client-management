import { Link } from '@inertiajs/react';
import type { InertiaLinkProps } from '@inertiajs/react';
import { GripVertical, MessageCircle, Plus } from 'lucide-react';
import { createPortal } from 'react-dom';
import { ChannelMarks, channelNames } from '@/components/content/channel-marks';
import { CHANNEL_TONE } from '@/components/content/channel-tone';
import { CommentBadge } from '@/components/content/comment-badge';
import { ContentAgenda } from '@/components/content/content-agenda';
import { STATUS_DOT } from '@/components/content/status-mark';
import { useCalendarDrag } from '@/components/content/use-calendar-drag';
import type { CalendarDrag } from '@/components/content/use-calendar-drag';
import type { ContentMonth, ContentRow, SpecialDay } from '@/data/content';
import { dayLabel, shortDayLabel, timeLabel, toIso } from '@/data/content';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';

type Href = NonNullable<InertiaLinkProps['href']>;

/** Monday first: the team's week starts when the office does. */
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/** Chips a cell shows before it folds the rest behind "+N". */
const SHOWN = 3;

type Props = {
    month: ContentMonth;
    items: ContentRow[];
    /** Opens the form on the day that was clicked. */
    onAdd: (date: string) => void;
    /** The list, narrowed to one day, for a cell with more than it can show. */
    moreHref: (date: string) => Href;
    /** The calendar with this piece's panel open. */
    hrefFor: (id: number) => Href;
    /** Key dates of the month, keyed by date. */
    specialDays: Record<string, SpecialDay[]>;
};

/**
 * The month as a grid, one cell per day, each piece a chip in its status.
 *
 * Reading width only: seven columns of titles are unusable on a phone, where
 * the agenda takes over with the same facts stacked.
 */
export function ContentCalendar({
    month,
    items,
    onAdd,
    moreHref,
    hrefFor,
    specialDays,
}: Props) {
    const drag = useCalendarDrag(month.key);
    const first = asDate(month.start);
    const daysInMonth = asDate(month.end).getDate();
    // getDay() counts from Sunday; the grid counts from Monday.
    const lead = (first.getDay() + 6) % 7;

    const cells: (string | null)[] = Array<null>(lead).fill(null);

    for (let day = 1; day <= daysInMonth; day++) {
        cells.push(toIso(new Date(first.getFullYear(), first.getMonth(), day)));
    }

    while (cells.length % 7 !== 0) {
        cells.push(null);
    }

    const byDay = new Map<string, ContentRow[]>();

    const visible = drag.pending
        ? items.map((item) =>
              item.id === drag.pending?.id
                  ? { ...item, scheduledFor: drag.pending.date }
                  : item,
          )
        : items;

    for (const item of visible) {
        byDay.set(item.scheduledFor, [
            ...(byDay.get(item.scheduledFor) ?? []),
            item,
        ]);
    }

    return (
        <>
            <div
                className={cn(
                    'hidden overflow-hidden rounded-xl border border-border bg-card shadow-lift md:block',
                    drag.held &&
                        'cursor-grabbing select-none [&_a]:pointer-events-none [&_button]:pointer-events-none',
                )}
                aria-busy={!!drag.pending}
            >
                {drag.enabled && (
                    <p id="calendar-move-help" className="sr-only">
                        Tekan spasi untuk mengangkat kartu, tombol panah untuk
                        memilih tanggal, Enter untuk memindahkan, atau Escape
                        untuk membatalkan.
                    </p>
                )}
                <div className="sr-only" role="status">
                    {drag.held?.mode === 'keyboard' &&
                        drag.over &&
                        `${drag.held.item.title}, ${dayLabel(drag.over)}`}
                </div>
                <div
                    className="grid grid-cols-7 border-b border-border"
                    aria-hidden
                >
                    {WEEKDAYS.map((name, index) => (
                        <div
                            key={name}
                            className={cn(
                                'px-2 py-2 text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground uppercase',
                                index >= 5 && 'bg-neutral-soft/40',
                            )}
                        >
                            {name}
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7" role="list">
                    {cells.map((date, index) =>
                        date === null ? (
                            <div
                                key={`pad-${index}`}
                                className="min-h-[7.5rem] border-r border-b border-border bg-neutral-soft/30 [&:nth-child(7n)]:border-r-0"
                                aria-hidden
                            />
                        ) : (
                            <DayCell
                                key={date}
                                drag={drag}
                                date={date}
                                today={month.today}
                                weekend={index % 7 >= 5}
                                items={byDay.get(date) ?? []}
                                specialDays={specialDays[date] ?? []}
                                onAdd={onAdd}
                                moreHref={moreHref}
                                hrefFor={hrefFor}
                            />
                        ),
                    )}
                </div>
            </div>
            {items.length > 0 && (
                <section
                    className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-lift md:hidden"
                    aria-busy={!!drag.pending}
                >
                    <ContentAgenda
                        items={visible}
                        today={month.today}
                        hrefFor={hrefFor}
                        specialDays={specialDays}
                        drag={drag}
                    />
                </section>
            )}
            {drag.held &&
                drag.held.mode !== 'keyboard' &&
                createPortal(
                    <DragPreview drag={drag} cells={cells} month={month} />,
                    document.body,
                )}
        </>
    );
}

function DayCell({
    drag,
    date,
    today,
    weekend,
    items,
    specialDays,
    onAdd,
    moreHref,
    hrefFor,
}: {
    drag: CalendarDrag;
    date: string;
    today: string;
    weekend: boolean;
    items: ContentRow[];
    specialDays: SpecialDay[];
    onAdd: (date: string) => void;
    moreHref: (date: string) => Href;
    hrefFor: (id: number) => Href;
}) {
    const target = date === drag.over && date !== drag.held?.item.scheduledFor;
    const isToday = date === today;
    const past = date < today;
    const dayOff = specialDays.some((day) => day.kind === 'libur');
    // Keep the just-moved card visible even on a day with more than three items.
    const expanded = drag.pending?.date === date || !!drag.expanded[date];
    const shown = expanded ? items : items.slice(0, SHOWN);
    const rest = items.length - SHOWN;
    const hiddenUnread = expanded
        ? 0
        : items
              .slice(SHOWN)
              .reduce(
                  (count, item) =>
                      count + (item.discussion?.unread.length ?? 0),
                  0,
              );

    return (
        <div
            role="listitem"
            data-calendar-date={date}
            className={cn(
                'group/day flex min-h-[7.5rem] min-w-0 flex-col gap-1 border-r border-b border-border p-1.5 motion-safe:transition-colors [&:nth-child(7n)]:border-r-0',
                /*
                 | A day the team is off — the weekend, or a national holiday
                 | the key-date table knows about — carries the faintest wash
                 | of the alarm hue. Under 5%: about half the strength of
                 | Alarm Wash, so a late piece still lands on it as a bordered
                 | red card with red text and stays unmistakable. The ground is
                 | the only thing tinted; nothing an alarm uses is touched.
                 |
                 | The dark theme needs nearly twice the alpha for the same
                 | read. Measured on screen: 4.5% lifts a near-black cell by
                 | ten points of red, which the eye loses, where the same ten
                 | points taken off a near-white one are plain.
                 */
                !target &&
                    (weekend || dayOff) &&
                    'bg-destructive/[0.045] dark:bg-destructive/[0.08]',
                target && 'bg-primary-soft ring-2 ring-primary ring-inset',
            )}
        >
            <div className="flex items-center justify-between">
                <span
                    className={cn(
                        'grid size-6 place-items-center rounded-full text-xs font-bold',
                        isToday || target
                            ? 'bg-primary text-primary-foreground'
                            : dayOff
                              ? 'text-info'
                              : past
                                ? 'text-muted-foreground'
                                : 'text-secondary-foreground',
                    )}
                    data-numeric
                >
                    {asDate(date).getDate()}
                    {isToday ? (
                        <span className="sr-only"> (hari ini)</span>
                    ) : null}
                </span>

                {/* Quiet until the cell is pointed at; always there for a keyboard. */}
                {drag.enabled && !drag.held && (
                    <button
                        type="button"
                        onClick={() => onAdd(date)}
                        className="grid size-6 place-items-center rounded-md text-muted-foreground opacity-0 transition-[opacity,background-color,color] group-hover/day:opacity-100 hover:bg-primary-soft hover:text-primary-deep focus-visible:opacity-100"
                    >
                        <Plus
                            className="size-3.5"
                            strokeWidth={2.5}
                            aria-hidden
                        />
                        <span className="sr-only">
                            Tambah konten pada {date}
                        </span>
                    </button>
                )}
            </div>

            {/* The day's own name, before the team's work on it. Slate for a
                national day, soft teal for a filing deadline; never red — a
                key date is a fact of the calendar, not an alarm. */}
            {specialDays.map((day) => (
                <p
                    key={day.name}
                    title={day.note ? `${day.name} — ${day.note}` : day.name}
                    className={cn(
                        'truncate rounded-sm px-1.5 py-1 text-[0.6875rem] leading-none font-semibold',
                        day.kind === 'libur'
                            ? 'bg-info-soft text-info'
                            : 'bg-primary-soft/70 text-primary-deep',
                    )}
                >
                    {day.name}
                </p>
            ))}

            {shown.map((item) => (
                <CalendarChip
                    key={item.id}
                    drag={drag}
                    item={item}
                    href={hrefFor(item.id)}
                />
            ))}

            {rest > 0 && (
                <div className="flex flex-wrap items-center justify-between text-[0.6875rem] font-bold">
                    <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => drag.toggleDay(date)}
                        className="inline-flex flex-wrap items-center gap-1.5 rounded-sm px-1.5 py-1 text-muted-foreground hover:bg-neutral-soft hover:text-primary-deep"
                    >
                        {expanded ? 'Ringkas' : `+${rest} lagi`}
                        {hiddenUnread > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-1.5 py-1 leading-none text-primary-foreground">
                                <MessageCircle className="size-3" aria-hidden />
                                {hiddenUnread}
                                <span className="sr-only"> komentar baru</span>
                            </span>
                        )}
                    </button>
                    {expanded && (
                        <Link
                            href={moreHref(date)}
                            className="px-1 py-1 text-primary-deep hover:underline"
                        >
                            Buka papan
                        </Link>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * One piece in a day cell.
 *
 * A cell is 150-odd pixels wide, so everything here fights for the title: the
 * channels are marks rather than words, and the status is a dot. A piece that
 * is live settles into its channel's tint; one still owed is a dashed card,
 * which is what separates the two in grey as well as in colour — the tints
 * are too close in value to carry a state by themselves.
 *
 * A piece on several channels takes the tint of the first: a card striped
 * three ways reads as decoration, and the marks beside it already say the
 * rest.
 */
function CalendarChip({
    item,
    href,
    drag,
}: {
    item: ContentRow;
    href: Href;
    drag: CalendarDrag;
}) {
    const tone = CHANNEL_TONE[item.channels[0] ?? 'instagram'];
    const published = item.status === 'published' && !item.late;
    const unread = item.discussion?.unread.length ?? 0;

    return (
        <Link
            href={href}
            only={['selected', 'commentActivity']}
            preserveState
            preserveScroll
            data-calendar-item={item.id}
            draggable={false}
            onPointerDown={(event) => drag.start(event, item)}
            onClickCapture={drag.preventClick}
            onKeyDown={(event) => drag.keyboard(event, item)}
            onBlur={() => {
                if (drag.held?.mode === 'keyboard') {
                    drag.cancel();
                }
            }}
            aria-describedby={drag.enabled ? 'calendar-move-help' : undefined}
            title={`${item.title} · ${channelNames(item.channels)} · ${item.typeLabel} · ${item.statusLabel}${item.late ? ` · telat ${item.daysLate} hari` : ''}`}
            className={cn(
                '@container flex min-w-0 flex-col gap-1.5 rounded-sm border p-1.5 text-[0.6875rem] leading-none font-bold transition-[background-color,border-color,box-shadow] outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                drag.enabled &&
                    'cursor-grab touch-none select-none [-webkit-touch-callout:none] active:cursor-grabbing',
                drag.held?.item.id === item.id && 'opacity-40',
                drag.pending?.id === item.id && 'opacity-60',
                item.late
                    ? 'border-destructive/25 bg-destructive-soft text-destructive hover:border-destructive/45'
                    : published
                      ? cn('border-transparent hover:shadow-lift', tone.filled)
                      : 'border-dashed border-muted-foreground/35 bg-card text-foreground hover:border-primary/50 hover:shadow-lift',
                unread > 0 &&
                    'border-solid border-primary/55 shadow-lift hover:border-primary',
            )}
        >
            <span className="flex min-w-0 items-center gap-1.5 @max-[7rem]:flex-wrap">
                {/* Off its own bed the marks have to carry the channels alone, so
                they take the channel's ink rather than the card's. */}
                <span className="flex shrink-0 items-center gap-0.5 @max-[7rem]:[&>:not(:first-child)]:hidden">
                    <ChannelMarks
                        channels={item.channels}
                        tinted={!published && !item.late}
                        max={2}
                    />
                </span>

                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {!unread && item.discussion && (
                    <span className="inline-flex @max-[7rem]:order-last @max-[7rem]:basis-full">
                        <CommentBadge discussion={item.discussion} />
                    </span>
                )}

                {/* Only what is still owed carries a status; late says it in red.
                Full-size, because the draft tone is pale enough that a smaller
                dot disappears into the card under it. */}
                {published || item.late ? null : (
                    <span
                        className={cn(
                            'size-2 shrink-0 rounded-full',
                            STATUS_DOT[item.status],
                        )}
                        aria-hidden
                    />
                )}
            </span>
            {unread > 0 && <CommentBadge discussion={item.discussion} />}
        </Link>
    );
}

/** The agenda has no empty dates, so offer the whole month while dragging. */
function DragPreview({
    drag,
    month,
    cells,
}: {
    drag: CalendarDrag;
    month: ContentMonth;
    cells: (string | null)[];
}) {
    const { held, over } = drag;

    if (!held) {
        return null;
    }

    const { item, mode } = held;
    const to = over && over !== item.scheduledFor ? over : null;
    const time = timeLabel(item.scheduledTime);

    if (mode === 'grid') {
        return (
            <div
                ref={(node) => drag.setGhost(node)}
                aria-hidden
                className="pointer-events-none fixed top-0 left-0 z-[80] w-56 rounded-lg border border-primary/50 bg-card px-3 py-2 shadow-lift-lg"
                style={{ transform: 'translate3d(-100%, -100%, 0)' }}
            >
                <div className="flex items-center gap-1.5 text-[0.8125rem] font-bold">
                    <ChannelMarks channels={item.channels} max={2} />
                    <span className="truncate">{item.title}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-primary-deep">
                    <GripVertical aria-hidden className="size-3.5" />
                    {to ? shortDayLabel(to) : 'Pilih tanggal lain'}
                    {time && (
                        <span className="ml-auto tabular-nums">{time}</span>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div
            aria-hidden
            className="fixed inset-0 z-[80] cursor-grabbing touch-none bg-foreground/20 select-none"
        >
            <div
                className={cn(
                    'absolute inset-x-3 mx-auto max-w-sm rounded-xl border border-border bg-card p-3 shadow-lift-lg',
                    mode === 'agenda-top' ? 'top-3' : 'bottom-3',
                )}
            >
                <p className="truncate text-sm font-bold">{item.title}</p>
                <p className="mt-1 mb-3 text-xs font-semibold text-primary-deep">
                    {to
                        ? `Lepas pada ${dayLabel(to)}`
                        : `Pilih tanggal · ${month.label}`}
                    {time && ` · ${time}`}
                </p>
                <div className="grid grid-cols-7 gap-0.5 text-center">
                    {WEEKDAYS.map((name) => (
                        <span
                            key={name}
                            className="pb-1 text-xs text-muted-foreground"
                        >
                            {name}
                        </span>
                    ))}
                    {cells.map((date, index) =>
                        date ? (
                            <span
                                key={date}
                                data-calendar-date={date}
                                className={cn(
                                    'grid h-[min(10dvh,2.5rem)] place-items-center rounded-md text-sm font-semibold tabular-nums',
                                    date === item.scheduledFor &&
                                        'bg-neutral-soft text-muted-foreground',
                                    date === to &&
                                        'bg-primary text-primary-foreground',
                                )}
                            >
                                {asDate(date).getDate()}
                            </span>
                        ) : (
                            <span key={index} />
                        ),
                    )}
                </div>
            </div>
        </div>
    );
}
