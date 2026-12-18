import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    ArrowUpRight,
    ChartColumn,
    ChevronDown,
    Plus,
} from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { FollowUps } from '@/components/dashboard/follow-ups';
import type { FollowUpQueue } from '@/components/dashboard/follow-ups';
import { HotNews } from '@/components/dashboard/hot-news';
import type { NewsEdition } from '@/components/dashboard/hot-news';
import { LeadChart } from '@/components/dashboard/lead-chart';
import type { LeadMonth } from '@/components/dashboard/lead-chart';
import { MyDay } from '@/components/dashboard/my-day';
import { Panel } from '@/components/dashboard/panel';
import { PipelineList } from '@/components/dashboard/pipeline-list';
import type {
    ClosedSummary,
    PipelineStage,
} from '@/components/dashboard/pipeline-list';
import { Priorities, StalledLeads } from '@/components/dashboard/priorities';
import type { StalledSummary } from '@/components/dashboard/priorities';
import { MiniBars, MiniLine, MiniRing } from '@/components/dashboard/stat-viz';
import { TeamLoad } from '@/components/dashboard/team-load';
import type { TeamLoadData } from '@/components/dashboard/team-load';
import { InstallHint } from '@/components/install-hint';
import { Button } from '@/components/ui/button';
import type { Agenda } from '@/data/agenda';
import { asDate } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { clients, content, dashboard, leads } from '@/routes';
import { create as leadsCreate } from '@/routes/leads';

const today = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});

const monthLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
});

type Props = {
    pipeline: PipelineStage[];
    agenda: Agenda;
    load: TeamLoadData;
    hotNews: NewsEdition | null;
    followUps: FollowUpQueue;
    summary: {
        leads?: {
            value: number;
            deltaPercent: number | null;
            comparedTo: string;
        };
        activeClients?: { value: number; delta: number; comparedTo: string };
        stalled?: StalledSummary;
        published?: { value: number; planned: number; workingDaysLeft: number };
    };
    monthlyLeads: LeadMonth[];
    monthlyClients: number[];
    closed: ClosedSummary;
};

function greeting(hour: number) {
    if (hour < 11) {
        return 'Selamat pagi';
    }

    if (hour < 15) {
        return 'Selamat siang';
    }

    if (hour < 18) {
        return 'Selamat sore';
    }

    return 'Selamat malam';
}

