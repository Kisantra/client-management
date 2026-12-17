import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    CalendarSearch,
    Columns3,
    Plus,
    RotateCcw,
    Rows3,
    Search,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CountChip } from '@/components/count-chip';
import { FilterSelect } from '@/components/filter-select';
import { GroupSelect, LeadGroups } from '@/components/leads/lead-groups';
import type {
    GroupBy,
    LeadGroup,
    LeadPage,
} from '@/components/leads/lead-groups';
import { LeadSummary } from '@/components/leads/lead-summary';
import type { LeadTotals } from '@/components/leads/lead-summary';
import { LeadsBoard } from '@/components/leads/leads-board';
import type { BoardColumn } from '@/components/leads/leads-board';
import { LeadsTable } from '@/components/leads/leads-table';
import type { LeadSort } from '@/components/leads/leads-table';
import { ListPager } from '@/components/list-pager';
import { PeriodFilter } from '@/components/period-filter';
import type { Period } from '@/components/period-filter';
import { Button } from '@/components/ui/button';
import { CHANNEL_LABELS } from '@/data/dashboard';
import { rupiah, TODAY } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { watchLeadList } from '@/lib/lead-refresh';
import { cn } from '@/lib/utils';
import { leads } from '@/routes';
import { archive as leadArchive, create as leadsCreate } from '@/routes/leads';
import type { SharedProps } from '@/types/shared';

const filterStyle =
    'min-w-0 gap-1 px-2 text-xs sm:w-full @min-[20rem]:px-3 @min-[20rem]:text-[0.8438rem] @min-[47rem]:w-auto @min-[47rem]:px-2 @min-[58rem]:px-3 @min-[47rem]:grow @min-[58rem]:grow-0 data-[size=default]:h-[2.625rem] [&_[data-slot=select-value]]:truncate [&_[data-slot=select-value]]:block';

const SORTS: { key: LeadSort; label: string }[] = [
    { key: 'lama', label: 'Terlama di tahap' },
    { key: 'nilai', label: 'Estimasi terbesar' },
    { key: 'kontak', label: 'Kontak terlama' },
    { key: 'nama', label: 'Nama A–Z' },
    { key: 'masuk', label: 'Terbaru masuk' },
];

type Filters = {
    tahap: string;
    pj: string;
    grup: GroupBy;
    status: string;
    channel: string;
    q: string;
    urut: LeadSort;
    view: 'tabel' | 'papan';
    /** The active pipeline and the archive are separate selections. */
    tampil: 'aktif' | 'tutup';
    kolom: string | null;
    per: number;
};

type Props = {
    filters: Filters;
    defaultPj: string;
    groups: LeadGroup[];
    stages: { key: string; label: string; count: number }[];
    /** How many match the filters but have stopped, whatever is being shown. */
    closedCount: number;
    period: Period;
    periodDates: string;
    periodOptions: string[];
    totals: LeadTotals;
    rows: LeadPage | null;
    columns: BoardColumn[] | null;
};

