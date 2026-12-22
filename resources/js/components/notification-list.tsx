import {
    ArrowRightLeft,
    Bell,
    Check,
    CheckCheck,
    LoaderCircle,
    MessageSquareText,
    AlarmClock,
    CalendarClock,
    ClipboardList,
    Mail,
    Search,
    UserRoundPlus,
} from 'lucide-react';
import { useState } from 'react';
import { FilterSelect } from '@/components/filter-select';
import { Input } from '@/components/ui/input';
import { useNotificationFeed } from '@/hooks/use-notification-feed';
import type { NoticeFilters } from '@/hooks/use-notification-feed';
import { cn } from '@/lib/utils';
import type { AppNotification, SharedProps } from '@/types/shared';

const fullStamp = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    dateStyle: 'long',
    timeStyle: 'short',
});
const dayStamp = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'short',
});
const clock = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
});

const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
});

function groupLabel(date: Date, today: Date) {
    const day = calendar.format(date);

    if (day === calendar.format(today)) {
        return 'Hari ini';
    }

    return day === calendar.format(today.getTime() - 86_400_000)
        ? 'Kemarin'
        : 'Sebelumnya';
}

const icons = {
    komentar: MessageSquareText,
    status: ArrowRightLeft,
    task: ClipboardList,
    lead: UserRoundPlus,
    followup: CalendarClock,
    stalled: AlarmClock,
};

export function NoticeIcon({
    kind,
    read = false,
}: {
    kind: string;
    read?: boolean;
}) {
    const Icon = icons[kind as keyof typeof icons] ?? Bell;

    return (
        <span
            aria-hidden
            className={cn(
                'grid size-9 shrink-0 place-items-center rounded-full',
                read
                    ? 'bg-neutral-soft text-muted-foreground'
                    : kind === 'stalled'
                      ? 'bg-destructive-soft text-destructive'
                      : kind === 'status' || kind === 'task'
                        ? 'bg-info-soft text-info'
                        : 'bg-primary-soft text-primary-deep',
            )}
        >
            <Icon className="size-[1.125rem]" strokeWidth={1.9} />
        </span>
    );
}

type Props = {
    latest: NonNullable<SharedProps['notifications']>;
    busy: boolean;
    onOpen: (item: AppNotification) => void;
    onMark: (
        target: string | string[] | null,
        read: boolean,
        done?: () => void,
    ) => void;
};

