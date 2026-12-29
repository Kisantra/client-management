/** Period changes link to observed histories. Today's work links only to current, actionable leads. */
import {
    ArrowDownRight,
    ArrowUpRight,
    ChevronDown,
    ChevronRight,
    CircleHelp,
} from 'lucide-react';
import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import {
    minimumRecoverySample,
    recoveryInsights,
} from '@/components/report/recovery-comparison';
import type {
    OpenRecovery,
    RecoveryResults,
    RecoveryView,
} from '@/components/report/recovery-comparison';
import { nf } from '@/components/report/report-section';
import { amount, format } from '@/components/report/report-trend';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';

const focus =
    'rounded-md focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2';
const actionClass =
    'inline-flex min-h-8 items-center gap-1 text-left text-xs font-bold text-primary-deep group-hover:underline print:hidden';
const descriptions = {
    funnel: 'Setiap persentase memakai jumlah lead di tahap sebelumnya. Misalnya, dari 12 lead yang ditindaklanjuti, 6 kembali aktif berarti 50%.',
    timing: 'Median waktu dihitung sejak penutupan pertama dalam periode. Hanya lead yang mencapai tahap terkait yang dihitung. Waktu lebih singkat berarti lebih cepat.',
    owner: 'Konversi per PJ memakai jumlah lead yang berhasil dibandingkan seluruh peluang PJ saat penutupan pertama.',
    channel:
        'Konversi per channel memakai jumlah lead yang berhasil dibandingkan seluruh peluang dari channel tersebut.',
};

type Insight = ReturnType<typeof recoveryInsights>[number];

function reading({ value, count, reached }: Insight['current']) {
    return reached === undefined
        ? `${nf.format(value)} hari (${nf.format(count)} lead)`
        : `${format('conversion', value)} (${nf.format(reached)}/${nf.format(count)})`;
}

export function RecoveryInsights({
    data,
    view,
    open,
}: {
    data: RecoveryResults;
    view: RecoveryView;
    open: OpenRecovery;
}) {
    const [expanded, setExpanded] = useState(false);
    const insights = recoveryInsights(data, view);

    if (!insights.length) {
        return null;
    }

    const days = view === 'timing';

    return (
        <section
            aria-label="Insight recovery"
            className="mb-4 grid border-y text-xs tabular-nums @min-[42rem]:grid-cols-[10rem_minmax(0,1fr)] @min-[42rem]:gap-x-4"
        >
            <div className="flex flex-wrap items-center justify-between gap-x-2 pt-1 @min-[42rem]:flex-col @min-[42rem]:items-start @min-[42rem]:justify-start @min-[42rem]:py-1">
                <div className="flex min-h-7 items-center">
                    <h3 className="text-[0.8438rem] font-extrabold">
                        Insight recovery
                    </h3>
                    <Popover>
                        <PopoverTrigger asChild>
                            <button
                                type="button"
                                aria-label="Cara membaca insight recovery"
                                className={cn(
                                    focus,
                                    'ml-1 grid size-7 place-items-center text-muted-foreground hover:bg-neutral-soft hover:text-primary-deep print:hidden',
                                )}
                            >
                                <CircleHelp className="size-4" aria-hidden />
                            </button>
                        </PopoverTrigger>
                        <PopoverContent
                            align="start"
                            aria-label="Cara membaca insight recovery"
                            className="max-w-[min(21rem,90vw)] space-y-2 text-[0.8438rem] leading-relaxed"
                        >
                            <strong>Perbandingan periode</strong>
                            <p>{descriptions[view]}</p>
                            <p>
                                Minimal {minimumRecoverySample} lead di setiap
                                kelompok pada kedua periode. Hingga tiga
                                perubahan ditampilkan, dengan penurunan kinerja
                                terbesar lebih dulu.
                            </p>
                            {!days && (
                                <p>
                                    Selisih dihitung dalam poin persentase.
                                    Angka dalam kurung menunjukkan jumlah lead
                                    yang mencapai tahap itu dari total yang
                                    dinilai.
                                </p>
                            )}
                        </PopoverContent>
                    </Popover>
                </div>
                {insights.length > 1 && (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls="recovery-changes"
                        onClick={() => setExpanded(!expanded)}
                        className={cn(
                            focus,
                            'inline-flex min-h-7 items-center gap-1 px-2 font-bold text-primary-deep hover:underline @min-[42rem]:-ml-2 print:hidden',
                        )}
                    >
                        {expanded
                            ? 'Ringkas'
                            : `${insights.length - 1} lainnya`}
                        <span className="sr-only"> insight recovery</span>
                        <ChevronDown
                            className={cn(
                                'size-4 motion-safe:transition-transform',
                                expanded && 'rotate-180',
                            )}
                            aria-hidden
                        />
                    </button>
                )}
            </div>
            <ol id="recovery-changes" className="min-w-0">
                {insights.map((insight, index) => (
                    <li
                        key={insight.target[2]?.channel ?? insight.label}
                        className={cn(
                            'not-first:border-t',
                            !expanded && index > 0 && 'hidden print:block',
                        )}
                    >
                        <Change insight={insight} open={open} />
                    </li>
                ))}
            </ol>
        </section>
    );
}

