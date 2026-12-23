import { Head, Link, router } from '@inertiajs/react';
import {
    Briefcase,
    ChevronRight,
    Plus,
    RotateCcw,
    Search,
    Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ClientLedger } from '@/components/clients/client-ledger';
import { ClientsTable } from '@/components/clients/clients-table';
import type { ClientSort } from '@/components/clients/clients-table';
import { ContentList } from '@/components/clients/content-list';
import { DeletedClients } from '@/components/clients/deleted-clients';
import type { DeletedClient } from '@/components/clients/deleted-clients';
import { ShareList } from '@/components/clients/share-list';
import { CountChip } from '@/components/count-chip';
import { Panel } from '@/components/dashboard/panel';
import { FilterSelect } from '@/components/filter-select';
import { ChannelIcon } from '@/components/leads/channel-icon';
import { ConfirmDialog } from '@/components/letters/confirm-dialog';
import { ListPager } from '@/components/list-pager';
import { MultiFilterSelect } from '@/components/multi-filter-select';
import { PeriodFilter } from '@/components/period-filter';
import type { Period } from '@/components/period-filter';
import { Button } from '@/components/ui/button';
import type {
    Client,
    ClientSummary,
    ContentShare,
    Share,
} from '@/data/clients';
import type { ChannelKey } from '@/data/dashboard';
import { rupiah } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { clients } from '@/routes';
import { destroy as clientsDestroy } from '@/routes/clients';
import { create as leadsCreate } from '@/routes/leads';

const SORTS: { key: ClientSort; label: string }[] = [
    { key: 'sejak', label: 'Client terbaru' },
    { key: 'kontrak', label: 'Akhir kontrak' },
    { key: 'nilai', label: 'Nilai terbesar' },
    { key: 'nama', label: 'Nama A–Z' },
];

/** Read against the day each became a client; the server holds the same list. */
const PERIODS = [
    'minggu-ini',
    'minggu-lalu',
    'bulan-ini',
    'bulan-lalu',
    'kuartal',
    'tahun',
    '30hari',
    '90hari',
    'semua',
];

type Status = 'semua' | 'deal' | 'client' | 'segera' | 'habis' | 'on-spot';

const filterStyle =
    'min-w-0 gap-1 px-2 text-xs sm:w-full @min-[20rem]:px-3 @min-[20rem]:text-[0.8438rem] @min-[47rem]:w-auto @min-[47rem]:grow @min-[58rem]:grow-0 data-[size=default]:h-[2.625rem] [&_[data-slot=select-value]]:truncate [&_[data-slot=select-value]]:block';
const activeFilter =
    'border-primary/30 bg-primary-soft text-primary-deep dark:bg-primary-soft';

type Filters = {
    status: Status;
    q: string;
    layanan: string;
    /** The channels picked; empty means every channel. */
    channel: string[];
    /** A person's name, 'tanpa' for the unassigned, or 'semua'. */
    pj: string;
    urut: ClientSort;
    periode: string;
    /** Set only for a custom range: YYYY-MM-DD. */
    dari: string;
    sampai: string;
};

type Props = {
    deletedClients: DeletedClient[];
    filters: Filters;
    period: Period;
    periodDates: string;
    statusCounts: Record<Status, number>;
    /** Active clients before any filter: decides which empty state shows. */
    total: number;
    /** Days before its end that a contract counts as running out. */
    endingSoonDays: number;
    summary: ClientSummary;
    channels: Share[];
    owners: Share[];
    sources: ContentShare[];
    services: string[];
    rows: {
        data: Client[];
        from: number;
        to: number;
        total: number;
        current: number;
        last: number;
    };
};

/** Only the parameters that differ from the default ride in the URL. */
const DEFAULTS: Record<string, string> = {
    status: 'semua',
    layanan: 'semua',
    pj: 'semua',
    urut: 'sejak',
    periode: 'semua',
};

