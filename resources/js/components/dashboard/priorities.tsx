import { Link } from '@inertiajs/react';
import {
    ArchiveRestore,
    ArrowRight,
    ArrowUpRight,
    CalendarOff,
    ChevronRight,
    CirclePause,
} from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import type { FollowUpQueue } from '@/components/dashboard/follow-ups';
import { Panel } from '@/components/dashboard/panel';
import type { Agenda } from '@/data/agenda';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { leads, tasks } from '@/routes';
import { archive, show as leadShow } from '@/routes/leads';

export type StalledSummary = {
    value: number;
    worstStage: string | null;
    items: {
        id: number;
        company: string;
        owner: string | null;
        stageLabel: string;
        daysInStage: number;
    }[];
};

function stalledLeads() {
    return leads({
        query: { status: 'mandek', periode: 'semua', pj: 'semua' },
    });
}

export function Priorities({
    agenda,
    followUps,
    stalled,
    activeLeads,
}: {
    agenda: Agenda;
    followUps: FollowUpQueue;
    stalled?: StalledSummary;
    activeLeads: number;
}) {
    const can = usePermissions();
    const showTasks = can('tasks', 'view');

    return (
        <section
            aria-label="Prioritas hari ini"
            className={cn(
                'grid min-w-0 gap-2.5 @min-[40rem]/dashboard:gap-3.5',
                stalled &&
                    showTasks &&
                    'grid-cols-2 @min-[45rem]/dashboard:grid-cols-[1fr_1fr_1.24fr]',
                stalled && !showTasks && '@min-[34rem]/dashboard:grid-cols-2',
            )}
        >
            {showTasks && <TodayProgress agenda={agenda} />}
            {stalled && (
                <>
                    <TeamDeadlines queue={followUps} showTasks={showTasks} />
                    <LeadActions
                        stalled={stalled}
                        activeLeads={activeLeads}
                        queue={followUps}
                        showTasks={showTasks}
                    />
                </>
            )}
        </section>
    );
}

function TodayProgress({ agenda }: { agenda: Agenda }) {
    const { today, finished } = agenda.counts.all;
    const mine = agenda.scope === 'mine';
    const percent = today ? (finished / today) * 100 : 0;

    return (
        <Link
            href={tasks({
                query: { view: 'daftar', scope: mine ? 'mine' : undefined },
            })}
            className="group @container/task flex items-center rounded-xl bg-[linear-gradient(120deg,var(--brand-start),var(--brand-end))] text-white shadow-lift transition-shadow [--brand-end:var(--primary-deep)] [--brand-start:var(--color-brand-tile)] hover:shadow-lift-lg dark:[--brand-end:var(--ink-panel)]"
        >
            <span className="flex w-full items-center justify-between gap-2 p-3 @min-[14rem]/task:p-4 @min-[20rem]/task:px-5">
                <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-bold group-hover:underline @min-[14rem]/task:text-sm">
                        <span>
                            {mine ? 'Tugas saya' : 'Tugas tim'}{' '}
                            <span className="sr-only @min-[14rem]/task:not-sr-only">
                                hari ini
                            </span>
                        </span>
                        <ArrowUpRight
                            className="hidden size-3.5 shrink-0 opacity-90 @min-[10rem]/task:block"
                            aria-hidden
                        />
                    </span>
                    <span
                        className="mt-1 block text-3xl leading-tight font-extrabold tracking-tight @min-[14rem]/task:text-4xl"
                        data-numeric
                    >
                        {today.toLocaleString('id-ID')}
                    </span>
                    <span
                        className="mt-1 block text-xs font-medium text-white/95"
                        data-numeric
                    >
                        {today ? (
                            <>
                                <span className="hidden @min-[14rem]/task:inline">
                                    {finished} selesai ·{' '}
                                </span>
                                {today - finished} tersisa
                            </>
                        ) : (
                            'Belum ada jadwal'
                        )}
                    </span>
                </span>
                {today > 0 && (
                    <span
                        className="relative grid size-11 shrink-0 place-items-center @min-[13rem]/task:size-16 @min-[18rem]/task:size-20"
                        role="img"
                        aria-label={`${finished} dari ${today} tugas selesai`}
                    >
                        <svg
                            className="absolute inset-0 size-full -rotate-90"
                            viewBox="0 0 80 80"
                            fill="none"
                            stroke="currentColor"
                            aria-hidden
                        >
                            <circle
                                cx="40"
                                cy="40"
                                r="33"
                                pathLength="100"
                                strokeWidth="10"
                                strokeDasharray="1.6 .9"
                                opacity=".26"
                            />
                            <circle
                                cx="40"
                                cy="40"
                                r="33"
                                pathLength="100"
                                strokeWidth="10"
                                strokeDasharray={`${percent} 100`}
                                className="motion-safe:transition-[stroke-dasharray]"
                            />
                        </svg>
                        <span
                            className="text-[0.6875rem] font-extrabold @min-[13rem]/task:text-sm @min-[18rem]/task:text-base"
                            data-numeric
                            aria-hidden
                        >
                            {Math.floor(percent)}%
                        </span>
                    </span>
                )}
            </span>
        </Link>
    );
}