export default function Leads({
    filters,
    defaultPj,
    groups,
    period,
    periodDates,
    periodOptions,
    stages,
    closedCount,
    totals,
    rows,
    columns,
}: Props) {
    const can = usePermissions();
    const team = usePage<SharedProps>().props.team ?? [];
    const owners = team.map((member) => member.name);
    // Staff choosing "Semua PJ" need pj=semua to survive later visits.
    const defaults: Record<string, string> = {
        periode: 'bulan-ini',
        tahap: 'semua',
        pj: defaultPj,
        grup: 'tanpa',
        status: 'semua',
        channel: 'semua',
        urut: 'lama',
        view: 'tabel',
        tampil: 'aktif',
    };

    if (!['semua', 'tanpa', ...owners].includes(filters.pj)) {
        owners.push(filters.pj);
    }

    /** The one control that types faster than the server can answer. */
    const [query, setQuery] = useState(filters.q);
    const typing = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(watchLeadList, []);

    useEffect(
        () => () => {
            if (typing.current) {
                clearTimeout(typing.current);
            }
        },
        [],
    );

    const boardView = filters.view === 'papan';

    const go = (
        patch: Record<string, string | number | null>,
        pages?: Record<string, number>,
    ) => {
        // A pending search must not restore an older period or page.
        if (typing.current) {
            clearTimeout(typing.current);
        }

        const next: Record<string, string> = {
            tahap: filters.tahap,
            pj: filters.pj,
            grup: filters.grup,
            status: filters.status,
            channel: filters.channel,
            periode: period.key,
            dari: period.from ?? '',
            sampai: period.to ?? '',
            q: query,
            urut: filters.urut,
            view: filters.view,
            tampil: filters.tampil,
        };

        for (const [key, value] of Object.entries(patch)) {
            next[key] = value === null ? '' : String(value);
        }

        if (next.view === 'papan') {
            delete next.tahap;
        }

        // Named windows stay relative, even when a bookmarked URL is reopened.
        if (next.periode !== 'khusus') {
            delete next.dari;
            delete next.sampai;
        }

        for (const key of Object.keys(next)) {
            if (next[key] === '' || next[key] === defaults[key]) {
                delete next[key];
            }
        }

        router.get(
            leads.url(),
            { ...next, halaman: pages },
            {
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

                    return false;
                },
            },
        );
    };

    const search = (value: string) => {
        setQuery(value);

        if (typing.current) {
            clearTimeout(typing.current);
        }

        typing.current = setTimeout(() => go({ q: value }), 350);
    };

    const closedView = filters.tampil === 'tutup';
    const showStage = (tahap: string) => go({ tahap, tampil: 'aktif' });
    const hasFilters =
        filters.tahap !== 'semua' ||
        filters.pj !== defaultPj ||
        filters.status === 'mandek' ||
        filters.channel !== 'semua' ||
        filters.q !== '' ||
        filters.tampil !== 'aktif';

    const canReset =
        hasFilters ||
        period.key !== defaults.periode ||
        filters.grup !== 'tanpa';
    const resetBySearch = canReset && (boardView || closedView);

    const reset = () => {
        setQuery('');
        go({ ...defaults, view: filters.view, q: '' });
    };

    const changePage = (page: number, groupKey?: string) => {
        if (groupKey === undefined) {
            go({ page });

            return;
        }

        const pages: Record<string, number> = {};

        for (const group of groups) {
            const current = group.key === groupKey ? page : group.rows.current;

            if (current > 1) {
                pages[group.key] = current;
            }
        }

        go({}, pages);
    };

    const renderTable = (rows: LeadPage, groupKey?: string) => (
        <section
            className={cn(
                'flex min-w-0 flex-col overflow-hidden bg-card',
                !groups.length && 'rounded-xl border border-border shadow-lift',
            )}
        >
            <div className="min-w-0 px-3.5 sm:px-4">
                <LeadsTable
                    rows={rows.data}
                    sort={filters.urut}
                    onSort={(urut) => go({ urut })}
                />
            </div>

            {(!groups.length || rows.last > 1) && (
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
                        lead
                        {!groups.length && (
                            <>
                                {' '}
                                · estimasi{' '}
                                <span
                                    className="font-bold text-foreground"
                                    data-numeric
                                >
                                    {rupiah.format(totals.value)}
                                </span>
                            </>
                        )}
                    </p>

                    <ListPager
                        current={rows.current}
                        last={rows.last}
                        onPage={(page) => changePage(page, groupKey)}
                    />
                </div>
            )}
        </section>
    );

    const total = stages.reduce((sum, stage) => sum + stage.count, 0);

    return (
        <>
            <Head title="Leads" />

            <div className="animate-settle @container flex min-w-0 flex-1 flex-col gap-4 p-4 sm:gap-5 sm:p-6">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 @min-[47rem]:flex">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                                Leads
                            </h1>
                            <span
                                className="rounded-full bg-neutral-soft px-2 py-0.5 text-[0.6875rem] font-bold tracking-[0.06em] text-secondary-foreground uppercase"
                                title="Data awal berasal dari contoh. Perubahan dan lead baru tetap tersimpan."
                            >
                                Data contoh
                            </span>
                        </div>
                        <p
                            className="mt-0.5 text-xs text-muted-foreground sm:text-[0.8438rem]"
                            data-numeric
                        >
                            {period.key === 'semua'
                                ? 'Semua tanggal masuk'
                                : `Masuk ${periodDates}`}
                            {closedView && (
                                <Link
                                    href={leadArchive()}
                                    className="ml-3 inline-block font-bold text-primary-deep underline-offset-4 hover:underline"
                                >
                                    Lihat semua di Arsip Leads
                                </Link>
                            )}
                        </p>
                    </div>

                    <div className="col-span-2 row-start-2 flex min-w-0 items-center gap-3">
                        <PeriodFilter
                            period={period}
                            options={periodOptions}
                            heading="Tanggal masuk lead"
                            months
                            latestDate={TODAY}
                            className="min-w-0 flex-1 justify-between @min-[47rem]:max-w-64 @min-[47rem]:flex-none"
                            onChange={(next) => go(next)}
                        />
                        <div
                            className="relative isolate flex shrink-0 rounded-md border border-border bg-card p-1 shadow-lift"
                            role="group"
                            aria-label="Tampilan lead"
                        >
                            <span
                                aria-hidden
                                className="pointer-events-none absolute inset-1 -z-10"
                            >
                                <span
                                    className={cn(
                                        'block h-full w-1/2 rounded-sm bg-primary motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out',
                                        boardView && 'translate-x-full',
                                    )}
                                />
                            </span>
                            <ViewButton
                                active={!boardView}
                                onClick={() => go({ view: 'tabel' })}
                                label="Tabel"
                            >
                                <Rows3 className="size-4" strokeWidth={2} />
                            </ViewButton>
                            <ViewButton
                                active={boardView}
                                onClick={() =>
                                    go({ view: 'papan', tampil: 'aktif' })
                                }
                                label="Papan"
                            >
                                <Columns3 className="size-4" strokeWidth={2} />
                            </ViewButton>
                        </div>
                    </div>
                    {can('leads') && (
                        <Button
                            size="lg"
                            className="col-start-2 row-start-1 justify-self-end shadow-teal"
                            asChild
                        >
                            <Link href={leadsCreate()}>
                                <Plus strokeWidth={2} aria-hidden />
                                Tambah Lead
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

                <div
                    inert={boardView}
                    className={cn(
                        'grid min-w-0 grid-cols-1 motion-safe:transition-[grid-template-rows,opacity,visibility,margin-bottom] motion-safe:duration-300 motion-safe:ease-out',
                        boardView
                            ? 'invisible -mb-4 grid-rows-[0fr] opacity-0 sm:-mb-5'
                            : 'grid-rows-[1fr] opacity-100',
                    )}
                >
                    <div className="min-h-0 min-w-0 overflow-clip [overflow-clip-margin:4px]">
                        <LeadSummary
                            totals={totals}
                            closed={closedView}
                            loading={loading}
                        />
                        <div className="-mx-1 mt-4 overflow-x-auto px-1 pb-1 sm:mt-5">
                            <div className="flex min-w-max gap-2">
                                <CountChip
                                    label="Semua"
                                    count={total}
                                    active={
                                        !closedView && filters.tahap === 'semua'
                                    }
                                    onClick={() => showStage('semua')}
                                />
                                {stages.map((item) => (
                                    <CountChip
                                        key={item.key}
                                        label={item.label}
                                        count={item.count}
                                        active={
                                            !closedView &&
                                            filters.tahap === item.key
                                        }
                                        onClick={() => showStage(item.key)}
                                    />
                                ))}

                                {/* Stopping is separate from the stage where the lead stopped. */}
                                <span
                                    className="mx-1 w-px shrink-0 self-stretch bg-border"
                                    aria-hidden
                                />

                                <CountChip
                                    label="Tidak lanjut"
                                    count={closedCount}
                                    active={closedView}
                                    tone="closed"
                                    onClick={() =>
                                        go(
                                            closedView
                                                ? {
                                                      tampil: 'aktif',
                                                      tahap: 'semua',
                                                  }
                                                : {
                                                      tampil: 'tutup',
                                                      tahap: 'semua',
                                                      view: 'tabel',
                                                      status: 'semua',
                                                  },
                                        )
                                    }
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="relative grid grid-cols-2 gap-2.5 @min-[47rem]:flex @min-[47rem]:flex-wrap @min-[47rem]:items-center @min-[58rem]:flex-nowrap">
                    <label
                        className={cn(
                            'col-span-2 flex min-w-0 items-center gap-2.5 rounded-md border border-border bg-card px-3.5 py-2.5 text-muted-foreground shadow-lift transition-[box-shadow,border-color] focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-ring/40 @min-[47rem]:w-full @min-[58rem]:flex-1',
                            resetBySearch && 'mr-11 @min-[47rem]:mr-0',
                        )}
                    >
                        <Search
                            className="size-4 shrink-0"
                            strokeWidth={1.75}
                            aria-hidden
                        />
                        <span className="sr-only">Cari lead</span>
                        <input
                            type="search"
                            value={query}
                            onChange={(event) => search(event.target.value)}
                            placeholder="Cari lead…"
                            title="Cari nama, PIC, PJ, layanan, atau sumber lead"
                            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-[0.8438rem]"
                        />
                    </label>

                    <FilterSelect
                        className={filterStyle}
                        label="Channel"
                        value={filters.channel}
                        onChange={(value) => go({ channel: value })}
                        options={[
                            { value: 'semua', label: 'Semua channel' },
                            ...Object.entries(CHANNEL_LABELS).map(
                                ([value, label]) => ({ value, label }),
                            ),
                        ]}
                    />

                    <FilterSelect
                        className={cn(
                            filterStyle,
                            '@min-[47rem]:max-w-40',
                            filters.pj !== 'semua' &&
                                'border-primary/30 bg-primary-soft text-primary-deep dark:bg-primary-soft',
                        )}
                        label="Penanggung jawab"
                        value={filters.pj}
                        onChange={(value) => go({ pj: value })}
                        options={[
                            { value: 'semua', label: 'Semua PJ' },
                            { value: 'tanpa', label: 'Tanpa PJ' },
                            ...owners.map((name) => ({
                                value: name,
                                label: name,
                            })),
                        ]}
                    />
                    <FilterSelect
                        className={filterStyle}
                        label="Urutkan"
                        value={filters.urut}
                        onChange={(value) => go({ urut: value })}
                        options={SORTS.map((item) => ({
                            value: item.key,
                            label: item.label,
                        }))}
                    />
                    {!boardView && (
                        <GroupSelect
                            value={filters.grup}
                            onChange={(grup) => go({ grup })}
                        />
                    )}

                    {closedView ? null : (
                        <button
                            type="button"
                            onClick={() =>
                                go({
                                    status:
                                        filters.status === 'mandek'
                                            ? 'semua'
                                            : 'mandek',
                                })
                            }
                            title="Lead yang sudah melewati batas waktu di tahapnya"
                            aria-pressed={filters.status === 'mandek'}
                            className={cn(
                                'inline-flex shrink-0 items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-[0.8438rem] font-bold shadow-lift transition-colors',
                                filters.status === 'mandek'
                                    ? 'border-destructive bg-destructive text-destructive-foreground'
                                    : 'border-border bg-card text-secondary-foreground hover:border-destructive/40 hover:text-destructive',
                            )}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'size-1.5 rounded-full',
                                    filters.status === 'mandek'
                                        ? 'bg-current'
                                        : 'bg-destructive',
                                )}
                            />
                            Hanya mandek
                        </button>
                    )}

                    {canReset ? (
                        <button
                            type="button"
                            onClick={reset}
                            title="Atur ulang filter"
                            className={cn(
                                'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-2 py-2.5 text-[0.8438rem] font-bold text-muted-foreground transition-colors hover:bg-neutral-soft hover:text-primary-deep',
                                resetBySearch &&
                                    'absolute top-0 right-0 h-11 @min-[47rem]:static',
                            )}
                        >
                            <RotateCcw
                                className="size-4"
                                strokeWidth={2}
                                aria-hidden
                            />
                            <span
                                className={
                                    resetBySearch
                                        ? 'sr-only'
                                        : '@min-[47rem]:sr-only'
                                }
                            >
                                Atur ulang
                            </span>
                        </button>
                    ) : null}
                </div>

                <div
                    key={filters.view}
                    aria-busy={loading}
                    className="flex min-w-0 flex-col gap-4 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
                >
                    {totals.count === 0 ? (
                        <section className="min-w-0 rounded-xl border border-border bg-card shadow-lift">
                            <EmptyResult
                                filtered={hasFilters}
                                bounded={period.key !== 'semua'}
                                onReset={reset}
                                onAllTime={() => go({ periode: 'semua' })}
                                onAllOwners={
                                    !hasFilters && defaultPj !== 'semua'
                                        ? () => go({ pj: 'semua' })
                                        : undefined
                                }
                            />
                        </section>
                    ) : boardView && columns ? (
                        <>
                            <LeadsBoard
                                columns={columns}
                                loadMore={(stage, per) =>
                                    go({ kolom: stage, per })
                                }
                            />
                            <p className="text-xs text-muted-foreground">
                                Seret kartu antar kolom, atau pakai menu di tiap
                                kartu.{' '}
                                <span
                                    className="font-bold text-foreground"
                                    data-numeric
                                >
                                    {totals.count}
                                </span>{' '}
                                lead · estimasi{' '}
                                <span
                                    className="font-bold text-foreground"
                                    data-numeric
                                >
                                    {rupiah.format(totals.value)}
                                </span>
                            </p>
                        </>
                    ) : groups.length ? (
                        <LeadGroups
                            key={filters.grup}
                            by={filters.grup}
                            groups={groups}
                        >
                            {(group) => renderTable(group.rows, group.key)}
                        </LeadGroups>
                    ) : rows ? (
                        renderTable(rows)
                    ) : null}
                </div>
            </div>
        </>
    );
}

