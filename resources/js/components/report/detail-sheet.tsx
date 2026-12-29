/**
 * Operate · Laporan Berkala. Inspect the records behind a figure without losing the graph.
 * The period follows the reader into a right-hand sheet, full width on phones.
 * Result first, then cohort and filters, then a ledger linking to the original records.
 * Keep one teal selection and align numbers. Dates and status remain readable without hover.
 * Each change shares one query between the table, browser address and filtered CSV.
 */
import {
    ArrowUpRight,
    SearchX,
    BriefcaseBusiness,
    CalendarDays,
    Layers3,
    SlidersHorizontal,
    UserRound,
    ChevronLeft,
    ChevronRight,
    Download,
    RotateCcw,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChannelSample } from '@/components/report/channel-comparison';
import { DetailLedger } from '@/components/report/detail-ledger';
import type { Row } from '@/components/report/detail-ledger';
import type {
    LossDimension,
    RecoveryGroup,
} from '@/components/report/loss-comparison';
import type { RecoveryFilter } from '@/components/report/recovery-comparison';
import { RecoveryLedger } from '@/components/report/recovery-ledger';
import { RecoveryHistory } from '@/components/report/recovery-performance';
import {
    PriorityControls,
    PriorityGroups,
} from '@/components/report/recovery-priority';
import type { Priority } from '@/components/report/recovery-priority';
import { nf } from '@/components/report/report-section';
import { format, leadCount } from '@/components/report/report-trend';
import type { Figure } from '@/components/report/report-trend';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetClose,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { asDate } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { show as showContent } from '@/routes/content';
import { details, exportMethod } from '@/routes/report';

const labels = { channel: 'Channel', pj: 'PJ', layanan: 'Layanan' };
type Filter = keyof typeof labels;
type Outcome = 'semua' | 'berhasil' | 'belum';
export type Detail = {
    metrik: Figure['key'];
    asal_konten?: string;
    alasan?: string;
    kembali?: RecoveryGroup | 'semua';
    prioritas?: Priority | 'semua';
    urut_prioritas?: 'nilai';
    cakupan_prioritas?: 'periode';
    pemulihan?: RecoveryFilter;
    hasil_kontak?: string;
    kepatuhan?: string;
    pj_aktivitas?: string;
    pj_pemulihan?: string;
    hari_pemulihan?: string;
    durasi_pemulihan?: '1';
    titik?: LossDimension;
    kelompok?: string;
    kohor?: string;
    performa_channel?: '1';
    performa_pj?: '1';
    tindak_lanjut?: 'semua' | 'selesai' | 'belum' | 'terlambat';
    durasi?: string;
    awal?: string;
    akhir?: string;
    geser?: string;
    tahap?: string;
    jalur?: 'belum' | 'aktif' | 'mandek' | 'berhenti';
    berhenti?: string;
    aktif?: string;
    hasil?: Outcome;
    page?: string;
} & Partial<Record<Filter, string>>;
export type Inspect = (selection: Detail) => void;

export function readDetail(url: string, figures: Figure[]): Detail | null {
    const params = new URL(url, 'http://localhost').searchParams;
    // Both tabs can inspect the same lead cohort without switching reports.
    const metric =
        params.get('asal_konten') && params.get('metrik') === 'conversion'
            ? 'conversion'
            : figures.find((f) => f.key === params.get('metrik'))?.key;

    if (!metric) {
        return null;
    }

    const filters = Object.fromEntries(
        [
            'asal_konten',
            'alasan',
            'kembali',
            'prioritas',
            'urut_prioritas',
            'cakupan_prioritas',
            'pemulihan',
            'hasil_kontak',
            'kepatuhan',
            'pj_aktivitas',
            'pj_pemulihan',
            'hari_pemulihan',
            'durasi_pemulihan',
            'titik',
            'kelompok',
            'kohor',
            'performa_channel',
            'performa_pj',
            'tindak_lanjut',
            'durasi',
            'channel',
            'pj',
            'layanan',
            'awal',
            'akhir',
            'geser',
            'tahap',
            'jalur',
            'berhenti',
            'aktif',
            'hasil',
            'page',
        ].flatMap((k) => (params.get(k) ? [[k, params.get(k)]] : [])),
    );

    return { metrik: metric, ...filters };
}

