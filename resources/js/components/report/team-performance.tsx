import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import { ComparisonMeter, nf } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import { compareTeam } from '@/components/report/team-comparison';
import type { TeamData, TeamRow } from '@/components/report/team-comparison';
import { cn } from '@/lib/utils';

const periods = { current: 'Periode ini', previous: 'Sebelumnya' };
const focus =
    'rounded-md hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2';
const limit = 5;

function TeamEntry({
    row,
    overall = false,
    followUp,
    inspect,
}: {
    row: TeamRow;
    overall?: boolean;
    followUp: boolean;
    inspect: Inspect;
}) {
    const { name, current, previous } = row;
    const pj = overall ? undefined : name;
    const delta =
        current && previous
            ? Math.round((current.rate - previous.rate) * 100) / 100
            : null;

    return (
        <tr className={cn('border-t', overall && 'bg-neutral-soft/60')}>
            <th scope="row" className="py-2 pr-2 text-left font-semibold">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-1 text-[0.8438rem] wrap-anywhere">
                    <span className={cn(overall && 'font-extrabold')}>
                        {name}
                    </span>
                    {!!current?.overdue && (
                        <button
                            type="button"
                            className={cn(
                                focus,
                                '-my-1 flex min-h-7 items-center text-xs font-semibold text-destructive hover:underline',
                            )}
                            aria-label={
                                name +
                                ' · ' +
                                nf.format(current.overdue) +
                                ' follow-up terlambat'
                            }
                            aria-haspopup="dialog"
                            onClick={() =>
                                inspect({
                                    metrik: 'leads',
                                    pj,
                                    tindak_lanjut: 'terlambat',
                                })
                            }
                        >
                            {nf.format(current.overdue)} terlambat{' '}
                            <ChevronRight
                                aria-hidden
                                className="size-3.5 shrink-0"
                            />
                        </button>
                    )}
                    {delta !== null && (
                        <span className="text-xs font-medium text-muted-foreground">
                            {delta === 0
                                ? 'Tetap'
                                : (delta > 0 ? '+' : '−') +
                                  nf.format(Math.abs(delta)) +
                                  ' poin'}
                        </span>
                    )}
                </div>
                <ComparisonMeter
                    current={current?.rate}
                    before={previous?.rate}
                />
            </th>
            {(['current', 'previous'] as const).map((side) => {
                const sample = row[side];

                if (!sample) {
                    return (
                        <td
                            key={side}
                            className="pr-4 text-muted-foreground"
                            aria-label="Tidak ada data"
                        >
                            —
                        </td>
                    );
                }

                const geser = side === 'current' ? '0' : '-1';
                const rate = format('conversion', sample.rate);
                const count =
                    nf.format(sample.done) + ' dari ' + nf.format(sample.total);

                return (
                    <td key={side} className="py-1">
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            aria-label={[
                                name,
                                periods[side],
                                rate,
                                count +
                                    (followUp
                                        ? ' jadwal selesai'
                                        : ' lead dikonversi'),
                            ].join(' · ')}
                            className={cn(
                                focus,
                                'group relative flex min-h-12 w-full flex-col items-end justify-center pr-4 text-right hover:underline',
                                side === 'current'
                                    ? 'text-primary-deep'
                                    : 'text-secondary-foreground',
                            )}
                            onClick={() =>
                                inspect(
                                    followUp
                                        ? {
                                              metrik: 'leads',
                                              tindak_lanjut: 'semua',
                                              pj,
                                              geser,
                                          }
                                        : {
                                              metrik: 'conversion',
                                              performa_pj: '1',
                                              pj,
                                              geser,
                                              hasil: sample.done
                                                  ? 'berhasil'
                                                  : 'semua',
                                          },
                                )
                            }
                        >
                            <strong
                                className={
                                    side === 'current'
                                        ? 'text-sm font-extrabold'
                                        : 'text-[0.8438rem] font-semibold'
                                }
                            >
                                {rate}
                            </strong>
                            <span className="text-xs font-medium wrap-anywhere text-muted-foreground">
                                {count}
                            </span>
                            <ChevronRight
                                className="absolute right-0 size-3.5 text-muted-foreground group-hover:text-primary-deep"
                                aria-hidden
                            />
                        </button>
                    </td>
                );
            })}
        </tr>
    );
}

export function TeamPerformance({
    team,
    mode,
    inspect,
}: {
    team: TeamData;
    mode: keyof TeamData;
    inspect: Inspect;
}) {
    const [expanded, setExpanded] = useState(false);
    const { ranked, overall } = compareTeam(team[mode]);
    const followUp = mode === 'followUps';

    if (!ranked.length) {
        return (
            <p className="py-5 text-sm text-muted-foreground">
                {followUp
                    ? 'Belum ada follow-up yang jatuh tempo di kedua periode.'
                    : 'Belum ada lead masuk di kedua periode.'}
            </p>
        );
    }

    return (
        <>
            <table className="w-full table-fixed text-right text-xs tabular-nums">
                <caption className="sr-only">
                    {followUp ? 'Penyelesaian follow-up' : 'Konversi lead'} per
                    PJ
                </caption>
                <thead className="text-muted-foreground">
                    <tr>
                        <th scope="col" className="pb-2 text-left font-medium">
                            PJ lead saat ini
                        </th>
                        <th
                            scope="col"
                            className="w-[29%] pr-2 pb-2 font-medium @min-[23rem]:w-24"
                        >
                            {periods.current}
                        </th>
                        <th
                            scope="col"
                            className="w-[31%] pb-2 font-medium @min-[23rem]:w-24"
                        >
                            {periods.previous}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {ranked.length > 1 && (
                        <TeamEntry
                            overall
                            row={overall}
                            followUp={followUp}
                            inspect={inspect}
                        />
                    )}
                    {(expanded ? ranked : ranked.slice(0, limit)).map((row) => (
                        <TeamEntry
                            key={row.name}
                            row={row}
                            followUp={followUp}
                            inspect={inspect}
                        />
                    ))}
                </tbody>
            </table>
            {ranked.length > limit && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    className={cn(
                        focus,
                        'flex min-h-10 items-center justify-center gap-1 border-t text-xs font-bold text-primary-deep print:hidden',
                    )}
                    onClick={() => setExpanded(!expanded)}
                >
                    {expanded ? (
                        <>
                            Tampilkan lebih sedikit{' '}
                            <ChevronUp aria-hidden className="size-4" />
                        </>
                    ) : (
                        <>
                            Lihat semua {nf.format(ranked.length)} PJ{' '}
                            <ChevronDown aria-hidden className="size-4" />
                        </>
                    )}
                </button>
            )}
            <p className="border-t pt-2.5 text-xs leading-relaxed text-muted-foreground">
                Garis tegak menunjukkan hasil sebelumnya. Pilih angka untuk
                melihat rincian.
            </p>
        </>
    );
}
