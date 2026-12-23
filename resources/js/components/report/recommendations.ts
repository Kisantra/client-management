import type { Detail } from '@/components/report/detail-sheet';
import type { Funnel } from '@/components/report/funnel';
import type { monthlyOutlook } from '@/components/report/insights';
import type { LeadSource } from '@/components/report/lead-sources';
import type { Figure } from '@/components/report/report-trend';
import type { Goal } from '@/components/report/target-progress';

type Outlook = ReturnType<typeof monthlyOutlook>;
export type Recommendation = {
    title: string;
    reason: string | { key: Goal; projected: number; target: number };
    destination: Detail | Goal;
};

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const n = number.format;
const minimumLeads = 5;

// Prefer a specific channel to an overlapping report-wide suggestion.
// Use the same-period cohort, independent of the client's current status.
function conversionReview(
    sources: LeadSource[],
    figures: Figure[],
): Recommendation | null {
    const [channel] = sources
        .flatMap((source) => {
            const { previousLeads, leads, previousConversion, conversion } =
                source;

            if (
                previousLeads < minimumLeads ||
                leads <= previousLeads ||
                conversion === null ||
                previousConversion === null ||
                conversion >= previousConversion
            ) {
                return [];
            }

            return [
                {
                    ...source,
                    conversion,
                    previousConversion,
                    drop: previousConversion - conversion,
                },
            ];
        })
        .sort(
            (a, b) =>
                b.drop - a.drop ||
                b.leads - a.leads ||
                a.key.localeCompare(b.key),
        );

    if (channel) {
        return {
            title: `Tinjau lead ${channel.label} yang belum terkonversi`,
            reason: `Lead naik dari ${n(channel.previousLeads)} ke ${n(channel.leads)}, konversi turun dari ${n(channel.previousConversion)}% ke ${n(channel.conversion)}%.`,
            destination: {
                metrik: 'conversion',
                channel: channel.key,
                hasil: 'belum',
            },
        };
    }

    const rate = figures.find((figure) => figure.key === 'conversion');
    const current = rate?.cohorts?.at(-1);
    const previous = rate?.cohorts?.at(-2);

    if (
        !current ||
        !previous ||
        Math.min(current.leads, previous.leads) < minimumLeads ||
        rate?.value == null ||
        rate.was === null ||
        rate.value >= rate.was
    ) {
        return null;
    }

    return {
        title: `Tinjau ${n(current.leads - current.converted)} lead yang belum terkonversi`,
        reason: `Konversi turun dari ${n(rate.was)}% ke ${n(rate.value)}%.`,
        destination: { metrik: 'conversion', hasil: 'belum' },
    };
}

const targetActions: Record<Goal, string> = {
    signed: 'Tinjau progres penutupan deal',
    conversion: 'Periksa tren konversi',
    leads: 'Tinjau laju perolehan lead',
    value: 'Periksa tren estimasi nilai lead',
    published: 'Tinjau progres tayang bulan ini',
    on_time: 'Periksa ketepatan jadwal tayang',
};

function targetReview(
    outlook: Outlook,
    funnel: Funnel | undefined,
    reviewingConversion: boolean,
): Recommendation | null {
    if (!outlook?.below) {
        return null;
    }

    // Prioritize outcomes over volume, and only recommend one target at a time.
    for (const key of Object.keys(targetActions) as Goal[]) {
        const row = outlook.rows.find((item) => item.key === key);

        if (
            row?.projected == null ||
            row.projected >= row.target ||
            (key === 'conversion' && reviewingConversion)
        ) {
            continue;
        }

        const reason = { key, projected: row.projected, target: row.target };

        if (key === 'signed' && funnel?.stalled[0]?.key !== 'proposal') {
            const proposal = funnel?.steps.find(
                ({ stage }) => stage.key === 'proposal',
            )?.stage;

            if (proposal?.active) {
                return {
                    title: `Cek kesiapan ${n(proposal.active)} lead di tahap Proposal`,
                    reason,
                    destination: {
                        metrik: 'leads',
                        tahap: 'proposal',
                        jalur: 'aktif',
                    },
                };
            }
        }

        return { title: targetActions[key], reason, destination: key };
    }

    return null;
}

type Context = {
    figures: Figure[];
    sources?: LeadSource[];
    funnel?: Funnel;
    dueToday: number;
    today: string;
    end: string;
    outlook: Outlook;
};

export function recommendationsFor({
    figures,
    sources = [],
    funnel,
    dueToday,
    today,
    end,
    outlook,
}: Context) {
    const actions: Recommendation[] = [];
    const stalled = funnel?.stalled[0];

    if (stalled && stalled.threshold !== null) {
        actions.push({
            title: `Tindak lanjuti ${n(stalled.stalled)} lead di tahap ${stalled.label}`,
            reason: `Sudah lebih dari ${n(stalled.threshold)} hari tanpa pindah tahap.`,
            destination: {
                metrik: 'leads',
                tahap: stalled.key,
                jalur: 'mandek',
            },
        });
    }

    const late = figures.find((figure) => figure.key === 'late')?.value;

    if (late) {
        actions.push({
            title: `Tinjau ${n(late)} konten terlambat`,
            reason: 'Konfirmasi jadwal baru dengan penanggung jawab.',
            destination: { metrik: 'late' },
        });
    }

    if (dueToday > 0) {
        actions.push({
            title: `Pastikan ${n(dueToday)} konten siap tayang`,
            reason: 'Dijadwalkan hari ini dan belum terbit.',
            destination: { metrik: 'upcoming', awal: today, akhir: today },
        });
    }

    // A selection extending into the future is not comparable to a finished
    // period. A historical snapshot cannot establish today's target risk.
    const review = end <= today ? conversionReview(sources, figures) : null;

    if (review) {
        actions.push(review);
    }

    const target =
        end >= today ? targetReview(outlook, funnel, !!review) : null;

    if (target) {
        actions.push(target);
    }

    const closed = funnel?.closed[0];

    if (closed) {
        actions.push({
            title: `Tinjau alasan ${n(closed.closed)} lead tidak lanjut`,
            reason: `Lead berhenti di tahap ${closed.label}.`,
            destination: {
                metrik: 'leads',
                tahap: closed.key,
                jalur: 'berhenti',
            },
        });
    }

    if (!actions.length && end <= today) {
        const volume = figures.find(
            ({ key }) => key === 'leads' || key === 'published',
        );

        if (
            volume &&
            volume.was !== null &&
            volume.was >= 5 &&
            volume.value !== null &&
            volume.value < volume.was
        ) {
            const leads = volume.key === 'leads';
            actions.push({
                title: leads
                    ? 'Bandingkan asal lead periode lalu'
                    : 'Tinjau konten yang tayang periode lalu',
                reason: `${leads ? 'Lead masuk' : 'Konten tayang'} turun dari ${n(volume.was)} ke ${n(volume.value)}.`,
                destination: { metrik: volume.key, geser: '-1' },
            });
        }
    }

    return actions.slice(0, 3);
}