type Results = {
    period: string;
    selection: string;
    options: Record<Filter, { value: string; label: string }[]>;
    count: number;
    converted: number;
    priorities?: Record<Priority, number>;
    median?: number | null;
    until?: string;
    performance?: ChannelSample;
    tasks?: { done: number; overdue: number; rate: number | null };
    conversion: number | null;
    total: number;
    value: number;
    rows: Row[];
    size: number;
    page: number;
};

const focus =
    'outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary';

function PerformanceSummary({
    data,
    showValue,
    horizon,
    recovery,
}: {
    recovery: boolean;
    horizon?: string;
    data?: Results;
    showValue: boolean;
}) {
    const rate = data?.tasks ? data.tasks.rate : data?.conversion;

    return (
        <div
            className="mx-4 flex items-center gap-3 rounded-xl bg-primary-soft p-3 text-primary-deep sm:mx-6 sm:gap-5 sm:px-5 sm:py-4"
            data-numeric
            aria-live="polite"
        >
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                {rate != null && (
                    <svg
                        viewBox="0 0 48 48"
                        aria-hidden
                        className="size-9 -rotate-90 max-[360px]:hidden sm:size-12"
                        fill="none"
                        strokeWidth="5"
                    >
                        <circle
                            cx="24"
                            cy="24"
                            r="20"
                            className="stroke-primary/15"
                        />
                        <circle
                            cx="24"
                            cy="24"
                            r="20"
                            pathLength="100"
                            strokeDasharray={rate + ' ' + (100 - rate)}
                            className="stroke-primary"
                        />
                    </svg>
                )}
                <strong className="text-2xl font-extrabold tracking-[-0.035em] tabular-nums sm:text-[1.875rem]">
                    {format('conversion', rate ?? null)}
                </strong>
            </div>
            {data ? (
                <div className="border-l border-primary/25 pl-3 sm:pl-5">
                    <p className="text-[0.8438rem] font-bold sm:text-base">
                        {data.tasks
                            ? nf.format(data.tasks.done) +
                              ' dari ' +
                              nf.format(data.count) +
                              ' jadwal selesai'
                            : leadCount({
                                  converted: data.converted,
                                  leads: data.count,
                              })}
                    </p>
                    {data.count > 0 && (
                        <p className="mt-0.5 text-xs text-balance text-secondary-foreground sm:text-[0.8438rem]">
                            {data.tasks ? (
                                'Status saat ini untuk jadwal terpilih'
                            ) : (
                                <>
                                    Mencapai Deal atau Client Aktif
                                    {horizon
                                        ? ' hingga ' +
                                          horizon +
                                          (recovery
                                              ? ' hari sejak ditutup'
                                              : ' hari sejak masuk')
                                        : data.selection !== data.period &&
                                          ' selama ' + data.period}
                                </>
                            )}
                        </p>
                    )}
                    {data.performance && data.count > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs sm:text-[0.8438rem]">
                            <span>
                                Median closing{' '}
                                <strong>
                                    {data.performance.median === null
                                        ? '—'
                                        : nf.format(data.performance.median) +
                                          ' hari'}
                                </strong>
                            </span>
                            <span>
                                Est. nilai konversi{' '}
                                <strong className="inline-block wrap-anywhere">
                                    {format(
                                        'value',
                                        data.performance.value,
                                        true,
                                    ).replace('Rp ', 'Rp\u00a0')}
                                </strong>
                            </span>
                        </div>
                    )}
                    {showValue && data.converted > 0 && (
                        <p className="mt-1 text-xs font-semibold">
                            Estimasi nilai konversi{' '}
                            {format('value', data.value, true)}
                        </p>
                    )}
                </div>
            ) : (
                <span className="h-4 w-32 rounded bg-primary/10" aria-hidden />
            )}
        </div>
    );
}

const filterIcons = {
    channel: Layers3,
    pj: UserRound,
    layanan: BriefcaseBusiness,
};

