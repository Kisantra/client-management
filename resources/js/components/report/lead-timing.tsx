/**
 * The same six arrival periods as the metric strip, followed beyond their end.
 * Teal intensity uses a fixed 0–100 scale. The timing plot uses a shared days
 * scale for stage medians. No conversion or duration is inferred from status.
 */
import { ChevronRight, CircleHelp } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ChannelResult } from '@/components/report/channel-comparison';
import type { Inspect } from '@/components/report/detail-sheet';
import type { Losses } from '@/components/report/loss-comparison';
import type { Activity } from '@/components/report/recovery-activity';
import type { RecoveryResults } from '@/components/report/recovery-comparison';
import { nf, nf1, ReportSection } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import type { TeamData } from '@/components/report/team-comparison';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';

type Cohort = {
    shift: number;
    start: string;
    end: string;
    label: string;
    count: number;
    latest: string | null;
    cells: ({ converted: number; rate: number } | null)[];
};
type Sample = { median: number | null; count: number };
type Duration = {
    key: string;
    label: string;
    current: Sample;
    previous: Sample;
};
export type Timing = {
    losses: Losses;
    recoveryPerformance: RecoveryResults;
    recoveryActivity: Activity;
    channels: ChannelResult[];
    team: TeamData;
    horizons: number[];
    cohorts: Cohort[];
    durations: Duration[];
    previousUntil: string;
};
type Props = { data: Timing; inspect: Inspect };

const focus =
    'rounded-md focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1';
const section =
    '@container break-inside-avoid px-3 sm:px-5 [&>header]:flex-row [&>header]:justify-between [&>header]:items-start';
const shortDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
});
const month = new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: 'numeric',
});

function periodName(row: Cohort) {
    const start = asDate(row.start);
    const end = asDate(row.end);

    if (
        start.getDate() === 1 &&
        row.start.slice(0, 7) === row.end.slice(0, 7) &&
        new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate() ===
            end.getDate()
    ) {
        return month.format(start);
    }

    if (start.getFullYear() !== end.getFullYear()) {
        return row.label;
    }

    // ICU uses different spaces in date ranges on the server and in browsers.
    return shortDate
        .formatRange(start, end)
        .replace(/\s+/g, ' ')
        .replace(/(\d) ([A-Z])/g, '$1\u00a0$2');
}

function Help({ label, children }: { label: string; children: ReactNode }) {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={label}
                    className={cn(
                        focus,
                        '-mt-1.5 -mr-1.5 inline-grid size-9 shrink-0 place-items-center text-muted-foreground hover:bg-neutral-soft hover:text-primary-deep print:hidden',
                    )}
                >
                    <CircleHelp className="size-4" aria-hidden />
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                aria-label={label}
                className="max-w-[min(21rem,90vw)] space-y-2 text-[0.8438rem] leading-relaxed"
            >
                {children}
            </PopoverContent>
        </Popover>
    );
}

const shades = [
    'bg-neutral-soft text-secondary-foreground',
    'bg-primary/10 text-foreground',
    'bg-primary/20 text-foreground',
    'bg-primary/35 text-foreground',
    'bg-primary/50 text-foreground',
    'bg-primary text-primary-foreground',
];

function heat(rate: number) {
    return shades[Math.ceil(rate / 20)];
}