/** The form opens on the last stage: a client that predates the tool. */
const addClient = leadsCreate({ query: { tahap: 'client' } });

export default function Clients({
    deletedClients,
    filters,
    period,
    periodDates,
    statusCounts,
    total,
    endingSoonDays,
    summary,
    channels,
    owners,
    sources,
    services,
    rows,
}: Props) {
    const can = usePermissions();
    /** The one control that types faster than the server can answer. */
    const [query, setQuery] = useState(filters.q);
    const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
    /* Ticked ahead of the server too: a second box ticked before the first
       answer lands must add to the pick, not replace it. */
    const [channelPick, setChannelPick] = useState(filters.channel);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const quickFilters = useRef<HTMLDivElement>(null);
    const [atEnd, setAtEnd] = useState(false);

    // Reveal a bookmarked or reset filter without moving the page vertically.
    useEffect(() => {
        const strip = quickFilters.current;
        const active = strip?.querySelector<HTMLElement>(
            '[aria-pressed="true"]',
        );

        if (!strip || !active) {
            return;
        }

        const reveal = () => {
            const left = active.offsetLeft - strip.scrollLeft;

            if (left < 0 || left + active.offsetWidth > strip.clientWidth) {
                strip.scrollLeft =
                    active.offsetLeft -
                    (strip.clientWidth - active.offsetWidth) / 2;
            }
        };
        const observer = new ResizeObserver(reveal);
        observer.observe(strip);

        return () => observer.disconnect();
    }, [filters.status]);

    useEffect(
        () => () => {
            if (typing.current) {
                clearTimeout(typing.current);
            }
        },
        [],
    );

    /*
     | Picked for deletion, on this page only: a filter or page change starts
     | the pick again, so nothing out of sight is ever deleted by surprise.
     */
    const [selected, setSelected] = useState<Set<number>>(() => new Set());
    /* What the dialog asks about, fixed when it opens: clearing the pick on
       success must not rewrite it to "0 client" while it fades out. */
    const [doomed, setDoomed] = useState<Client[]>([]);
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const pickable = rows.data.filter((client) => client.locked === null);
    const picked = pickable.filter((client) => selected.has(client.id));

    const toggle = (id: number) =>
        setSelected((current) => {
            const next = new Set(current);

            if (!next.delete(id)) {
                next.add(id);
            }

            return next;
        });

    const toggleAll = (pick: boolean) =>
        setSelected(
            pick ? new Set(pickable.map((client) => client.id)) : new Set(),
        );

    const remove = () => {
        router.delete(clientsDestroy().url, {
            data: { ids: doomed.map((client) => client.id) },
            preserveScroll: true,
            onStart: () => setDeleting(true),
            onFinish: () => setDeleting(false),
            onSuccess: () => {
                setSelected(new Set());
                setConfirming(false);
            },
        });
    };

    const go = (patch: Record<string, string | number | null>) => {
        if (typing.current) {
            clearTimeout(typing.current);
        }

        setSelected(new Set());

        const next: Record<string, string> = {
            q: query,
            status: filters.status,
            layanan: filters.layanan,
            // One comma-joined parameter rather than `channel[0]=…&channel[1]=…`.
            channel: channelPick.join(','),
            pj: filters.pj,
            urut: filters.urut,
            periode: filters.periode,
            dari: filters.dari,
            sampai: filters.sampai,
        };

        for (const [key, value] of Object.entries(patch)) {
            next[key] = value === null ? '' : String(value);
        }

        if (next.periode !== 'khusus') {
            delete next.dari;
            delete next.sampai;
        }

        for (const key of Object.keys(next)) {
            if (next[key] === '' || next[key] === DEFAULTS[key]) {
                delete next[key];
            }
        }

        router.get(clients.url(), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => {
                setFailed(false);
                setLoading(true);
            },
            onFinish: () => setLoading(false),
            onNetworkError: () => {
                setFailed(true);
                setChannelPick(filters.channel);

                return false;
            },
        });
    };

    const search = (value: string) => {
        setQuery(value);

        if (typing.current) {
            clearTimeout(typing.current);
        }

        typing.current = setTimeout(() => go({ q: value }), 350);
    };

    const hasFilters =
        filters.status !== 'semua' ||
        filters.q !== '' ||
        filters.layanan !== 'semua' ||
        filters.channel.length > 0 ||
        filters.pj !== 'semua' ||
        filters.periode !== 'semua';

    const reset = () => {
        setQuery('');
        setChannelPick([]);
        go({ ...DEFAULTS, q: '', channel: '' });
    };

    const canReset =
        hasFilters ||
        query !== '' ||
        filters.urut !== DEFAULTS.urut ||
        channelPick.length > 0;

    const statusFilter = (status: Status, label: string) => (
        <CountChip
            label={label}
            count={statusCounts[status]}
            active={filters.status === status}
            onClick={() => go({ status })}
        />
    );

    return (
        <>
            <Head title="Client" />

            <div className="animate-settle @container flex min-w-0 flex-1 flex-col gap-4 p-4 sm:gap-5 sm:p-6">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 @min-[47rem]:flex">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                                Client
                            </h1>
                            <span
                                className="rounded-full bg-neutral-soft px-2 py-0.5 text-[0.6875rem] font-bold tracking-[0.06em] text-secondary-foreground uppercase"
                                title="Data awal berasal dari contoh. Perubahan dan client baru tetap tersimpan."
                            >
                                Data contoh
                            </span>
                        </div>
                        <p
                            className="mt-0.5 text-xs text-muted-foreground sm:text-[0.8438rem]"
                            data-numeric
                        >
                            {period.key === 'semua'
                                ? `Semua waktu · ${summary.newThisMonth} baru bulan ini`
                                : `Menjadi client ${periodDates}`}
                        </p>
                    </div>
                    <div className="col-span-2 row-start-2 flex min-w-0 items-center gap-3">
                        <PeriodFilter
                            period={period}
                            options={PERIODS}
                            heading="Menjadi client"
                            months
                            className="min-w-0 flex-1 justify-between @min-[47rem]:max-w-64 @min-[47rem]:flex-none"
                            onChange={(next) => go(next)}
                        />
                        {can('leads') && deletedClients.length > 0 && (
                            <DeletedClients clients={deletedClients} />
                        )}
                    </div>
                    {can('leads') && (
                        <Button
                            size="lg"
                            className="col-start-2 row-start-1 justify-self-end shadow-teal"
                            asChild
                        >
                            <Link href={addClient}>
                                <Plus strokeWidth={2} aria-hidden />
                                Tambah Client
                            </Link>
                        </Button>
                    )}
                </div>

                {failed && (
                    <p role="alert" className="text-sm text-destructive">
                        Koneksi terputus. Data sebelumnya masih ditampilkan.
                        Coba pilih filter lagi.
                    </p>
                )}

                <ClientLedger
                    summary={summary}
                    loading={loading}
                    endingSoonDays={endingSoonDays}
                    onContracts={() => go({ urut: 'kontrak' })}
                />

                <div
                    className="flex min-w-0 items-start gap-2"
                    role="group"
                    aria-label="Filter cepat client"
                >
                    <div
                        ref={quickFilters}
                        onScroll={({ currentTarget }) =>
                            setAtEnd(
                                currentTarget.scrollLeft +
                                    currentTarget.clientWidth >=
                                    currentTarget.scrollWidth - 1,
                            )
                        }
                        className="relative -mx-1 min-w-0 flex-1 overflow-x-auto px-1 pb-1 motion-safe:scroll-smooth"
                    >
                        <div className="flex min-w-max gap-2">
                            {statusFilter('semua', 'Semua')}
                            {statusFilter('deal', 'Deal')}
                            {statusFilter('client', 'Client aktif')}
                            <span
                                aria-hidden
                                className="mx-1 w-px shrink-0 self-stretch bg-border"
                            />
                            {statusFilter(
                                'segera',
                                `Habis ≤ ${endingSoonDays} hari`,
                            )}
                            {statusFilter('habis', 'Kontrak habis')}
                            {statusFilter('on-spot', 'On spot')}
                        </div>
                    </div>
                    <button
                        type="button"
                        className="grid size-11 shrink-0 place-items-center rounded-md text-primary-deep hover:bg-primary-soft @min-[50rem]:hidden"
                        aria-label={
                            atEnd
                                ? 'Kembali ke filter tahap'
                                : 'Lihat filter kontrak'
                        }
                        onClick={() => {
                            const strip = quickFilters.current;

                            if (strip) {
                                strip.scrollLeft = atEnd
                                    ? 0
                                    : strip.scrollLeft +
                                      strip.clientWidth * 0.8;
                            }
                        }}
                    >
                        <ChevronRight
                            aria-hidden
                            className={cn('size-4', atEnd && 'rotate-180')}
                        />
                    </button>
                </div>

                <div className="relative grid grid-cols-2 gap-2.5 @min-[47rem]:flex @min-[47rem]:flex-wrap @min-[47rem]:items-center @min-[58rem]:flex-nowrap">
                    <label
                        className={cn(
                            'col-span-2 flex min-w-0 items-center gap-2.5 rounded-md border border-border bg-card px-3.5 py-2.5 text-muted-foreground shadow-lift transition-[box-shadow,border-color] focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-ring/40 @min-[47rem]:w-full @min-[58rem]:flex-1',
                            canReset && 'mr-11 @min-[47rem]:mr-0',
                        )}
                    >
                        <Search
                            className="size-4 shrink-0"
                            strokeWidth={1.75}
                            aria-hidden
                        />
                        <span className="sr-only">Cari client</span>
                        <input
                            type="search"
                            value={query}
                            onChange={(event) => search(event.target.value)}
                            placeholder="Cari client…"
                            title="Cari nama, PIC, layanan, PJ, asal, atau kota"
                            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-[0.8438rem]"
                        />
                    </label>

                    {/* The channel list doubles as the read of where clients
                        come from: its counts stay whole whichever are picked. */}
                    <MultiFilterSelect
                        className={cn(
                            filterStyle,
                            'h-[2.625rem]',
                            channelPick.length > 0 && activeFilter,
                        )}
                        label="Channel"
                        allLabel="Semua channel"
                        noun="channel"
                        value={channelPick}
                        onChange={(picked) => {
                            setChannelPick(picked);
                            go({ channel: picked.join(',') });
                        }}
                        options={channels.map((channel) => ({
                            value: channel.key,
                            label: channel.label,
                            count: channel.count,
                            icon: (
                                <ChannelIcon
                                    channel={channel.key as ChannelKey}
                                />
                            ),
                        }))}
                    />

                    <FilterSelect
                        className={cn(
                            filterStyle,
                            '@min-[47rem]:max-w-48',
                            filters.layanan !== 'semua' && activeFilter,
                        )}
                        label="Layanan"
                        value={filters.layanan}
                        onChange={(value) => go({ layanan: value })}
                        options={[
                            { value: 'semua', label: 'Semua layanan' },
                            ...services.map((service) => ({
                                value: service,
                                label: service,
                            })),
                        ]}
                    />

                    <FilterSelect
                        className={cn(
                            filterStyle,
                            '@min-[47rem]:max-w-40',
                            filters.pj !== 'semua' && activeFilter,
                        )}
                        label="Penanggung jawab"
                        value={filters.pj}
                        onChange={(value) => go({ pj: value })}
                        options={[
                            { value: 'semua', label: 'Semua PJ' },
                            ...(filters.pj !== 'semua' &&
                            !owners.some((owner) => owner.key === filters.pj)
                                ? [
                                      {
                                          value: filters.pj,
                                          label:
                                              filters.pj === 'tanpa'
                                                  ? 'Belum ditentukan'
                                                  : filters.pj,
                                      },
                                  ]
                                : []),
                            ...owners.map((owner) => ({
                                value: owner.key,
                                label: owner.label,
                            })),
                        ]}
                    />

                    <FilterSelect
                        className={cn(filterStyle, '@min-[47rem]:max-w-56')}
                        label="Urutkan"
                        value={filters.urut}
                        onChange={(value) => go({ urut: value })}
                        options={SORTS.map((item) => ({
                            value: item.key,
                            label: item.label,
                        }))}
                    />

                    {canReset && (
                        <button
                            type="button"
                            onClick={reset}
                            title="Atur ulang filter"
                            className="absolute top-0 right-0 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-neutral-soft hover:text-primary-deep @min-[47rem]:static"
                        >
                            <RotateCcw
                                className="size-4"
                                strokeWidth={2}
                                aria-hidden
                            />
                            <span className="sr-only">Atur ulang filter</span>
                        </button>
                    )}
                </div>

                <div aria-busy={loading} className="min-w-0">
                    {total === 0 ? (
                        <section className="min-w-0 rounded-xl border border-border bg-card shadow-lift">
                            <NoClients />
                        </section>
                    ) : rows.total === 0 ? (
                        <section className="min-w-0 rounded-xl border border-border bg-card shadow-lift">
                            <EmptyResult onReset={reset} />
                        </section>
                    ) : (
                        <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lift">
                            <div className="min-w-0 px-3.5 sm:px-4">
                                <ClientsTable
                                    rows={rows.data}
                                    sort={filters.urut}
                                    onSort={(urut) => go({ urut })}
                                    endingSoonDays={endingSoonDays}
                                    selected={selected}
                                    onToggle={toggle}
                                    onToggleAll={toggleAll}
                                />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3.5 py-2 text-xs sm:px-4">
                                <p className="text-muted-foreground">
                                    Menampilkan{' '}
                                    <span
                                        className="font-bold text-foreground"
                                        data-numeric
                                    >
                                        {rows.from}–{rows.to}
                                    </span>{' '}
                                    dari{' '}
                                    <span
                                        className="font-bold text-foreground"
                                        data-numeric
                                    >
                                        {rows.total}
                                    </span>{' '}
                                    client · nilai{' '}
                                    <span
                                        className="font-bold text-foreground"
                                        data-numeric
                                    >
                                        {rupiah.format(summary.value)}
                                    </span>
                                </p>

                                <ListPager
                                    current={rows.current}
                                    last={rows.last}
                                    onPage={(page) => go({ page })}
                                />
                            </div>
                        </section>
                    )}
                </div>

                {/* Below the list, held to the bottom of the screen while the
                    list scrolls under it: placed above, it would push the rows
                    down the moment the first one is picked. */}
                {picked.length > 0 ? (
                    <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 -mt-2 flex justify-center">
                        <div
                            role="region"
                            aria-label="Client terpilih"
                            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card py-2.5 pr-2.5 pl-4 shadow-lift"
                        >
                            <p className="text-[0.8438rem] font-bold">
                                <span data-numeric>{picked.length}</span> client
                                dipilih
                                {picked.length < pickable.length ? (
                                    <button
                                        type="button"
                                        onClick={() => toggleAll(true)}
                                        className="ml-3 font-semibold text-primary-deep underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current"
                                    >
                                        Pilih semua di halaman ini
                                    </button>
                                ) : null}
                            </p>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => toggleAll(false)}
                                >
                                    Batal pilih
                                </Button>
                                {/* Ink to start it; red waits in the dialog,
                                    on the step that destroys. */}
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        setDoomed(picked);
                                        setConfirming(true);
                                    }}
                                    className="bg-ink-panel text-white hover:bg-ink-panel/90"
                                >
                                    <Trash2 strokeWidth={2} aria-hidden />
                                    Hapus
                                </Button>
                            </div>
                        </div>
                    </div>
                ) : null}

                <ConfirmDialog
                    open={confirming}
                    onOpenChange={setConfirming}
                    title={`Hapus ${doomed.length} client?`}
                    description="Client akan disembunyikan dari daftar, agenda, dan laporan. Seluruh data dan lampirannya bisa dipulihkan melalui menu Terhapus."
                    action={`Hapus ${doomed.length} client`}
                    busy={deleting}
                    destructive
                    onConfirm={remove}
                >
                    <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-lg bg-neutral-soft p-3 text-[0.8438rem] font-semibold">
                        {doomed.map((client) => (
                            <li key={client.id} className="truncate">
                                {client.company}
                            </li>
                        ))}
                    </ul>
                </ConfirmDialog>

                {/* The evaluation lens, after the day's work: which content
                    ended in a client, and who is holding them. */}
                <div className="grid min-w-0 gap-4 @min-[57rem]:grid-cols-[1.5fr_1fr]">
                    <Panel
                        title="Konten yang menghasilkan client"
                        meta={hasFilters ? 'sesuai filter' : '5 teratas'}
                    >
                        <ContentList items={sources} />
                    </Panel>

                    <Panel
                        title="Per penanggung jawab"
                        action={
                            filters.pj !== 'semua' ? (
                                <button
                                    type="button"
                                    onClick={() => go({ pj: 'semua' })}
                                    className="shrink-0 rounded-md bg-primary-soft px-3 py-1.5 text-sm font-bold text-primary-deep transition-colors hover:bg-accent"
                                >
                                    Semua PJ
                                </button>
                            ) : undefined
                        }
                    >
                        <ShareList
                            items={owners}
                            active={filters.pj === 'semua' ? null : filters.pj}
                            onPick={(key) => go({ pj: key ?? 'semua' })}
                            columnLabel="Nama"
                        />
                    </Panel>
                </div>
            </div>
        </>
    );
}

