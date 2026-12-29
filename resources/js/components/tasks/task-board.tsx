import { Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    CalendarCheck2,
    CalendarClock,
    CalendarDays,
    CircleCheck,
    CircleDashed,
    CircleDot,
    ClipboardList,
    Ellipsis,
    FileText,
    GripVertical,
    ListRestart,
    MessageCircle,
    Pencil,
    Plus,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChannelMarks } from '@/components/content/channel-marks';
import { LeadOwner } from '@/components/leads/lead-owner';
import { ListPager } from '@/components/list-pager';
import { useTaskDrag } from '@/components/tasks/use-task-drag';
import { useTaskMove } from '@/components/tasks/use-task-move';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { kinds } from '@/data/agenda';
import type { AgendaItem, Progress, TaskColumn } from '@/data/agenda';
import { entryDate, longDate } from '@/data/leads';
import type { AgendaChange } from '@/hooks/use-agenda';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { show as contentShow } from '@/routes/content';
import { show as leadShow } from '@/routes/leads';

const stages = {
    todo: {
        Icon: CircleDashed,
        tone: 'text-secondary-foreground',
        count: 'bg-card text-secondary-foreground',
        empty: 'Belum ada tugas baru.',
    },
    doing: {
        Icon: CircleDot,
        tone: 'text-info',
        count: 'bg-info-soft text-info',
        empty: 'Belum ada tugas yang sedang dikerjakan.',
    },
    done: {
        Icon: CircleCheck,
        tone: 'text-primary',
        count: 'bg-primary-soft text-primary-deep',
        empty: 'Belum ada tugas selesai.',
    },
};

const sources = {
    content: { Icon: FileText, tone: 'text-info' },
    recovery: { Icon: ListRestart, tone: 'text-primary-deep' },
    followup: { Icon: MessageCircle, tone: 'text-primary-deep' },
    task: { Icon: ClipboardList, tone: 'text-secondary-foreground' },
};

type Props = {
    columns: TaskColumn[];
    today: string;
    go: AgendaChange;
    onEdit: (item: AgendaItem | null) => void;
};

function hrefFor(item: AgendaItem) {
    if (item.kind === 'content') {
        return contentShow(item.id);
    }

    return item.leadId ? leadShow(item.leadId) : null;
}

function CardMenu({
    item,
    columns,
    from,
    move,
    onEdit,
}: Pick<Props, 'columns' | 'onEdit'> & {
    item: AgendaItem;
    from: Progress;
    move: (item: AgendaItem, to: Progress) => void;
}) {
    const href = hrefFor(item);

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    data-menu
                    aria-label={`Opsi ${item.title}`}
                    className="absolute top-1.5 right-1.5 z-10 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-neutral-soft hover:text-foreground data-[state=open]:bg-neutral-soft"
                >
                    <Ellipsis className="size-[1.125rem]" aria-hidden />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48" data-menu>
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                    Pindahkan ke
                </DropdownMenuLabel>
                {columns
                    .filter((c) => c.key !== from)
                    .map((col) => {
                        const { Icon, tone } = stages[col.key];

                        return (
                            <DropdownMenuItem
                                key={col.key}
                                onSelect={() => move(item, col.key)}
                            >
                                <Icon className={tone} aria-hidden />
                                {col.label}
                            </DropdownMenuItem>
                        );
                    })}
                <DropdownMenuSeparator />
                {href ? (
                    <DropdownMenuItem asChild>
                        <Link href={href}>
                            <ArrowUpRight aria-hidden />
                            {item.kind === 'content'
                                ? 'Buka konten'
                                : 'Buka lead'}
                        </Link>
                    </DropdownMenuItem>
                ) : (
                    <DropdownMenuItem onSelect={() => onEdit(item)}>
                        <Pencil aria-hidden />
                        Edit tugas
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function Deadline({ item, today }: { item: AgendaItem; today: string }) {
    const late = !item.done && item.due < today;
    const isToday = item.due === today;
    const Icon = late
        ? CalendarClock
        : item.done
          ? CalendarCheck2
          : CalendarDays;
    const time = item.time?.replace(':', '.');

    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold',
                late
                    ? 'text-destructive'
                    : isToday && !item.done
                      ? 'text-primary-deep'
                      : 'text-muted-foreground',
            )}
            title={`Tenggat ${longDate(item.due)}${time ? ' pukul ' + time + ' WITA' : ''}`}
            data-numeric
        >
            <Icon className="size-3.5" aria-hidden />
            <span className="sr-only">{late ? 'Terlambat, ' : ''}Tenggat </span>
            <time dateTime={item.due}>
                {isToday ? 'Hari ini' : entryDate(item.due)}
                {time && ` · ${time}`}
            </time>
        </span>
    );
}