export default function Dashboard({
    pipeline,
    summary,
    monthlyLeads,
    monthlyClients,
    closed,
    agenda,
    load,
    hotNews,
    followUps,
}: Props) {
    const can = usePermissions();
    const { auth } = usePage().props;
    const showLeads = can('leads', 'view');
    const showContent = can('content', 'view');
    const showTasks = can('tasks', 'view');
    const firstName = auth.user?.name?.split(' ')[0] ?? '';
    const date = asDate(agenda.today);
    const hasWork = showTasks || showLeads;
    const showFollowUps = showLeads && followUps.items.length > 0;
    const stalled = showLeads ? summary.stalled : undefined;
    const hasQueue = showFollowUps || Boolean(stalled?.value);
    const newsWithAgenda = showTasks && !hasQueue && showContent;
    const hasStages =
        pipeline.some((stage) => stage.count > 0) || closed.value > 0;
    const hasHistory = monthlyLeads.some((month) => month.value > 0);
    const showPipeline = showLeads && (hasStages || hasHistory);
    const showLoad = showContent && load.total > 0;

    return (
        <>
            <Head title="Dashboard" />
            <div className="animate-settle @container flex min-w-0 flex-1 flex-col gap-5 p-4 sm:p-6">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-xl font-extrabold tracking-[-0.03em] wrap-anywhere @min-[30rem]:text-[1.5625rem]">
                            {greeting(agenda.hour)}
                            {firstName ? `, ${firstName}` : ''}
                        </h1>
                        <time
                            dateTime={agenda.today}
                            className="mt-1 block text-xs text-muted-foreground @min-[30rem]:text-sm"
                        >
                            {today.format(date)}
                        </time>
                    </div>
                    {can('leads') && (
                        <Button
                            className="h-10 shrink-0 px-3 text-xs shadow-teal @min-[30rem]:px-4 @min-[30rem]:text-sm"
                            asChild
                        >
                            <Link href={leadsCreate()} aria-label="Tambah lead">
                                <Plus aria-hidden />{' '}
                                <span className="hidden @min-[22rem]:inline">
                                    Tambah lead
                                </span>
                                <span className="@min-[22rem]:hidden">
                                    Lead
                                </span>
                            </Link>
                        </Button>
                    )}
                </header>

                {hasWork && (
                    <Priorities
                        agenda={agenda}
                        followUps={followUps}
                        stalled={stalled}
                    />
                )}

                {(showTasks || hasQueue) && (
                    <div
                        className={cn(
                            'grid min-w-0 grid-cols-1 items-start gap-4',
                            newsWithAgenda &&
                                agenda.items.length === 0 &&
                                '@min-[54rem]:[&>section:first-child]:self-stretch',
                            showTasks &&
                                (hasQueue || newsWithAgenda) &&
                                '@min-[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]',
                        )}
                    >
                        {showTasks && <MyDay agenda={agenda} />}
                        {hasQueue && (
                            <div className="flex min-w-0 flex-col gap-4">
                                {showFollowUps && (
                                    <FollowUps queue={followUps} />
                                )}
                                {stalled && stalled.value > 0 && (
                                    <StalledLeads stalled={stalled} />
                                )}
                            </div>
                        )}
                        {newsWithAgenda && <HotNews edition={hotNews} />}
                    </div>
                )}

                {showLeads || showContent ? (
                    <div
                        className={cn(
                            'grid min-w-0 grid-cols-1 items-start gap-4',
                            showContent &&
                                !newsWithAgenda &&
                                '@min-[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]',
                        )}
                    >
                        {showContent && !newsWithAgenda && (
                            <HotNews edition={hotNews} />
                        )}
                        <MonthlySummary
                            month={monthLabel.format(date)}
                            summary={summary}
                            monthlyLeads={monthlyLeads}
                            monthlyClients={monthlyClients}
                        />
                    </div>
                ) : (
                    !showTasks && (
                        <p className="text-sm text-muted-foreground">
                            Belum ada ringkasan untuk role kamu. Hubungi Admin
                            jika perlu akses ke modul lain.
                        </p>
                    )
                )}

                {(showPipeline || showLoad) && (
                    <div
                        className={cn(
                            'grid min-w-0 grid-cols-1 items-start gap-4',
                            showPipeline &&
                                showLoad &&
                                '@min-[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]',
                        )}
                    >
                        {showPipeline && (
                            <Panel
                                title="Pipeline lead"
                                className="p-4 sm:p-5"
                                action={
                                    <Link
                                        href={leads({
                                            query: {
                                                periode: 'semua',
                                                pj: 'semua',
                                            },
                                        })}
                                        className="flex items-center gap-1 text-xs font-bold text-primary-deep hover:underline"
                                    >
                                        Semua lead{' '}
                                        <ArrowRight
                                            className="size-4"
                                            aria-hidden
                                        />
                                    </Link>
                                }
                            >
                                {hasStages && (
                                    <PipelineList
                                        stages={pipeline}
                                        closed={closed}
                                    />
                                )}
                                {hasHistory && (
                                    <details
                                        className={cn(
                                            'group/trend',
                                            hasStages &&
                                                'mt-3 border-t border-border pt-3',
                                        )}
                                        open={!hasStages}
                                    >
                                        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded text-sm font-bold text-primary-deep hover:underline [&::-webkit-details-marker]:hidden">
                                            <ChartColumn
                                                className="size-4"
                                                aria-hidden
                                            />
                                            Tren lead 12 bulan
                                            <ChevronDown
                                                className="ml-auto size-4 group-open/trend:rotate-180"
                                                aria-hidden
                                            />
                                        </summary>
                                        <div className="pt-3">
                                            <LeadChart months={monthlyLeads} />
                                        </div>
                                    </details>
                                )}
                            </Panel>
                        )}
                        {showLoad && (
                            <Panel
                                title="Beban konten tim"
                                className="p-4 sm:p-5"
                                meta={load.window}
                            >
                                <p className="mb-4 text-xs text-muted-foreground">
                                    {load.total} konten minggu ini · terbanyak{' '}
                                    {load.busiest} per orang
                                </p>
                                <TeamLoad load={load} />
                            </Panel>
                        )}
                    </div>
                )}
                <InstallHint />
            </div>
        </>
    );
}

