import { useState } from 'react';
import type { Inspect } from '@/components/report/detail-sheet';
import type { Funnel, FunnelStage } from '@/components/report/funnel';
import { LeadFunnel } from '@/components/report/lead-funnel';
import {
    nf,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import type { TeamData } from '@/components/report/team-comparison';
import { TeamPerformance } from '@/components/report/team-performance';
import { cn } from '@/lib/utils';

export type Breakdown = {
    funnel: FunnelStage[];
    people: { name: string; leads: number; clients: number; closed: number }[];
};

type Mode = keyof TeamData | 'summary';
const descriptions = {
    conversion:
        'Lead masuk yang mencapai Deal atau Client Aktif, termasuk setelah periode berakhir.',
    followUps:
        'Persentase jadwal yang sudah selesai, termasuk untuk lead lama. Jadwal mendatang belum dihitung.',
    summary:
        'Lead yang masuk pada periode ini, dikelompokkan menurut PJ saat ini.',
};

function Summary({
    people,
    inspect,
}: Pick<Breakdown, 'people'> & { inspect: Inspect }) {
    return (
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
                    <tr key={row.name} className="border-t border-border">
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
                                ['Tidak lanjut', row.closed, { berhenti: '1' }],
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
    );
}

export function LeadBreakdown({
    funnel,
    people,
    team,
    inspect,
    initialFollowUp,
}: Pick<Breakdown, 'people'> & {
    funnel: Funnel;
    team: TeamData;
    inspect: Inspect;
    initialFollowUp: boolean;
}) {
    const [mode, setMode] = useState<Mode>(
        initialFollowUp ||
            (!team.conversion.some((row) => row.current) &&
                team.followUps.some((row) => row.current)) ||
            (!team.conversion.length && team.followUps.length)
            ? 'followUps'
            : 'conversion',
    );

    if (!people.length && !team.conversion.length && !team.followUps.length) {
        return null;
    }

    return (
        <div
            className={cn(
                'grid min-w-0 items-start gap-4',
                people.length > 0 &&
                    '@min-[54rem]:grid-cols-[minmax(0,1.35fr)_minmax(21rem,1fr)]',
            )}
        >
            {people.length > 0 && (
                <LeadFunnel inspect={inspect} funnel={funnel} />
            )}
            <ReportSection
                title="Performa tim"
                className="@container px-3 sm:px-5 [&>header]:mb-2.5 [&>header]:flex-row [&>header]:flex-wrap [&>header]:items-center [&>header]:gap-2 [&>header>div:first-child]:flex-none"
                action={
                    <Segmented<Mode>
                        label="Tampilan performa tim"
                        value={mode}
                        onChange={setMode}
                        options={[
                            { value: 'conversion', label: 'Konversi' },
                            { value: 'followUps', label: 'Follow-up' },
                            { value: 'summary', label: 'Ringkasan' },
                        ]}
                    />
                }
            >
                <p className="mb-3 max-w-[65ch] text-xs leading-relaxed text-muted-foreground">
                    {descriptions[mode]}
                </p>
                {mode === 'summary' ? (
                    people.length ? (
                        <Summary people={people} inspect={inspect} />
                    ) : (
                        <p className="py-5 text-sm text-muted-foreground">
                            Belum ada lead masuk pada periode ini.
                        </p>
                    )
                ) : (
                    <TeamPerformance
                        key={mode}
                        mode={mode}
                        inspect={inspect}
                        team={team}
                    />
                )}
            </ReportSection>
        </div>
    );
}