function CohortChart({ data, inspect, rows }: Props & { rows: Cohort[] }) {
    const hasResults = rows.some((row) => row.cells.some(Boolean));
    const grid =
        'grid grid-cols-[minmax(0,1.65fr)_repeat(5,minmax(0,1fr))] gap-1 @min-[27rem]:grid-cols-[minmax(0,1.85fr)_repeat(5,minmax(0,1fr))] @min-[27rem]:gap-1.5';

    return (
        <ReportSection
            className={section}
            title="Konversi sejak lead masuk"
            description="Persentase yang mencapai Deal atau Client Aktif"
            action={
                <Help label="Cara membaca konversi">
                    <p>
                        Setiap baris mengikuti lead yang masuk pada periode itu,
                        termasuk yang baru berhasil setelah periode berakhir.
                    </p>
                    <p>
                        Hari masuk dihitung sebagai hari ke-0. Kolom 7 hari
                        mencakup semua konversi sampai hari ke-7. Setiap lead
                        dihitung sekali.
                    </p>
                    <p>
                        Angka muncul setelah semua lead di baris itu cukup umur.
                        Pilih persentase untuk melihat daftarnya.
                    </p>
                </Help>
            }
        >
            <div
                data-numeric
                className="flex flex-1 flex-col gap-1 text-center text-xs @min-[27rem]:gap-1.5"
            >
                <div
                    aria-hidden
                    className={cn(
                        grid,
                        'pb-0.5 font-semibold text-muted-foreground @max-[25rem]:text-[0.6875rem]',
                    )}
                >
                    <span className="text-left">Masuk</span>
                    {data.horizons.map((day) => (
                        <span key={day}>
                            {day}
                            <span className="@max-[19rem]:block"> hari</span>
                        </span>
                    ))}
                </div>
                {rows.map((row) => (
                    <div
                        key={row.shift}
                        className={cn(grid, 'min-h-11 flex-1')}
                    >
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            disabled={!row.count}
                            title={row.label}
                            aria-label={
                                row.label +
                                ', ' +
                                nf.format(row.count) +
                                ' lead masuk'
                            }
                            className={cn(
                                focus,
                                'group text-left leading-snug enabled:hover:text-primary-deep',
                                row.shift === 0 && 'text-primary-deep',
                            )}
                            onClick={() =>
                                inspect({
                                    metrik: 'leads',
                                    geser: String(row.shift),
                                })
                            }
                        >
                            <span className="block font-bold underline-offset-4 group-hover:underline">
                                {periodName(row)}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                                {nf.format(row.count)} lead
                                {row.count > 0 && (
                                    <ChevronRight
                                        className="size-3 print:hidden"
                                        aria-hidden
                                    />
                                )}
                            </span>
                        </button>
                        {!row.count ? (
                            <span className="col-span-5 grid place-items-center text-muted-foreground">
                                Tidak ada lead masuk
                            </span>
                        ) : (
                            row.cells.map((cell, index) => {
                                const day = data.horizons[index];

                                if (!cell) {
                                    return (
                                        <span
                                            key={day}
                                            className="grid place-items-center rounded-md border border-dashed border-border text-muted-foreground"
                                            aria-label={
                                                row.label +
                                                ', pengamatan ' +
                                                day +
                                                ' hari belum selesai'
                                            }
                                        >
                                            —
                                        </span>
                                    );
                                }

                                const exact =
                                    row.label +
                                    ', ' +
                                    day +
                                    ' hari · ' +
                                    cell.converted +
                                    ' dari ' +
                                    row.count +
                                    ' lead · ' +
                                    format('conversion', cell.rate);

                                return (
                                    <button
                                        type="button"
                                        key={day}
                                        aria-haspopup="dialog"
                                        title={exact}
                                        aria-label={exact}
                                        className={cn(
                                            focus,
                                            heat(cell.rate),
                                            'min-w-0 text-[0.6875rem] font-bold hover:ring-2 hover:ring-primary-deep hover:ring-inset @min-[24rem]:text-xs @min-[32rem]:text-[0.8438rem]',
                                        )}
                                        onClick={() =>
                                            inspect({
                                                metrik: 'conversion',
                                                kohor: String(day),
                                                geser: String(row.shift),
                                                hasil: cell.converted
                                                    ? 'berhasil'
                                                    : 'semua',
                                            })
                                        }
                                    >
                                        {cell.rate > 0 && cell.rate < 0.1
                                            ? '<0,1%'
                                            : cell.rate > 99.9 &&
                                                cell.rate < 100
                                              ? '>99,9%'
                                              : nf1.format(cell.rate) + '%'}
                                    </button>
                                );
                            })
                        )}
                    </div>
                ))}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                        0%
                        <span aria-hidden className="flex gap-0.5">
                            {shades.map((shade) => (
                                <span
                                    key={shade}
                                    className={cn(
                                        'h-2.5 w-3 rounded-sm @min-[27rem]:w-4',
                                        shade,
                                    )}
                                />
                            ))}
                        </span>
                        100%
                    </span>
                    <span>— Belum cukup hari</span>
                </div>
                {!hasResults && (
                    <p className="mt-2 text-left leading-relaxed text-muted-foreground">
                        Hasil pertama tersedia setelah lead terakhir mencapai
                        usia 7 hari.
                    </p>
                )}
            </div>
        </ReportSection>
    );
}