function DetailFilters({
    detail,
    types,
    options,
    change,
}: {
    detail: Detail;
    types: Filter[];
    options?: Results['options'];
    change: (fields: Partial<Detail>) => void;
}) {
    return (
        <div
            className={cn(
                'grid min-w-0 grid-cols-2 gap-2',
                types.length === 3 && 'sm:grid-cols-3',
            )}
        >
            {types.map((field) => {
                const Icon = filterIcons[field];
                const value = detail[field];
                const items = options?.[field] ?? [];

                return (
                    <Select
                        key={field}
                        value={value ? 'key:' + value : 'all'}
                        disabled={!options}
                        onValueChange={(next) => {
                            if (next) {
                                change({
                                    [field]:
                                        next === 'all'
                                            ? undefined
                                            : next.slice(4),
                                });
                            }
                        }}
                    >
                        <SelectTrigger
                            aria-label={labels[field]}
                            className={cn(
                                'w-full min-w-0 gap-1.5 px-2.5 text-xs font-semibold shadow-none data-[size=default]:h-10 sm:text-[0.8438rem] sm:data-[size=default]:h-9 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:flex-1 [&_[data-slot=select-value]]:truncate [&_[data-slot=select-value]]:text-left',
                                field === 'layanan' && 'max-sm:col-span-2',
                                value &&
                                    'border-primary/40 bg-primary-soft text-primary-deep',
                            )}
                        >
                            <Icon className="size-3.5" aria-hidden />
                            <SelectValue placeholder={labels[field]} />
                        </SelectTrigger>
                        <SelectContent className="max-w-[min(24rem,90vw)]">
                            <SelectItem value="all">{labels[field]}</SelectItem>
                            {items.map((item) => (
                                <SelectItem
                                    key={item.value}
                                    value={'key:' + item.value}
                                >
                                    {item.label}
                                </SelectItem>
                            ))}
                            {value &&
                                !items.some((item) => item.value === value) && (
                                    <SelectItem value={'key:' + value}>
                                        {value}
                                    </SelectItem>
                                )}
                        </SelectContent>
                    </Select>
                );
            })}
        </div>
    );
}

function useDetails(url: string) {
    const [response, setResponse] = useState<{
        url: string;
        data?: Results;
        failed?: boolean;
    }>();
    const [attempt, retry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then(async (res) => {
                if (
                    !res.ok ||
                    !res.headers
                        .get('content-type')
                        ?.includes('application/json')
                ) {
                    throw new Error('Invalid response');
                }

                const data: Results = await res.json();

                if (!controller.signal.aborted) {
                    setResponse({ url, data });
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setResponse({ url, failed: true });
                }
            });

        return () => controller.abort();
    }, [url, attempt]);
    const current = response?.url === url ? response : undefined;

    return {
        data: current?.data,
        options: response?.data?.options,
        failed: current?.failed,
        retry: () => {
            setResponse(undefined);
            retry((x) => x + 1);
        },
    };
}

