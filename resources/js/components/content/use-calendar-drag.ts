import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type {
    KeyboardEvent,
    MouseEvent,
    PointerEvent as ReactPointerEvent,
} from 'react';
import { toast } from 'sonner';
import type { ContentRow } from '@/data/content';
import { dayLabel, toIso } from '@/data/content';
import { asDate } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { store as setField } from '@/routes/content/field';

type Held = {
    item: ContentRow;
    mode: 'grid' | 'keyboard' | 'agenda-top' | 'agenda-bottom';
};

const THRESHOLD = 6;
const EDGE = 64;

function dateAt(x: number, y: number) {
    return (
        document
            .elementFromPoint(x, y)
            ?.closest<HTMLElement>('[data-calendar-date]')?.dataset
            .calendarDate ?? null
    );
}

export function useCalendarDrag(month: string) {
    const can = usePermissions();
    const [held, setHeld] = useState<Held | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const [pending, setPending] = useState<{ id: number; date: string } | null>(
        null,
    );
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const ghost = useRef<HTMLDivElement>(null);
    const cleanup = useRef<(() => void) | null>(null);
    const dragged = useRef(false);
    const saving = useRef(false);
    const enabled = can('content');

    useEffect(
        () => () => {
            cleanup.current?.();
            toast.dismiss('calendar-move');
        },
        [month, enabled],
    );

    function move(item: ContentRow, from: string, date: string, undo = false) {
        if (!enabled || saving.current || from === date) {
            return;
        }

        saving.current = true;
        const restoreFocus = !undo && held?.mode === 'keyboard';
        setPending({ id: item.id, date });
        router.post(
            setField(item.id).url,
            {
                field: 'schedule',
                value: { from, date },
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setExpanded((days) => ({ ...days, [date]: true }));
                    toast.success(
                        undo ? 'Jadwal dikembalikan' : 'Jadwal dipindahkan',
                        {
                            id: 'calendar-move',
                            description: `${item.title} · ${dayLabel(date)}`,
                            duration: undo ? 3500 : 8000,
                            action: undo
                                ? undefined
                                : {
                                      label: 'Urungkan',
                                      onClick: () =>
                                          move(item, date, from, true),
                                  },
                        },
                    );
                },
                onError: (errors) => {
                    toast.error('Jadwal belum dipindahkan', {
                        description: Object.values(errors)[0],
                    });
                },
                onFinish: () => {
                    saving.current = false;
                    setPending(null);

                    if (restoreFocus) {
                        requestAnimationFrame(() => {
                            document
                                .querySelector<HTMLElement>(
                                    `[data-calendar-item="${item.id}"]`,
                                )
                                ?.focus();
                        });
                    }
                },
            },
        );
    }

    function release() {
        setHeld(null);
        setOver(null);
        cleanup.current = null;
    }

    function start(
        e: ReactPointerEvent<HTMLElement>,
        item: ContentRow,
        agenda = false,
    ) {
        dragged.current = false;

        if (
            !enabled ||
            saving.current ||
            !e.isPrimary ||
            e.button !== 0 ||
            e.ctrlKey ||
            e.metaKey ||
            e.shiftKey ||
            e.altKey
        ) {
            return;
        }

        // In the phone agenda a finger on the title still scrolls the page.
        if (
            agenda &&
            e.pointerType !== 'mouse' &&
            !(e.target as Element).closest('[data-calendar-grip]')
        ) {
            return;
        }

        cleanup.current?.();
        const {
            pointerId,
            clientX: left,
            clientY: top,
            currentTarget: card,
        } = e;
        const listeners = new AbortController();
        const { signal } = listeners;
        let x = left;
        let y = top;
        let frame = 0;
        let carrying = false;

        function follow() {
            if (!agenda) {
                const edge =
                    y < EDGE
                        ? y - EDGE
                        : Math.max(0, y - window.innerHeight + EDGE);

                if (edge) {
                    window.scrollBy(
                        0,
                        Math.sign(edge) *
                            Math.min(16, Math.ceil(Math.abs(edge) / 4)),
                    );
                }

                const node = ghost.current;

                if (node) {
                    const left = Math.max(
                        8,
                        Math.min(
                            x - 30,
                            window.innerWidth - node.offsetWidth - 8,
                        ),
                    );
                    const top =
                        y < node.offsetHeight + 20
                            ? y + 14
                            : y - node.offsetHeight - 14;
                    node.style.transform = `translate3d(${left}px, ${top}px, 0)`;
                }
            }

            setOver(dateAt(x, y));
            frame = requestAnimationFrame(follow);
        }

        function track(event: PointerEvent) {
            if (event.pointerId !== pointerId) {
                return;
            }

            x = event.clientX;
            y = event.clientY;

            if (carrying || Math.hypot(x - left, y - top) < THRESHOLD) {
                return;
            }

            carrying = true;
            dragged.current = true;

            if (agenda) {
                // A previous confirmation could cover the bottom row of dates.
                toast.dismiss('calendar-move');
            }

            if (!card.hasPointerCapture(pointerId) && event.buttons) {
                card.setPointerCapture(pointerId);
            }

            setHeld({
                item,
                mode: !agenda
                    ? 'grid'
                    : top > window.innerHeight / 2
                      ? 'agenda-top'
                      : 'agenda-bottom',
            });
            follow();
        }

        function stop() {
            listeners.abort();
            cancelAnimationFrame(frame);

            if (card.hasPointerCapture(pointerId)) {
                card.releasePointerCapture(pointerId);
            }

            release();
        }

        cleanup.current = stop;
        window.addEventListener('pointermove', track, { signal });
        window.addEventListener(
            'pointerup',
            (event) => {
                if (event.pointerId !== pointerId) {
                    return;
                }

                const date = carrying && dateAt(event.clientX, event.clientY);
                stop();

                if (date) {
                    move(item, item.scheduledFor, date);
                }
            },
            { signal },
        );
        window.addEventListener(
            'pointercancel',
            (event) => {
                if (event.pointerId === pointerId) {
                    stop();
                }
            },
            { signal },
        );
        window.addEventListener('blur', stop, { signal });
        window.addEventListener(
            'keydown',
            (event) => {
                if (event.key === 'Escape') {
                    stop();
                }
            },
            { signal },
        );
    }

    function keyboard(event: KeyboardEvent<HTMLElement>, item: ContentRow) {
        if (!enabled || saving.current) {
            return;
        }

        if (!held && event.key === ' ') {
            event.preventDefault();
            cleanup.current?.();
            cleanup.current = release;
            setHeld({ item, mode: 'keyboard' });
            setOver(item.scheduledFor);

            return;
        }

        if (held?.mode !== 'keyboard' || !over) {
            return;
        }

        if (event.key === 'Escape' || event.key === 'Tab') {
            release();

            return;
        }

        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();

            if (event.repeat) {
                return;
            }

            release();
            move(item, item.scheduledFor, over);

            return;
        }

        const days: Record<string, number> = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -7,
            ArrowDown: 7,
        };
        const step = days[event.key];

        if (!step) {
            return;
        }

        event.preventDefault();
        const target = asDate(over);
        target.setDate(target.getDate() + step);
        const next = toIso(target);

        if (next.startsWith(month + '-')) {
            setOver(next);
            document
                .querySelector(`[data-calendar-date="${next}"]`)
                ?.scrollIntoView({ block: 'nearest' });
        }
    }

    function preventClick(e: MouseEvent) {
        // A click immediately following a drag must not open the detail sheet.
        if (dragged.current && e.detail !== 0) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    return {
        enabled,
        start,
        keyboard,
        cancel: release,
        preventClick,
        held,
        over,
        setGhost: (node: HTMLDivElement | null) => {
            ghost.current = node;
        },
        pending,
        expanded,
        toggleDay: (date: string) =>
            setExpanded((days) => ({ ...days, [date]: !days[date] })),
    };
}

export type CalendarDrag = ReturnType<typeof useCalendarDrag>;
