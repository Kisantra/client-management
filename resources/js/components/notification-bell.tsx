import { router, usePage } from '@inertiajs/react';
import { useEchoNotification } from '@laravel/echo-react';
import { ArrowUpRight, Bell, BellRing, Monitor, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { NotificationList, NoticeIcon } from '@/components/notification-list';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { useDesktopNotifications } from '@/hooks/use-desktop-notifications';
import { cn } from '@/lib/utils';
import {
    read as readNotification,
    readAll,
    unread as markUnread,
} from '@/routes/notifications';
import type { AppNotification, SharedProps } from '@/types/shared';

const notificationProps = ['notifications', 'commentActivity'];

function refreshBell(data?: AppNotification['data']) {
    const selected = new URLSearchParams(window.location.search).get('konten');
    const inThread =
        data?.kind === 'komentar' &&
        selected &&
        Number(selected) === data.contentId;
    router.reload({
        only: inThread ? [...notificationProps, 'selected'] : notificationProps,
        showProgress: false,
    });
}

export function NotificationBell({
    latest,
}: {
    latest: NonNullable<SharedProps['notifications']>;
}) {
    const { auth } = usePage<SharedProps>().props;
    const { unread } = latest;
    const [open, setOpen] = useState(false);
    const panel = useRef<HTMLDivElement>(null);
    const [busy, setBusy] = useState(false);
    const [arrival, setArrival] = useState('');
    const desktop = useDesktopNotifications(auth.user.id);

    function mark(
        target: string | string[] | null,
        read: boolean,
        done?: () => void,
    ) {
        const action =
            typeof target === 'string'
                ? read
                    ? readNotification(target)
                    : markUnread(target)
                : readAll();
        setBusy(true);
        router.visit(action.url, {
            method: action.method,
            data: Array.isArray(target) ? { ids: target } : {},
            only: notificationProps,
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => done?.(),
            onError: () => {
                toast.error('Status baca belum bisa diperbarui.');
            },
            onNetworkError: () => {
                toast.error('Koneksi terputus. Coba lagi.');

                return false;
            },
            onFinish: () => setBusy(false),
        });
    }

    function visit(item: AppNotification) {
        setOpen(false);
        const go = () =>
            router.visit(item.data.url, {
                data: item.data.kind === 'komentar' ? { tab: 'komentar' } : {},
            });

        if (item.readAt) {
            go();
        } else {
            mark(item.id, true, go);
        }
    }

    useEchoNotification<AppNotification['data']>(
        `App.Models.User.${auth.user.id}`,
        ({ id, ...data }) => {
            if (!Object.hasOwn(latest.categories, data.kind)) {
                return;
            }

            setArrival(id);
            refreshBell(data);
            const view = () =>
                visit({ id, data, readAt: null, at: new Date().toISOString() });

            // Reading the mounted panel here keeps the live subscription stable on toggle.
            if (desktop.show(id, data, view) || panel.current) {
                return;
            }

            toast.custom(
                (toastId) => (
                    <div className="flex w-full items-start gap-3 rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-lift-lg">
                        <NoticeIcon kind={data.kind} />
                        <div className="min-w-0 flex-1">
                            <p className="text-[0.8438rem] leading-snug font-bold wrap-anywhere">
                                {data.title}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed wrap-anywhere text-muted-foreground">
                                {data.body}
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    toast.dismiss(toastId);
                                    view();
                                }}
                                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary-deep hover:underline"
                            >
                                {data.kind === 'task'
                                    ? 'Buka tugas'
                                    : data.kind === 'komentar' ||
                                        data.kind === 'status'
                                      ? 'Buka konten'
                                      : 'Buka lead'}{' '}
                                <ArrowUpRight
                                    aria-hidden
                                    className="size-3.5"
                                />
                            </button>
                        </div>
                        <button
                            type="button"
                            aria-label="Tutup pemberitahuan"
                            className="-mt-1.5 -mr-1.5 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-neutral-soft hover:text-foreground"
                            onClick={() => toast.dismiss(toastId)}
                        >
                            <X aria-hidden className="size-4" />
                        </button>
                    </div>
                ),
                { id: 'notification-' + id, duration: 8000 },
            );
        },
        [],
        [auth.user.id, Object.keys(latest.categories).join(',')],
    );

    const BellIcon = unread ? BellRing : Bell;

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);

                if (next) {
                    refreshBell();
                }
            }}
        >
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={
                        unread
                            ? `Notifikasi, ${unread} belum dibaca`
                            : 'Notifikasi'
                    }
                    className={cn(
                        'relative grid size-9 place-items-center rounded-md transition-colors',
                        unread
                            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                            : 'bg-neutral-soft text-secondary-foreground hover:bg-accent hover:text-accent-foreground data-[state=open]:bg-primary-soft data-[state=open]:text-primary-deep',
                    )}
                >
                    <BellIcon
                        key={arrival}
                        aria-hidden
                        onAnimationEnd={() => setArrival('')}
                        className={cn(
                            'size-[1.1875rem]',
                            arrival &&
                                'motion-safe:animate-[bell-ring_720ms_ease-out]',
                        )}
                        strokeWidth={1.9}
                    />
                    {unread > 0 && (
                        <span
                            aria-hidden
                            data-numeric
                            className="absolute -top-1.5 -right-1.5 flex h-[1.1875rem] min-w-[1.1875rem] items-center justify-center rounded-full bg-destructive px-1 text-[0.6875rem] leading-none font-extrabold text-destructive-foreground ring-2 ring-background"
                        >
                            {unread > 99 ? '99+' : unread}
                        </span>
                    )}
                </button>
            </PopoverTrigger>

            <PopoverContent
                ref={panel}
                aria-label="Pusat notifikasi"
                align="end"
                sideOffset={12}
                collisionPadding={10}
                className="flex max-h-[min(43rem,var(--radix-popover-content-available-height))] w-[min(30rem,calc(100vw-1.25rem))] flex-col overflow-hidden rounded-xl p-0 motion-reduce:animate-none"
            >
                <NotificationList
                    latest={latest}
                    busy={busy}
                    onOpen={visit}
                    onMark={mark}
                />
                <DesktopOption desktop={desktop} />
            </PopoverContent>
        </Popover>
    );
}

