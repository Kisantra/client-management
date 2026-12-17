import { Head, Link, usePage } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { FollowUps } from '@/components/dashboard/follow-ups';
import type { FollowUpQueue } from '@/components/dashboard/follow-ups';
import { LeadChart } from '@/components/dashboard/lead-chart';
import type { LeadMonth } from '@/components/dashboard/lead-chart';
import { MyDay } from '@/components/dashboard/my-day';
import { Panel } from '@/components/dashboard/panel';
import { PipelineList } from '@/components/dashboard/pipeline-list';
import type {
    ClosedSummary,
    PipelineStage,
} from '@/components/dashboard/pipeline-list';
import { StatTile } from '@/components/dashboard/stat-tile';
import { MiniBars, MiniLine, MiniRing } from '@/components/dashboard/stat-viz';
import { TeamLoad } from '@/components/dashboard/team-load';
import type { TeamLoadData } from '@/components/dashboard/team-load';
import { InstallHint } from '@/components/install-hint';
import { Button } from '@/components/ui/button';
import type { Agenda } from '@/data/agenda';
import { asDate } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { clients, content, dashboard, leads, tasks } from '@/routes';
import { create as leadsCreate } from '@/routes/leads';

const today = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});

type Props = {
    pipeline: PipelineStage[];
    agenda: Agenda;
    /** Who is carrying it, measured against whoever is carrying most. */
    load: TeamLoadData;
    /** The conversations owed today, and the ones already late. */
    followUps: FollowUpQueue;
    summary: {
        leads: {
            value: number;
            deltaPercent: number | null;
            comparedTo: string;
        };
        activeClients: { value: number; delta: number; comparedTo: string };
        stalled: {
            value: number;
            afterDays: number;
            worstStage: string | null;
            worstDays: number | null;
        };
        /** Live this month against the month's own plan. */
        published: { value: number; planned: number; workingDaysLeft: number };
    };
    monthlyLeads: LeadMonth[];
    monthlyClients: number[];
    closed: ClosedSummary;
};