function CardBody({
    item,
    today,
    onEdit,
}: {
    item: AgendaItem;
    today: string;
    onEdit?: Props['onEdit'];
}) {
    const { Icon, tone } = sources[item.kind];
    const href = hrefFor(item);
    const movable = item.destinations.length > 0;
    const title = (
        <span className="line-clamp-3 wrap-anywhere">{item.title}</span>
    );
    const linkClass =
        'block text-left after:absolute after:inset-0 after:rounded-lg hover:text-primary-deep focus-visible:after:ring-2 focus-visible:after:ring-ring';

    return (
        <>
            <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 pr-6 text-xs font-semibold text-muted-foreground">
                {movable && (
                    <span
                        data-grip
                        aria-hidden
                        className="relative z-10 -my-2 -mr-1.5 -ml-2 grid size-8 shrink-0 touch-none place-items-center [@media(pointer:fine)]:hidden"
                    >
                        <GripVertical className="size-4" />
                    </span>
                )}
                <span
                    className={cn(
                        'inline-flex items-center gap-1.5 font-bold',
                        tone,
                    )}
                >
                    <Icon className="size-3.5" aria-hidden />
                    {kinds[item.kind]}
                </span>
                {item.detail && (
                    <span className="inline-flex items-center gap-1.5">
                        <span
                            className="size-0.5 rounded-full bg-muted-foreground"
                            aria-hidden
                        />
                        {item.detail}
                        {item.outcome && ' · ' + item.outcome}
                    </span>
                )}
                {item.kind === 'content' && (
                    <span className="inline-flex items-center gap-1.5">
                        <ChannelMarks
                            channels={item.channels}
                            max={2}
                            className="size-3.5"
                        />
                    </span>
                )}
            </div>
            <h3
                className="mt-2 text-[0.9375rem] leading-snug font-extrabold tracking-[-0.015em]"
                title={item.title}
            >
                {!onEdit ? (
                    title
                ) : href ? (
                    <Link className={linkClass} draggable={false} href={href}>
                        {title}
                    </Link>
                ) : item.editable ? (
                    <button
                        type="button"
                        className={linkClass}
                        onClick={() => onEdit(item)}
                    >
                        {title}
                    </button>
                ) : (
                    title
                )}
            </h3>
            {item.note && (
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed wrap-anywhere text-muted-foreground">
                    {item.note}
                </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <div className="min-w-20 flex-1">
                    <LeadOwner owner={item.owner} />
                </div>
                <Deadline item={item} today={today} />
            </div>
        </>
    );
}

export function TaskBoard({ columns, today, go, onEdit }: Props) {
    const can = usePermissions();
    const [active, setActive] = useState(0);
    const { move, saving, dialog } = useTaskMove();
    const { held, over, board, ghost, start, dragged } = useTaskDrag(move);

    return (
        <>
            <div
                className="grid grid-cols-3 border-b border-border @min-[46rem]:hidden"
                role="group"
                aria-label="Kolom tugas"
            >
                {columns.map(({ key, label, count }, index) => {
                    const { Icon, tone } = stages[key];

                    return (
                        <button
                            type="button"
                            key={key}
                            aria-pressed={active === index}
                            className={cn(
                                'flex flex-col items-center justify-center gap-1 border-b-2 py-2 text-xs font-bold @min-[28rem]:flex-row @min-[28rem]:gap-2',
                                active === index
                                    ? 'border-primary text-primary-deep'
                                    : 'border-transparent text-muted-foreground',
                            )}
                            onClick={() => {
                                board.current?.children[index].scrollIntoView({
                                    block: 'nearest',
                                    inline: 'start',
                                });
                            }}
                        >
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1',
                                    tone,
                                )}
                                data-numeric
                            >
                                <Icon className="size-4" aria-hidden />
                                {count}
                            </span>
                            {label}
                        </button>
                    );
                })}
            </div>
            <div
                ref={board}
                onScroll={({ currentTarget: el }) => {
                    const width = el.scrollWidth - el.clientWidth;

                    if (width > 0) {
                        setActive(
                            Math.round(
                                (el.scrollLeft * (columns.length - 1)) / width,
                            ),
                        );
                    }
                }}
                role="region"
                aria-label="Papan tugas"
                aria-busy={saving}
                className={cn(
                    'scrollbar-none grid auto-cols-[100%] grid-flow-col gap-3 overflow-x-auto pb-1 @min-[46rem]:auto-cols-fr @min-[63rem]:gap-4',
                    held
                        ? 'cursor-grabbing snap-none'
                        : 'snap-x snap-mandatory motion-safe:scroll-smooth @min-[46rem]:snap-none',
                )}
                onClickCapture={(e) => {
                    if (dragged.current) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                }}
            >
                {columns.map((column) => {
                    const { key, count, label, items } = column;
                    const { Icon, tone, empty } = stages[key];
                    const target = held && over === key && held.from !== key;

                    return (
                        <section
                            key={key}
                            aria-label={label}
                            data-column={key}
                            className={cn(
                                'flex min-h-56 min-w-0 snap-start flex-col rounded-b-xl bg-neutral-soft p-2.5 transition-colors @min-[46rem]:min-h-72 @min-[46rem]:rounded-xl @min-[60rem]:p-3',
                                target &&
                                    'bg-primary-soft ring-2 ring-primary/60 ring-inset',
                            )}
                        >
                            <header className="mb-2.5 hidden min-h-8 items-center gap-2 px-1 @min-[46rem]:flex">
                                <Icon
                                    className={cn('size-[1.125rem]', tone)}
                                    strokeWidth={2.4}
                                    aria-hidden
                                />
                                <h2 className="text-[0.9375rem] font-extrabold tracking-[-0.015em]">
                                    {label}
                                </h2>
                                <span
                                    className={cn(
                                        'grid min-w-6 place-items-center rounded-md px-1.5 py-0.5 text-xs font-extrabold',
                                        stages[key].count,
                                    )}
                                    data-numeric
                                >
                                    {count}
                                </span>
                                {key === 'todo' && can('tasks') && (
                                    <button
                                        type="button"
                                        title="Tambah tugas"
                                        aria-label="Tambah tugas di Belum mulai"
                                        onClick={() => onEdit(null)}
                                        className="ml-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-card hover:text-primary-deep"
                                    >
                                        <Plus className="size-4" aria-hidden />
                                    </button>
                                )}
                            </header>
                            {items.length === 0 ? (
                                <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input px-4 py-7 text-center text-muted-foreground">
                                    <Icon
                                        className={cn('size-6', tone)}
                                        aria-hidden
                                    />
                                    <p className="max-w-48 text-[0.8125rem] font-semibold">
                                        {target
                                            ? 'Lepaskan kartu di sini'
                                            : empty}
                                    </p>
                                    {key === 'todo' && can('tasks') && (
                                        <button
                                            type="button"
                                            onClick={() => onEdit(null)}
                                            className="inline-flex items-center gap-1 py-1 text-[0.8125rem] font-bold text-primary-deep hover:underline"
                                        >
                                            <Plus
                                                className="size-4"
                                                aria-hidden
                                            />
                                            Buat tugas
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div
                                    key={column.page}
                                    className={cn(
                                        'scroll-slim -mx-1 flex flex-col gap-2.5 overflow-y-auto px-1 pt-0.5 pb-1',
                                        columns.some((c) => c.last > 1)
                                            ? 'max-h-[max(19rem,calc(100dvh-29rem))] @min-[46rem]:max-h-[max(19rem,calc(100dvh-25.5rem))]'
                                            : 'max-h-[max(19rem,calc(100dvh-26.25rem))] @min-[46rem]:max-h-[max(19rem,calc(100dvh-22.5rem))]',
                                    )}
                                >
                                    {items.map((item) => {
                                        const movable =
                                            item.destinations.length > 0;
                                        const carried = held?.item === item;

                                        return (
                                            <article
                                                key={item.kind + '-' + item.id}
                                                aria-label={item.title}
                                                onPointerDown={
                                                    movable && !saving
                                                        ? (e) =>
                                                              start(
                                                                  e,
                                                                  item,
                                                                  key,
                                                              )
                                                        : undefined
                                                }
                                                className={cn(
                                                    'relative rounded-lg',
                                                    carried &&
                                                        'outline-2 -outline-offset-2 outline-primary/40 outline-dashed',
                                                )}
                                            >
                                                <div
                                                    className={cn(
                                                        'rounded-lg bg-card p-3.5 shadow-lift motion-safe:transition-shadow',
                                                        movable &&
                                                            'cursor-grab select-none hover:shadow-lift-lg',
                                                        carried && 'opacity-0',
                                                    )}
                                                >
                                                    <CardBody
                                                        item={item}
                                                        today={today}
                                                        onEdit={onEdit}
                                                    />
                                                    {movable && (
                                                        <CardMenu
                                                            from={key}
                                                            item={item}
                                                            columns={columns}
                                                            onEdit={onEdit}
                                                            move={move}
                                                        />
                                                    )}
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            )}
                            {column.last > 1 && (
                                <div className="mt-auto flex justify-center pt-2 text-xs">
                                    <ListPager
                                        current={column.page}
                                        last={column.last}
                                        onPage={(page) =>
                                            go({ column: key, page })
                                        }
                                    />
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>
            {held &&
                createPortal(
                    <div
                        ref={ghost}
                        className="pointer-events-none fixed top-0 left-0 z-50"
                        aria-hidden
                        style={{ width: held.width }}
                    >
                        <div className="rounded-lg bg-card p-3.5 shadow-carry motion-safe:rotate-[2.5deg]">
                            <CardBody item={held.item} today={today} />
                        </div>
                    </div>,
                    document.body,
                )}
            {dialog}
        </>
    );
}
