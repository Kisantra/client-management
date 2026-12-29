import { ChevronRight } from 'lucide-react';
import {
    recoveryFilters,
    recoveryTimeline,
    sides,
} from '@/components/report/recovery-comparison';
import type {
    OpenRecovery,
    RecoveryResults,
} from '@/components/report/recovery-comparison';
import { ComparisonMeter, nf } from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import { cn } from '@/lib/utils';

const periods = ['current', 'previous'] as const;
const grid =
    'grid grid-cols-[minmax(0,1fr)_29%_29%] items-center text-right tabular-nums @min-[26rem]/plot:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem]';

function Header({ label }: { label: string }) {
    return (
        <div className={cn(grid, 'pb-1.5 text-xs text-muted-foreground')}>
            <span className="text-left">{label}</span>
            <span>{sides.current}</span>
            <span>{sides.previous}</span>
        </div>
    );
}

function Measure({
    label,
    value,
    sample,
    previous,
    onClick,
}: {
    label: string;
    value: string | null;
    sample: string;
    previous: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={value === null}
            aria-haspopup="dialog"
            aria-label={[
                label,
                previous ? sides.previous : sides.current,
                value ?? 'Belum tersedia',
                sample,
            ].join(' · ')}
            className={cn(
                'relative flex min-h-11 flex-col items-end justify-center rounded-md pr-4 text-xs wrap-anywhere focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary enabled:hover:bg-primary-soft enabled:hover:underline disabled:text-muted-foreground',
                previous ? 'text-secondary-foreground' : 'text-primary-deep',
            )}
        >
            <strong className="@min-[22rem]/plot:text-[0.8438rem]">
                {value ?? '—'}
            </strong>
            {value !== null && (
                <>
                    <span className="text-muted-foreground">{sample}</span>
                    <ChevronRight
                        aria-hidden
                        className="absolute right-0 size-3.5"
                    />
                </>
            )}
        </button>
    );
}

export function RecoveryTiming({
    data,
    open,
}: {
    data: RecoveryResults;
    open: OpenRecovery;
}) {
    const { medians, scale, horizons } = recoveryTimeline(data);
    const pending = periods.filter(
        (side) =>
            data[side].count &&
            data.timing[side].horizons.some(({ rate }) => rate === null),
    );

    return (
        <div className="mb-3 grid gap-5 text-xs @min-[53rem]:grid-cols-[1fr_1.15fr] @min-[53rem]:gap-6">
            <div className="@container/plot min-w-0 @min-[53rem]:border-r @min-[53rem]:pr-6">
                <h3 className="text-sm font-bold">Median waktu recovery</h3>
                <p className="mt-1 mb-4 max-w-[64ch] leading-relaxed text-muted-foreground">
                    Dihitung sejak penutupan pertama di tiap periode.
                </p>
                <Header label="Tahap" />
                <ul>
                    {medians.map(({ key, ...values }) => (
                        <li
                            key={key}
                            className={cn(
                                grid,
                                'border-t py-2 @min-[53rem]:py-3',
                            )}
                        >
                            <div className="min-w-0 pr-2 text-left @min-[22rem]/plot:pr-4">
                                <span className="font-semibold wrap-anywhere @min-[25rem]/plot:text-[0.8438rem]">
                                    {recoveryFilters[key]}
                                </span>
                                <ComparisonMeter
                                    current={values.current.median}
                                    before={values.previous.median}
                                    scale={scale}
                                    className="mt-2.5"
                                />
                            </div>
                            {periods.map((side) => {
                                const { count, median } = values[side];

                                return (
                                    <Measure
                                        key={side}
                                        label={recoveryFilters[key]}
                                        previous={side === 'previous'}
                                        value={
                                            median === null
                                                ? null
                                                : nf.format(median) + ' hari'
                                        }
                                        sample={nf.format(count) + ' lead'}
                                        onClick={() =>
                                            open(key, side, {
                                                durasi_pemulihan: '1',
                                            })
                                        }
                                    />
                                );
                            })}
                        </li>
                    ))}
                </ul>
                <p className="mt-2 max-w-[62ch] leading-relaxed text-muted-foreground">
                    Median hanya mencakup lead yang mencapai tahap tersebut. 0
                    hari berarti pada hari penutupan. Tanda pisah berarti belum
                    ada data.
                </p>
            </div>
            <div className="@container/plot min-w-0">
                <h3 className="text-sm font-bold">Konversi sejak ditutup</h3>
                <p className="mt-1 mb-4 max-w-[64ch] leading-relaxed text-muted-foreground">
                    Persentase peluang yang berhasil hingga tiap batas waktu.
                </p>
                <Header label="Batas waktu" />
                <ul>
                    {horizons.map(({ days, ...values }) => {
                        const label = nf.format(days) + ' hari';

                        return (
                            <li
                                key={days}
                                className={cn(grid, 'border-t py-0.5')}
                            >
                                <div className="flex min-w-0 flex-col gap-1.5 pr-2 text-left @min-[23rem]/plot:flex-row @min-[23rem]/plot:items-center @min-[23rem]/plot:gap-3 @min-[23rem]/plot:pr-4">
                                    <span className="shrink-0 font-semibold @min-[23rem]/plot:w-11">
                                        {label}
                                    </span>
                                    <ComparisonMeter
                                        current={values.current.rate}
                                        before={values.previous.rate}
                                        className={cn(
                                            '@min-[23rem]/plot:flex-1',
                                            values.current.rate === null &&
                                                values.previous.rate === null &&
                                                'h-px border-t border-dashed border-muted-foreground/40 bg-transparent',
                                        )}
                                    />
                                </div>
                                {periods.map((side) => {
                                    const { converted, rate } = values[side];

                                    return (
                                        <Measure
                                            key={side}
                                            label={'Konversi hingga ' + label}
                                            previous={side === 'previous'}
                                            value={
                                                rate === null
                                                    ? null
                                                    : format('conversion', rate)
                                            }
                                            sample={
                                                converted === null
                                                    ? ''
                                                    : nf.format(converted) +
                                                      ' dari ' +
                                                      nf.format(
                                                          data[side].count,
                                                      )
                                            }
                                            onClick={() =>
                                                open('peluang', side, {
                                                    hari_pemulihan:
                                                        String(days),
                                                    hasil: converted
                                                        ? 'berhasil'
                                                        : 'semua',
                                                })
                                            }
                                        />
                                    );
                                })}
                            </li>
                        );
                    })}
                </ul>
                {!!pending.length && (
                    <p className="mt-2 leading-relaxed text-muted-foreground">
                        Persentase muncul setelah semua lead mencapai batas
                        waktu. Penutupan terbaru berusia{' '}
                        {pending
                            .map(
                                (side) =>
                                    nf.format(data.timing[side].age ?? 0) +
                                    ' hari (' +
                                    sides[side].toLowerCase() +
                                    ')',
                            )
                            .join(' · ')}
                        .
                    </p>
                )}
            </div>
        </div>
    );
}
