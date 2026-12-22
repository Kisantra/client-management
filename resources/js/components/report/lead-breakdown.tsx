import { nf, nf1, ReportSection } from '@/components/report/report-section';

export type Breakdown = {
    funnel: { key: string; label: string; count: number; share: number }[];
    people: { name: string; leads: number; clients: number; closed: number }[];
};

export function LeadBreakdown({ funnel, people }: Breakdown) {
    if (!people.length) {
        return null;
    }

    return (
        <div className="grid min-w-0 gap-4 @min-[54rem]:grid-cols-2">
            <ReportSection
                title="Perjalanan lead"
                description="Jumlah lead yang masuk pada periode ini dan sudah mencapai tiap tahap."
            >
                <ol
                    className="flex flex-1 flex-col justify-between gap-3"
                    data-numeric
                >
                    {funnel.map((stage) => (
                        <li
                            className="grid grid-cols-[6rem_1fr_2rem_3.5rem] items-center gap-2 text-[0.8438rem]"
                            key={stage.key}
                        >
                            <span className="font-semibold">{stage.label}</span>
                            <span
                                className="h-3 overflow-hidden rounded-sm bg-neutral-soft"
                                aria-hidden
                            >
                                <span
                                    className="block h-full rounded-sm bg-primary"
                                    style={{ width: stage.share + '%' }}
                                />
                            </span>
                            <span className="text-right font-bold">
                                {nf.format(stage.count)}
                            </span>
                            <span className="text-right text-xs text-muted-foreground">
                                {nf1.format(stage.share)}%
                            </span>
                        </li>
                    ))}
                </ol>
            </ReportSection>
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
                                <td className="font-bold">
                                    {nf.format(row.leads)}
                                </td>
                                <td>{nf.format(row.clients)}</td>
                                <td>{nf.format(row.closed)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </ReportSection>
        </div>
    );
}
