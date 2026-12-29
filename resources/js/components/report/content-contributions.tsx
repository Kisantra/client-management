/**
 * Follow the report's arrival cohort back to calendar entries. Rank by
 * absolute results, keeping each percentage beside its sample size.
 */
import {
    ArrowDown,
    ArrowDownWideNarrow,
    ChevronDown,
    ChevronRight,
} from 'lucide-react';
import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import {
    nf,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';

export type Contribution = {
    id: number | null;
    title: string | null;
    scheduled: string | null;
    leads: number;
    converted: number;
    conversion: number;
    value: number;
};

const calendar = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});
const limit = 5;
type Ranking = 'leads' | 'converted' | 'value';
const order: { value: Ranking; label: string }[] = [
    { value: 'converted', label: 'Berhasil' },
    { value: 'leads', label: 'Lead masuk' },
    { value: 'value', label: 'Nilai' },
];
const columns =
    'grid items-center gap-x-3 @min-[43rem]:grid-cols-[minmax(0,1fr)_minmax(6.5rem,14%)_minmax(6.5rem,14%)_4.25rem_minmax(10rem,18%)_1rem] @min-[58rem]:gap-x-6';
const focus =
    'focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2';

function RankMeter({ value, peak }: { value: number; peak: number }) {
    return (
        <span
            aria-hidden
            className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-border @min-[43rem]:block"
        >
            {value > 0 && peak > 0 && (
                <span
                    className="block h-full min-w-1 rounded-full bg-primary"
                    style={{ width: (value / peak) * 100 + '%' }}
                />
            )}
        </span>
    );
}

function ContributionRow({
    row,
    inspect,
    rank,
    peak = 0,
}: {
    row: Contribution;
    rank?: Ranking;
    peak?: number;
    inspect: Inspect;
}) {
    const linked = row.id !== null;
    const title = row.title ?? 'Belum ditautkan';
    const showConverted = linked && row.converted > 0;

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() =>
                inspect({
                    metrik: 'conversion',
                    asal_konten: String(row.id ?? 'tanpa'),
                    hasil: showConverted ? 'berhasil' : 'semua',
                })
            }
            className={cn(
                columns,
                focus,
                'group w-full break-inside-avoid grid-cols-[minmax(0,1fr)_1rem] gap-y-2 border-t border-border py-2.5 text-right text-[0.8438rem] hover:bg-neutral-soft',
            )}
        >
            <span className="min-w-0 text-left">
                <span
                    title={title}
                    className="line-clamp-2 font-bold wrap-anywhere text-primary-deep underline-offset-4 group-hover:underline"
                >
                    {title}
                </span>
                {row.scheduled && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                        Jadwal {calendar.format(asDate(row.scheduled))}
                    </span>
                )}
            </span>
            <span className="col-span-full flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs @min-[43rem]:contents">
                <span className="flex items-center justify-end gap-1">
                    {rank === 'leads' && (
                        <RankMeter value={row.leads} peak={peak} />
                    )}
                    <span className="font-bold @min-[43rem]:min-w-9">
                        {nf.format(row.leads)}
                    </span>
                    <span className="text-muted-foreground @min-[43rem]:sr-only">
                        lead
                    </span>
                </span>
                <span className="flex items-center justify-end gap-1">
                    {rank === 'converted' && (
                        <RankMeter value={row.converted} peak={peak} />
                    )}
                    <span className="font-bold @min-[43rem]:min-w-9">
                        {nf.format(row.converted)}
                    </span>
                    <span className="text-muted-foreground @min-[43rem]:sr-only">
                        berhasil
                    </span>
                </span>
                <span className="font-bold">
                    <span className="sr-only">Konversi </span>
                    {format('conversion', row.conversion)}
                </span>
                <span
                    className="flex items-center justify-end gap-2 font-bold"
                    title={format('value', row.value, true)}
                >
                    {rank === 'value' && (
                        <RankMeter value={row.value} peak={peak} />
                    )}
                    <span className="@min-[43rem]:min-w-22">
                        <span className="sr-only">
                            Estimasi nilai konversi{' '}
                        </span>
                        {format('value', row.value)}
                    </span>
                </span>
            </span>
            <ChevronRight
                className="size-4 text-primary-deep @max-[43rem]:col-start-2 @max-[43rem]:row-start-1 print:invisible"
                aria-hidden
            />
            <span className="sr-only">
                {showConverted ? 'Buka konversi berhasil' : 'Buka semua lead'}
            </span>
        </button>
    );
}