export function NotificationList(props: Props) {
    const { latest, busy, onMark } = props;
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('all');
    const [unreadOnly, setUnreadOnly] = useState(false);
    const kind = Object.hasOwn(latest.categories, category) ? category : '';
    const query = search.trim();
    const filtered = Boolean(query || kind);

    return (
        <>
            <header className="shrink-0 border-b border-border px-4 pt-3 sm:px-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
                    <h2 className="text-base font-extrabold tracking-[-0.02em]">
                        Notifikasi
                    </h2>
                    {filtered ? (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch('');
                                setCategory('all');
                                setUnreadOnly(false);
                            }}
                            className="min-h-8 text-xs font-bold text-primary-deep hover:underline"
                        >
                            Hapus filter
                        </button>
                    ) : (
                        latest.unread > 0 && (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => onMark(null, true)}
                                className="inline-flex min-h-8 items-center gap-1.5 text-xs font-bold text-primary-deep hover:underline disabled:opacity-50"
                            >
                                <CheckCheck className="size-4" aria-hidden />
                                Tandai semua dibaca
                            </button>
                        )
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                        <Search
                            aria-hidden
                            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground max-[380px]:hidden"
                        />
                        <Input
                            type="search"
                            aria-label="Cari notifikasi"
                            placeholder="Cari notifikasi"
                            maxLength={120}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="h-9 pl-9 text-sm max-[380px]:pl-3 max-[380px]:text-xs"
                        />
                    </div>
                    {Object.keys(latest.categories).length > 1 && (
                        <FilterSelect
                            label="Jenis notifikasi"
                            value={kind || 'all'}
                            onChange={setCategory}
                            className="w-auto max-w-[51%] py-1.5 text-xs max-[400px]:gap-1 max-[400px]:px-2"
                            options={[
                                { value: 'all', label: 'Semua jenis' },
                                ...Object.entries(latest.categories).map(
                                    ([value, label]) => ({ value, label }),
                                ),
                            ]}
                        />
                    )}
                </div>
                <div
                    role="group"
                    aria-label="Status baca"
                    className="mt-1 flex gap-5"
                >
                    {[false, true].map((filter) => (
                        <button
                            key={String(filter)}
                            type="button"
                            aria-pressed={unreadOnly === filter}
                            onClick={() => setUnreadOnly(filter)}
                            className={cn(
                                'inline-flex min-h-10 items-center gap-2 border-b-2 text-[0.8438rem] font-bold transition-colors',
                                unreadOnly === filter
                                    ? 'border-primary text-primary-deep'
                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {filter ? 'Belum dibaca' : 'Semua'}
                            {filter && !filtered && latest.unread > 0 && (
                                <span data-numeric>{latest.unread}</span>
                            )}
                        </button>
                    ))}
                </div>
            </header>
            <NotificationResults
                key={JSON.stringify([
                    kind,
                    query,
                    unreadOnly,
                    latest.items[0]?.id,
                    latest.unread === 0,
                ])}
                {...props}
                kind={kind}
                query={query}
                unreadOnly={unreadOnly}
            />
        </>
    );
}

function NotificationResults({
    latest,
    kind,
    query,
    unreadOnly,
    busy,
    onOpen,
    onMark,
}: Props & NoticeFilters) {
    const filtered = Boolean(kind || query);
    const { items, failed, loading, more, loadMore, updateLoaded } =
        useNotificationFeed(latest, { kind, query, unreadOnly });
    const now = new Date();
    const pending = items
        .filter((item) => !item.readAt)
        .map((item) => item.id)
        .slice(0, 100);

    function update(target: string | string[], read: boolean) {
        onMark(target, read, () => updateLoaded(target, read));
    }

    return (
        <div
            className="scroll-slim min-h-0 flex-1 overflow-y-auto overscroll-contain"
            aria-busy={loading}
        >
            {filtered && items.length > 0 && (
                <div className="flex items-center justify-between gap-2 px-4 py-1 text-xs sm:px-5">
                    <span
                        role="status"
                        className="text-muted-foreground"
                        data-numeric
                    >
                        {items.length} ditampilkan
                    </span>
                    {pending.length > 0 && (
                        <button
                            type="button"
                            disabled={busy || loading}
                            onClick={() => update(pending, true)}
                            className="min-h-8 font-bold text-primary-deep hover:underline disabled:opacity-50"
                        >
                            Tandai {pending.length} dibaca
                        </button>
                    )}
                </div>
            )}
            {items.length === 0 && !loading && !more && (
                <div
                    className="flex flex-col items-center gap-2 px-6 py-9 text-center"
                    role="status"
                >
                    {filtered ? (
                        <Search
                            className="size-6 text-muted-foreground"
                            aria-hidden
                        />
                    ) : unreadOnly ? (
                        <CheckCheck
                            className="size-6 text-primary-deep"
                            aria-hidden
                        />
                    ) : (
                        <Bell
                            className="size-6 text-muted-foreground"
                            aria-hidden
                        />
                    )}
                    <p className="text-sm font-bold">
                        {filtered
                            ? 'Tidak ada notifikasi yang cocok'
                            : unreadOnly
                              ? 'Semua sudah dibaca'
                              : 'Belum ada notifikasi'}
                    </p>
                    <p className="max-w-[34ch] text-xs leading-relaxed text-muted-foreground">
                        {filtered
                            ? 'Coba kata kunci lain atau hapus filter.'
                            : unreadOnly
                              ? 'Buka Semua untuk melihat riwayat notifikasi.'
                              : 'Pengingat dan kabar dari tim akan muncul di sini.'}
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
                                                'mt-1 line-clamp-2 pr-8 text-xs leading-relaxed wrap-anywhere text-muted-foreground',
                                                unread &&
                                                    'text-secondary-foreground',
                                            )}
                                        >
                                            {item.data.body}
                                        </span>
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    disabled={busy || loading}
                                    title={
                                        unread
                                            ? 'Tandai sudah dibaca'
                                            : 'Tandai belum dibaca'
                                    }
                                    aria-label={`Tandai ${unread ? 'sudah' : 'belum'} dibaca, ${item.data.title}`}
                                    onClick={() => update(item.id, unread)}
                                    className="group/read absolute right-1.5 bottom-1.5 grid size-9 place-items-center rounded-md text-primary-deep transition-colors hover:bg-primary-soft sm:right-2.5"
                                >
                                    {unread ? (
                                        <>
                                            <span
                                                aria-hidden
                                                className="size-2.5 rounded-full bg-primary group-hover/notice:hidden group-focus-visible/read:hidden pointer-coarse:hidden"
                                            />
                                            <Check
                                                aria-hidden
                                                strokeWidth={2.5}
                                                className="hidden size-4 group-hover/notice:block group-focus-visible/read:block pointer-coarse:block pointer-coarse:size-5"
                                            />
                                        </>
                                    ) : (
                                        <Mail
                                            aria-hidden
                                            className="size-4 text-muted-foreground group-hover/read:text-primary-deep"
                                        />
                                    )}
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {loading ? (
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
                        onClick={loadMore}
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
