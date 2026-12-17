import {
    ArrowRightLeft,
    Bell,
    Check,
    CheckCheck,
    LoaderCircle,
    MessageSquareText,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { feed } from '@/routes/notifications';
import type { AppNotification, NotificationPage } from '@/types/shared';

const fullStamp = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
});
const dayStamp = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
});
const clock = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
});

function groupLabel(date: Date, today: Date) {
    if (date.toDateString() === today.toDateString()) {
        return 'Hari ini';
    }

    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    return date.toDateString() === yesterday.toDateString()
        ? 'Kemarin'
        : 'Sebelumnya';
}

export function NoticeIcon({
    kind,
    read = false,
}: {
    kind: string;
    read?: boolean;
}) {
    const Icon =
        kind === 'komentar'
            ? MessageSquareText
            : kind === 'status'
              ? ArrowRightLeft
              : Bell;

    return (
        <span
            aria-hidden
            className={cn(
                'grid size-9 shrink-0 place-items-center rounded-full',
                read
                    ? 'bg-neutral-soft text-muted-foreground'
                    : kind === 'status'
                      ? 'bg-info-soft text-info'
                      : 'bg-primary-soft text-primary-deep',
            )}
        >
            <Icon className="size-[1.125rem]" strokeWidth={1.9} />
        </span>
    );
}

type Props = {
    latest: NotificationPage & { unread: number };
    unreadOnly: boolean;
    busy: boolean;
    onOpen: (item: AppNotification) => void;
    onRead: (id: string, done: () => void) => void;
};