function TeamDeadlines({
    queue,
    showTasks,
}: {
    queue: FollowUpQueue;
    showTasks: boolean;
}) {
    const total = queue.overdue + queue.today;
    const style =
        'group @container/queue flex flex-col justify-center rounded-xl border border-border bg-card p-3 shadow-lift transition-shadow @min-[40rem]/dashboard:p-4';
    const body = (
        <>
            <span className="flex items-center justify-between gap-1 text-xs font-bold @min-[12rem]/queue:text-sm">
                Follow-up tim
                {(total > 0 || showTasks) && (
                    <ArrowUpRight
                        className="size-4 text-muted-foreground group-hover:text-primary-deep"
                        aria-hidden
                    />
                )}
            </span>
            <span className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <span
                    data-numeric
                    className="text-3xl leading-tight font-extrabold tracking-tight @min-[12rem]/queue:text-4xl"
                >
                    {total.toLocaleString('id-ID')}
                </span>
                {total > 0 && (
                    <span
                        aria-hidden
                        className="flex h-2.5 min-w-12 flex-1 gap-0.5 overflow-hidden rounded-sm @min-[12rem]/queue:ml-2 @min-[12rem]/queue:h-3"
                    >
                        {queue.overdue > 0 && (
                            <span
                                className="bg-destructive"
                                style={{ flex: queue.overdue }}
                            />
                        )}
                        {queue.today > 0 && (
                            <span
                                className="bg-primary"
                                style={{ flex: queue.today }}
                            />
                        )}
                    </span>
                )}
            </span>
            <span
                className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs font-semibold text-muted-foreground"
                data-numeric
            >
                {total === 0 && 'Belum ada jadwal hari ini'}
                {queue.overdue > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-destructive">
                        <span
                            aria-hidden
                            className="hidden size-2 rounded-sm bg-destructive @min-[12rem]/queue:block"
                        />
                        <span>
                            {queue.overdue}{' '}
                            <span className="hidden @min-[8.75rem]/queue:inline">
                                terlambat
                            </span>
                            <span className="@min-[8.75rem]/queue:hidden">
                                telat
                            </span>
                        </span>
                    </span>
                )}
                {queue.today > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-primary-deep">
                        <span
                            aria-hidden
                            className="hidden size-2 rounded-sm bg-primary @min-[12rem]/queue:block"
                        />
                        {queue.today} hari ini
                    </span>
                )}
            </span>
        </>
    );

    if (total > 0) {
        return (
            <a className={cn(style, 'hover:shadow-lift-lg')} href="#follow-up">
                {body}
            </a>
        );
    }

    return showTasks ? (
        <Link
            className={cn(style, 'hover:shadow-lift-lg')}
            href={tasks({
                query: { view: 'daftar', kind: 'followup', agenda: 'upcoming' },
            })}
        >
            {body}
        </Link>
    ) : (
        <div className={style}>{body}</div>
    );
}