export function DetailSheet({
    detail,
    label,
    contentId,
    kind,
    period,
    stage,
    update,
    close,
    restoreFocus,
}: {
    detail: Detail;
    label: string;
    contentId?: number;
    kind: 'leads' | 'konten';
    period: Record<string, string>;
    stage?: string;
    update: Inspect;
    close: () => void;
    restoreFocus: () => void;
}) {
    const content = kind === 'konten';
    const can = usePermissions();
    const { metrik: metric } = detail;
    const cohort = metric === 'conversion' || !!detail.hari_pemulihan;
    const followUp = detail.tindak_lanjut;
    const outcome = detail.hasil ?? (cohort ? 'berhasil' : 'semua');
    const query = {
        ...period,
        jenis: kind,
        ...detail,
        ...(cohort ? { hasil: outcome } : {}),
    };
    const url = details.url({ query });
    const { data, options, failed, retry } = useDetails(url);
    const csv = exportMethod.url(content ? 'konten' : 'lead', { query });
    const title =
        detail.jalur && stage
            ? {
                  belum: 'Tahap terjauh · ',
                  aktif: 'Aktif di ',
                  mandek: 'Mandek di ',
                  berhenti: 'Tidak lanjut di ',
              }[detail.jalur] + stage
            : detail.aktif
              ? 'Client aktif saat ini'
              : stage
                ? 'Pernah mencapai ' + stage
                : detail.berhenti
                  ? 'Tidak lanjut'
                  : label;
    const change = (fields: Partial<Detail>) =>
        update({ ...detail, page: undefined, ...fields });
    const reset = () =>
        change({ channel: undefined, pj: undefined, layanan: undefined });
    const types: Filter[] =
        detail.pj_pemulihan || detail.pj_aktivitas
            ? ['channel', 'layanan']
            : content
              ? ['channel', 'pj']
              : ['channel', 'pj', 'layanan'];
    const filterCount = types.filter((field) => detail[field]).length;
    const filtered = filterCount > 0;
    const scrollArea = useRef<HTMLDivElement>(null);
    const changePage = (page: number) => {
        scrollArea.current?.scrollTo(0, 0);
        change({ page: String(page) });
    };
    const [showFilters, setShowFilters] = useState(
        filtered &&
            !(detail.performa_channel && detail.channel && filterCount === 1) &&
            !(
                (detail.performa_pj || followUp) &&
                detail.pj &&
                filterCount === 1
            ),
    );
    const tabs: [string, number | undefined, Partial<Detail>][] = followUp
        ? [
              ['Semua', data?.count, { tindak_lanjut: 'semua' }],
              ['Selesai', data?.tasks?.done, { tindak_lanjut: 'selesai' }],
              [
                  'Belum',
                  data?.tasks ? data.count - data.tasks.done : undefined,
                  { tindak_lanjut: 'belum' },
              ],
              [
                  'Terlambat',
                  data?.tasks?.overdue,
                  { tindak_lanjut: 'terlambat' },
              ],
          ]
        : [
              ['Berhasil', data?.converted, { hasil: 'berhasil' }],
              [
                  'Belum',
                  data ? data.count - data.converted : undefined,
                  { hasil: 'belum' },
              ],
              ['Semua', data?.count, { hasil: 'semua' }],
          ];
    const total = data?.total ?? 0;
    const start = data ? (data.page - 1) * data.size : 0;
    const activityUnit = detail.hasil_kontak
        ? 'upaya kontak'
        : detail.kepatuhan
          ? 'jadwal'
          : null;
    const tableLabel =
        activityUnit ?? (followUp ? 'Follow-up' : content ? 'Konten' : 'Lead');
    const datePrefix = detail.kepatuhan
        ? 'Jatuh tempo '
        : detail.hasil_kontak
          ? 'Kontak '
          : detail.pemulihan || detail.prioritas
            ? 'Ditutup '
            : followUp
              ? 'Jadwal '
              : detail.alasan ||
                  detail.kohor ||
                  detail.durasi ||
                  detail.performa_channel ||
                  detail.performa_pj
                ? 'Masuk '
                : '';

    return (
        <Sheet
            open
            onOpenChange={(open) => {
                if (!open) {
                    close();
                }
            }}
        >
            <SheetContent
                showClose={false}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    restoreFocus();
                }}
                className="group/report-detail h-dvh w-full gap-0 overflow-hidden border-0 bg-card data-[state=open]:duration-300 motion-reduce:animate-none sm:inset-y-3 sm:right-3 sm:h-[calc(100dvh-1.5rem)] sm:w-[min(58rem,calc(100vw-1.5rem))] sm:max-w-none sm:rounded-[18px]"
            >
                <header className="shrink-0 bg-card px-4 py-4 sm:px-6 sm:pt-6 sm:pb-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <SheetTitle
                                className="line-clamp-2 text-xl font-extrabold tracking-[-0.025em] wrap-anywhere sm:text-2xl"
                                title={title}
                            >
                                {title}
                            </SheetTitle>
                            <SheetDescription className="mt-1 flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
                                <CalendarDays
                                    className="size-4 shrink-0"
                                    aria-hidden
                                />
                                {data
                                    ? detail.prioritas &&
                                      !detail.cakupan_prioritas
                                        ? 'Semua periode penutupan'
                                        : datePrefix + data.selection
                                    : failed
                                      ? 'Rincian tidak tersedia'
                                      : 'Memuat rincian…'}
                                {data?.until && !detail.hari_pemulihan && (
                                    <span className="max-sm:basis-full sm:before:content-['·_']">
                                        {!detail.prioritas && 'Diamati hingga '}
                                        {asDate(data.until).toLocaleDateString(
                                            'id-ID',
                                            {
                                                day: 'numeric',
                                                month: 'short',
                                                year: 'numeric',
                                            },
                                        )}
                                        {detail.prioritas && ' WITA'}
                                    </span>
                                )}
                                {contentId && can('content', 'view') && (
                                    <a
                                        href={showContent.url(contentId)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={cn(
                                            focus,
                                            'inline-flex min-h-8 items-center gap-1 font-bold text-primary-deep underline-offset-4 hover:underline sm:ml-2',
                                        )}
                                    >
                                        Buka konten
                                        <ArrowUpRight
                                            aria-hidden
                                            className="size-3.5"
                                        />
                                        <span className="sr-only">
                                            di tab baru
                                        </span>
                                    </a>
                                )}
                            </SheetDescription>
                            {detail.jalur === 'belum' && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Termasuk lead aktif dan tidak lanjut yang
                                    belum pernah melewati tahap ini.
                                </p>
                            )}
                        </div>
                        <SheetClose
                            className={cn(
                                focus,
                                'grid size-10 shrink-0 place-items-center rounded-xl bg-neutral-soft text-secondary-foreground hover:bg-primary-soft hover:text-primary-deep',
                            )}
                            aria-label="Tutup rincian"
                        >
                            <X className="size-5" />
                        </SheetClose>
                    </div>
                </header>
                <div
                    ref={scrollArea}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                >
                    {detail.prioritas && (
                        <PriorityGroups
                            detail={detail}
                            data={data}
                            change={change}
                        />
                    )}
                    {(cohort || followUp) && !failed && (
                        <PerformanceSummary
                            data={data}
                            horizon={detail.kohor ?? detail.hari_pemulihan}
                            recovery={!!detail.hari_pemulihan}
                            showValue={
                                !!detail.asal_konten && outcome === 'berhasil'
                            }
                        />
                    )}
                    <div
                        className={cn(
                            'flex items-center gap-2 border-b px-4 sm:px-6',
                            cohort || followUp ? 'mt-2 sm:mt-3' : 'pb-4',
                        )}
                    >
                        {detail.prioritas ? (
                            <PriorityControls detail={detail} change={change} />
                        ) : cohort || followUp ? (
                            <div
                                role="group"
                                aria-label={
                                    followUp
                                        ? 'Status follow-up'
                                        : 'Hasil konversi'
                                }
                                className={cn(
                                    'flex min-w-0 flex-1 flex-wrap gap-x-3 min-[370px]:gap-x-4 sm:gap-x-7',
                                    followUp &&
                                        'max-sm:grid max-sm:grid-cols-2 max-sm:[&>button]:min-h-10',
                                )}
                            >
                                {tabs.map(([label, count, fields]) => {
                                    const selected = followUp
                                        ? fields.tindak_lanjut === followUp
                                        : fields.hasil === outcome;

                                    return (
                                        <button
                                            key={label}
                                            type="button"
                                            aria-pressed={selected}
                                            onClick={() => change(fields)}
                                            className={cn(
                                                'flex min-h-12 items-center gap-1 border-b-2 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary sm:gap-2 sm:text-sm',
                                                selected
                                                    ? 'border-primary font-bold text-primary-deep'
                                                    : 'border-transparent text-secondary-foreground hover:text-primary-deep',
                                            )}
                                        >
                                            {label}
                                            <span
                                                className={cn(
                                                    'text-xs tabular-nums sm:text-[0.8438rem]',
                                                    !selected &&
                                                        'text-muted-foreground',
                                                )}
                                            >
                                                {count === undefined
                                                    ? '…'
                                                    : nf.format(count)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : detail.durasi || detail.durasi_pemulihan ? (
                            <div
                                aria-live="polite"
                                className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm text-secondary-foreground"
                            >
                                Median
                                <strong className="text-2xl font-extrabold text-primary-deep tabular-nums">
                                    {data?.median == null
                                        ? '—'
                                        : nf.format(data.median) + ' hari'}
                                </strong>
                                {data && (
                                    <span>
                                        dari {nf.format(data.total)} lead
                                    </span>
                                )}
                            </div>
                        ) : (
                            <div
                                className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm font-medium text-secondary-foreground"
                                data-numeric
                                aria-live="polite"
                            >
                                <strong className="text-2xl font-extrabold tracking-[-0.035em] wrap-anywhere text-primary-deep sm:text-[1.875rem]">
                                    {data
                                        ? metric === 'value'
                                            ? format(metric, data.value, true)
                                            : nf.format(total)
                                        : '—'}
                                </strong>
                                {data &&
                                    (metric === 'value'
                                        ? 'dari ' + nf.format(total) + ' lead'
                                        : (activityUnit ??
                                          (content ? 'konten' : 'lead')))}
                                {detail.pemulihan && data && total > 0 && (
                                    <span className="text-xs text-muted-foreground sm:text-sm">
                                        {nf.format(data.converted)} berhasil ·
                                        Est. {format('value', data.value, true)}
                                    </span>
                                )}
                                {detail.alasan && data && total > 0 && (
                                    <span className="text-xs text-muted-foreground sm:text-sm">
                                        Estimasi{' '}
                                        {format('value', data.value, true)}
                                    </span>
                                )}
                            </div>
                        )}
                        <button
                            type="button"
                            aria-label="Filter"
                            aria-description={
                                filtered
                                    ? filterCount + ' filter aktif'
                                    : undefined
                            }
                            title="Filter"
                            aria-expanded={showFilters}
                            aria-controls="report-detail-filters"
                            onClick={() => setShowFilters(!showFilters)}
                            className={cn(
                                focus,
                                'flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-lg border px-2 text-[0.8438rem] font-semibold sm:h-9 sm:px-3',
                                showFilters || filtered
                                    ? 'border-primary/30 bg-primary-soft text-primary-deep'
                                    : 'text-secondary-foreground hover:bg-neutral-soft',
                            )}
                        >
                            <SlidersHorizontal className="size-4" aria-hidden />
                            <span
                                className={cn(
                                    (cohort || followUp || detail.prioritas) &&
                                        'max-sm:hidden',
                                )}
                            >
                                Filter
                            </span>
                            {filtered && (
                                <span className="tabular-nums">
                                    {filterCount}
                                </span>
                            )}
                        </button>
                    </div>
                    <div
                        hidden={!showFilters}
                        id="report-detail-filters"
                        className="border-b px-4 py-3 sm:px-6"
                    >
                        <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto]">
                            <DetailFilters
                                detail={detail}
                                types={types}
                                options={options}
                                change={change}
                            />
                            {filtered && (
                                <button
                                    type="button"
                                    aria-label="Reset semua filter"
                                    onClick={reset}
                                    className={cn(
                                        focus,
                                        'inline-flex min-h-9 items-center gap-1.5 justify-self-end rounded-lg px-2 text-xs font-semibold text-primary-deep hover:bg-primary-soft sm:text-[0.8438rem]',
                                    )}
                                >
                                    <RotateCcw
                                        className="size-3.5"
                                        aria-hidden
                                    />{' '}
                                    Reset filter
                                </button>
                            )}
                        </div>
                    </div>
                    <section
                        aria-label={'Daftar ' + tableLabel}
                        aria-busy={!data && !failed}
                        className="min-h-48"
                    >
                        {failed ? (
                            <div
                                role="alert"
                                className="p-8 text-center text-sm"
                            >
                                Rincian gagal dimuat.
                                <button
                                    className="ml-2 font-bold text-primary-deep underline"
                                    onClick={retry}
                                >
                                    Coba lagi
                                </button>
                            </div>
                        ) : !data ? (
                            <div
                                role="status"
                                className="divide-y px-4 sm:px-6"
                            >
                                <span className="sr-only">Memuat daftar…</span>
                                {[1, 2, 3, 4].map((line) => (
                                    <div
                                        key={line}
                                        className="flex items-center justify-between py-4 motion-safe:animate-pulse"
                                        aria-hidden
                                    >
                                        <span className="grid w-1/3 gap-2">
                                            <span className="h-3 rounded bg-neutral-soft" />
                                            <span className="h-3 w-2/3 rounded bg-neutral-soft" />
                                        </span>
                                        <span className="h-3 w-1/5 rounded bg-neutral-soft" />
                                    </div>
                                ))}
                            </div>
                        ) : !data.rows.length ? (
                            <div
                                className="space-y-2 px-4 py-12 text-center text-sm"
                                role="status"
                            >
                                <SearchX
                                    aria-hidden
                                    className="mx-auto mb-3 size-7 text-muted-foreground"
                                />
                                <p className="font-semibold">
                                    {filtered && data.count === 0
                                        ? 'Tidak ada data yang cocok dengan filter.'
                                        : detail.prioritas
                                          ? 'Tidak ada lead yang perlu ditindaklanjuti untuk pilihan ini.'
                                          : followUp
                                            ? 'Tidak ada follow-up dengan status ini.'
                                            : cohort && outcome === 'berhasil'
                                              ? 'Belum ada lead yang berhasil dikonversi.'
                                              : cohort &&
                                                  outcome === 'belum' &&
                                                  data.count
                                                ? 'Semua lead sudah dikonversi.'
                                                : 'Tidak ada data untuk pilihan ini.'}
                                </p>
                                {filtered && data.count === 0 ? (
                                    <button
                                        onClick={reset}
                                        className="font-semibold text-primary-deep underline"
                                    >
                                        Hapus filter
                                    </button>
                                ) : detail.prioritas &&
                                  (detail.prioritas !== 'semua' ||
                                      detail.cakupan_prioritas) ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            change({
                                                prioritas: 'semua',
                                                cakupan_prioritas: undefined,
                                            })
                                        }
                                        className="font-semibold text-primary-deep underline"
                                    >
                                        Lihat semua prioritas
                                    </button>
                                ) : detail.kembali &&
                                  detail.kembali !== 'semua' ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            change({ kembali: 'semua' })
                                        }
                                        className="font-semibold text-primary-deep underline"
                                    >
                                        Lihat semua peluang
                                    </button>
                                ) : (cohort || followUp) && data.count > 0 ? (
                                    <button
                                        onClick={() =>
                                            change(
                                                followUp
                                                    ? { tindak_lanjut: 'semua' }
                                                    : { hasil: 'semua' },
                                            )
                                        }
                                        className="font-semibold text-primary-deep underline"
                                    >
                                        Tampilkan semua{' '}
                                        {followUp ? 'follow-up' : 'lead'}
                                    </button>
                                ) : null}
                            </div>
                        ) : detail.pemulihan ? (
                            <RecoveryHistory
                                rows={data.rows}
                                horizon={detail.hari_pemulihan}
                            />
                        ) : (detail.kembali || detail.prioritas) &&
                          data.until ? (
                            <RecoveryLedger
                                key={url}
                                rows={data.rows}
                                today={data.until}
                                rankStart={detail.prioritas ? start : undefined}
                                refreshed={(action, affected = 1) => {
                                    const leavesGroup =
                                        action === 'removed' ||
                                        (action === 'reopened' &&
                                            detail.prioritas !== 'semua') ||
                                        (action === 'scheduled'
                                            ? detail.prioritas ||
                                              detail.kembali ===
                                                  'jatuh-tempo' ||
                                              detail.kembali === 'tanpa-jadwal'
                                            : action === 'contacted' &&
                                              (detail.prioritas ===
                                                  'jatuh-tempo' ||
                                                  detail.prioritas ===
                                                      'tanpa-jadwal'));

                                    if (
                                        leavesGroup &&
                                        data.page > 1 &&
                                        data.rows.length === affected
                                    ) {
                                        changePage(data.page - 1);
                                    } else {
                                        retry();
                                    }
                                }}
                            />
                        ) : (
                            <DetailLedger
                                rows={data.rows}
                                duration={detail.durasi}
                                metric={metric}
                                content={content}
                            />
                        )}
                    </section>
                </div>
                <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-card px-4 py-3 max-[360px]:px-3 sm:px-6 sm:py-4">
                    <div className="flex items-center gap-1 text-xs font-medium text-secondary-foreground sm:text-[0.8438rem]">
                        <span aria-live="polite" className="mr-1 tabular-nums">
                            {data
                                ? total
                                    ? nf.format(start + 1) +
                                      '–' +
                                      nf.format(start + data.rows.length) +
                                      ' dari ' +
                                      nf.format(total)
                                    : '0 hasil'
                                : '—'}
                        </span>
                        {data &&
                            (total > data.size || data.page > 1) &&
                            [-1, 1].map((step) => (
                                <button
                                    type="button"
                                    key={step}
                                    disabled={
                                        step < 0
                                            ? data.page === 1
                                            : start + data.size >= total
                                    }
                                    onClick={() => changePage(data.page + step)}
                                    aria-label={
                                        step < 0
                                            ? 'Halaman sebelumnya'
                                            : 'Halaman berikutnya'
                                    }
                                    className={cn(
                                        focus,
                                        'grid size-10 place-items-center rounded-lg border hover:bg-neutral-soft disabled:opacity-40 sm:size-9',
                                    )}
                                >
                                    {step < 0 ? (
                                        <ChevronLeft className="size-4" />
                                    ) : (
                                        <ChevronRight className="size-4" />
                                    )}
                                </button>
                            ))}
                    </div>
                    {can('reports') && (
                        <a
                            href={total ? csv : undefined}
                            aria-disabled={!total}
                            className={cn(
                                focus,
                                'inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground group-has-data-[recovery-batch]/report-detail:hidden hover:bg-primary-deep aria-disabled:opacity-50 max-[360px]:gap-1 max-[360px]:px-2 sm:text-sm',
                            )}
                        >
                            <Download className="size-4" aria-hidden />
                            Ekspor CSV
                        </a>
                    )}
                </footer>
            </SheetContent>
        </Sheet>
    );
}
