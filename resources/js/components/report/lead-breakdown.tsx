import type { Inspect } from '@/components/report/detail-sheet';
import type { Funnel, FunnelStage } from '@/components/report/funnel';
import { LeadFunnel } from '@/components/report/lead-funnel';
import { nf, ReportSection } from '@/components/report/report-section';

export type Breakdown = {
    funnel: FunnelStage[];
    people: { name: string; leads: number; clients: number; closed: number }[];
};

export function LeadBreakdown({
    funnel,
    people,
    inspect,
}: Pick<Breakdown, 'people'> & {
    funnel: Funnel;
    inspect: Inspect;
}) {
    if (!people.length) {
        return null;
    }

    return (
        <div className="grid min-w-0 items-start gap-4 @min-[54rem]:grid-cols-[minmax(0,1.35fr)_minmax(21rem,1fr)]">
            <LeadFunnel inspect={inspect} funnel={funnel} />
            <ReportSection
                title="Hasil per PJ"
                description="Lead yang masuk pada periode ini, dikelompokkan menurut PJ saat ini."
            >
                <table className="w-full table-fixed text-right text-[0.8438rem]">
                    <thead className="text-xs text-muted-foreground">
                        <tr>
                            <th
                                scope="col"
                                className="w-[39%] pb-2 text-left font-medium"
                            >
                                PJ
                            </th>
                            <th scope="col" className="pb-2 font-medium">
                                Masuk
                            </th>
                            <th scope="col" className="pb-2 font-medium">
                                Pernah jadi client
                            </th>
                            <th scope="col" className="pb-2 font-medium">
                                Tidak lanjut
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {people.map((row) => (
                            <tr
                                key={row.name}
                                className="border-t border-border"
                            >
                                <th
                                    scope="row"
                                    className="py-3 pr-2 text-left font-semibold wrap-anywhere"
                                >
                                    {row.name}
                                </th>
                                {(
                                    [
                                        ['Masuk', row.leads, {}],
                                        [
                                            'Pernah jadi client',
                                            row.clients,
                                            { tahap: 'client' },
                                        ],
                                        [
                                            'Tidak lanjut',
                                            row.closed,
                                            { berhenti: '1' },
                                        ],
                                    ] as const
                                ).map(([title, count, filter]) => (
                                    <td key={title}>
                                        <button
                                            type="button"
                                            aria-haspopup="dialog"
                                            aria-label={
                                                row.name +
                                                ' · ' +
                                                title +
                                                ' · ' +
                                                nf.format(count)
                                            }
                                            onClick={() =>
                                                inspect({
                                                    metrik: 'leads',
                                                    pj: row.name,
                                                    ...filter,
                                                })
                                            }
                                            className="min-h-9 w-full text-right font-semibold hover:text-primary-deep hover:underline focus-visible:outline-primary"
                                        >
                                            {nf.format(count)}
                                        </button>
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </ReportSection>
        </div>
    );
}
