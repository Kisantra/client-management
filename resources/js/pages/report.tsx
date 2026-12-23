/**
 * Laporan Berkala · Operate
 * One selected metric ties the summary to a dated series. Teal marks the current period.
 * Read results, compare dates, inspect the channel breakdown, then export this tab.
 * The toolbar, linked metrics and the two graphs share the first desktop viewport.
 * Classic strip within Kisantra's existing report sheet, stacked on mobile.
 */
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Download,
    FileSpreadsheet,
    Printer,
    Users,
    Layers3,
    LoaderCircle,
    MousePointerClick,
    ChartNoAxesCombined,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { ContentPatterns } from '@/components/report/content-patterns';
import type { PatternsData } from '@/components/report/content-patterns';
import { ContentProduction } from '@/components/report/content-production';
import type { Detail, Inspect } from '@/components/report/detail-sheet';
import { DetailSheet, readDetail } from '@/components/report/detail-sheet';
import { funnelAnalysis } from '@/components/report/funnel';
import { GoalChart } from '@/components/report/goal-chart';
import type { Breakdown } from '@/components/report/lead-breakdown';
import { LeadBreakdown } from '@/components/report/lead-breakdown';
import { LeadSources } from '@/components/report/lead-sources';
import type { LeadSource } from '@/components/report/lead-sources';
import { MetricStrip, MetricHistory } from '@/components/report/metric-strip';
import { RangePicker } from '@/components/report/range-picker';
import { ReportInsights } from '@/components/report/report-insights';
import { Segmented } from '@/components/report/report-section';
import type { Figure, Trend } from '@/components/report/report-trend';
import { TrendChart } from '@/components/report/report-trend';
import { TargetEditor } from '@/components/report/target-editor';
import type { Goal, ReportTargets } from '@/components/report/target-progress';
import { TopContent } from '@/components/report/top-content';
import type { TopContentData } from '@/components/report/top-content';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { content, leads, report as reportIndex } from '@/routes';
import { exportMethod as reportExport } from '@/routes/report';

type Period = {
    kind: 'bulan' | 'minggu' | 'khusus';
    label: string;
    start: string;
    end: string;
    /** Both ends counted. */
    days: number;
    slug: string;
    /** True while the period has not finished, so figures are still partial. */
    open: boolean;
    /** The address query that opens this exact period again. */
    query: Record<string, string>;
};

type Kind = 'leads' | 'konten';
type Production = { planned: number; published: number; late: number };
type Props = {
    today: string;
    period: Period;
    previous: Period;
    steps: {
        back: Record<string, string>;
        forward: Record<string, string> | null;
    };
    summary: Figure[];
    targets: ReportTargets;
    historyLabels: string[];
    trend: Trend;
    generatedAt: string;
} & (
    | ({ kind: 'leads'; sources: LeadSource[] } & Breakdown)
    | {
          kind: 'konten';
          channels: (Production & { key: string; label: string })[];
          owners: (Production & { name: string })[];
          top: TopContentData;
          patterns: PatternsData;
      }
);

const sections = [
    { id: 'leads', label: 'Leads', icon: Users },
    { id: 'konten', label: 'Konten', icon: Layers3 },
] as const;