function DesktopOption({
    desktop,
}: {
    desktop: ReturnType<typeof useDesktopNotifications>;
}) {
    const { status, requesting, toggle } = desktop;
    const hint = {
        unsupported: 'Tidak tersedia di browser atau koneksi ini.',
        blocked: 'Izinkan notifikasi di pengaturan situs pada browser.',
        off: 'Beri tahu saya saat tab CRM di latar belakang.',
        on: 'Aktif saat tab CRM di latar belakang.',
    };
    const enabled = status === 'on';

    return (
        <div className="flex shrink-0 items-center gap-3 border-t border-border px-4 py-3.5 sm:px-5">
            <Monitor
                aria-hidden
                strokeWidth={1.8}
                className="size-[1.125rem] shrink-0 text-muted-foreground"
            />
            <div className="min-w-0 flex-1">
                <p className="text-[0.8438rem] font-bold">Notifikasi desktop</p>
                <p
                    id="desktop-notice-hint"
                    className="mt-0.5 text-xs leading-relaxed text-muted-foreground"
                >
                    {requesting ? 'Menunggu izin browser…' : hint[status]}
                </p>
            </div>
            <button
                type="button"
                role="switch"
                aria-label="Notifikasi desktop"
                aria-checked={enabled}
                aria-describedby="desktop-notice-hint"
                disabled={
                    requesting ||
                    status === 'blocked' ||
                    status === 'unsupported'
                }
                onClick={toggle}
                className="grid size-10 shrink-0 place-items-center rounded-md disabled:opacity-60"
            >
                <span
                    className={cn(
                        'flex h-[1.375rem] w-[2.375rem] rounded-full p-[3px] transition-colors',
                        enabled ? 'bg-primary' : 'bg-muted-foreground/60',
                    )}
                >
                    <span
                        className={cn(
                            'size-4 rounded-full bg-white shadow-xs motion-safe:transition-transform',
                            enabled && 'translate-x-4',
                        )}
                    />
                </span>
            </button>
        </div>
    );
}
