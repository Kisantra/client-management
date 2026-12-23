import { ChartLine, ChevronDown, ChevronRight, ListChecks } from 'lucide-react';
import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import { goalNames } from '@/components/report/goal-chart';
import type { Recommendation } from '@/components/report/recommendations';
import { format } from '@/components/report/report-trend';
import type { Goal } from '@/components/report/target-progress';
import { cn } from '@/lib/utils';

function evidence(reason: Recommendation['reason']) {
    if (typeof reason === 'string') {
        return reason;
    }

    const { key, projected, target } = reason;
    const metric = key === 'on_time' ? 'conversion' : key;

    return `Proyeksi ${goalNames[key]} ${format(metric, projected, true)} dari target ${format(metric, target, true)}.`;
}

export function ActionRecommendations({
    actions,
    inspect,
    choose,
}: {
    actions: Recommendation[];
    inspect: Inspect;
    choose: (goal: Goal) => void;
}) {
    const [expanded, setExpanded] = useState(false);

    return (
        <section
            aria-label="Rekomendasi"
            className="grid grid-cols-[1fr_auto] items-start gap-x-3 px-3 text-[0.8438rem] not-first:border-t not-first:border-border @min-[40rem]:px-5 @min-[52rem]:grid-cols-[8rem_1fr_auto] @min-[52rem]:gap-x-4"
        >
            <h2 className="inline-flex min-h-11 items-center gap-2 font-extrabold text-primary-deep">
                <ListChecks className="size-4" aria-hidden />
                Rekomendasi
            </h2>
            {actions.length > 1 && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls="report-actions"
                    onClick={() => setExpanded(!expanded)}
                    className="col-start-2 row-start-1 flex min-h-11 items-center gap-1 text-xs font-bold text-primary-deep underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @min-[52rem]:col-start-3 print:hidden"
                >
                    {expanded ? 'Ringkas' : `${actions.length - 1} lainnya`}
                    <span className="sr-only"> rekomendasi</span>
                    <ChevronDown
                        aria-hidden
                        className={cn(
                            'size-4 motion-safe:transition-transform',
                            expanded && 'rotate-180',
                        )}
                    />
                </button>
            )}
            <ol
                id="report-actions"
                className="col-span-full min-w-0 @min-[52rem]:col-span-1 @min-[52rem]:col-start-2 @min-[52rem]:row-start-1"
            >
                {actions.map(({ title, reason, destination }, index) => {
                    const chart = typeof destination === 'string';
                    const Icon = chart ? ChartLine : ChevronRight;

                    return (
                        <li
                            key={title}
                            className={cn(
                                'not-first:border-t not-first:border-border @max-[52rem]:first:[&>button]:pt-0',
                                index > 0 && !expanded && 'hidden print:block',
                            )}
                        >
                            <button
                                type="button"
                                aria-haspopup={chart ? undefined : 'dialog'}
                                onClick={() =>
                                    chart
                                        ? choose(destination)
                                        : inspect(destination)
                                }
                                className="group flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left underline-offset-4 hover:bg-neutral-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @min-[52rem]:pl-4 @min-[57rem]:grid @min-[57rem]:grid-cols-[20rem_minmax(0,1fr)]"
                            >
                                <span className="inline-flex items-center gap-1 font-bold text-primary-deep group-hover:underline">
                                    {title}
                                    <Icon
                                        className="size-3.5 shrink-0 print:hidden"
                                        aria-hidden
                                    />
                                    <span className="sr-only">
                                        {chart
                                            ? 'Buka grafik target'
                                            : 'Buka rincian'}
                                    </span>
                                </span>
                                <span className="text-xs leading-relaxed text-muted-foreground">
                                    {evidence(reason)}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
