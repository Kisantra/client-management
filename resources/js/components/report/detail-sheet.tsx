/**
 * Operate · Laporan Berkala. Inspect the records behind a figure without losing the graph.
 * The period follows the reader into a right-hand sheet, full width on phones.
 * Result first, then cohort and filters, then a ledger linking to the original records.
 * Keep one teal selection and align numbers. Dates and status remain readable without hover.
 * Each change shares one query between the table, browser address and filtered CSV.
 */
import {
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
import { DetailLedger } from '@/components/report/detail-ledger';
import type { Row } from '@/components/report/detail-ledger';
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
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { details, exportMethod } from '@/routes/report';

const labels = { channel: 'Channel', pj: 'PJ', layanan: 'Layanan' };
type Filter = keyof typeof labels;
type Outcome = 'semua' | 'berhasil' | 'belum';
export type Detail = {
    metrik: Figure['key'];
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
    const metric = figures.find((f) => f.key === params.get('metrik'));

    if (!metric) {
        return null;
    }

    const filters = Object.fromEntries(
        [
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

    return { metrik: metric.key, ...filters };
}

type Results = {
    period: string;
    selection: string;
    options: Record<Filter, { value: string; label: string }[]>;
    count: number;
    converted: number;
    conversion: number | null;
    total: number;
    value: number;
    rows: Row[];
    size: number;
    page: number;
};

const focus =
    'outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary';

function ConversionSummary({ data }: { data?: Results }) {
    const rate = data?.conversion;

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
                        {leadCount({
                            converted: data.converted,
                            leads: data.count,
                        })}
                    </p>
                    {data.count > 0 && (
                        <p className="mt-0.5 text-xs text-balance text-secondary-foreground sm:text-[0.8438rem]">
                            Mencapai Deal atau Client Aktif
                            {data.selection !== data.period &&
                                ' selama ' + data.period}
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
    figure,
    kind,
    period,
    stage,
    update,
    close,
    restoreFocus,
}: {
    detail: Detail;
    figure: Figure;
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
    const cohort = metric === 'conversion';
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
                  : figure.label;
    const change = (fields: Partial<Detail>) =>
        update({ ...detail, page: undefined, ...fields });
    const reset = () =>
        change({ channel: undefined, pj: undefined, layanan: undefined });
    const types: Filter[] = content
        ? ['channel', 'pj']
        : ['channel', 'pj', 'layanan'];
    const filterCount = types.filter((field) => detail[field]).length;
    const filtered = filterCount > 0;
    const scrollArea = useRef<HTMLDivElement>(null);
    const changePage = (page: number) => {
        scrollArea.current?.scrollTo(0, 0);
        change({ page: String(page) });
    };
    const [showFilters, setShowFilters] = useState(filtered);
    const tabs = [
        ['berhasil', 'Berhasil', data?.converted],
        ['belum', 'Belum', data ? data.count - data.converted : undefined],
        ['semua', 'Semua', data?.count],
    ] as const;
    const total = data?.total ?? 0;
    const start = data ? (data.page - 1) * data.size : 0;
    const tableLabel = content ? 'Konten' : 'Lead';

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
                className="h-dvh w-full gap-0 overflow-hidden border-0 bg-card data-[state=open]:duration-300 motion-reduce:animate-none sm:inset-y-3 sm:right-3 sm:h-[calc(100dvh-1.5rem)] sm:w-[min(58rem,calc(100vw-1.5rem))] sm:max-w-none sm:rounded-[18px]"
            >
                <header className="shrink-0 bg-card px-4 py-4 sm:px-6 sm:pt-6 sm:pb-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <SheetTitle className="text-xl font-extrabold tracking-[-0.025em] sm:text-2xl">
                                {title}
                            </SheetTitle>
                            <SheetDescription className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm">
                                <CalendarDays
                                    className="size-4 shrink-0"
                                    aria-hidden
                                />
                                {data
                                    ? data.selection
                                    : failed
                                      ? 'Rincian tidak tersedia'
                                      : 'Memuat rincian…'}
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
                    {cohort && !failed && <ConversionSummary data={data} />}
                    <div
                        className={cn(
                            'flex items-center gap-2 border-b px-4 sm:px-6',
                            cohort ? 'mt-2 sm:mt-3' : 'pb-4',
                        )}
                    >
                        {cohort ? (
                            <div
                                role="group"
                                aria-label="Hasil konversi"
                                className="flex min-w-0 flex-1 flex-wrap gap-x-3 min-[370px]:gap-x-4 sm:gap-x-7"
                            >
                                {tabs.map(([key, label, count]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        aria-pressed={outcome === key}
                                        onClick={() => change({ hasil: key })}
                                        className={cn(
                                            'flex min-h-12 items-center gap-1 border-b-2 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary sm:gap-2 sm:text-sm',
                                            outcome === key
                                                ? 'border-primary font-bold text-primary-deep'
                                                : 'border-transparent text-secondary-foreground hover:text-primary-deep',
                                        )}
                                    >
                                        {label}
                                        <span
                                            className={cn(
                                                'text-xs tabular-nums sm:text-[0.8438rem]',
                                                outcome !== key &&
                                                    'text-muted-foreground',
                                            )}
                                        >
                                            {count === undefined
                                                ? '…'
                                                : nf.format(count)}
                                        </span>
                                    </button>
                                ))}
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
                                        : content
                                          ? 'konten'
                                          : 'lead')}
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
                            <span className={cn(cohort && 'max-sm:hidden')}>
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
                                ) : cohort && data.count > 0 ? (
                                    <button
                                        onClick={() =>
                                            change({ hasil: 'semua' })
                                        }
                                        className="font-semibold text-primary-deep underline"
                                    >
                                        Tampilkan semua lead
                                    </button>
                                ) : null}
                            </div>
                        ) : (
                            <DetailLedger
                                rows={data.rows}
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
                                'inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary-deep aria-disabled:opacity-50 max-[360px]:gap-1 max-[360px]:px-2 sm:text-sm',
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
