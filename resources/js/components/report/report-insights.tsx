import { Activity, ChartLine, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { ActionRecommendations } from '@/components/report/action-recommendations';
import type { Inspect } from '@/components/report/detail-sheet';
import type { Funnel } from '@/components/report/funnel';
import { goalNames } from '@/components/report/goal-chart';
/**
 * Operate · Laporan Berkala. One short observation below the existing metrics.
 * Lead with the change in outcomes, then the monthly outlook if available.
 * Expand in place. Compare aligned numbers, with labels above on narrow phones.
 * Changes open the source records. Estimates lead to the observed series.
 * Keep projections distinct from actuals and expose the calculation at the point of use.
 */
import {
    changesFor,
    minimumDays,
    monthlyOutlook,
} from '@/components/report/insights';
import { FunnelHighlights } from '@/components/report/lead-funnel';
import type { LeadSource } from '@/components/report/lead-sources';
import { recommendationsFor } from '@/components/report/recommendations';
import { nf, nf1 } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import type { Figure } from '@/components/report/report-trend';
import { achievement } from '@/components/report/target-progress';
import type { Goal, ReportTargets } from '@/components/report/target-progress';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';

type Change = ReturnType<typeof changesFor>[number];
type Outlook = NonNullable<ReturnType<typeof monthlyOutlook>>;
const shortDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
});

function delta({ key, difference, percent, was }: Change) {
    if (key === 'conversion') {
        return nf.format(Math.abs(difference)) + ' poin';
    }

    // With only a handful of previous records an absolute count is clearer.
    if (percent !== null && was >= 5) {
        return percent < 0.1 ? '<0,1%' : nf1.format(percent) + '%';
    }

    return format(key, Math.abs(difference));
}

const subjects: Record<Figure['key'], string> = {
    leads: 'Lead masuk',
    signed: 'Deal & Client Aktif',
    conversion: 'Konversi',
    value: 'Estimasi nilai',
    published: 'Konten tayang',
    late: 'Konten terlambat',
    planned: 'Konten terjadwal',
    upcoming: 'Konten menunggu tayang',
};

function highlight(changes: Change[]) {
    const first = changes[0];
    const leads = changes.find((item) => item.key === 'leads');

    const conversion = changes.find((item) => item.key === 'conversion');

    if (
        conversion &&
        leads &&
        conversion.impact !== leads.impact &&
        (first === leads || first === conversion)
    ) {
        return `Lead masuk ${leads.impact > 0 ? 'naik' : 'turun'} ${delta(leads)}, tetapi konversi ${conversion.impact > 0 ? 'naik' : 'turun'} ${delta(conversion)}`;
    }

    if (first.key === 'late') {
        return `Konten terlambat ${first.difference > 0 ? 'naik' : 'turun'} dari ${nf.format(first.was)} menjadi ${nf.format(first.value)}`;
    }

    return `${subjects[first.key]} ${first.difference > 0 ? 'naik' : 'turun'} ${delta(first)}`;
}

function forecastTitle({ rows, below, elapsed }: Outlook) {
    if (elapsed < minimumDays) {
        return `Proyeksi tersedia mulai hari ke-${minimumDays}`;
    }

    const assessed = rows.filter((row) => row.projected !== null).length;

    if (!assessed) {
        return 'Belum ada data untuk proyeksi';
    }

    const risk = rows.find(
        (row) => row.projected !== null && row.projected < row.target,
    );

    if (below === 1 && risk) {
        const metric = risk.key === 'on_time' ? 'conversion' : risk.key;

        return `Proyeksi ${goalNames[risk.key]} ${format(metric, risk.projected)} dari target ${format(metric, risk.target)}`;
    }

    return below
        ? `${below} dari ${assessed} metrik diproyeksikan di bawah target`
        : `${assessed} metrik diproyeksikan mencapai target`;
}

// Narrow reports use a label above each row of values. Keep the three numeric
// columns aligned across metrics, including when a rupiah amount wraps.
const tableClass =
    'grid grid-cols-[repeat(3,minmax(0,1fr))_1rem] items-center gap-x-2 text-right text-xs text-muted-foreground @min-[22rem]:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_1rem] @min-[30rem]:gap-x-4';
const rowClass =
    'group col-span-full grid min-h-11 grid-cols-subgrid items-center gap-y-1 border-t border-border py-2 text-right text-foreground hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-primary';
const nameClass =
    'text-left font-semibold text-primary-deep underline-offset-4 group-hover:underline @max-[22rem]:col-span-3';
const iconClass =
    'size-4 text-primary-deep @max-[22rem]:col-start-4 @max-[22rem]:row-start-1 @max-[22rem]:row-span-2 print:invisible';