function Change({ insight, open }: { insight: Insight; open: OpenRecovery }) {
    const { label, current, previous, change, improved, action, target } =
        insight;
    const days = current.reached === undefined;
    const Arrow = change < 0 ? ArrowDownRight : ArrowUpRight;
    const direction = days
        ? improved
            ? 'Lebih cepat'
            : 'Lebih lama'
        : improved
          ? 'Naik'
          : 'Turun';

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => open(...target)}
            className={cn(
                focus,
                'group grid min-h-16 w-full items-center gap-x-4 gap-y-1 pt-1.5 text-left hover:bg-neutral-soft @min-[52rem]:grid-cols-[1fr_auto] @min-[52rem]:py-2 @min-[58rem]:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)]',
            )}
        >
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8438rem] font-bold wrap-anywhere @min-[58rem]:flex-col @min-[58rem]:items-start">
                {label}
                <span
                    className={cn(
                        'inline-flex items-center gap-1 text-xs',
                        improved
                            ? 'text-primary-deep'
                            : 'text-secondary-foreground',
                    )}
                >
                    <Arrow className="size-4" aria-hidden />
                    {direction} {nf.format(Math.abs(change))}{' '}
                    {days ? 'hari' : 'poin'}
                </span>
            </span>
            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 @min-[52rem]:@max-[58rem]:col-start-1 @min-[58rem]:flex-col">
                <span className="font-semibold text-secondary-foreground">
                    {reading(current)}
                </span>
                <span className="text-muted-foreground">
                    Sebelumnya {reading(previous)}
                </span>
            </span>
            <span
                className={cn(
                    actionClass,
                    '@min-[52rem]:justify-self-end @min-[52rem]:@max-[58rem]:col-start-2 @min-[52rem]:@max-[58rem]:row-span-2 @min-[52rem]:@max-[58rem]:row-start-1',
                )}
            >
                {action}{' '}
                <ChevronRight aria-hidden className="size-3.5 shrink-0" />
            </span>
        </button>
    );
}

const suggestions = {
    'jatuh-tempo': ['Jatuh tempo hari ini', 'Hubungi kembali'],
    aktif: ['Aktif tanpa follow-up', 'Jadwalkan follow-up'],
    dihubungi: ['Dihubungi, belum aktif', 'Tinjau jadwal'],
    'tanpa-jadwal': ['Tanpa jadwal', 'Atur jadwal'],
};

export function RecoverySuggestion({
    suggestion,
    inspect,
}: {
    suggestion: RecoveryResults['recommendation'];
    inspect: Inspect;
}) {
    const can = usePermissions();

    if (!suggestion) {
        return null;
    }

    const { priority, count, value, overdue } = suggestion;
    const [label, action] = suggestions[priority];
    const remaining = count - overdue;

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => inspect({ metrik: 'leads', prioritas: priority })}
            className={cn(
                focus,
                'group mt-3 flex w-full flex-wrap items-center gap-x-5 rounded-none border-t pt-2 text-left text-xs tabular-nums hover:bg-neutral-soft print:hidden',
            )}
        >
            <span className="flex min-h-8 flex-wrap items-center gap-x-1.5">
                <strong className="text-[0.8438rem]">Saran hari ini</strong>
                <span className="text-muted-foreground">· Semua periode</span>
            </span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-secondary-foreground">
                {overdue > 0 && (
                    <span className="text-destructive">
                        {nf.format(overdue)} lead terlambat
                    </span>
                )}
                {remaining > 0 && (
                    <span>
                        {overdue > 0 && '· '}
                        {nf.format(remaining)} lead{' '}
                        {label.toLocaleLowerCase('id')}
                    </span>
                )}
                <span
                    className="font-normal text-muted-foreground"
                    title={amount(value, true)}
                >
                    · Est. {amount(value)}
                </span>
            </span>
            <span className={cn(actionClass, '@min-[46rem]:ml-auto')}>
                {can('leads') ? action : 'Lihat prioritas'}{' '}
                <ChevronRight className="size-3.5" aria-hidden />
            </span>
        </button>
    );
}
