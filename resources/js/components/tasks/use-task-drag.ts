import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { AgendaItem, Progress } from '@/data/agenda';

type Held = { item: AgendaItem; from: Progress; width: number };

export function useTaskDrag(move: (item: AgendaItem, to: Progress) => void) {
    const [held, setHeld] = useState<Held | null>(null);
    const [over, setOver] = useState<Progress | null>(null);
    const board = useRef<HTMLDivElement>(null);
    const ghost = useRef<HTMLDivElement>(null);
    const cleanup = useRef<(() => void) | null>(null);
    const dragged = useRef(false);
    const pos = useRef({ x: 0, y: 0 });

    useEffect(() => () => cleanup.current?.(), []);

    function start(
        e: ReactPointerEvent<HTMLElement>,
        item: AgendaItem,
        from: Progress,
    ) {
        const target = e.target as Element;

        if (!e.isPrimary || e.button !== 0 || target.closest('[data-menu]')) {
            return;
        }

        // A touch on the rest of the card scrolls the board normally.
        if (e.pointerType !== 'mouse' && !target.closest('[data-grip]')) {
            return;
        }

        cleanup.current?.();
        const rect = e.currentTarget.getBoundingClientRect();
        const { clientX: x, clientY: y, pointerId } = e;
        let point = { x, y };
        let frame = 0;
        let carrying = false;

        function column() {
            return document
                .elementFromPoint(point.x, point.y)
                ?.closest<HTMLElement>('[data-column]')?.dataset.column as
                Progress | undefined;
        }

        function follow() {
            const el = board.current;

            if (!el) {
                return;
            }

            const box = el.getBoundingClientRect();
            const edge = 50;

            if (point.x < box.left + edge) {
                el.scrollLeft -= 12;
            } else if (point.x > box.right - edge) {
                el.scrollLeft += 12;
            }

            setOver(column() ?? null);
            pos.current = {
                x: rect.left + point.x - x,
                y: rect.top + point.y - y,
            };

            if (ghost.current) {
                ghost.current.style.transform = `translate3d(${pos.current.x}px,${pos.current.y}px,0)`;
            }

            frame = requestAnimationFrame(follow);
        }

        function track(event: PointerEvent) {
            if (event.pointerId !== pointerId) {
                return;
            }

            point = { x: event.clientX, y: event.clientY };

            if (carrying || Math.hypot(point.x - x, point.y - y) < 6) {
                return;
            }

            carrying = true;
            dragged.current = true;
            setHeld({ item, from, width: rect.width });
            follow();
        }

        function stop() {
            window.removeEventListener('pointermove', track);
            window.removeEventListener('pointerup', drop);
            window.removeEventListener('pointercancel', stop);
            window.removeEventListener('blur', stop);
            window.removeEventListener('keydown', escape);
            cleanup.current = null;
            cancelAnimationFrame(frame);
            setHeld(null);
            setOver(null);
            window.setTimeout(() => {
                dragged.current = false;
            }, 0);
        }
        function escape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                stop();
            }
        }
        function drop(event: PointerEvent) {
            if (event.pointerId !== pointerId) {
                return;
            }

            point = { x: event.clientX, y: event.clientY };
            const to = column();
            stop();

            if (carrying && to && to !== from) {
                move(item, to);
            }
        }

        cleanup.current = stop;
        window.addEventListener('pointermove', track);
        window.addEventListener('pointerup', drop);
        window.addEventListener('pointercancel', stop);
        window.addEventListener('blur', stop);
        window.addEventListener('keydown', escape);
    }

    return { held, over, board, ghost, start, dragged };
}