function Changes({
    changes,
    inspect,
}: {
    changes: Change[];
    inspect: Inspect;
}) {
    return (
        <section
            aria-label="Perubahan periode"
            className="@container min-w-0 p-3 sm:p-4"
        >
            <h3 className="mb-2 text-sm font-extrabold">Perubahan periode</h3>
            <div className={tableClass}>
                <span className="pb-1.5 @max-[22rem]:text-left @min-[22rem]:col-start-2">
                    Sebelumnya
                </span>
                <span className="pb-1.5">Kini</span>
                <span className="pb-1.5">Selisih</span>
                {changes.map((change) => (
                    <button
                        key={change.key}
                        type="button"
                        aria-haspopup="dialog"
                        className={rowClass}
                        onClick={() => inspect({ metrik: change.key })}
                        title={`Buka rincian ${change.label} · ${format(change.key, change.was, true)} → ${format(change.key, change.value, true)}`}
                    >
                        <span className={nameClass}>{change.label}</span>
                        <span className="text-secondary-foreground @max-[22rem]:text-left">
                            <span className="sr-only">Sebelumnya </span>
                            {format(change.key, change.was)}
                        </span>
                        <strong>
                            <span className="sr-only">Kini </span>
                            {format(change.key, change.value)}
                        </strong>
                        <span
                            className={cn(
                                'text-right font-bold',
                                change.impact < 0
                                    ? 'text-destructive'
                                    : change.impact > 0
                                      ? 'text-primary-deep'
                                      : 'text-secondary-foreground',
                            )}
                        >
                            {change.difference > 0 ? '+' : '−'}
                            {delta(change)}
                        </span>
                        <ChevronRight aria-hidden className={iconClass} />
                    </button>
                ))}
            </div>
        </section>
    );
}

function Projections({
    outlook,
    month,
    choose,
}: {
    outlook: Outlook;
    month: string;
    choose: (goal: Goal) => void;
}) {
    const { elapsed, days, rows } = outlook;
    const cutoff = shortDate.format(
        asDate(month + '-' + String(elapsed).padStart(2, '0')),
    );
    const hasRate = rows.some((row) => row.rate);
    const hasCount = rows.some((row) => !row.rate);

    return (
        <section
            aria-label="Proyeksi akhir bulan"
            className="@container min-w-0 p-3 sm:p-4"
        >
            <h3 className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-extrabold">
                Proyeksi akhir bulan
                <span className="text-xs font-medium text-muted-foreground">
                    Data hingga {cutoff}
                </span>
            </h3>
            {elapsed < minimumDays ? (
                <p className="text-xs text-secondary-foreground">
                    Proyeksi memerlukan minimal {minimumDays} hari sejak awal
                    bulan. Data saat ini baru mencakup {elapsed} hari.
                </p>
            ) : (
                <>
                    <div className={tableClass}>
                        <span className="pb-1.5 @max-[22rem]:text-left @min-[22rem]:col-start-2">
                            Proyeksi
                        </span>
                        <span className="pb-1.5">Target</span>
                        <span className="pb-1.5">Capaian</span>
                        {rows.map(({ key, projected, target }) => {
                            const metric =
                                key === 'on_time' ? 'conversion' : key;

                            return (
                                <button
                                    key={key}
                                    type="button"
                                    className={rowClass}
                                    title={`Lihat grafik ${goalNames[key]} · Proyeksi ${format(metric, projected, true)} · Target ${format(metric, target, true)}`}
                                    onClick={() => choose(key)}
                                >
                                    <span className={nameClass}>
                                        <span className="sr-only">
                                            Buka grafik{' '}
                                        </span>
                                        {goalNames[key]}
                                    </span>
                                    <strong className="@max-[22rem]:text-left">
                                        <span className="sr-only">
                                            Proyeksi{' '}
                                        </span>
                                        {format(metric, projected)}
                                    </strong>
                                    <span className="text-right text-secondary-foreground">
                                        <span className="sr-only">Target </span>
                                        {format(metric, target)}
                                    </span>
                                    {projected === null ? (
                                        <span className="text-right text-muted-foreground">
                                            —
                                        </span>
                                    ) : (
                                        <strong
                                            className={cn(
                                                'text-right',
                                                projected < target
                                                    ? 'text-destructive'
                                                    : 'text-primary-deep',
                                            )}
                                        >
                                            <span className="sr-only">
                                                Capaian{' '}
                                            </span>
                                            {achievement(
                                                (100 * projected) / target,
                                            )}
                                        </strong>
                                    )}
                                    <ChartLine
                                        className={iconClass}
                                        aria-hidden
                                    />
                                </button>
                            );
                        })}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {hasCount &&
                            `Proyeksi berdasarkan rata-rata harian × ${days} hari. `}
                        {hasRate && 'Persentase diasumsikan tetap. '}
                        {rows.some((row) => row.projected === null) &&
                            'Tanda pisah berarti belum ada data yang bisa dinilai.'}
                    </p>
                </>
            )}
        </section>
    );
}