export default function ReportPage(props: Props) {
    const {
        kind,
        today,
        period,
        previous,
        steps,
        summary,
        targets,
        trend,
        generatedAt,
    } = props;
    const can = usePermissions();
    const detail = readDetail(usePage().url, summary);
    const [metric, setMetric] = useState<Figure['key'] | null>(
        detail?.metrik ?? null,
    );
    const trigger = useRef<HTMLElement | null>(null);
    const [showHistory, setShowHistory] = useState(false);
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const [plot, setPlot] = useState<'daily' | 'on_time' | null>(null);
    const options = Object.keys(targets.chart) as Goal[];
    const firstGoal = options[0];
    const requested = summary.find((f) => f.key === (detail?.metrik ?? metric));
    const defaultKey = firstGoal === 'on_time' ? 'published' : firstGoal;
    const selected =
        requested ?? summary.find((f) => f.key === defaultKey) ?? summary[0];
    const matching = options.find((key) => key === selected.key);
    const goal =
        plot === 'daily'
            ? undefined
            : plot === 'on_time' && targets.chart.on_time
              ? 'on_time'
              : requested
                ? matching
                : firstGoal;
    const series = goal && targets.chart[goal];
    const chooseGoal = (key: Goal) => {
        setPlot(key === 'on_time' ? 'on_time' : null);
        setMetric(key === 'on_time' ? 'published' : key);
    };
    const switcher = firstGoal && (
        <Segmented
            label="Tampilan grafik"
            value={series ? 'target' : 'daily'}
            options={[
                { value: 'daily', label: 'Tren harian' },
                { value: 'target', label: 'Target vs aktual' },
            ]}
            onChange={(next) => {
                if (next === 'daily') {
                    setPlot('daily');
                } else {
                    chooseGoal(matching ?? firstGoal);
                }
            }}
        />
    );
    const detailVisit = (target?: Detail) => ({
        url: reportIndex.url({
            query: { jenis: kind, ...period.query, ...target },
        }),
        preserveScroll: true,
        preserveState: true,
    });
    const inspect: Inspect = (target) => {
        trigger.current =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
        setMetric(target.metrik);

        if (plot === 'on_time') {
            setPlot(null);
        }

        router.push(detailVisit(target));
    };
    const empty = summary.every((item) => !item.value && !item.was);
    const funnel =
        props.kind === 'leads' ? funnelAnalysis(props.funnel) : undefined;
    const title = kind === 'leads' ? 'Leads' : 'Konten';
    const go = (query: Record<string, string>, tab: Kind = kind) => {
        if (pending) {
            return;
        }

        router.get(
            reportIndex.url({ query: { jenis: tab, ...query } }),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                onStart: () => {
                    setPending(true);
                    setFailed(false);
                },
                onSuccess: () => {
                    if (tab !== kind) {
                        setPlot(null);
                        setMetric(null);
                    }
                },
                onError: () => setFailed(true),
                onFinish: () => setPending(false),
            },
        );
    };

    return (
        <>
            <Head title={`Laporan ${title} · ${period.label}`} />
            <style>{`
                @media print {
                    [data-slot="sidebar"],
                    [data-slot="dropdown-menu-content"],
                    [data-print="hide"] { display: none !important; }
                    [data-print="sheet"] {
                        padding: 0 !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    main, [data-slot="sidebar-inset"] {
                        margin: 0 !important;
                        box-shadow: none !important;
                        border: 0 !important;
                    }
                    table { break-inside: auto; }
                    tr, section, article { break-inside: avoid; }
                    thead { display: table-header-group; }
                }
            `}</style>
            <div
                data-print="sheet"
                aria-busy={pending}
                className="@container flex min-w-0 flex-1 flex-col gap-4 p-3.5 sm:p-6"
            >
                <div className="flex flex-col gap-3 @3xl:flex-row @3xl:items-center @3xl:justify-between">
                    <div className="flex items-center justify-between gap-2">
                        <h1 className="text-xl leading-tight font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                            Laporan{' '}
                            <span className="print:hidden">Berkala</span>
                            <span className="hidden print:inline">
                                {title} · {period.label}
                            </span>
                        </h1>
                        {pending && (
                            <LoaderCircle
                                className="size-4 animate-spin text-primary motion-reduce:animate-none"
                                aria-label="Memuat laporan"
                            />
                        )}
                        {can('reports') && (
                            <div className="@3xl:hidden print:hidden">
                                <ExportMenu kind={kind} period={period} />
                            </div>
                        )}
                    </div>
                    <div
                        data-print="hide"
                        className="flex min-w-0 items-center gap-2"
                    >
                        <RangePicker
                            today={today}
                            label={period.label}
                            from={period.start}
                            to={period.end}
                            onApply={(query) => go(query)}
                            onPeriod={(periode, pada) => go({ periode, pada })}
                        />
                        <div className="flex h-10 shrink-0 items-center divide-x divide-border rounded-md border border-border bg-card shadow-lift">
                            {(
                                [
                                    ['Sebelumnya', ChevronLeft, steps.back],
                                    ['Berikutnya', ChevronRight, steps.forward],
                                ] as const
                            ).map(([text, Icon, query]) => (
                                <button
                                    key={text}
                                    type="button"
                                    aria-label={`Periode ${text.toLowerCase()}`}
                                    title={text}
                                    onClick={() => query && go(query)}
                                    disabled={!query || pending}
                                    className="grid h-full w-9 place-items-center text-secondary-foreground hover:bg-neutral-soft focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-35"
                                >
                                    <Icon className="size-4" aria-hidden />
                                </button>
                            ))}
                        </div>
                        {can('reports') && (
                            <div className="hidden @3xl:block">
                                <ExportMenu kind={kind} period={period} />
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border max-sm:flex-col max-sm:items-stretch max-sm:border-0">
                    <nav
                        aria-label="Jenis laporan"
                        className="flex gap-5 max-sm:border-b max-sm:border-border print:hidden"
                    >
                        {sections.map(({ id, label, icon: Icon }) => (
                            <button
                                type="button"
                                key={id}
                                aria-pressed={id === kind}
                                onClick={() =>
                                    id !== kind && go(period.query, id)
                                }
                                className={cn(
                                    'relative inline-flex items-center justify-center gap-2 px-2 pt-1 pb-3 text-sm font-bold outline-offset-2 transition-colors max-sm:flex-1',
                                    kind === id
                                        ? 'text-primary-deep'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <Icon className="size-4" aria-hidden />
                                {label}
                                {kind === id && (
                                    <span
                                        aria-hidden
                                        className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-sm bg-primary"
                                    />
                                )}
                            </button>
                        ))}
                    </nav>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs sm:pb-2">
                        <p className="text-muted-foreground" data-numeric>
                            Pembanding{' '}
                            <span className="font-semibold text-secondary-foreground">
                                {previous.label}
                            </span>
                            <span className="hidden print:inline">
                                {' '}
                                · Dicetak {generatedAt}
                            </span>
                        </p>
                        <button
                            type="button"
                            aria-expanded={showHistory}
                            aria-controls={
                                showHistory ? 'metric-history' : undefined
                            }
                            title="Bandingkan 6 periode untuk metrik yang dipilih"
                            onClick={() => setShowHistory((open) => !open)}
                            className="inline-flex min-h-7 items-center gap-1.5 font-bold text-primary-deep outline-offset-2 hover:underline print:hidden"
                        >
                            <ChartNoAxesCombined
                                className="size-4"
                                aria-hidden
                            />
                            {props.historyLabels.length} periode
                            <ChevronDown
                                aria-hidden
                                className={cn(
                                    'size-3.5 transition-transform motion-reduce:transition-none',
                                    showHistory && 'rotate-180',
                                )}
                            />
                        </button>
                    </div>
                </div>
                {failed && (
                    <p role="alert" className="text-sm text-destructive">
                        Laporan gagal dimuat. Pilih kembali tanggal untuk
                        mencoba lagi.
                    </p>
                )}
                <div
                    className={cn(
                        'flex min-w-0 flex-col gap-4 transition-opacity motion-reduce:transition-none',
                        pending && 'pointer-events-none opacity-60',
                    )}
                    inert={pending}
                >
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 print:hidden">
                            <p className="flex items-center gap-1.5 text-xs text-secondary-foreground">
                                <MousePointerClick
                                    aria-hidden
                                    className="size-4 shrink-0 text-primary-deep"
                                />
                                <span>
                                    Pilih kartu untuk{' '}
                                    <span className="max-sm:hidden">
                                        melihat tren dan{' '}
                                    </span>
                                    rincian.
                                </span>
                            </p>
                            {targets.canEdit && (
                                <TargetEditor targets={targets} />
                            )}
                        </div>
                        {!targets.eligible && targets.months[targets.month] && (
                            <p className="text-xs text-muted-foreground print:hidden">
                                Progres target tersedia untuk rentang sejak
                                tanggal 1 dalam satu bulan.
                            </p>
                        )}
                        <MetricStrip
                            figures={summary}
                            targets={targets}
                            labels={props.historyLabels}
                            selected={selected}
                            select={(f) => inspect({ metrik: f.key })}
                        />
                    </div>
                    {period.start <= today && (
                        <ReportInsights
                            key={kind + period.slug}
                            figures={summary}
                            funnel={funnel}
                            targets={targets}
                            today={today}
                            end={period.end}
                            sources={
                                props.kind === 'leads'
                                    ? props.sources
                                    : undefined
                            }
                            dueToday={
                                trend.current.find((bucket) => bucket.dueToday)
                                    ?.dueToday ?? 0
                            }
                            inspect={inspect}
                            choose={(key) => {
                                chooseGoal(key);
                                requestAnimationFrame(() => {
                                    const chart =
                                        document.getElementById('goal-chart');
                                    chart?.focus({ preventScroll: true });
                                    chart?.scrollIntoView({ block: 'nearest' });
                                });
                            }}
                        />
                    )}
                    {showHistory && (
                        <MetricHistory
                            inspect={inspect}
                            figure={selected}
                            labels={props.historyLabels}
                        />
                    )}
                    {empty && (
                        <section className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card px-5 py-10 text-center shadow-lift">
                            <h2 className="text-base font-bold">
                                {kind === 'leads'
                                    ? 'Belum ada aktivitas lead di periode ini'
                                    : 'Belum ada konten terjadwal di periode ini'}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {kind === 'leads'
                                    ? 'Pilih tanggal lain atau periksa daftar lead.'
                                    : 'Pilih tanggal lain atau cek jadwal tayang di kalender.'}
                            </p>
                            <div className="mt-3 flex flex-wrap justify-center gap-5 text-sm font-semibold text-primary-deep print:hidden">
                                <button
                                    type="button"
                                    className="hover:underline"
                                    onClick={() => go(steps.back)}
                                >
                                    Periode sebelumnya
                                </button>
                                <Link
                                    href={
                                        kind === 'leads' ? leads() : content()
                                    }
                                    className="hover:underline"
                                >
                                    {kind === 'leads'
                                        ? 'Buka Leads'
                                        : 'Buka kalender'}
                                </Link>
                            </div>
                        </section>
                    )}
                    {(!empty || firstGoal) && (
                        <div className="grid min-w-0 gap-4 @min-[54rem]:grid-cols-[minmax(0,1.45fr)_minmax(24rem,1fr)] @min-[96rem]:grid-cols-[minmax(0,1fr)_36rem]">
                            {goal && series ? (
                                <GoalChart
                                    key={period.slug + goal}
                                    goal={goal}
                                    series={series}
                                    options={options}
                                    trend={trend}
                                    switcher={switcher}
                                    choose={chooseGoal}
                                    inspect={inspect}
                                />
                            ) : (
                                <TrendChart
                                    switcher={switcher}
                                    inspect={inspect}
                                    key={kind + period.slug}
                                    figure={selected}
                                    trend={trend}
                                    today={today}
                                />
                            )}
                            {props.kind === 'leads' ? (
                                <LeadSources
                                    inspect={inspect}
                                    key={period.slug}
                                    sources={props.sources}
                                />
                            ) : (
                                <ContentProduction
                                    inspect={inspect}
                                    key={period.slug}
                                    channels={props.channels}
                                    owners={props.owners}
                                />
                            )}
                        </div>
                    )}
                    {props.kind === 'leads' && funnel && (
                        <LeadBreakdown
                            inspect={inspect}
                            people={props.people}
                            funnel={funnel}
                        />
                    )}
                    {props.kind === 'konten' && (
                        <>
                            {(!empty || props.top.posts.length > 0) && (
                                <TopContent
                                    key={'top' + period.slug}
                                    top={props.top}
                                    periodLabel={period.label}
                                />
                            )}
                            {props.patterns.all.posts > 0 && (
                                <ContentPatterns
                                    key={'patterns' + period.slug}
                                    data={props.patterns}
                                />
                            )}
                        </>
                    )}
                </div>
            </div>
            {detail && (
                <DetailSheet
                    detail={detail}
                    figure={selected}
                    kind={kind}
                    period={period.query}
                    stage={
                        props.kind === 'leads'
                            ? props.funnel.find(
                                  (row) => row.key === detail.tahap,
                              )?.label
                            : undefined
                    }
                    update={(target) => router.replace(detailVisit(target))}
                    close={() => {
                        setMetric(selected.key);
                        router.replace(detailVisit());
                    }}
                    restoreFocus={() =>
                        trigger.current?.focus({ preventScroll: true })
                    }
                />
            )}
        </>
    );
}

function ExportMenu({ period, kind }: { period: Period; kind: Kind }) {
    const query = { query: period.query };

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="group/export inline-flex h-10 items-center gap-1.5 rounded-md bg-primary py-2 pr-2.5 pl-3 text-[0.8438rem] font-bold text-primary-foreground shadow-teal transition-colors hover:bg-primary-deep focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:outline-none data-[state=open]:bg-primary-deep"
                >
                    <Download className="size-4" strokeWidth={2} aria-hidden />
                    Ekspor
                    <ChevronDown
                        className="size-4 opacity-80 transition-transform duration-200 group-data-[state=open]/export:rotate-180"
                        strokeWidth={2.25}
                        aria-hidden
                    />
                </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
                align="end"
                sideOffset={6}
                className="w-[17.5rem] rounded-lg border-border p-1.5 shadow-lift-lg"
            >
                <p className="px-2 pt-1 pb-1.5 text-[0.6875rem] font-bold tracking-[0.1em] text-muted-foreground uppercase">
                    {kind === 'leads' ? 'Leads' : 'Konten'} · {period.label}
                </p>

                <ExportItem
                    icon={Printer}
                    title="Cetak atau simpan PDF"
                    body={
                        kind === 'leads'
                            ? 'Laporan leads periode ini.'
                            : 'Laporan konten periode ini.'
                    }
                    /* Printing blocks the page. Waiting out the menu's closing
                       fade keeps it from being frozen, half-faded, on the
                       screen behind the print dialog. */
                    onSelect={() =>
                        window.setTimeout(() => window.print(), 160)
                    }
                />

                <DropdownMenuSeparator className="mx-1 my-1.5" />

                <p className="px-2 pt-0.5 pb-1.5 text-[0.6875rem] font-bold tracking-[0.1em] text-muted-foreground uppercase">
                    Data mentah · CSV
                </p>

                <ExportItem
                    icon={FileSpreadsheet}
                    title={kind === 'leads' ? 'Data lead' : 'Data konten'}
                    body={
                        kind === 'leads'
                            ? 'Lead yang masuk di periode ini.'
                            : 'Konten terjadwal di periode ini.'
                    }
                    href={reportExport.url(
                        kind === 'leads' ? 'lead' : 'konten',
                        query,
                    )}
                />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function ExportItem({
    icon: Icon,
    title,
    body,
    href,
    onSelect,
}: {
    icon: LucideIcon;
    title: string;
    body: string;
    href?: string;
    onSelect?: () => void;
}) {
    const inner = (
        <>
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-deep transition-colors group-data-[highlighted]/item:bg-primary group-data-[highlighted]/item:text-primary-foreground">
                {/* text-current, or the menu item paints every icon grey. */}
                <Icon
                    className="size-4 text-current"
                    strokeWidth={2}
                    aria-hidden
                />
            </span>
            <span className="min-w-0">
                <span className="block text-[0.8438rem] leading-tight font-bold text-foreground">
                    {title}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                    {body}
                </span>
            </span>
        </>
    );

    const className =
        'group/item cursor-pointer items-start gap-2.5 rounded-md px-2 py-2 data-[highlighted]:bg-neutral-soft';

    /* The CSV answers with an attachment, so a plain link downloads it without
       leaving the page — and stays a link a person can copy or open elsewhere. */
    return href ? (
        <DropdownMenuItem asChild className={className}>
            <a href={href}>{inner}</a>
        </DropdownMenuItem>
    ) : (
        <DropdownMenuItem className={className} onSelect={onSelect}>
            {inner}
        </DropdownMenuItem>
    );
}

ReportPage.layout = {
    breadcrumbs: [{ title: 'Laporan Berkala', href: reportIndex() }],
};