function LeadActions({
    stalled,
    activeLeads,
    queue,
    showTasks,
}: {
    stalled: StalledSummary;
    activeLeads: number;
    queue: FollowUpQueue;
    showTasks: boolean;
}) {
    const hasActions = queue.unscheduled > 0 || queue.revisits > 0;

    return (
        <div
            className={cn(
                '@container/leads flex min-w-0 rounded-xl border border-border bg-card shadow-lift',
                showTasks && 'col-span-2 @min-[45rem]/dashboard:col-span-1',
            )}
        >
            <Link
                href={stalledLeads()}
                className="group flex min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-xl px-3 py-2 hover:bg-neutral-soft/60 @min-[21rem]/leads:px-4 @min-[45rem]/dashboard:gap-1 @min-[45rem]/dashboard:py-4"
            >
                <span className="flex items-center gap-1.5 text-xs font-bold group-hover:text-primary-deep @min-[21rem]/leads:text-sm">
                    Lead mandek
                    <ArrowUpRight
                        className="hidden size-3.5 shrink-0 text-muted-foreground @min-[21rem]/leads:block"
                        aria-hidden
                    />
                </span>
                <span
                    className="text-2xl leading-tight font-extrabold tracking-tight @min-[45rem]/dashboard:text-4xl"
                    data-numeric
                >
                    {stalled.value.toLocaleString('id-ID')}
                </span>
                <span className="text-xs text-muted-foreground" data-numeric>
                    {stalled.worstStage
                        ? `Terbanyak di ${stalled.worstStage}`
                        : `Dari ${activeLeads} lead aktif`}
                </span>
            </Link>
            {hasActions && (
                <div className="my-1 flex w-[54%] min-w-0 flex-col justify-center divide-y divide-border border-l border-border px-2 @min-[21rem]/leads:px-3 @min-[45rem]/dashboard:my-3">
                    {queue.unscheduled > 0 && (
                        <ActionLink
                            value={queue.unscheduled}
                            label="Tanpa jadwal"
                            detail="Lead aktif tanpa jadwal follow-up"
                            href={leads({
                                query: {
                                    status: 'tanpa-follow-up',
                                    periode: 'semua',
                                    pj: 'semua',
                                },
                            })}
                        >
                            <CalendarOff aria-hidden className="size-4" />
                        </ActionLink>
                    )}
                    {queue.revisits > 0 && (
                        <ActionLink
                            value={queue.revisits}
                            label="Hubungi lagi"
                            detail="Lead arsip yang perlu dihubungi kembali"
                            href={archive({
                                query: { kembali: 'jatuh-tempo' },
                            })}
                        >
                            <ArchiveRestore aria-hidden className="size-4" />
                        </ActionLink>
                    )}
                </div>
            )}
        </div>
    );
}

function ActionLink({
    value,
    label,
    detail,
    href,
    children,
}: {
    value: number;
    label: string;
    detail: string;
    href: ComponentProps<typeof Link>['href'];
    children: ReactNode;
}) {
    return (
        <Link
            href={href}
            aria-label={`${value} ${detail}`}
            title={detail}
            className="group flex min-h-10 flex-1 items-center gap-1.5 py-1 text-xs font-bold text-primary-deep hover:underline @min-[23rem]/leads:gap-2 @min-[23rem]/leads:text-[0.8438rem]"
        >
            <span className="hidden @min-[20rem]/leads:block">{children}</span>
            {label}
            <span
                className="ml-auto min-w-6 rounded-md bg-primary-soft px-1.5 py-0.5 text-center font-extrabold"
                data-numeric
            >
                {value.toLocaleString('id-ID')}
            </span>
            <ChevronRight
                className="hidden size-3.5 shrink-0 text-muted-foreground @min-[24rem]/leads:block"
                aria-hidden
            />
        </Link>
    );
}

export function StalledLeads({ stalled }: { stalled: StalledSummary }) {
    return (
        <Panel
            title="Lead mandek"
            icon={CirclePause}
            className="p-4 sm:p-5"
            action={
                <Link
                    href={stalledLeads()}
                    className="flex items-center gap-1 text-xs font-bold text-primary-deep hover:underline"
                >
                    Lihat semua ({stalled.value}){' '}
                    <ArrowRight aria-hidden className="size-4" />
                </Link>
            }
        >
            <ul className="-my-2 divide-y divide-border">
                {stalled.items.map((lead) => (
                    <li key={lead.id}>
                        <Link
                            href={leadShow(lead.id)}
                            className="group -mx-2 flex items-center gap-2 rounded-md px-2 py-2.5 hover:bg-neutral-soft"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[0.8438rem] font-bold group-hover:text-primary-deep">
                                    {lead.company}
                                </span>
                                <span className="mt-1 block truncate text-xs text-muted-foreground">
                                    {lead.stageLabel} ·{' '}
                                    {lead.owner || 'Belum ditugaskan'}
                                </span>
                            </span>
                            <span
                                className="text-xs font-bold text-secondary-foreground"
                                data-numeric
                            >
                                {lead.daysInStage} hari
                                <span className="sr-only">
                                    {' '}
                                    di tahap {lead.stageLabel}
                                </span>
                            </span>
                            <ChevronRight
                                aria-hidden
                                className="size-4 shrink-0 text-muted-foreground"
                            />
                        </Link>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