/** Keep the headline visible while the comparison ledger and assumptions stay one click away. */
export function ReportInsights({
    figures,
    funnel,
    targets,
    today,
    end,
    sources,
    dueToday,
    inspect,
    choose,
}: {
    figures: Figure[];
    funnel?: Funnel;
    targets: ReportTargets;
    today: string;
    end: string;
    sources?: LeadSource[];
    dueToday: number;
    inspect: Inspect;
    choose: (goal: Goal) => void;
}) {
    const [open, setOpen] = useState(false);
    const changes = changesFor(figures);
    const outlook = monthlyOutlook(targets, today);
    const actions = recommendationsFor({
        figures,
        sources,
        funnel,
        dueToday,
        today,
        end,
        outlook,
    });
    const bottlenecks =
        funnel && (funnel.stalled.length || funnel.closed.length)
            ? funnel
            : null;

    const hasInsight = changes.length > 0 || outlook || bottlenecks;

    if (!hasInsight && !actions.length) {
        return null;
    }

    return (
        <section
            aria-label="Insight laporan"
            data-numeric
            className="@container break-inside-avoid overflow-hidden rounded-xl border border-border bg-card"
        >
            {hasInsight && (
                <>
                    <h2>
                        <button
                            type="button"
                            aria-expanded={open}
                            aria-controls="report-insights"
                            onClick={() => setOpen(!open)}
                            className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-3 text-left text-[0.8438rem] hover:bg-neutral-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @min-[40rem]:px-5 @min-[52rem]:grid-cols-[8rem_1fr_auto] @min-[52rem]:gap-x-4"
                        >
                            <span className="inline-flex items-center gap-2 font-extrabold text-primary-deep">
                                <Activity className="size-4" aria-hidden />
                                Insight
                            </span>
                            <span className="col-span-full row-start-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 @min-[52rem]:col-span-1 @min-[52rem]:col-start-2 @min-[52rem]:row-start-1 @min-[52rem]:border-l @min-[52rem]:border-border @min-[52rem]:pl-4">
                                {changes.length > 0 && (
                                    <span className="font-semibold text-balance">
                                        {end > today &&
                                            'Periode belum selesai · '}
                                        {highlight(changes)}
                                    </span>
                                )}
                                {!changes.length && bottlenecks && (
                                    <span className="font-semibold">
                                        Hambatan perjalanan lead
                                    </span>
                                )}
                                {outlook && (
                                    <span
                                        className={cn(
                                            'text-xs font-semibold',
                                            outlook.below
                                                ? 'text-destructive'
                                                : 'text-secondary-foreground',
                                        )}
                                    >
                                        {forecastTitle(outlook)}
                                    </span>
                                )}
                            </span>
                            <span className="col-start-2 row-start-1 flex items-center gap-1 text-xs font-bold text-primary-deep underline-offset-4 group-hover:underline @min-[52rem]:col-start-3 print:hidden">
                                {open ? 'Ringkas' : 'Lihat detail'}
                                <ChevronDown
                                    aria-hidden
                                    className={cn(
                                        'size-4 motion-safe:transition-transform',
                                        open && 'rotate-180',
                                    )}
                                />
                            </span>
                        </button>
                    </h2>
                    <div id="report-insights" hidden={!open}>
                        {(changes.length > 0 || outlook) && (
                            <div
                                className={cn(
                                    'border-t border-border',
                                    open && 'grid grid-cols-1',
                                    changes.length > 0 &&
                                        outlook &&
                                        'divide-y divide-border @min-[54rem]:grid-cols-2 @min-[54rem]:divide-x @min-[54rem]:divide-y-0',
                                )}
                            >
                                {changes.length > 0 && (
                                    <Changes
                                        changes={changes}
                                        inspect={inspect}
                                    />
                                )}
                                {outlook && (
                                    <Projections
                                        outlook={outlook}
                                        month={targets.month}
                                        choose={choose}
                                    />
                                )}
                            </div>
                        )}
                        {bottlenecks && (
                            <FunnelHighlights
                                funnel={bottlenecks}
                                inspect={inspect}
                            />
                        )}
                    </div>
                </>
            )}
            {actions.length > 0 && (
                <ActionRecommendations
                    actions={actions}
                    inspect={inspect}
                    choose={choose}
                />
            )}
        </section>
    );
}
