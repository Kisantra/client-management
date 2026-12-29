/** Live recovery work spans closure periods unless a user narrows the queue. */
import {
    ArrowDownWideNarrow,
    CalendarDays,
    ChevronRight,
    CircleHelp,
    ListOrdered,
} from 'lucide-react';
import type { Detail, Inspect } from '@/components/report/detail-sheet';
import { nf } from '@/components/report/report-section';
import { amount } from '@/components/report/report-trend';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const labels = {
    'jatuh-tempo': 'Jatuh tempo',
    aktif: 'Aktif tanpa follow-up',
    dihubungi: 'Dihubungi, belum aktif',
    'tanpa-jadwal': 'Tanpa jadwal',
};
export type Priority = keyof typeof labels;
type Totals = {
    priorities?: Record<Priority, number>;
    count: number;
    total: number;
    value: number;
};
type Props = {
    detail: Detail;
    data?: Totals;
    change: (fields: Partial<Detail>) => void;
};
const focus =
    'rounded-md focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2';

export function PriorityLink({
    count,
    inspect,
}: {
    count: number;
    inspect: Inspect;
}) {
    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => inspect({ metrik: 'leads', prioritas: 'semua' })}
            className={cn(
                focus,
                'inline-flex min-h-8 shrink-0 items-center gap-1.5 self-start text-xs font-bold text-primary-deep hover:underline print:hidden',
            )}
        >
            <ListOrdered className="size-4" aria-hidden />
            Prioritas hari ini · {nf.format(count)} lead
            <ChevronRight className="size-3.5" aria-hidden />
        </button>
    );
}

export function PriorityGroups({ detail, data, change }: Props) {
    const options = [
        { key: 'semua', name: 'Semua', count: data?.count },
        ...(Object.keys(labels) as Priority[]).map((key) => ({
            key,
            name: labels[key],
            count: data?.priorities?.[key],
        })),
    ] as const;

    return (
        <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 sm:mx-6">
            <div className="flex items-center">
                <div
                    className="flex items-baseline gap-2 text-sm tabular-nums"
                    aria-live="polite"
                >
                    <strong className="text-2xl font-extrabold text-primary-deep">
                        {data ? nf.format(data.total) : '—'}
                    </strong>
                    lead
                    {data && data.total > 0 && (
                        <span
                            className="text-xs text-muted-foreground sm:text-sm"
                            title={amount(data.value, true)}
                        >
                            · Est. {amount(data.value)}
                        </span>
                    )}
                </div>
                <Popover>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            aria-label="Cara menentukan prioritas"
                            className={cn(
                                focus,
                                '-mr-1 ml-0.5 grid size-7 place-items-center text-muted-foreground hover:bg-neutral-soft hover:text-primary-deep focus-visible:-outline-offset-3',
                            )}
                        >
                            <CircleHelp className="size-4" aria-hidden />
                        </button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="start"
                        aria-label="Cara menentukan prioritas"
                        className="max-w-[min(21rem,90vw)] space-y-2 text-[0.8438rem] leading-relaxed"
                    >
                        <strong>Urutan prioritas</strong>
                        <p>
                            Jadwal yang paling lama lewat muncul dulu, disusul
                            lead aktif tanpa follow-up, lead yang sudah
                            dihubungi tetapi belum aktif, lalu lead tanpa
                            jadwal.
                        </p>
                        <p>
                            Jika prioritas sama, estimasi nilai terbesar muncul
                            dulu, lalu kontak terlama. Pilih{' '}
                            <strong>Nilai tertinggi</strong> untuk membandingkan
                            semua kelompok berdasarkan nilai.
                        </p>
                    </PopoverContent>
                </Popover>
            </div>
            <Select
                value={detail.prioritas}
                onValueChange={(value) =>
                    change({ prioritas: value as Detail['prioritas'] })
                }
            >
                <SelectTrigger
                    aria-label="Kelompok prioritas"
                    className="text-xs font-semibold min-[880px]:hidden"
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {options.map(({ key, name, count }) => (
                        <SelectItem key={key} value={key}>
                            {name} ·{' '}
                            {count === undefined ? '…' : nf.format(count)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <div
                role="group"
                aria-label="Kelompok prioritas"
                className="hidden w-full justify-between gap-2 border-b min-[880px]:flex"
            >
                {options.map(({ key, name, count }) => (
                    <button
                        type="button"
                        key={key}
                        aria-pressed={key === detail.prioritas}
                        onClick={() => change({ prioritas: key })}
                        className={cn(
                            focus,
                            'flex min-h-10 items-center gap-1.5 rounded-none border-b-2 text-[0.8438rem] font-semibold hover:text-primary-deep',
                            key === detail.prioritas
                                ? 'border-primary text-primary-deep'
                                : 'border-transparent text-secondary-foreground',
                        )}
                    >
                        {name}
                        <span className="font-bold tabular-nums">
                            {count === undefined ? '…' : nf.format(count)}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

export function PriorityControls({ detail, change }: Omit<Props, 'data'>) {
    return (
        <div className="flex min-w-0 flex-1 flex-wrap gap-1 sm:gap-2">
            <Select
                value={detail.cakupan_prioritas ?? 'semua'}
                onValueChange={(value) =>
                    change({
                        cakupan_prioritas:
                            value === 'periode' ? 'periode' : undefined,
                    })
                }
            >
                <SelectTrigger
                    aria-label="Periode penutupan"
                    className="gap-1.5 px-2 text-xs font-semibold shadow-none max-[360px]:gap-0.5 max-[360px]:px-1"
                >
                    <CalendarDays
                        className="size-4 max-sm:hidden"
                        aria-hidden
                    />
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="semua">Semua periode</SelectItem>
                    <SelectItem value="periode">Periode laporan</SelectItem>
                </SelectContent>
            </Select>
            <Select
                value={detail.urut_prioritas ?? 'prioritas'}
                onValueChange={(value) =>
                    change({
                        urut_prioritas: value === 'nilai' ? 'nilai' : undefined,
                    })
                }
            >
                <SelectTrigger
                    aria-label="Urutkan prioritas"
                    className="gap-1.5 px-2 text-xs font-semibold shadow-none max-[360px]:gap-0.5 max-[360px]:px-1"
                >
                    <ArrowDownWideNarrow
                        className="size-4 max-sm:hidden"
                        aria-hidden
                    />
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="prioritas">Prioritas</SelectItem>
                    <SelectItem value="nilai">Nilai tertinggi</SelectItem>
                </SelectContent>
            </Select>
        </div>
    );
}
