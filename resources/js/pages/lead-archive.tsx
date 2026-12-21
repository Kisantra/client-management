import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Archive,
    ArrowDown,
    ArrowUpRight,
    RotateCcw,
    Search,
    SearchX,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FilterSelect } from '@/components/filter-select';
import { LeadOwner } from '@/components/leads/lead-owner';
import { StageMark } from '@/components/leads/stage-mark';
import { ListPager } from '@/components/list-pager';
import { PeriodFilter } from '@/components/period-filter';
import type { Period } from '@/components/period-filter';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { asDate, TODAY } from '@/data/leads';
import type { Lead } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import {
    useCloseReasons,
    usePipeline,
    useStageLabels,
} from '@/hooks/use-pipeline';
import { reopenLead, watchLeadList } from '@/lib/lead-refresh';
import { rowLink } from '@/lib/row-link';
import { cn } from '@/lib/utils';
import { leads } from '@/routes';
import { archive, show } from '@/routes/leads';
import type { SharedProps } from '@/types/shared';

type ArchivedLead = Lead & { closedNote: string | null };
type Filters = {
    q: string;
    pj: string;
    tahap: string;
    alasan: string;
    kembali: string;
};
type ArchiveRequest = {
    params: Record<string, string | number | null>;
    preserveScroll: boolean;
};
type Props = {
    filters: Filters;
    period: Period;
    periodOptions: string[];
    reasonCounts: Record<string, number>;
    rows: ArchivedLead[];
    pagination: {
        current: number;
        last: number;
        from: number;
        to: number;
        total: number;
    };
};

const dateFormat = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});
const selectStyle =
    'min-w-0 w-full sm:w-full truncate data-[size=default]:h-10 [&_[data-slot=select-value]]:truncate';