function ViewButton({
    children,
    active,
    onClick,
    label,
}: {
    children: React.ReactNode;
    active: boolean;
    onClick: () => void;
    label: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-sm px-2 py-1.5 text-[0.8438rem] font-bold transition-colors @min-[24rem]:px-3',
                active
                    ? 'text-primary-foreground'
                    : 'text-secondary-foreground hover:text-primary-deep',
            )}
        >
            {children}
            <span className="sr-only @min-[23rem]:not-sr-only">{label}</span>
        </button>
    );
}

function EmptyResult({
    filtered,
    bounded,
    onReset,
    onAllTime,
    onAllOwners,
}: {
    filtered: boolean;
    bounded: boolean;
    onReset: () => void;
    onAllTime: () => void;
    onAllOwners?: () => void;
}) {
    let title = 'Belum ada lead di pipeline';
    let description = 'Tambahkan lead pertama untuk mulai memantau pipeline.';

    if (onAllOwners) {
        title = bounded
            ? 'Belum ada lead untukmu pada periode ini'
            : 'Belum ada lead untukmu';
        description = bounded
            ? 'Coba periode lain atau lihat lead seluruh tim.'
            : 'Pilih Semua PJ untuk melihat lead seluruh tim.';
    } else if (filtered) {
        title = 'Tidak ada lead yang cocok';
        description = 'Coba ubah kata kunci atau filter yang dipilih.';
    } else if (bounded) {
        title = 'Belum ada lead masuk pada periode ini';
        description = 'Pilih periode lain atau lihat lead dari semua waktu.';
    }

    return (
        <div className="flex flex-col items-center gap-2 px-4 py-9 text-center sm:py-12">
            <span className="mb-1 grid size-11 place-items-center rounded-lg bg-primary-soft text-primary-deep">
                <CalendarSearch
                    className="size-5"
                    strokeWidth={1.75}
                    aria-hidden
                />
            </span>
            <p className="text-sm font-bold">{title}</p>
            <p className="max-w-[44ch] text-[0.8438rem] text-muted-foreground">
                {description}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
                {bounded && (
                    <Button type="button" variant="outline" onClick={onAllTime}>
                        Lihat semua waktu
                    </Button>
                )}
                {onAllOwners && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onAllOwners}
                    >
                        Lihat semua PJ
                    </Button>
                )}
                {filtered && (
                    <Button type="button" variant="ghost" onClick={onReset}>
                        Atur ulang filter
                    </Button>
                )}
            </div>
        </div>
    );
}

Leads.layout = {
    breadcrumbs: [
        {
            title: 'Leads',
            href: leads(),
        },
    ],
};