function NoClients() {
    const can = usePermissions();

    return (
        <div className="flex flex-col items-center gap-2 px-4 py-9 text-center sm:py-12">
            <span className="grid size-11 place-items-center rounded-lg bg-primary-soft text-primary-deep">
                <Briefcase className="size-5" strokeWidth={1.75} aria-hidden />
            </span>
            <p className="text-sm font-bold">Belum ada client aktif</p>
            <p className="max-w-[40ch] text-xs leading-relaxed text-muted-foreground">
                Client muncul di sini begitu sebuah lead mencapai tahap Client
                aktif. Client yang sudah berjalan sebelum sistem ini dipakai
                bisa ditambahkan langsung.
            </p>
            {can('leads') && (
                <Button className="mt-1 shadow-teal" asChild>
                    <Link href={addClient}>
                        <Plus strokeWidth={2} aria-hidden />
                        Tambah Client
                    </Link>
                </Button>
            )}
        </div>
    );
}

function EmptyResult({ onReset }: { onReset: () => void }) {
    return (
        <div className="flex flex-col items-center gap-2 px-4 py-9 text-center sm:py-12">
            <span className="grid size-11 place-items-center rounded-lg bg-primary-soft text-primary-deep">
                <Search className="size-5" strokeWidth={1.75} aria-hidden />
            </span>
            <p className="text-sm font-bold">Tidak ada client yang cocok</p>
            <p className="max-w-[38ch] text-xs leading-relaxed text-muted-foreground">
                Coba longgarkan salah satu filter, atau bersihkan semuanya untuk
                melihat seluruh client.
            </p>
            <button
                type="button"
                onClick={onReset}
                className="mt-1 rounded-md bg-primary-soft px-3 py-2 text-[0.8438rem] font-bold text-primary-deep transition-colors hover:bg-accent"
            >
                Atur ulang filter
            </button>
        </div>
    );
}

Clients.layout = {
    breadcrumbs: [
        {
            title: 'Client',
            href: clients(),
        },
    ],
};