export default function LeadArchive({
    filters,
    period,
    periodOptions,
    reasonCounts,
    rows,
    pagination,
}: Props) {
    const can = usePermissions();
    const { team, counts } = usePage<SharedProps>().props;
    const { stages } = usePipeline();
    const reasons = [{ key: 'semua', label: 'Semua' }, ...useCloseReasons()];
    const [query, setQuery] = useState(filters.q);
    const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState<ArchiveRequest | null>(null);
    const [selected, setSelected] = useState<ArchivedLead | null>(null);
    const owners = (team ?? []).map((member) => member.name);

    if (!['semua', 'tanpa', ...owners].includes(filters.pj)) {
        owners.push(filters.pj);
    }

    useEffect(watchLeadList, []);
    useEffect(
        () => () => {
            if (typing.current) {
                clearTimeout(typing.current);
            }
        },
        [],
    );

    const visit = (request: ArchiveRequest) => {
        router.get(archive.url(), request.params, {
            preserveState: true,
            preserveScroll: request.preserveScroll,
            replace: true,
            onStart: () => {
                setLoading(true);
                setFailed(null);
            },
            onFinish: () => setLoading(false),
            onNetworkError: () => {
                setFailed(request);

                return false;
            },
        });
    };

    const go = (
        changes: Partial<Filters> & {
            periode?: string;
            dari?: string;
            sampai?: string;
            page?: number;
        },
    ) => {
        if (typing.current) {
            clearTimeout(typing.current);
        }

        const next = {
            ...filters,
            q: query,
            periode: period.key,
            dari: period.from,
            sampai: period.to,
            ...changes,
        };
        const params = Object.fromEntries(
            Object.entries(next).filter(([key, value]) => {
                if (key === 'dari' || key === 'sampai') {
                    return next.periode === 'khusus';
                }

                return key === 'q'
                    ? value !== ''
                    : value !== 'semua' && value !== 1;
            }),
        );
        visit({ params, preserveScroll: !changes.page });
    };
    const search = (value: string) => {
        setQuery(value);

        if (typing.current) {
            clearTimeout(typing.current);
        }

        if (value === '') {
            go({ q: '' });
        } else {
            typing.current = setTimeout(() => go({ q: value }), 320);
        }
    };
    const reset = () => {
        setQuery('');
        go({
            q: '',
            tahap: 'semua',
            pj: 'semua',
            alasan: 'semua',
            kembali: 'semua',
            periode: 'semua',
        });
    };
    const filtered =
        Boolean(query) ||
        filters.tahap !== 'semua' ||
        filters.pj !== 'semua' ||
        filters.alasan !== 'semua' ||
        filters.kembali !== 'semua' ||
        period.key !== 'semua';
    const total = counts?.archivedLeads ?? 0;
    const manage = can('leads');

    return (
        <>
            <Head title="Arsip Leads" />
            <div className="animate-settle @container min-w-0 space-y-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                            Arsip Leads
                        </h1>
                        <p
                            className="mt-1 text-[0.8438rem] text-muted-foreground"
                            aria-live="polite"
                            data-numeric
                        >
                            {filtered
                                ? `${pagination.total.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} lead ditutup`
                                : `${total.toLocaleString('id-ID')} lead ditutup`}
                        </p>
                    </div>
                    {filtered && rows.length ? (
                        <Button
                            variant="outline"
                            onClick={reset}
                            className="bg-card font-bold text-primary-deep"
                        >
                            <X aria-hidden /> Atur ulang filter
                        </Button>
                    ) : (
                        <Button
                            asChild
                            variant="outline"
                            className="bg-card font-bold text-primary-deep"
                        >
                            <Link href={leads()}>
                                Leads aktif <ArrowUpRight aria-hidden />
                            </Link>
                        </Button>
                    )}
                </div>
                <div
                    role="group"
                    aria-label="Alasan penutupan"
                    className="grid grid-cols-2 gap-2 @min-[41rem]:flex @min-[41rem]:gap-6 @min-[41rem]:border-b"
                >
                    {reasons.map(({ key, label }) => {
                        const active = filters.alasan === key;

                        return (
                            <button
                                key={key}
                                type="button"
                                aria-pressed={active}
                                onClick={() => go({ alasan: key })}
                                className={cn(
                                    'flex min-h-11 items-center justify-between gap-1.5 rounded-md border px-2 py-2 text-left text-xs font-bold transition-colors @min-[41rem]:-mb-px @min-[41rem]:gap-2 @min-[41rem]:rounded-none @min-[41rem]:border-0 @min-[41rem]:border-b @min-[41rem]:bg-transparent @min-[41rem]:px-0 @min-[41rem]:pb-3 @min-[41rem]:text-[0.8438rem]',
                                    active
                                        ? 'border-primary bg-primary-soft text-primary-deep'
                                        : 'border-border bg-card text-muted-foreground hover:text-foreground @min-[41rem]:border-transparent',
                                )}
                            >
                                {label}
                                <span
                                    data-numeric
                                    className={cn(
                                        'rounded-full px-2 py-0.5 text-[0.6875rem]',
                                        active
                                            ? 'bg-primary text-primary-foreground'
                                            : 'bg-neutral-soft text-secondary-foreground',
                                    )}
                                >
                                    {reasonCounts[key] ?? 0}
                                </span>
                            </button>
                        );
                    })}
                </div>
                <div>
                    <Button
                        type="button"
                        variant={
                            filters.kembali === 'semua' ? 'outline' : 'default'
                        }
                        aria-pressed={filters.kembali !== 'semua'}
                        onClick={() =>
                            go({
                                kembali:
                                    filters.kembali === 'semua'
                                        ? 'jatuh-tempo'
                                        : 'semua',
                                alasan: 'semua',
                            })
                        }
                    >
                        Perlu dihubungi kembali
                    </Button>
                </div>
                <div className="grid grid-cols-2 items-center gap-2.5 @min-[47rem]:grid-cols-[minmax(12rem,1fr)_10.5rem_10.5rem_auto]">
                    <div className="relative col-span-2 @min-[47rem]:col-span-1">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden
                        />
                        <input
                            aria-label="Cari di arsip"
                            placeholder="Cari lead, PIC, atau catatan…"
                            value={query}
                            onChange={(event) => search(event.target.value)}
                            className="h-10 w-full rounded-md border bg-card pr-10 pl-9 text-[0.8438rem] shadow-lift outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30"
                        />
                        {query && (
                            <button
                                type="button"
                                aria-label="Hapus pencarian"
                                onClick={() => search('')}
                                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        )}
                    </div>
                    <FilterSelect
                        label="Tahap terakhir"
                        value={filters.tahap}
                        className={selectStyle}
                        onChange={(tahap) => go({ tahap })}
                        options={[
                            { value: 'semua', label: 'Semua tahap' },
                            ...stages.map((stage) => ({
                                value: stage.key,
                                label: stage.label,
                            })),
                        ]}
                    />
                    <FilterSelect
                        label="Penanggung jawab"
                        value={filters.pj}
                        className={selectStyle}
                        onChange={(pj) => go({ pj })}
                        options={[
                            { value: 'semua', label: 'Semua PJ' },
                            { value: 'tanpa', label: 'Tanpa PJ' },
                            ...owners.map((name) => ({
                                value: name,
                                label: name,
                            })),
                        ]}
                    />
                    <PeriodFilter
                        period={period}
                        options={periodOptions}
                        heading="Tanggal penutupan"
                        months
                        latestDate={TODAY}
                        className="col-span-2 h-10 w-full justify-between @min-[47rem]:col-span-1 @min-[47rem]:max-w-52"
                        onChange={go}
                    />
                </div>
                {failed && (
                    <p role="alert" className="text-sm text-destructive">
                        Koneksi terputus. Data sebelumnya masih ditampilkan.{' '}
                        <button
                            className="font-bold underline"
                            onClick={() => visit(failed)}
                        >
                            Coba lagi
                        </button>
                    </p>
                )}
                <div
                    aria-busy={loading}
                    className={cn(
                        'rounded-xl border bg-card px-4 shadow-lift transition-opacity sm:px-5',
                        loading && 'opacity-65',
                    )}
                >
                    {rows.length ? (
                        <>
                            <table className="block w-full table-fixed text-left @min-[58rem]:table">
                                <caption className="sr-only">
                                    Lead yang sudah ditutup, diurutkan dari
                                    tanggal penutupan terbaru
                                </caption>
                                <thead className="hidden @min-[58rem]:table-header-group">
                                    <tr className="border-b text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground uppercase">
                                        <th
                                            scope="col"
                                            className="w-[25%] py-3.5"
                                        >
                                            Lead
                                        </th>
                                        <th scope="col" className="w-[13%]">
                                            <span className="inline-flex items-center gap-1">
                                                Ditutup{' '}
                                                <ArrowDown
                                                    className="size-3"
                                                    aria-hidden
                                                />
                                            </span>
                                        </th>
                                        <th scope="col">Alasan penutupan</th>
                                        <th scope="col" className="w-[14%]">
                                            Tahap terakhir
                                        </th>
                                        <th scope="col" className="w-[16%]">
                                            PJ
                                        </th>
                                        {manage && (
                                            <th scope="col" className="w-28">
                                                <span className="sr-only">
                                                    Tindakan
                                                </span>
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="block @min-[58rem]:table-row-group">
                                    {rows.map((lead) => (
                                        <ArchiveRow
                                            key={lead.id}
                                            lead={lead}
                                            restore={
                                                manage ? setSelected : undefined
                                            }
                                        />
                                    ))}
                                </tbody>
                            </table>
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t py-3 text-xs text-muted-foreground">
                                <span data-numeric>
                                    {pagination.from}–{pagination.to} dari{' '}
                                    {pagination.total} lead
                                </span>
                                {pagination.last > 1 && (
                                    <ListPager
                                        current={pagination.current}
                                        last={pagination.last}
                                        onPage={(page) => go({ page })}
                                    />
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center gap-2 py-14 text-center">
                            {filtered ? (
                                <SearchX
                                    aria-hidden
                                    className="size-7 text-muted-foreground"
                                />
                            ) : (
                                <Archive
                                    aria-hidden
                                    className="size-7 text-muted-foreground"
                                />
                            )}
                            <h2 className="font-extrabold">
                                {filtered
                                    ? 'Tidak ada lead yang cocok'
                                    : 'Belum ada lead di arsip'}
                            </h2>
                            {filtered ? (
                                <Button variant="outline" onClick={reset}>
                                    Atur ulang filter
                                </Button>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    Lead yang ditutup akan muncul di sini.
                                </p>
                            )}
                        </div>
                    )}
                </div>
                {manage && selected && (
                    <ReopenDialog
                        lead={selected}
                        onClose={() => setSelected(null)}
                    />
                )}
            </div>
        </>
    );
}

function ArchiveRow({
    lead,
    restore,
}: {
    lead: ArchivedLead;
    restore?: (lead: ArchivedLead) => void;
}) {
    const href = show(lead.id);

    return (
        <tr
            {...rowLink(href)}
            className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b py-4 text-[0.8438rem] transition-colors last:border-0 hover:bg-neutral-soft/60 @min-[58rem]:table-row"
        >
            <th
                scope="row"
                className="min-w-0 font-normal @min-[58rem]:py-4 @min-[58rem]:pr-4"
            >
                <Link
                    href={href}
                    className="font-bold wrap-anywhere underline-offset-4 hover:text-primary-deep hover:underline"
                >
                    {lead.company}
                </Link>
                <span
                    className="mt-0.5 block truncate text-xs text-muted-foreground"
                    title={lead.service}
                >
                    {lead.service}
                </span>
            </th>
            <td
                className="self-start text-right text-xs font-semibold text-muted-foreground @min-[58rem]:text-left @min-[58rem]:text-secondary-foreground"
                data-numeric
            >
                {lead.closedAt ? (
                    <time dateTime={lead.closedAt}>
                        {dateFormat.format(asDate(lead.closedAt))}
                    </time>
                ) : (
                    'Tanpa tanggal'
                )}
            </td>
            <td className="col-span-2 min-w-0 @min-[58rem]:pr-5">
                <span className="font-semibold text-secondary-foreground">
                    {lead.closedReason ?? 'Tanpa alasan'}
                </span>
                {lead.revisitOn && (
                    <p className="mt-1 text-xs font-semibold text-primary-deep">
                        Hubungi kembali ·{' '}
                        {dateFormat.format(asDate(lead.revisitOn))}
                    </p>
                )}
                {lead.closedNote && (
                    <span
                        className="mt-0.5 line-clamp-2 text-xs wrap-anywhere text-muted-foreground"
                        title={lead.closedNote}
                    >
                        {lead.closedNote}
                    </span>
                )}
            </td>
            <td className="col-start-1">
                <StageMark stage={lead.stage} />
            </td>
            <td className="col-start-1 min-w-0 @min-[58rem]:pr-3">
                <LeadOwner owner={lead.owner} />
            </td>
            {restore && (
                <td className="col-start-2 row-span-2 row-start-3 text-right">
                    <Button
                        variant="ghost"
                        className="h-10 bg-primary-soft px-3 text-xs font-bold text-primary-deep hover:bg-primary hover:text-primary-foreground @min-[58rem]:h-9"
                        aria-label={`Buka lagi ${lead.company}`}
                        onClick={() => restore(lead)}
                    >
                        <RotateCcw aria-hidden className="size-3.5" /> Buka lagi
                    </Button>
                </td>
            )}
        </tr>
    );
}

function ReopenDialog({
    lead,
    onClose,
}: {
    lead: ArchivedLead;
    onClose: () => void;
}) {
    const labels = useStageLabels();
    const [saving, setSaving] = useState(false);

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !saving) {
                    onClose();
                }
            }}
        >
            <DialogContent
                showCloseButton={!saving}
                className="bg-card sm:max-w-md"
            >
                <DialogHeader>
                    <DialogTitle className="pr-4 wrap-anywhere">
                        Buka lagi {lead.company}?
                    </DialogTitle>
                    <DialogDescription className="leading-relaxed">
                        Lead kembali ke tahap{' '}
                        <strong className="text-foreground">
                            {labels[lead.stage]}
                        </strong>{' '}
                        dan hitungan hari dimulai dari hari ini. Riwayat
                        penutupan tetap tersimpan di Catatan.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button
                        variant="outline"
                        disabled={saving}
                        onClick={onClose}
                    >
                        Batal
                    </Button>
                    <Button
                        disabled={saving}
                        onClick={() => {
                            setSaving(true);
                            reopenLead(lead.id, onClose);
                        }}
                    >
                        <RotateCcw aria-hidden />
                        {saving ? 'Membuka…' : 'Buka lagi'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
