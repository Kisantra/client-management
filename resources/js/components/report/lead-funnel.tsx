/**
 * Laporan Berkala · Operate. Follow one arrival cohort through the six CRM stages.
 * The bars show cumulative reach. The next-step rate uses the people at each stage.
 * Separate current work from losses, including when a lead has moved back.
 * Each count opens its own records using the report's existing detail panel.
 */
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Detail, Inspect } from '@/components/report/detail-sheet';
import type { Funnel, FunnelStage } from '@/components/report/funnel';
import {
    nf,
    nf1,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { cn } from '@/lib/utils';

type Props = { funnel: Funnel; inspect: Inspect };
const action =
    'group inline-flex min-h-11 items-center justify-end gap-0.5 rounded-sm font-bold text-primary-deep underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary';
const arrow =
    'size-3.5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 print:invisible';

function StageCount({
    stage,
    path,
    count,
    label,
    highlight,
    inspect,
}: {
    stage: FunnelStage;
    path: Detail['jalur'];
    count: number | null;
    label: string;
    highlight: boolean;
    inspect: Inspect;
}) {
    if (!count) {
        return (
            <span className="pr-4 text-right text-muted-foreground">
                {count === null ? '—' : '0'}
            </span>
        );
    }

    return (
        <button
            type="button"
            className={cn(
                action,
                highlight && 'font-extrabold',
                highlight &&
                    (path === 'mandek'
                        ? 'text-destructive'
                        : 'text-foreground'),
            )}
            aria-label={label + ' · ' + nf.format(count) + ' lead'}
            aria-haspopup="dialog"
            onClick={() =>
                inspect({ metrik: 'leads', tahap: stage.key, jalur: path })
            }
        >
            {nf.format(count)}
            <ChevronRight className={arrow} aria-hidden />
        </button>
    );
}

function Progression({ funnel, inspect }: Props) {
    const gaps = funnel.steps.filter(
        ({ gap }) => gap !== null && gap > 0 && gap === funnel.largestGap,
    );

    return (
        <>
            <div
                className="grid grid-cols-[minmax(0,1fr)_3.5rem_4rem] items-center gap-x-1 text-right text-[0.8438rem] @min-[23rem]:grid-cols-[minmax(0,1fr)_4.5rem_5.5rem] @min-[23rem]:gap-x-3"
                data-numeric
            >
                <div className="col-span-full grid grid-cols-subgrid items-end pb-1.5 text-xs text-muted-foreground">
                    <span className="text-left">Pernah mencapai</span>
                    <span>Lanjut</span>
                    <span>Belum lanjut</span>
                </div>
                {funnel.steps.map(({ stage, next, gap, rate }) => (
                    <div
                        key={stage.key}
                        className="col-span-full grid grid-cols-subgrid items-center border-t border-border"
                    >
                        <button
                            type="button"
                            className="group grid min-h-11 grid-cols-[1fr_auto] items-center gap-x-2 rounded-sm py-1 text-left focus-visible:outline-2 focus-visible:outline-primary @min-[23rem]:grid-cols-[5.25rem_1fr_auto_3.25rem]"
                            aria-haspopup="dialog"
                            aria-label={`Pernah mencapai ${stage.label} · ${nf.format(stage.count)} lead · ${nf1.format(stage.share)}%`}
                            onClick={() =>
                                inspect({ metrik: 'leads', tahap: stage.key })
                            }
                        >
                            <span className="font-semibold text-primary-deep underline-offset-4 group-hover:underline">
                                {stage.label}
                            </span>
                            <span
                                aria-hidden
                                className="h-2 overflow-hidden rounded-sm bg-neutral-soft @max-[23rem]:col-start-1 @max-[23rem]:row-start-2"
                            >
                                <span
                                    className="block h-full rounded-sm bg-primary"
                                    style={{
                                        width: stage.share + '%',
                                        minWidth: stage.count
                                            ? 'max(3%, 6px)'
                                            : 0,
                                    }}
                                />
                            </span>
                            <strong className="text-right @max-[23rem]:col-start-2 @max-[23rem]:row-start-1">
                                {nf.format(stage.count)}
                            </strong>
                            <span className="text-right text-xs text-muted-foreground">
                                {nf1.format(stage.share)}%
                            </span>
                        </button>
                        {rate === null ? (
                            <span className="text-muted-foreground">—</span>
                        ) : (
                            <button
                                type="button"
                                aria-haspopup="dialog"
                                className={action}
                                aria-label={`${stage.label} ke ${next.label} · ${nf.format(next.count)} dari ${nf.format(stage.count)} lead · ${nf1.format(rate)}%`}
                                title={`${nf.format(next.count)} dari ${nf.format(stage.count)} lanjut ke ${next.label}`}
                                onClick={() =>
                                    inspect({
                                        metrik: 'leads',
                                        tahap: next.key,
                                    })
                                }
                            >
                                {nf1.format(rate)}%
                            </button>
                        )}
                        <StageCount
                            stage={stage}
                            path="belum"
                            count={stage.count ? gap : null}
                            label={`Belum lanjut dari ${stage.label} ke ${next?.label}`}
                            highlight={gap === funnel.largestGap && gap > 0}
                            inspect={inspect}
                        />
                    </div>
                ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                <strong className="text-secondary-foreground">
                    {gaps.length === 1
                        ? `${nf.format(funnel.largestGap)} dari ${nf.format(gaps[0].stage.count)} lead di ${gaps[0].stage.label} belum lanjut ke ${gaps[0].next.label}. `
                        : gaps.length > 1
                          ? `Paling banyak belum lanjut di ${gaps.map(({ stage }) => stage.label).join(', ')} (${nf.format(funnel.largestGap)} lead per tahap). `
                          : 'Semua lead sudah pernah mencapai tahap akhir.'}
                </strong>
                {gaps.length > 0 &&
                    'Termasuk lead aktif dan yang tidak lanjut.'}
            </p>
        </>
    );
}

function Obstacles({ funnel, inspect }: Props) {
    return (
        <>
            <div
                className="grid grid-cols-[minmax(0,1fr)_2.75rem_3.75rem_3.25rem] items-center gap-x-2 text-right text-[0.8438rem] @min-[23rem]:grid-cols-[minmax(0,1.5fr)_1fr_1fr_1fr]"
                data-numeric
            >
                <div className="col-span-full grid grid-cols-subgrid items-end pb-1.5 text-xs text-muted-foreground">
                    <span className="text-left">Tahap kini</span>
                    <span>Aktif</span>
                    <span>Mandek</span>
                    <span>Tidak lanjut</span>
                </div>
                {funnel.steps.map(({ stage }) => (
                    <div
                        key={stage.key}
                        className="col-span-full grid min-h-11 grid-cols-subgrid items-center border-t border-border"
                    >
                        <span className="flex flex-wrap items-baseline gap-x-1.5 py-1 text-left font-semibold">
                            {stage.label}
                            {stage.threshold !== null && (
                                <span className="text-xs font-normal text-muted-foreground">
                                    &gt;{stage.threshold} hari
                                </span>
                            )}
                        </span>
                        <StageCount
                            stage={stage}
                            path="aktif"
                            count={stage.active}
                            label={'Aktif di ' + stage.label}
                            highlight={false}
                            inspect={inspect}
                        />
                        <StageCount
                            stage={stage}
                            path="mandek"
                            count={
                                stage.threshold === null ? null : stage.stalled
                            }
                            label={'Mandek di ' + stage.label}
                            highlight={funnel.stalled.includes(stage)}
                            inspect={inspect}
                        />
                        <StageCount
                            stage={stage}
                            path="berhenti"
                            count={stage.closed}
                            label={'Tidak lanjut di ' + stage.label}
                            highlight={funnel.closed.includes(stage)}
                            inspect={inspect}
                        />
                    </div>
                ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {funnel.closed.length > 0 && (
                    <strong className="text-secondary-foreground">
                        Tidak lanjut terbanyak di{' '}
                        {funnel.closed.map((stage) => stage.label).join(', ')} (
                        {nf.format(funnel.closed[0].closed)} lead
                        {funnel.closed.length > 1 && ' per tahap'}).{' '}
                    </strong>
                )}
                Mandek hanya dihitung dari lead aktif yang melewati batas waktu
                tahapnya.
            </p>
        </>
    );
}

export function FunnelHighlights({ funnel, inspect }: Props) {
    return (
        <div
            className="flex flex-wrap gap-x-5 border-t border-border px-3 py-1 text-xs sm:px-4"
            data-numeric
        >
            {(['closed', 'stalled'] as const).map(
                (field) =>
                    funnel[field].length > 0 && (
                        <div
                            className="flex flex-wrap items-center gap-x-2"
                            key={field}
                        >
                            <span className="font-semibold text-secondary-foreground">
                                {field === 'closed'
                                    ? 'Tidak lanjut terbanyak'
                                    : 'Mandek terbanyak'}
                            </span>
                            {funnel[field].map((stage) => (
                                <button
                                    type="button"
                                    key={stage.key}
                                    className={action}
                                    aria-haspopup="dialog"
                                    onClick={() =>
                                        inspect({
                                            metrik: 'leads',
                                            tahap: stage.key,
                                            jalur:
                                                field === 'closed'
                                                    ? 'berhenti'
                                                    : 'mandek',
                                        })
                                    }
                                >
                                    {stage.label} · {nf.format(stage[field])}{' '}
                                    lead{' '}
                                    <ChevronRight
                                        aria-hidden
                                        className={arrow}
                                    />
                                </button>
                            ))}
                        </div>
                    ),
            )}
        </div>
    );
}

export function LeadFunnel({ funnel, inspect }: Props) {
    const [view, setView] = useState<'flow' | 'obstacles'>('flow');

    return (
        <ReportSection
            title="Perjalanan lead"
            className="@container p-3.5 sm:p-5"
            description={
                nf.format(funnel.steps[0].stage.count) +
                ' lead masuk periode ini, dilihat hingga hari ini.'
            }
            action={
                <Segmented
                    label="Analisis funnel"
                    value={view}
                    onChange={setView}
                    options={[
                        { value: 'flow', label: 'Alur' },
                        { value: 'obstacles', label: 'Hambatan' },
                    ]}
                />
            }
        >
            {view === 'flow' ? (
                <Progression funnel={funnel} inspect={inspect} />
            ) : (
                <Obstacles funnel={funnel} inspect={inspect} />
            )}
        </ReportSection>
    );
}
