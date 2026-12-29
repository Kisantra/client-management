/**
 * Operate · Hasil recovery. Anchor on first conversion and value for postponed leads.
 * Keep worklist dates independent of closure cohorts. Pair each measure with the
 * previous observation and link through to the dated events behind each result.
 */
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { date, Source } from '@/components/report/detail-ledger';
import type { Row } from '@/components/report/detail-ledger';
import type { Inspect } from '@/components/report/detail-sheet';
import { ObservationLegend } from '@/components/report/observation-legend';
import type { Observation } from '@/components/report/observation-legend';
import { RecoveryBreakdown } from '@/components/report/recovery-breakdown';
import type {
    OpenRecovery,
    RecoveryResults,
    RecoveryView,
    Sample,
} from '@/components/report/recovery-comparison';
import {
    recoveryFilters,
    recoveryFunnel,
    sides,
} from '@/components/report/recovery-comparison';
import {
    RecoveryInsights,
    RecoverySuggestion,
} from '@/components/report/recovery-insights';
import { PriorityLink } from '@/components/report/recovery-priority';
import { RecoveryTiming } from '@/components/report/recovery-timing';
import {
    ComparisonMeter,
    nf,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { amount, format } from '@/components/report/report-trend';
import { cn } from '@/lib/utils';
import { show } from '@/routes/leads';

const focus =
    'rounded-md focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2 enabled:hover:bg-primary-soft';

const grid =
    'grid grid-cols-[minmax(0,1fr)_27%_27%] items-center text-right @min-[30rem]:grid-cols-[minmax(0,1fr)_7rem_7rem] @min-[60rem]:gap-x-3';

function Funnel({ data, open }: { data: RecoveryResults; open: OpenRecovery }) {
    const { stages, gaps } = recoveryFunnel(data);

    return (
        <div className="min-w-0 text-xs tabular-nums">
            <div className={cn(grid, 'pb-1.5 text-muted-foreground')}>
                <span className="text-left">Tahap · % dari peluang</span>
                <span className="@max-[19rem]:hidden">{sides.current}</span>
                <span className="@min-[19rem]:hidden">Kini</span>
                <span>{sides.previous}</span>
            </div>
            <ol>
                {stages.map((stage) => (
                    <li
                        key={stage.filter}
                        className={cn(grid, 'border-t py-1')}
                    >
                        <div className="min-w-0 py-1 pr-2 text-left @min-[28rem]:pr-5">
                            <span className="font-semibold wrap-anywhere @min-[25rem]:text-[0.8438rem]">
                                {recoveryFilters[stage.filter]}
                            </span>
                            <ComparisonMeter
                                current={stage.current.share}
                                before={stage.previous.share}
                                className="mt-2 h-2 [&>.absolute.-top-1]:h-4"
                            />
                        </div>
                        {(['current', 'previous'] as const).map((side) => {
                            const { count, share } = stage[side];
                            const percent = format('conversion', share);
                            const number =
                                share === null && stage.filter !== 'peluang'
                                    ? '—'
                                    : nf.format(count);

                            return (
                                <button
                                    key={side}
                                    type="button"
                                    aria-label={[
                                        recoveryFilters[stage.filter],
                                        sides[side],
                                        number + ' lead',
                                        percent,
                                    ].join(' · ')}
                                    aria-haspopup="dialog"
                                    onClick={() => open(stage.filter, side)}
                                    disabled={!count}
                                    className={cn(
                                        focus,
                                        'relative flex min-h-11 flex-col items-end justify-center pr-4 enabled:hover:underline disabled:text-muted-foreground',
                                        side === 'current'
                                            ? 'text-primary-deep'
                                            : 'text-secondary-foreground',
                                    )}
                                >
                                    <strong className="text-sm">
                                        {number}
                                    </strong>
                                    {share !== null && (
                                        <span className="text-muted-foreground">
                                            {percent}
                                        </span>
                                    )}
                                    {!!count && (
                                        <ChevronRight
                                            className="absolute right-0 size-3.5"
                                            aria-hidden
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </li>
                ))}
            </ol>
            {!!gaps.length && (
                <div className="mt-1 flex flex-wrap items-center gap-x-4 border-t pt-1.5">
                    {gaps.map(({ filter, count }) => (
                        <button
                            type="button"
                            key={filter}
                            aria-haspopup="dialog"
                            onClick={() => open(filter, 'current')}
                            className={cn(
                                focus,
                                'inline-flex min-h-9 items-center gap-1 font-semibold text-primary-deep hover:underline',
                            )}
                        >
                            <strong>{nf.format(count)}</strong>
                            {recoveryFilters[filter].toLocaleLowerCase('id')}
                            <ChevronRight className="size-3.5" aria-hidden />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export function RecoveryPerformance({
    data,
    initialView,
    inspect,
    ...observation
}: Observation & {
    data: RecoveryResults;
    inspect: Inspect;
    initialView: RecoveryView;
}) {
    const { current, previous } = data;
    const [view, setView] = useState(initialView);

    const priorityLink = (
        <PriorityLink count={data.priorityCount} inspect={inspect} />
    );
    const suggestion = (
        <RecoverySuggestion
            suggestion={data.recommendation}
            inspect={inspect}
        />
    );

    if (!current.count && !previous.count) {
        return (
            <ReportSection
                title="Hasil recovery"
                description="Belum ada penutupan “Belum butuh sekarang” di kedua periode."
                action={priorityLink}
                className="@container px-3 sm:px-5 [&>header]:mb-0"
            >
                {suggestion}
            </ReportSection>
        );
    }

    const open: OpenRecovery = (pemulihan, side, selection) =>
        inspect({
            metrik: 'leads',
            pemulihan,
            ...selection,
            geser: side === 'current' ? '0' : '-1',
        });
    const delta =
        current.rate === null || previous.rate === null
            ? null
            : Math.round((current.rate - previous.rate) * 100) / 100;

    return (
        <ReportSection
            title="Hasil recovery"
            description="Lead unik yang ditutup karena “Belum butuh sekarang”."
            action={
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                    {priorityLink}
                    <div className="shrink-0 self-start @max-[21rem]:[&_button]:px-1.5">
                        <Segmented
                            label="Tampilan hasil recovery"
                            value={view}
                            onChange={setView}
                            options={[
                                { value: 'funnel', label: 'Funnel' },
                                { value: 'timing', label: 'Waktu' },
                                { value: 'owner', label: 'Per PJ' },
                                { value: 'channel', label: 'Per channel' },
                            ]}
                        />
                    </div>
                </div>
            }
            className="@container break-inside-avoid px-3 sm:px-5 @max-[49rem]:[&>header]:flex-col @max-[49rem]:[&>header]:gap-2"
        >
            <RecoveryInsights
                key={'insight-' + view}
                data={data}
                view={view}
                open={open}
            />
            {view === 'timing' ? (
                <RecoveryTiming data={data} open={open} />
            ) : view === 'owner' || view === 'channel' ? (
                <RecoveryBreakdown
                    key={view}
                    byChannel={view === 'channel'}
                    groups={view === 'channel' ? data.channels : data.owners}
                    open={open}
                />
            ) : (
                <div className="mb-3 grid items-center gap-4 @min-[50rem]:grid-cols-[minmax(17rem,0.75fr)_minmax(0,1.5fr)] @min-[50rem]:gap-6">
                    <div className="grid min-w-0 grid-cols-2 gap-3 @max-[21rem]:grid-cols-1 @min-[50rem]:grid-cols-1 @min-[50rem]:gap-4 @min-[50rem]:border-r @min-[50rem]:pr-5">
                        {(['rate', 'value'] as const).map((metric) => {
                            const rate = metric === 'rate';
                            const label = rate
                                ? 'Konversi recovery'
                                : 'Estimasi berhasil';
                            const value = (sample: Sample) =>
                                !sample.count
                                    ? '—'
                                    : rate
                                      ? format('conversion', sample.rate)
                                      : amount(sample.value);
                            const subset = current.signed
                                ? 'berhasil'
                                : 'peluang';

                            return (
                                <button
                                    type="button"
                                    key={metric}
                                    className={cn(
                                        focus,
                                        'flex min-w-0 flex-col items-start gap-1 text-left text-xs tabular-nums',
                                    )}
                                    onClick={() => open(subset, 'current')}
                                    disabled={!current.count}
                                    aria-haspopup="dialog"
                                    title={
                                        !rate && current.count
                                            ? amount(current.value, true)
                                            : undefined
                                    }
                                >
                                    <span className="inline-flex items-center gap-1 font-semibold text-secondary-foreground">
                                        {label}
                                        {!!current.count && (
                                            <ChevronRight
                                                className="size-3.5 text-primary-deep"
                                                aria-hidden
                                            />
                                        )}
                                    </span>
                                    <span className="flex flex-wrap items-baseline gap-x-2 text-primary-deep">
                                        <strong className="text-2xl font-extrabold tracking-tight wrap-anywhere">
                                            {value(current)}
                                        </strong>
                                        {rate && !!current.count && (
                                            <span>
                                                {nf.format(current.signed)} dari{' '}
                                                {nf.format(current.count)} lead
                                            </span>
                                        )}
                                    </span>
                                    <span className="text-muted-foreground">
                                        Sebelumnya {value(previous)}
                                        {rate && delta !== null && (
                                            <span className="font-semibold whitespace-nowrap text-secondary-foreground @max-[25rem]:block">
                                                <span className="@max-[25rem]:hidden">
                                                    {' '}
                                                    ·{' '}
                                                </span>
                                                {delta > 0 ? '+' : ''}
                                                {nf.format(delta)} poin
                                            </span>
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                        <div className="col-span-full border-t pt-3 text-xs">
                            <div className="flex flex-wrap items-center gap-x-2 tabular-nums">
                                <span className="font-semibold text-secondary-foreground">
                                    Dihubungi kembali
                                </span>
                                {(['current', 'previous'] as const).map(
                                    (side) => {
                                        const sample = data[side];
                                        const number = sample.count
                                            ? nf.format(sample.contacted)
                                            : '—';

                                        return (
                                            <button
                                                key={side}
                                                type="button"
                                                disabled={!sample.contacted}
                                                aria-haspopup="dialog"
                                                aria-label={[
                                                    'Dihubungi kembali',
                                                    sides[side],
                                                    number + ' lead',
                                                ].join(' · ')}
                                                onClick={() =>
                                                    open('kontak', side)
                                                }
                                                className={cn(
                                                    focus,
                                                    'inline-flex min-h-8 items-center gap-1 enabled:hover:underline',
                                                    side === 'current'
                                                        ? 'font-bold text-primary-deep'
                                                        : 'text-muted-foreground',
                                                )}
                                            >
                                                {side === 'previous' &&
                                                    'Sebelumnya '}
                                                {number}
                                                {!!sample.contacted && (
                                                    <ChevronRight
                                                        className="size-3.5"
                                                        aria-hidden
                                                    />
                                                )}
                                            </button>
                                        );
                                    },
                                )}
                            </div>
                            <p className="mt-1 max-w-[60ch] leading-relaxed text-muted-foreground">
                                Lead yang dihubungi atau dibuka kembali masuk
                                tahap “Ditindaklanjuti”.
                            </p>
                        </div>
                    </div>
                    <Funnel data={data} open={open} />
                </div>
            )}
            <ObservationLegend {...observation} basis="Ditutup" />
            {suggestion}
        </ReportSection>
    );
}

export function RecoveryHistory({
    rows,
    horizon,
}: {
    rows: Row[];
    horizon?: string;
}) {
    return (
        <ul className="divide-y divide-border">
            {rows.map((row) => (
                <li
                    key={row.id}
                    className="px-4 py-3 text-[0.8438rem] wrap-anywhere sm:px-6"
                >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                        <div className="min-w-0 md:contents">
                            <div>
                                <a
                                    href={show.url(row.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-bold text-primary-deep hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                                >
                                    {row.name}{' '}
                                    <ArrowUpRight
                                        className="inline size-3.5"
                                        aria-hidden
                                    />
                                </a>
                                <div className="text-xs text-muted-foreground">
                                    {row.service}
                                </div>
                            </div>
                            <Source row={row} />
                        </div>
                        <div className="text-right text-xs tabular-nums max-md:max-w-28 md:contents">
                            <div className="text-muted-foreground">
                                <span className="block">Ditutup</span>
                                <span className="font-semibold text-foreground">
                                    {date(row.date)}
                                </span>
                                {row.closures && row.closures.length > 1 && (
                                    <span>
                                        {' '}
                                        · {nf.format(row.closures.length)}×
                                    </span>
                                )}
                            </div>
                            <div className="mt-1 text-primary-deep md:mt-0">
                                {row.duration !== undefined && row.milestone ? (
                                    <>
                                        <strong>
                                            {nf.format(row.duration)} hari
                                        </strong>
                                        <span className="block text-muted-foreground">
                                            {date(row.milestone)}
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <strong>
                                            {row.signed
                                                ? 'Berhasil'
                                                : row.reopened
                                                  ? 'Kembali aktif'
                                                  : row.contacted
                                                    ? 'Dihubungi'
                                                    : 'Kontak belum tercatat'}
                                        </strong>
                                        <span className="block text-muted-foreground">
                                            {row.signed
                                                ? 'Est. ' +
                                                  amount(row.value ?? 0)
                                                : row.reopened
                                                  ? date(row.reopened)
                                                  : row.contacted
                                                    ? date(row.contacted)
                                                    : ''}
                                        </span>
                                        {horizon && row.observedThrough && (
                                            <span className="block text-muted-foreground">
                                                Hingga{' '}
                                                {date(row.observedThrough)}
                                            </span>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                    <details className="group mt-1">
                        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-xs font-semibold text-primary-deep hover:underline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                            <ChevronRight
                                className="size-3.5 group-open:rotate-90"
                                aria-hidden
                            />{' '}
                            Riwayat recovery (
                            {nf.format(row.history?.length ?? 0)})
                        </summary>
                        <ol className="mt-1 space-y-2 rounded-lg bg-neutral-soft px-3 py-3 text-xs">
                            {row.history?.map((event) => (
                                <li
                                    key={event.id}
                                    className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[6rem_1fr_auto]"
                                >
                                    <time
                                        className="text-muted-foreground tabular-nums"
                                        dateTime={event.date}
                                    >
                                        {date(event.date)}
                                    </time>
                                    <span className="font-medium">
                                        {event.label}
                                    </span>
                                    {event.actor && (
                                        <span className="text-muted-foreground">
                                            {event.actor}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </details>
                </li>
            ))}
        </ul>
    );
}