export function ContentContributions({
    rows,
    inspect,
}: {
    rows: Contribution[];
    inspect: Inspect;
}) {
    const [rank, setRank] = useState<Ranking>('converted');
    const [expanded, setExpanded] = useState(false);
    const unlinked = rows.find((row) => row.id === null);
    const linked = rows
        .filter((row) => row.id !== null)
        .sort(
            (a, b) =>
                b[rank] - a[rank] ||
                b.converted - a.converted ||
                b.leads - a.leads,
        );
    const arrivals = linked.reduce((n, row) => n + row.leads, 0);
    const total = arrivals + (unlinked?.leads ?? 0);
    const converted = linked.reduce((n, row) => n + row.converted, 0);
    const value = linked.reduce((n, row) => n + row.value, 0);

    if (!linked.length) {
        return (
            <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-border bg-card p-4 shadow-lift sm:p-5">
                <div>
                    <h2 className="text-base font-extrabold tracking-[-0.02em]">
                        Kontribusi konten
                    </h2>
                    <p className="mt-0.5 max-w-[65ch] text-xs leading-relaxed text-muted-foreground">
                        Belum ada lead yang ditautkan ke konten kalender. Pilih
                        konten di bagian Asal lead saat menambah atau mengubah
                        lead.
                    </p>
                </div>
                <button
                    type="button"
                    aria-haspopup="dialog"
                    className={cn(
                        focus,
                        'inline-flex min-h-11 items-center gap-1 text-[0.8438rem] font-bold text-primary-deep underline-offset-4 hover:underline',
                    )}
                    onClick={() =>
                        inspect({
                            metrik: 'conversion',
                            asal_konten: 'tanpa',
                            hasil: 'semua',
                        })
                    }
                >
                    Lihat {nf.format(total)} lead
                    <ChevronRight aria-hidden className="size-4" />
                </button>
            </section>
        );
    }

    const ranking = { rank, peak: linked[0][rank], inspect };
    const header = (key: Ranking, text: string) => (
        <span
            className={cn(
                'flex items-center justify-end gap-1',
                rank === key && 'font-bold text-primary-deep',
            )}
        >
            {rank === key && <ArrowDown className="size-3.5" />}
            {text}
        </span>
    );

    return (
        <ReportSection
            title="Kontribusi konten"
            className="@container px-3 sm:px-5"
            description={
                <span data-numeric>
                    <strong className="text-foreground">
                        {nf.format(arrivals)} dari {nf.format(total)} lead
                    </strong>{' '}
                    terkait {nf.format(linked.length)} konten
                    {' · '}
                    {nf.format(converted)} berhasil
                    {' · '}
                    <span
                        className="whitespace-nowrap"
                        title={format('value', value, true)}
                    >
                        Est. {format('value', value)}
                    </span>
                </span>
            }
            action={
                linked.length > 1 && (
                    <div className="flex items-center gap-2 print:hidden">
                        <ArrowDownWideNarrow
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden
                        />
                        <Segmented
                            value={rank}
                            onChange={setRank}
                            label="Urutkan kontribusi terbesar"
                            options={order}
                        />
                    </div>
                )
            }
        >
            <div data-numeric>
                <div
                    className={cn(
                        columns,
                        'hidden pb-2 text-right text-xs font-semibold text-muted-foreground @min-[43rem]:grid',
                    )}
                    aria-hidden
                >
                    <span className="text-left">Konten</span>
                    {header('leads', 'Lead masuk')}
                    {header('converted', 'Berhasil')}
                    <span>Konversi</span>
                    {header('value', 'Est. nilai konversi')}
                </div>
                <div id="contribution-list">
                    {linked.slice(0, limit).map((row) => (
                        <ContributionRow key={row.id} row={row} {...ranking} />
                    ))}
                    {linked.length > limit && (
                        <div
                            className={
                                expanded ? undefined : 'hidden print:block'
                            }
                        >
                            {linked.slice(limit).map((row) => (
                                <ContributionRow
                                    key={row.id}
                                    row={row}
                                    {...ranking}
                                />
                            ))}
                        </div>
                    )}
                </div>
                {linked.length > limit && (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls="contribution-list"
                        onClick={() => setExpanded(!expanded)}
                        className={cn(
                            focus,
                            'flex min-h-11 w-full items-center justify-center gap-1 border-t border-border text-xs font-bold text-primary-deep underline-offset-4 hover:underline print:hidden',
                        )}
                    >
                        {expanded
                            ? `Tampilkan ${limit} teratas`
                            : `Lihat ${nf.format(linked.length - limit)} konten lainnya`}
                        <ChevronDown
                            className={cn('size-4', expanded && 'rotate-180')}
                            aria-hidden
                        />
                    </button>
                )}
                {unlinked && (
                    <ContributionRow row={unlinked} inspect={inspect} />
                )}
            </div>
            <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                Lead dihitung berhasil jika masuk dan mencapai Deal atau Client
                Aktif dalam periode ini. Nilai hanya mencakup estimasi lead yang
                berhasil.
            </p>
        </ReportSection>
    );
}
