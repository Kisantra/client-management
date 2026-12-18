import { Link } from '@inertiajs/react';
import { ArrowRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { FollowUpQueue } from '@/components/dashboard/follow-ups';
import { Panel } from '@/components/dashboard/panel';
import type { Agenda } from '@/data/agenda';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { leads, tasks } from '@/routes';
import { show as leadShow } from '@/routes/leads';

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
}: {
    agenda: Agenda;
    followUps: FollowUpQueue;
    stalled?: StalledSummary;
}) {
    const can = usePermissions();
    const { today, finished } = agenda.counts.all;
    const mine = agenda.scope === 'mine';
    const showTasks = can('tasks', 'view');
    const due = stalled ? followUps.today + followUps.overdue : 0;
    const overdue = followUps.overdue > 0 && (
        <span className="font-semibold text-destructive">
            {followUps.overdue} terlambat
        </span>
    );

    return (
        <section
            aria-label="Prioritas hari ini"
            className="grid auto-cols-fr grid-flow-col overflow-hidden rounded-xl border border-border bg-card shadow-lift"
        >
            {showTasks && (
                <Priority
                    primary
                    label={mine ? 'Tugas saya hari ini' : 'Tugas hari ini'}
                    value={today}
                    compact={
                        today > 0 ? `${today - finished} tersisa` : undefined
                    }
                    note={
                        today
                            ? `${finished} selesai · ${today - finished} tersisa`
                            : 'Belum ada jadwal'
                    }
                    href={tasks({
                        query: {
                            view: 'daftar',
                            scope: mine ? 'mine' : undefined,
                        },
                    })}
                />
            )}
            {stalled && (
                <>
                    <Priority
                        label="Follow-up tim"
                        value={due}
                        compact={overdue || (due ? 'Hari ini' : undefined)}
                        note={
                            due ? (
                                <>
                                    {overdue && <>{overdue} · </>}
                                    {followUps.today} hari ini
                                </>
                            ) : (
                                'Tidak ada yang jatuh tempo'
                            )
                        }
                        href={
                            due
                                ? '#follow-up'
                                : showTasks
                                  ? tasks({
                                        query: {
                                            view: 'daftar',
                                            kind: 'followup',
                                            agenda: 'upcoming',
                                        },
                                    })
                                  : undefined
                        }
                    />
                    <Priority
                        label="Lead mandek"
                        value={stalled.value}
                        compact={
                            stalled.items[0] &&
                            `Hingga ${stalled.items[0].daysInStage} hari`
                        }
                        note={
                            stalled.worstStage
                                ? `Terbanyak di ${stalled.worstStage}`
                                : 'Tidak ada yang mandek'
                        }
                        href={stalledLeads()}
                        divider
                    />
                </>
            )}
        </section>
    );
}

function Priority({
    label,
    value,
    note,
    href,
    primary,
    compact,
    divider,
}: {
    label: string;
    value: number;
    note: ReactNode;
    href?: ReturnType<typeof tasks> | '#follow-up';
    primary?: boolean;
    compact?: ReactNode;
    divider?: boolean;
}) {
    const style = cn(
        href && 'group',
        'flex min-w-0 flex-col items-start gap-1 px-2.5 py-3 @min-[26rem]:px-4 @min-[42rem]:flex-row @min-[42rem]:items-center @min-[42rem]:gap-3 @min-[42rem]:py-5 @min-[56rem]:gap-4 @min-[56rem]:px-6',
        primary
            ? 'bg-[linear-gradient(135deg,var(--primary),var(--primary-deep))] text-primary-foreground'
            : href && 'hover:bg-neutral-soft',
        divider && 'border-l border-border',
    );
    const details = (
        <>
            <span
                data-numeric
                className="text-2xl font-extrabold tracking-tight @min-[42rem]:text-3xl @min-[56rem]:text-4xl"
            >
                {value.toLocaleString('id-ID')}
            </span>
            <span className="min-w-0">
                <span className="block text-xs font-extrabold group-hover:underline @min-[36rem]:text-sm">
                    {label}
                </span>
                <span
                    className={cn(
                        'mt-1 block text-xs',
                        !compact && 'hidden @min-[36rem]:block',
                        primary
                            ? 'text-primary-foreground/90'
                            : 'text-muted-foreground',
                    )}
                >
                    <span className="hidden @min-[36rem]:inline">{note}</span>
                    {compact && (
                        <span className="text-[0.6875rem] @min-[36rem]:hidden">
                            {compact}
                        </span>
                    )}
                </span>
            </span>
            {href && (
                <ArrowUpRight
                    className={cn(
                        'ml-auto hidden size-4 shrink-0 @min-[48rem]:block',
                        !primary && 'text-primary-deep',
                    )}
                    aria-hidden
                />
            )}
        </>
    );

    if (href === '#follow-up') {
        return (
            <a className={style} href={href}>
                {details}
            </a>
        );
    }

    return href ? (
        <Link className={style} href={href}>
            {details}
        </Link>
    ) : (
        <div className={style}>{details}</div>
    );
}

export function StalledLeads({ stalled }: { stalled: StalledSummary }) {
    return (
        <Panel
            title="Lead mandek"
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
