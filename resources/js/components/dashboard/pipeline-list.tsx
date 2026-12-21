import { Link } from '@inertiajs/react';
import { cn } from '@/lib/utils';
import { clients, leads } from '@/routes';
import { archive as leadArchive } from '@/routes/leads';

export type PipelineStage = {
    key: string;
    label: string;
    count: number;
    /** Leads here that have not moved for longer than the stage allows. */
    stalled: number;
    stalledAfterDays: number;
};

export type ClosedSummary = {
    value: number;
    worstStage: string | null;
    worstStageCount: number;
    topReason: string | null;
};

export function PipelineList({
    stages,
    closed,
}: {
    stages: PipelineStage[];
    closed: ClosedSummary;
}) {
    const widest = Math.max(...stages.map((stage) => stage.count), 1);

    return (
        <>
            {/* Without this row the mobile column reads as a bare red numeral. */}
            <p className="mb-1 flex items-center gap-2.5 border-b border-border pb-2 text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground uppercase @min-[27rem]:gap-3">
                <span className="w-[4.75rem] shrink-0">Tahap</span>
                <span className="min-w-0 flex-1" />
                <span className="w-9 shrink-0 text-right">Total</span>
                <span className="w-12 shrink-0 text-right @min-[27rem]:w-[6.75rem]">
                    Mandek
                </span>
            </p>

            <ul className="flex flex-col">
                {stages.map((stage) => {
                    const share = (stage.count / widest) * 100;
                    const stalledShare = stage.count
                        ? (stage.stalled / stage.count) * 100
                        : 0;

                    return (
                        <li key={stage.key}>
                            <Link
                                href={
                                    stage.key === 'client'
                                        ? clients()
                                        : leads({
                                              query: {
                                                  tahap: stage.key,
                                                  pj: 'semua',
                                                  periode: 'semua',
                                              },
                                          })
                                }
                                prefetch
                                className="group/stage -mx-2 flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1 text-[0.8438rem] transition-colors hover:bg-neutral-soft @min-[27rem]:gap-3"
                            >
                                <span className="w-[4.75rem] shrink-0 font-bold text-secondary-foreground transition-colors group-hover/stage:text-primary-deep">
                                    {stage.label}
                                </span>

                                <span
                                    className="h-3 min-w-0 flex-1 overflow-hidden rounded bg-neutral-soft @min-[27rem]:h-3.5"
                                    aria-hidden
                                >
                                    {/* Leave room for both colors in a small, nonempty stage. */}
                                    <span
                                        className={cn(
                                            'flex h-full overflow-hidden rounded motion-safe:transition-[width]',
                                            stage.count > 0 &&
                                                'min-w-[max(3%,6px)]',
                                        )}
                                        style={{
                                            width: `${share}%`,
                                        }}
                                    >
                                        <span
                                            className={cn(
                                                'relative h-full min-w-0 flex-1 transition-colors group-hover/stage:bg-primary-bright after:absolute after:inset-y-0 after:right-0 after:w-1 after:max-w-full after:bg-primary',
                                                stage.count === widest
                                                    ? 'bg-primary'
                                                    : 'bg-primary/75',
                                            )}
                                        />
                                        {stage.stalled > 0 ? (
                                            <span
                                                className="h-full max-w-[calc(100%-2px)] min-w-0.5 shrink-0 bg-destructive"
                                                style={{
                                                    width: `${stalledShare}%`,
                                                }}
                                            />
                                        ) : null}
                                    </span>
                                </span>

                                <span
                                    className="w-9 shrink-0 text-right text-sm font-extrabold"
                                    data-numeric
                                >
                                    {stage.count}
                                </span>

                                <span
                                    className={cn(
                                        'shrink-0 text-right text-xs',
                                        'w-12 @min-[27rem]:w-[6.75rem]',
                                        stage.stalled > 0
                                            ? 'text-destructive'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    <span
                                        className="@min-[27rem]:hidden"
                                        data-numeric
                                    >
                                        {stage.stalled > 0
                                            ? stage.stalled
                                            : '—'}
                                    </span>
                                    <span className="hidden @min-[27rem]:inline">
                                        {stage.stalled > 0 ? (
                                            <>
                                                <span
                                                    className="font-bold"
                                                    data-numeric
                                                >
                                                    {stage.stalled}
                                                </span>{' '}
                                                lewat{' '}
                                                <span data-numeric>
                                                    {stage.stalledAfterDays}
                                                </span>{' '}
                                                hari
                                            </>
                                        ) : (
                                            '—'
                                        )}
                                    </span>
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>

            <div className="-mx-4 mt-1 flex min-h-12 flex-wrap items-center gap-x-2 gap-y-1 border-t border-border bg-neutral-soft/55 px-4 py-2.5 text-xs text-muted-foreground">
                {closed.value ? (
                    <>
                        <Link
                            href={leadArchive({
                                query: { periode: 'bulan-ini' },
                            })}
                            className="font-bold text-primary-deep hover:underline"
                        >
                            <span data-numeric>{closed.value}</span> tidak
                            lanjut bulan ini
                        </Link>
                        {closed.worstStage && (
                            <span>
                                · Terbanyak di {closed.worstStage} (
                                {closed.worstStageCount})
                            </span>
                        )}
                        {closed.topReason && <span>· {closed.topReason}</span>}
                    </>
                ) : (
                    'Belum ada lead yang ditutup bulan ini.'
                )}
            </div>
        </>
    );
}