const sides = ['current', 'previous'] as const;
type Side = (typeof sides)[number];
const names = { current: 'Periode ini', previous: 'Sebelumnya' };

function ClosingTime({ data, inspect, today }: Props & { today: string }) {
    const [closing, ...stages] = data.durations;
    const { current, previous } = closing;
    const difference =
        current.median !== null && previous.median !== null
            ? current.median - previous.median
            : null;
    const max = Math.max(
        1,
        ...stages.flatMap((stage) => [
            stage.current.median ?? 0,
            stage.previous.median ?? 0,
        ]),
    );
    const period = {
        current: data.cohorts.at(-1)!,
        previous: data.cohorts.at(-2)!,
    };
    const describe = (measure: Duration, side: Side) => {
        const sample = measure[side];

        return (
            measure.label +
            ' · ' +
            period[side].label +
            ' · ' +
            (sample.median === null
                ? 'Belum ada durasi'
                : nf.format(sample.median) +
                  ' hari dari ' +
                  nf.format(sample.count) +
                  ' lead')
        );
    };
    const open = (measure: Duration, side: Side) =>
        inspect({
            metrik: 'leads',
            durasi: measure.key,
            geser: side === 'previous' ? '-1' : '0',
        });
    const grid =
        'grid grid-cols-[minmax(0,1fr)_4.5rem_5.5rem] items-center gap-x-1 @min-[24rem]:gap-x-3';

    return (
        <ReportSection
            className={section}
            title="Median waktu closing"
            description="Dari lead masuk hingga Deal atau Client Aktif pertama"
            action={
                <Help label="Cara membaca waktu closing">
                    <p>
                        Median adalah nilai tengah dari durasi yang tercatat.
                        Closing hanya menghitung lead yang sudah berhasil.
                    </p>
                    <p>
                        Durasi tahap dihitung sampai perpindahan berikutnya.
                        Kunjungan yang selesai dijumlahkan per lead. Tahap yang
                        masih berjalan tidak dihitung.
                    </p>
                    <p>
                        Pengamatan periode ini hingga{' '}
                        {shortDate.format(asDate(today))}, pembanding hingga{' '}
                        {shortDate.format(asDate(data.previousUntil))}. Pilih
                        angka untuk melihat lead penyusunnya.
                    </p>
                </Help>
            }
        >
            <div
                data-numeric
                className="flex flex-1 flex-col @min-[47rem]:grid @min-[47rem]:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] @min-[47rem]:items-center @min-[47rem]:gap-8"
            >
                <div>
                    <div className="grid grid-cols-2 divide-x divide-border">
                        {sides.map((side) => (
                            <button
                                type="button"
                                key={side}
                                aria-haspopup="dialog"
                                title={describe(closing, side)}
                                aria-label={describe(closing, side)}
                                disabled={!closing[side].count}
                                onClick={() => open(closing, side)}
                                className={cn(
                                    focus,
                                    'rounded-none text-left first:pr-2 last:pl-4 enabled:hover:bg-neutral-soft',
                                    side === 'current'
                                        ? 'text-primary-deep'
                                        : 'text-secondary-foreground',
                                )}
                            >
                                <span className="block text-xs font-medium text-muted-foreground">
                                    {names[side]}
                                </span>
                                <span className="my-0.5 flex items-center gap-1 font-extrabold tracking-[-0.025em]">
                                    <span className="text-2xl">
                                        {closing[side].median === null
                                            ? '—'
                                            : nf.format(closing[side].median)}
                                    </span>
                                    {closing[side].median !== null && (
                                        <>
                                            hari{' '}
                                            <ChevronRight
                                                className="size-4 print:hidden"
                                                aria-hidden
                                            />
                                        </>
                                    )}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {nf.format(closing[side].count)} lead
                                    berhasil
                                </span>
                            </button>
                        ))}
                    </div>
                    <p
                        className={cn(
                            'mt-2 text-xs font-semibold',
                            difference !== null &&
                                difference < 0 &&
                                Math.min(current.count, previous.count) >= 5
                                ? 'text-primary-deep'
                                : 'text-muted-foreground',
                        )}
                    >
                        {difference === null
                            ? 'Belum cukup data untuk membandingkan waktu closing'
                            : difference === 0
                              ? 'Sama dengan periode sebelumnya'
                              : nf.format(Math.abs(difference)) +
                                ' hari lebih ' +
                                (difference < 0 ? 'cepat' : 'lama') +
                                ' dari sebelumnya'}
                    </p>
                </div>
                {stages.some(
                    (stage) => stage.current.count || stage.previous.count,
                ) ? (
                    <div className="flex flex-1 flex-col">
                        <div
                            className={cn(
                                grid,
                                'mt-4 border-t border-border pt-3 pb-1 text-right text-xs font-semibold text-muted-foreground @min-[47rem]:mt-0 @min-[47rem]:border-0 @min-[47rem]:pt-0',
                            )}
                        >
                            <span className="text-left text-foreground">
                                Median per tahap
                            </span>
                            <span className="text-primary-deep">Saat ini</span>
                            <span>Sebelumnya</span>
                        </div>
                        {stages.map((row) => (
                            <div
                                key={row.key}
                                className={cn(grid, 'min-h-10 flex-1 text-xs')}
                            >
                                <div className="flex min-w-0 items-center gap-2 @max-[23rem]:flex-col @max-[23rem]:items-start @max-[23rem]:gap-1">
                                    <span className="w-[4.5rem] font-semibold">
                                        {row.label}
                                    </span>
                                    <span
                                        aria-hidden
                                        className="relative h-1.5 w-full flex-1 rounded-full bg-border @max-[23rem]:flex-none"
                                    >
                                        {!!row.current.median && (
                                            <span
                                                className="absolute inset-y-0 left-0 min-w-1 rounded-full bg-primary"
                                                style={{
                                                    width:
                                                        (row.current.median /
                                                            max) *
                                                            100 +
                                                        '%',
                                                }}
                                            />
                                        )}
                                        {row.previous.median !== null && (
                                            <span
                                                className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-secondary-foreground ring-1 ring-card"
                                                style={{
                                                    left:
                                                        (row.previous.median /
                                                            max) *
                                                            100 +
                                                        '%',
                                                }}
                                            />
                                        )}
                                    </span>
                                </div>
                                {sides.map((side) => (
                                    <button
                                        type="button"
                                        key={side}
                                        aria-haspopup="dialog"
                                        title={describe(row, side)}
                                        aria-label={describe(row, side)}
                                        disabled={!row[side].count}
                                        onClick={() => open(row, side)}
                                        className={cn(
                                            focus,
                                            'min-h-10 text-right underline-offset-4 enabled:hover:bg-neutral-soft enabled:hover:underline disabled:text-muted-foreground',
                                            side === 'current'
                                                ? 'font-bold text-primary-deep'
                                                : 'font-medium text-secondary-foreground',
                                        )}
                                    >
                                        {row[side].median === null
                                            ? '—'
                                            : nf.format(row[side].median) +
                                              ' hari'}
                                    </button>
                                ))}
                            </div>
                        ))}
                        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    aria-hidden
                                    className="h-1.5 w-4 rounded-full bg-primary"
                                />
                                {periodName(period.current)}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    aria-hidden
                                    className="h-3 w-0.5 bg-secondary-foreground"
                                />
                                {periodName(period.previous)}
                            </span>
                        </p>
                    </div>
                ) : (
                    <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                        Belum ada perpindahan tahap yang tercatat untuk
                        menghitung durasi.
                    </p>
                )}
            </div>
        </ReportSection>
    );
}

export function LeadTiming(props: Props & { today: string }) {
    const first = props.data.cohorts.findIndex((row) => row.count > 0);

    if (first === -1) {
        return null;
    }

    const rows = props.data.cohorts.slice(first);

    return (
        <div
            className={cn(
                'grid min-w-0 gap-4',
                rows.length >= 4 &&
                    '@min-[59rem]:grid-cols-[minmax(0,1.35fr)_minmax(24rem,1fr)]',
            )}
        >
            <CohortChart {...props} rows={rows} />
            <ClosingTime {...props} />
        </div>
    );
}
