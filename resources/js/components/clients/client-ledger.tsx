import { FileClock, Timer, UsersRound, Wallet } from 'lucide-react';
import { Metric, Money, SummaryGrid } from '@/components/leads/lead-summary';
import { formatAverage } from '@/data/clients';
import type { ClientSummary } from '@/data/clients';

export function ClientLedger({
    summary,
    loading,
    endingSoonDays,
    onContracts,
}: {
    summary: ClientSummary;
    loading: boolean;
    endingSoonDays: number;
    onContracts: () => void;
}) {
    const {
        count,
        activeCount,
        dealCount,
        medianDays,
        fastestDays,
        contracted,
        expired,
        endingSoon,
        onSpot,
    } = summary;
    const average = formatAverage(summary);

    return (
        <SummaryGrid label="Ringkasan client" loading={loading}>
            <Metric
                anchor
                icon={UsersRound}
                label="Client aktif"
                value={activeCount.toLocaleString('id-ID')}
                caption={`${dealCount} di tahap Deal`}
            />
            <Metric
                icon={Wallet}
                label="Nilai kerja sama"
                value={<Money amount={summary.value} />}
                caption={
                    count ? (
                        <span
                            title={`Rata-rata ${average} dari ${count} client dan deal`}
                        >
                            Rata-rata <Money amount={summary.average} />
                        </span>
                    ) : (
                        'Belum ada nilai'
                    )
                }
            />
            <Metric
                icon={Timer}
                label="Lead ke client"
                value={
                    medianDays === null
                        ? '—'
                        : `${medianDays.toLocaleString('id-ID')} hari`
                }
                caption={
                    fastestDays === null
                        ? 'Belum ada konversi'
                        : `Median ${summary.convertedCount} client · tercepat ${fastestDays} hari`
                }
            />
            <Metric
                icon={FileClock}
                label="Kontrak berjangka"
                value={contracted.toLocaleString('id-ID')}
                caption={
                    <>
                        {expired > 0 && (
                            <span className="font-semibold text-destructive">
                                {expired} lewat ·{' '}
                            </span>
                        )}
                        {endingSoon} tersisa ≤ {endingSoonDays} hari · {onSpot}{' '}
                        on spot
                    </>
                }
                action={
                    contracted
                        ? {
                              label: 'Urutkan dari kontrak yang paling dekat habis',
                              onClick: onContracts,
                          }
                        : undefined
                }
            />
        </SummaryGrid>
    );
}