function signed(value: number): string {
    return value > 0 ? `+${value}` : String(value);
}

function MonthlySummary({
    summary,
    month,
    monthlyLeads,
    monthlyClients,
}: Pick<Props, 'summary' | 'monthlyLeads' | 'monthlyClients'> & {
    month: string;
}) {
    const { leads: newLeads, activeClients, published } = summary;
    const recent = monthlyLeads.slice(-6).map((item) => item.value);

    return (
        <Panel
            title="Ringkasan bulanan"
            meta={month}
            className="@container p-4 sm:p-5"
            bodyClassName="-my-2 divide-y divide-border @min-[46rem]:flex @min-[46rem]:divide-x @min-[46rem]:divide-y-0"
        >
            {newLeads && (
                <Metric
                    label="Lead masuk"
                    href={leads({
                        query: { periode: 'bulan-ini', pj: 'semua' },
                    })}
                    value={newLeads.value}
                    note={
                        newLeads.deltaPercent === null
                            ? `0 pada ${newLeads.comparedTo}`
                            : `${signed(newLeads.deltaPercent)}% dari ${newLeads.comparedTo}`
                    }
                >
                    {recent.some((value) => value > 0) && (
                        <MiniBars
                            values={recent}
                            barClassName="bg-primary"
                            className="h-7"
                            label="Lead enam bulan terakhir"
                        />
                    )}
                </Metric>
            )}
            {activeClients && (
                <Metric
                    label="Client aktif"
                    href={clients()}
                    value={activeClients.value}
                    note={
                        activeClients.delta === 0
                            ? `Sama dengan ${activeClients.comparedTo}`
                            : `${signed(activeClients.delta)} dari ${activeClients.comparedTo}`
                    }
                >
                    {monthlyClients.some((value) => value > 0) && (
                        <MiniLine
                            values={monthlyClients}
                            strokeClassName="stroke-primary text-primary"
                            fillClassName="fill-primary/10"
                            label="Client aktif enam bulan terakhir"
                        />
                    )}
                </Metric>
            )}
            {published && (
                <Metric
                    label="Konten tayang"
                    href={content()}
                    value={published.value}
                    note={
                        published.planned
                            ? `Dari ${published.planned} terjadwal · ${published.workingDaysLeft} hari kerja tersisa`
                            : 'Belum ada jadwal'
                    }
                >
                    {published.planned > 0 && (
                        <MiniRing
                            value={published.value}
                            max={published.planned}
                            trackClassName="stroke-neutral-soft"
                            arcClassName="stroke-primary"
                            label={`${published.value} dari ${published.planned} konten tayang`}
                        />
                    )}
                </Metric>
            )}
        </Panel>
    );
}

function Metric({
    label,
    note,
    href,
    value,
    children,
}: {
    label: string;
    note: string;
    href: ComponentProps<typeof Link>['href'];
    value: number;
    children: ReactNode;
}) {
    return (
        <Link
            href={href}
            className="group flex min-w-0 flex-1 items-center gap-3 py-3 hover:text-primary-deep @min-[46rem]:px-4 @min-[46rem]:first:pl-0 @min-[46rem]:last:pr-0"
        >
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                    {note}
                </span>
            </span>
            <span className="hidden empty:!hidden @min-[20rem]:block @min-[46rem]:hidden @min-[62rem]:block">
                {children}
            </span>
            <span
                className="min-w-10 text-right text-xl font-extrabold tracking-tight"
                data-numeric
            >
                {value.toLocaleString('id-ID')}
            </span>
            <ArrowUpRight
                className="size-4 shrink-0 text-muted-foreground group-hover:text-primary-deep"
                aria-hidden
            />
        </Link>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Dashboard', href: dashboard() }],
};
