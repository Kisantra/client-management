import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    ArrowUpRight,
    CalendarDays,
    ChartColumn,
    ChartNoAxesGantt,
    Plus,
    UsersRound,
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
import { RecoveryQueue } from '@/components/dashboard/recovery-queue';
import type { RecoveryQueueData } from '@/components/dashboard/recovery-queue';
import { MiniLine, MiniRing } from '@/components/dashboard/stat-viz';
import { TaskEditor } from '@/components/dashboard/task-editor';
import { TeamLoad } from '@/components/dashboard/team-load';
import type { TeamLoadData } from '@/components/dashboard/team-load';
import { InstallHint } from '@/components/install-hint';
import { Button } from '@/components/ui/button';
import type { Agenda } from '@/data/agenda';
import { asDate } from '@/data/leads';
import { useAgenda } from '@/hooks/use-agenda';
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
    recovery: RecoveryQueueData | null;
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
    recovery,
}: Props) {
    const can = usePermissions();
    const { auth } = usePage().props;
    const showLeads = can('leads', 'view');
    const showContent = can('content', 'view');
    const showTasks = can('tasks', 'view');
    const firstName = auth.user?.name?.split(' ')[0] ?? '';
    const date = asDate(agenda.today);
    const { edit, setEdit, showNewTask, ...controls } = useAgenda(
        agenda,
        'dashboard',
    );
    const stalled = showLeads ? summary.stalled : undefined;
    const activeLeads = pipeline.reduce(
        (total, stage) => total + (stage.key === 'client' ? 0 : stage.count),
        0,
    );
    const showPipeline =
        showLeads &&
        (pipeline.some((stage) => stage.count > 0) || closed.value > 0);
    const hasNews = showContent && Boolean(hotNews?.items.length);

    return (
        <>
            <Head title="Dashboard" />
            <div className="@container/dashboard min-w-0 flex-1 bg-neutral-soft/60 px-3 py-4 sm:px-5 sm:py-5 2xl:px-6">
                <div className="flex flex-col gap-3.5">
                    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5 @min-[51rem]/dashboard:flex-row @min-[51rem]/dashboard:items-center @min-[51rem]/dashboard:gap-4">
                            <h1 className="text-xl font-extrabold tracking-[-0.03em] wrap-anywhere @min-[30rem]/dashboard:text-2xl">
                                {greeting(agenda.hour)}
                                {firstName ? `, ${firstName}` : ''}
                            </h1>
                            <time
                                dateTime={agenda.today}
                                className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground @min-[51rem]/dashboard:border-l @min-[51rem]/dashboard:border-border @min-[51rem]/dashboard:pl-4 @min-[51rem]/dashboard:text-sm"
                            >
                                <CalendarDays
                                    className="hidden size-4 @min-[51rem]/dashboard:block"
                                    aria-hidden
                                />
                                {today.format(date)}
                            </time>
                        </div>
                        <div className="flex shrink-0 gap-2">
                            {can('tasks') && (
                                <Button
                                    variant="outline"
                                    aria-label="Tambah tugas"
                                    onClick={() => setEdit(null)}
                                    className="hidden h-10 px-3 text-[0.8438rem] @min-[29rem]/dashboard:inline-flex"
                                >
                                    <Plus aria-hidden />{' '}
                                    <span className="hidden @min-[36rem]/dashboard:inline">
                                        Tambah tugas
                                    </span>
                                    <span className="@min-[36rem]/dashboard:hidden">
                                        Tugas
                                    </span>
                                </Button>
                            )}
                            {can('leads') && (
                                <Button
                                    className="h-10 px-3 text-xs @min-[30rem]/dashboard:px-4 @min-[30rem]/dashboard:text-[0.8438rem]"
                                    asChild
                                >
                                    <Link
                                        href={leadsCreate()}
                                        aria-label="Tambah lead"
                                    >
                                        <Plus aria-hidden />
                                        <span className="hidden @min-[21rem]/dashboard:inline">
                                            Tambah lead
                                        </span>
                                        <span className="@min-[21rem]/dashboard:hidden">
                                            Lead
                                        </span>
                                    </Link>
                                </Button>
                            )}
                        </div>
                    </header>

                    {(showTasks || showLeads) && (
                        <Priorities
                            agenda={agenda}
                            followUps={followUps}
                            stalled={stalled}
                            activeLeads={activeLeads}
                        />
                    )}

                    <DashboardPanels>
                        {showTasks && (
                            <MyDay
                                agenda={agenda}
                                {...controls}
                                onEdit={setEdit}
                            />
                        )}
                        {showLeads && followUps.items.length > 0 && (
                            <FollowUps queue={followUps} />
                        )}
                        {showLeads && recovery && recovery.total > 0 && (
                            <RecoveryQueue
                                queue={recovery}
                                today={agenda.today}
                            />
                        )}
                        {stalled && stalled.value > 0 && (
                            <StalledLeads stalled={stalled} />
                        )}
                        {showPipeline && (
                            <Panel
                                title="Pipeline lead"
                                icon={ChartNoAxesGantt}
                                className="@container p-4 pb-0"
                                action={
                                    <Link
                                        href={leads({
                                            query: {
                                                periode: 'semua',
                                                pj: 'semua',
                                            },
                                        })}
                                        className="inline-flex min-h-7 items-center gap-1 text-xs font-bold text-primary-deep hover:underline"
                                    >
                                        Semua lead{' '}
                                        <ArrowRight
                                            className="size-4"
                                            aria-hidden
                                        />
                                    </Link>
                                }
                            >
                                <PipelineList
                                    stages={pipeline}
                                    closed={closed}
                                />
                            </Panel>
                        )}
                        {(showLeads || showContent) && (
                            <MonthlySummary
                                month={monthLabel.format(date)}
                                summary={summary}
                                monthlyLeads={monthlyLeads}
                                monthlyClients={monthlyClients}
                            />
                        )}
                        {showContent && load.total > 0 && (
                            <Panel
                                title="Beban konten tim"
                                icon={UsersRound}
                                className="@container p-4"
                                meta={load.window}
                            >
                                <p className="mb-4 text-xs text-muted-foreground">
                                    {load.total} konten minggu ini · terbanyak{' '}
                                    {load.busiest} per orang
                                </p>
                                <TeamLoad load={load} />
                            </Panel>
                        )}
                        {hasNews && <HotNews edition={hotNews} />}
                    </DashboardPanels>
                    {showContent && !hasNews && <HotNews edition={null} />}
                    {Boolean(auth.user?.access_role) && <InstallHint />}
                </div>
            </div>
            {can('tasks') && edit !== undefined && (
                <TaskEditor
                    item={edit}
                    agenda={agenda}
                    onCreated={showNewTask}
                    onClose={() => setEdit(undefined)}
                />
            )}
        </>
    );
}