export function NotificationList({
    latest,
    unreadOnly,
    busy,
    onOpen,
    onRead,
}: Props) {
    const [older, setOlder] = useState<NotificationPage | null>(null);
    const initial = latest.items.filter((item) => !unreadOnly || !item.readAt);
    // An unread message can be older than all 15 entries shared with the page.
    const [cursor, setCursor] = useState(() =>
        unreadOnly && initial.length < latest.unread ? latest.next : null,
    );
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!cursor) {
            return;
        }

        const controller = new AbortController();
        const url = feed.url({ query: { cursor, unread: unreadOnly ? 1 : 0 } });
        fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then(async (response): Promise<NotificationPage> => {
                if (!response.ok) {
                    throw new Error('Failed to load notifications');
                }

                return response.json();
            })
            .then((page) => {
                if (controller.signal.aborted) {
                    return;
                }

                setOlder((previous) => ({
                    next: page.next,
                    items: [...(previous?.items ?? []), ...page.items],
                }));
                setCursor(null);
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setFailed(true);
                    setCursor(null);
                }
            });

        return () => controller.abort();
    }, [cursor, unreadOnly]);

    const items = [
        ...initial,
        ...(older?.items ?? []).filter((item) => !unreadOnly || !item.readAt),
    ];
    const next = older ? older.next : latest.next;
    const more = next && (!unreadOnly || items.length < latest.unread);
    const now = new Date();

    function markOne(id: string) {
        onRead(id, () => {
            setOlder(
                (page) =>
                    page && {
                        ...page,
                        items: page.items.map((item) =>
                            item.id === id
                                ? { ...item, readAt: new Date().toISOString() }
                                : item,
                        ),
                    },
            );
        });
    }

    return (
        <div
            className="scroll-slim min-h-0 flex-1 overflow-y-auto overscroll-contain"
            aria-busy={!!cursor}
        >
            {items.length === 0 && !cursor && !more && (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                    <span className="mb-1 grid size-12 place-items-center rounded-full bg-primary-soft text-primary-deep">
                        {unreadOnly ? (
                            <CheckCheck aria-hidden />
                        ) : (
                            <Bell aria-hidden />
                        )}
                    </span>
                    <p className="text-sm font-bold">
                        {unreadOnly
                            ? 'Semua sudah dibaca'
                            : 'Belum ada notifikasi'}
                    </p>
                    <p className="max-w-[34ch] text-xs leading-relaxed text-muted-foreground">
                        {unreadOnly
                            ? 'Buka Semua untuk melihat riwayat notifikasi.'
                            : 'Catatan review dan perubahan status konten dari tim akan muncul di sini.'}
                    </p>
                </div>
            )}
            <ul>
                {items.map((item, index) => {
                    const at = new Date(item.at);
                    const label = groupLabel(at, now);
                    const first =
                        index === 0 ||
                        groupLabel(new Date(items[index - 1].at), now) !==
                            label;
                    const unread = !item.readAt;

                    return (
                        <li key={item.id}>
                            {first && (
                                <h3 className="bg-neutral-soft/65 px-4 py-2 text-xs font-bold text-muted-foreground sm:px-5">
                                    {label}
                                </h3>
                            )}
                            <div
                                className={cn(
                                    'group/notice relative border-b border-border/80 transition-colors focus-within:bg-neutral-soft hover:bg-neutral-soft',
                                    unread &&
                                        'bg-primary-soft/30 hover:bg-primary-soft/70',
                                )}
                            >
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onOpen(item)}
                                    className="flex w-full items-start gap-3 px-4 py-3.5 text-left focus-visible:-outline-offset-2 sm:px-5"
                                >
                                    <NoticeIcon
                                        kind={item.data.kind}
                                        read={!unread}
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-start justify-between gap-2">
                                            <span
                                                className={cn(
                                                    'text-[0.8438rem] leading-snug wrap-anywhere',
                                                    unread
                                                        ? 'font-bold text-foreground'
                                                        : 'font-semibold text-secondary-foreground',
                                                )}
                                            >
                                                {unread && (
                                                    <span className="sr-only">
                                                        Belum dibaca.{' '}
                                                    </span>
                                                )}
                                                {item.data.title}
                                            </span>
                                            <time
                                                dateTime={item.at}
                                                title={fullStamp.format(at)}
                                                className="shrink-0 pt-0.5 text-[0.6875rem] font-medium text-muted-foreground tabular-nums"
                                            >
                                                {label === 'Sebelumnya'
                                                    ? dayStamp.format(at)
                                                    : clock.format(at)}
                                            </time>
                                        </span>
                                        <span
                                            className={cn(
                                                'mt-1 line-clamp-2 text-xs leading-relaxed wrap-anywhere text-muted-foreground',
                                                unread &&
                                                    'pr-8 text-secondary-foreground',
                                            )}
                                        >
                                            {item.data.body}
                                        </span>
                                    </span>
                                </button>
                                {unread && (
                                    <button
                                        type="button"
                                        disabled={busy}
                                        title="Tandai sudah dibaca"
                                        aria-label={`Tandai sudah dibaca, ${item.data.title}`}
                                        onClick={() => markOne(item.id)}
                                        className="group/read absolute right-1.5 bottom-1.5 grid size-9 place-items-center rounded-full text-primary-deep transition-colors hover:bg-primary-soft sm:right-2.5"
                                    >
                                        <span
                                            aria-hidden
                                            className="size-2.5 rounded-full bg-primary group-hover/notice:hidden group-focus-visible/read:hidden pointer-coarse:hidden"
                                        />
                                        <Check
                                            aria-hidden
                                            strokeWidth={2.5}
                                            className="hidden size-4 group-hover/notice:block group-focus-visible/read:block pointer-coarse:block pointer-coarse:size-5 pointer-coarse:rounded-full pointer-coarse:bg-primary pointer-coarse:p-0.5 pointer-coarse:text-primary-foreground"
                                        />
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {cursor ? (
                <p
                    role="status"
                    className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground"
                >
                    <LoaderCircle
                        className="size-4 motion-safe:animate-spin"
                        aria-hidden
                    />{' '}
                    Memuat notifikasi…
                </p>
            ) : (
                more && (
                    <button
                        type="button"
                        className="w-full py-3.5 text-xs font-bold text-primary-deep hover:bg-primary-soft"
                        onClick={() => {
                            setFailed(false);
                            setCursor(next);
                        }}
                    >
                        {failed
                            ? 'Gagal memuat. Coba lagi'
                            : 'Muat lebih banyak'}
                    </button>
                )
            )}
        </div>
    );
}