/** A signed figure reads as a change; an unsigned one reads as a total. */
function signed(value: number): string {
    return value > 0 ? `+${value}` : String(value);
}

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
    summary: figures,
    monthlyLeads,
    monthlyClients,
    closed,
    agenda,
    load,
    followUps,
}: Props) {
    const can = usePermissions();
    const { auth } = usePage().props;
    const showLeads = can('leads', 'view');
    const showContent = can('content', 'view');
    const showTasks = can('tasks', 'view');
    const firstName = auth.user?.name?.split(' ')[0] ?? '';

    /** The same six months each spark plots, so the tiles agree with the chart. */
    const recentLeads = monthlyLeads.slice(-6).map((month) => month.value);
    const stalledByStage = pipeline
        .filter((stage) => stage.stalled > 0)
        .map((stage) => stage.stalled);

    return (
        <>
            <Head title="Dashboard" />

            <div className="animate-settle flex flex-1 flex-col gap-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                            {greeting(agenda.hour)}
                            {firstName ? `, ${firstName}` : ''}
                        </h1>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
                            <span>{today.format(asDate(agenda.today))}</span>
                            <span
                                className="rounded-full bg-neutral-soft px-2 py-0.5 text-[0.6875rem] font-bold tracking-[0.06em] text-secondary-foreground uppercase"
                                title="Sebagian data awal berasal dari contoh. Perubahan disimpan di aplikasi."
                            >
                                Sebagian contoh
                            </span>
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                        {can('leads') && (
                            <Button size="lg" className="shadow-teal" asChild>
                                <Link href={leadsCreate()}>
                                    <Plus strokeWidth={2} aria-hidden />
                                    Tambah Lead
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                <InstallHint />

                <div
                    className={
                        showLeads
                            ? 'order-2 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:order-none ' +
                              (showContent
                                  ? 'xl:grid-cols-4'
                                  : 'xl:grid-cols-3')
                            : 'order-2 xl:order-none'
                    }
                >
                    {!showTasks && !showLeads && !showContent && (
                        <p className="text-sm text-muted-foreground">
                            Belum ada ringkasan untuk role kamu. Hubungi Admin
                            jika perlu akses ke modul lain.
                        </p>
                    )}
                    {showLeads && (
                        <>
                            {' '}
                            <StatTile
                                tone="anchor"
                                label="Total Lead"
                                hint="Lead yang masuk bulan ini dari seluruh channel."
                                value={figures.leads.value}
                                href={leads()}
                                delay={0}
                                compare={`vs ${figures.leads.comparedTo}`}
                                delta={
                                    figures.leads.deltaPercent === null
                                        ? undefined
                                        : {
                                              text: `${signed(figures.leads.deltaPercent)}%`,
                                              direction:
                                                  figures.leads.deltaPercent >=
                                                  0
                                                      ? 'up'
                                                      : 'down',
                                          }
                                }
                                viz={
                                    <MiniBars
                                        values={recentLeads}
                                        barClassName="bg-primary-foreground/70"
                                        label={`Lead enam bulan terakhir, bulan ini ${figures.leads.value}`}
                                    />
                                }
                            />
                            <StatTile
                                label="Client Aktif"
                                hint="Client yang kerja samanya sedang berjalan."
                                value={figures.activeClients.value}
                                href={clients()}
                                delay={90}
                                compare={`vs ${figures.activeClients.comparedTo}`}
                                delta={
                                    figures.activeClients.delta === 0
                                        ? undefined
                                        : {
                                              text: signed(
                                                  figures.activeClients.delta,
                                              ),
                                              direction:
                                                  figures.activeClients.delta >
                                                  0
                                                      ? 'up'
                                                      : 'down',
                                          }
                                }
                                viz={
                                    <MiniLine
                                        values={monthlyClients}
                                        strokeClassName="stroke-primary text-primary"
                                        fillClassName="fill-primary/12"
                                        label={`Client aktif enam bulan terakhir, kini ${figures.activeClients.value}`}
                                    />
                                }
                            />
                        </>
                    )}
                    {showContent && (
                        <StatTile
                            label="Konten Tayang"
                            hint="Konten yang sudah tayang bulan ini, dibanding semua yang dijadwalkan bulan ini."
                            value={figures.published.value}
                            valueSuffix={
                                figures.published.planned > 0 && (
                                    <span className="text-base font-medium text-muted-foreground">
                                        {' '}
                                        / {figures.published.planned}
                                    </span>
                                )
                            }
                            href={content()}
                            delay={180}
                            compare={
                                figures.published.planned === 0
                                    ? 'belum ada jadwal bulan ini'
                                    : figures.published.planned >
                                        figures.published.value
                                      ? `sisa ${figures.published.planned - figures.published.value} dalam ${figures.published.workingDaysLeft} hari kerja`
                                      : 'semua yang direncanakan sudah tayang'
                            }
                            delta={
                                figures.published.planned > 0
                                    ? {
                                          text: `${Math.round((figures.published.value / figures.published.planned) * 100)}%`,
                                          direction: 'flat',
                                      }
                                    : undefined
                            }
                            viz={
                                figures.published.planned > 0 && (
                                    <MiniRing
                                        value={figures.published.value}
                                        max={figures.published.planned}
                                        trackClassName="stroke-neutral-soft"
                                        arcClassName="stroke-primary"
                                        label={`${figures.published.value} dari ${figures.published.planned} konten tayang`}
                                    />
                                )
                            }
                        />
                    )}
                    {showLeads && (
                        <StatTile
                            label="Perlu Perhatian"
                            hint="Lead yang berhenti bergerak melewati batas wajar tahapnya."
                            value={figures.stalled.value}
                            href={leads({
                                query: { status: 'mandek', periode: 'semua' },
                            })}
                            delay={270}
                            compare={
                                figures.stalled.worstStage
                                    ? `terparah di ${figures.stalled.worstStage}, ${figures.stalled.worstDays} hari`
                                    : 'semua tahap masih dalam batas'
                            }
                            viz={
                                <MiniBars
                                    values={stalledByStage}
                                    barClassName="bg-destructive"
                                    label="Lead mandek per tahap"
                                />
                            }
                        />
                    )}
                </div>

                <div
                    className={
                        showLeads || (showContent && showTasks)
                            ? 'contents xl:grid xl:grid-cols-[1.1fr_1fr] xl:items-start xl:gap-4'
                            : 'contents'
                    }
                >
                    <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
                        {showTasks && <MyDay agenda={agenda} />}
                        {showLeads && (
                            <Panel
                                className="order-4 xl:order-none"
                                title="Follow-up jatuh tempo"
                                action={
                                    showTasks && (
                                        <Link
                                            href={tasks({
                                                query: {
                                                    kind: 'followup',
                                                    agenda: followUps.overdue
                                                        ? 'late'
                                                        : 'today',
                                                },
                                            })}
                                            className="shrink-0 rounded-md bg-primary-soft px-3 py-1.5 text-sm font-bold text-primary-deep transition-colors hover:bg-accent"
                                        >
                                            Buka follow-up
                                        </Link>
                                    )
                                }
                                footer={
                                    followUps.rest > 0 ? (
                                        <p className="text-xs text-muted-foreground">
                                            <span
                                                className="font-bold text-foreground"
                                                data-numeric
                                            >
                                                {followUps.rest}
                                            </span>{' '}
                                            follow-up lain menunggu.
                                        </p>
                                    ) : undefined
                                }
                            >
                                <FollowUps queue={followUps} />
                            </Panel>
                        )}
                    </div>
                    <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
                        {showLeads && (
                            <Panel
                                className="order-3 xl:order-none"
                                bodyClassName="pb-3"
                                title="Lead per bulan"
                                meta="12 bulan terakhir"
                                footer={
                                    <PipelineList
                                        stages={pipeline}
                                        closed={closed}
                                    />
                                }
                            >
                                <LeadChart months={monthlyLeads} />
                            </Panel>
                        )}

                        {/* The scale is in the meta, not implied: the bars are
                        measured against the busiest person, and a bar with an
                        unstated denominator says nothing. */}
                        {showContent && (
                            <Panel
                                className="order-5 xl:order-none"
                                title="Beban konten minggu ini"
                                meta={
                                    load.busiest > 0
                                        ? `${load.window} · terbanyak ${load.busiest}`
                                        : load.window
                                }
                            >
                                <TeamLoad load={load} />
                            </Panel>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: dashboard(),
        },
    ],
};