// Independent stacks keep the next panel close when an adjacent queue expands.
// On phones the wrappers dissolve and the original priority order takes over.
function DashboardPanels({ children }: { children: ReactNode[] }) {
    const { auth } = usePage().props;
    const panels = children.filter(Boolean);

    if (!panels.length) {
        return (
            <p className="text-sm text-muted-foreground">
                {auth.user?.access_role
                    ? 'Belum ada ringkasan untuk role kamu. Hubungi Admin jika perlu akses ke modul lain.'
                    : 'Akunmu belum memiliki role. Hubungi Admin untuk mendapatkan akses kerja.'}
            </p>
        );
    }

    if (panels.length === 1) {
        return panels[0];
    }

    // Let a last unpaired report use the row instead of leaving a blank column.
    const paired = panels.length % 2 ? panels.slice(0, -1) : panels;
    const wide = paired.length === 4;

    return (
        <div
            className={cn(
                'grid min-w-0 grid-cols-1 items-start gap-3.5 [reading-flow:grid-rows] @min-[45rem]/dashboard:grid-cols-2',
                wide && '@min-[112rem]/dashboard:grid-cols-4',
            )}
        >
            {[0, 1].map((column) => (
                <div
                    key={column}
                    className={cn(
                        'contents min-w-0 flex-col gap-3.5 @min-[45rem]/dashboard:flex',
                        wide && '@min-[112rem]/dashboard:contents',
                    )}
                >
                    {paired.map(
                        (panel, index) =>
                            index % 2 === column && (
                                <div
                                    key={index}
                                    className="min-w-0"
                                    style={{ order: index }}
                                >
                                    {panel}
                                </div>
                            ),
                    )}
                </div>
            ))}
            {panels.length % 2 !== 0 && (
                <div
                    className="col-span-full min-w-0"
                    style={{ order: panels.length }}
                >
                    {panels.at(-1)}
                </div>
            )}
        </div>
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
    const previous = monthlyLeads.at(-2)?.value ?? 0;
    const hasHistory = monthlyLeads.some((item) => item.value > 0);

    return (
        <Panel
            title="Ringkasan bulanan"
            icon={ChartColumn}
            meta={month}
            className="@container p-4 [&>header]:mb-3 [&>header]:flex-wrap [&>header]:gap-y-1"
            bodyClassName={cn(
                newLeads &&
                    hasHistory &&
                    '@min-[59rem]:grid @min-[59rem]:grid-cols-2 @min-[59rem]:items-center @min-[59rem]:gap-6',
            )}
        >
            <div className="flex flex-col divide-y divide-border @min-[23rem]:flex-row @min-[23rem]:divide-x @min-[23rem]:divide-y-0">
                {newLeads && (
                    <Metric
                        label="Lead masuk"
                        detail="Semua lead masuk bulan ini, termasuk yang sudah tidak lanjut"
                        href={leads({
                            query: { periode: 'bulan-ini', pj: 'semua' },
                        })}
                        value={newLeads.value}
                        note={
                            newLeads.deltaPercent === null || previous < 5
                                ? `${previous} pada ${newLeads.comparedTo}`
                                : `${signed(newLeads.deltaPercent)}% dari ${newLeads.comparedTo}`
                        }
                    />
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
                                label={`Client aktif enam bulan terakhir, ${monthlyClients.join(', ')}`}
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
            </div>
            {newLeads && hasHistory && <LeadChart months={monthlyLeads} />}
        </Panel>
    );
}

function Metric({
    label,
    note,
    href,
    value,
    children,
    detail,
}: {
    label: string;
    detail?: string;
    note: string;
    href: ComponentProps<typeof Link>['href'];
    value: number;
    children?: ReactNode;
}) {
    return (
        <Link
            href={href}
            title={detail}
            className="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 py-2 @min-[23rem]:px-3 @min-[23rem]:py-0 @min-[23rem]:first:pl-0 @min-[23rem]:last:pr-0"
        >
            <span className="col-start-1 flex items-center gap-1 text-xs font-bold text-secondary-foreground group-hover:text-primary-deep @min-[23rem]:col-span-2">
                {label}
                <ArrowUpRight
                    aria-hidden
                    className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary-deep"
                />
            </span>
            <span
                className="col-start-2 row-span-2 row-start-1 text-right text-xl font-extrabold tracking-tight group-hover:text-primary-deep @min-[23rem]:col-start-1 @min-[23rem]:row-span-1 @min-[23rem]:row-start-2 @min-[23rem]:text-left @min-[23rem]:text-2xl @min-[30rem]:text-3xl"
                data-numeric
            >
                {value.toLocaleString('id-ID')}
            </span>
            {children && (
                <span className="col-start-2 row-start-2 hidden origin-right scale-75 @min-[35rem]:block @min-[59rem]:hidden @min-[72rem]:block">
                    {children}
                </span>
            )}
            <span className="col-start-1 text-xs text-muted-foreground @min-[23rem]:col-span-2">
                {note}
            </span>
        </Link>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Dashboard', href: dashboard() }],
};
