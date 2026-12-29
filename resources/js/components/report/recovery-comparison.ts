import type { Detail } from '@/components/report/detail-sheet';

import type { Priority } from '@/components/report/recovery-priority';

export const recoveryFilters = {
    peluang: 'Peluang recovery',
    kontak: 'Dihubungi kembali',
    ditindaklanjuti: 'Ditindaklanjuti',
    aktif: 'Kembali aktif',
    berhasil: 'Deal & Client Aktif',
    'belum-ditindaklanjuti': 'Belum ditindaklanjuti',
    'belum-aktif': 'Dihubungi, belum aktif',
    'belum-berhasil': 'Aktif, belum berhasil',
};
export type RecoveryFilter = keyof typeof recoveryFilters;
export const sides = { current: 'Periode ini', previous: 'Sebelumnya' };
export type Side = keyof typeof sides;
export type OpenRecovery = (
    filter: RecoveryFilter,
    side: Side,
    selection?: Pick<
        Detail,
        | 'pj_pemulihan'
        | 'channel'
        | 'hari_pemulihan'
        | 'durasi_pemulihan'
        | 'hasil'
    >,
) => void;
export type Sample = {
    count: number;
    contacted: number;
    reopened: number;
    signed: number;
    rate: number | null;
    value: number;
};
export type RecoveryGroupRow = { name: string; key?: string } & Record<
    Side,
    Sample | null
>;
export type RecoveryView = 'funnel' | 'owner' | 'timing' | 'channel';
const milestones = ['kontak', 'aktif', 'berhasil'] as const;
type Milestone = (typeof milestones)[number];
type Timing = {
    medians: Record<Milestone, { count: number; median: number | null }>;
    age: number | null;
    horizons: { days: number; converted: number | null; rate: number | null }[];
};
export type RecoveryResults = Record<Side, Sample> & {
    engaged: Record<Side, number>;
    priorityCount: number;
    recommendation: {
        priority: Priority;
        count: number;
        value: number;
        overdue: number;
    } | null;
    owners: RecoveryGroupRow[];
    channels: RecoveryGroupRow[];
    timing: Record<Side, Timing>;
};

// A lead can reopen without a contact, or have both. Only the distinct union
// from the server can supply the second step of the funnel.
export function recoveryFunnel(data: RecoveryResults) {
    const { current, previous, engaged } = data;
    const steps = [
        ['peluang', current.count, previous.count],
        ['ditindaklanjuti', engaged.current, engaged.previous],
        ['aktif', current.reopened, previous.reopened],
        ['berhasil', current.signed, previous.signed],
    ] as const;
    const stages = steps.map(([filter, count, before]) => ({
        filter,
        current: {
            count,
            share: current.count ? (100 * count) / current.count : null,
        },
        previous: {
            count: before,
            share: previous.count ? (100 * before) / previous.count : null,
        },
    }));
    const gaps = [
        {
            filter: 'belum-ditindaklanjuti',
            count: current.count - engaged.current,
        },
        { filter: 'belum-aktif', count: engaged.current - current.reopened },
        { filter: 'belum-berhasil', count: current.reopened - current.signed },
    ] as const;

    return { stages, gaps: gaps.filter(({ count }) => count > 0) };
}

export type RecoveryOrder = 'signed' | 'rate' | 'value';
export function rankRecoveryGroups(
    groups: RecoveryGroupRow[],
    order: RecoveryOrder,
) {
    return [...groups].sort(
        (a, b) =>
            (b.current?.[order] ?? -1) - (a.current?.[order] ?? -1) ||
            (b.current?.count ?? 0) - (a.current?.count ?? 0) ||
            a.name.localeCompare(b.name, 'id'),
    );
}

// Keep days on one scale. On the percentage chart only draw a marker or bar
// once the last lead in that period has had the full observation window.
export function recoveryTimeline({ timing }: RecoveryResults) {
    const medians = milestones.map((key) => ({
        key,
        current: timing.current.medians[key],
        previous: timing.previous.medians[key],
    }));
    const scale = Math.max(
        1,
        ...medians.flatMap((row) => [
            row.current.median ?? 0,
            row.previous.median ?? 0,
        ]),
    );
    const horizons = timing.current.horizons.map((current, index) => ({
        days: current.days,
        current,
        previous: timing.previous.horizons[index],
    }));

    return { medians, scale, horizons };
}

export const minimumRecoverySample = 5;
type Observation = { value: number; count: number; reached?: number };
type Insight = {
    label: string;
    current: Observation;
    previous: Observation;
    change: number;
    improved: boolean;
    action: string;
    target: Parameters<OpenRecovery>;
};

const transitions = [
    [
        'Peluang → tindak lanjut',
        'ditindaklanjuti',
        'belum-ditindaklanjuti',
        'tanpa tindak lanjut',
    ],
    ['Tindak lanjut → aktif', 'aktif', 'belum-aktif', 'belum aktif'],
    ['Aktif → berhasil', 'berhasil', 'belum-berhasil', 'belum berhasil'],
] as const;
const durations = {
    kontak: 'Median waktu kontak',
    aktif: 'Median hingga aktif',
    berhasil: 'Median hingga berhasil',
};

function rate(reached: number, count: number): Observation {
    return {
        reached,
        count,
        value: count ? Math.round((10000 * reached) / count) / 100 : 0,
    };
}

// Keep units separate by view. Only compare like samples at the two observation cutoffs.
export function recoveryInsights(data: RecoveryResults, view: RecoveryView) {
    const insights: Insight[] = [];
    const collect = (
        label: string,
        current: Observation,
        previous: Observation,
        action: (improved: boolean) => Pick<Insight, 'action' | 'target'>,
    ) => {
        if (Math.min(current.count, previous.count) < minimumRecoverySample) {
            return;
        }

        const change = Math.round((current.value - previous.value) * 100) / 100;

        if (!change) {
            return;
        }

        const improved = view === 'timing' ? change < 0 : change > 0;
        insights.push({
            label,
            current,
            previous,
            change,
            improved,
            ...action(improved),
        });
    };

    if (view === 'funnel') {
        // Use the previous step as denominator. The funnel itself shows shares of all opportunities.
        const { stages } = recoveryFunnel(data);
        transitions.forEach(([label, reached, gap, pending], i) => {
            const from = stages[i];
            const to = stages[i + 1];
            const left = from.current.count - to.current.count;
            collect(
                label,
                rate(to.current.count, from.current.count),
                rate(to.previous.count, from.previous.count),
                (improved) =>
                    improved
                        ? {
                              action: `Pelajari ${to.current.count.toLocaleString('id-ID')} lead`,
                              target: [reached, 'current'],
                          }
                        : {
                              action: `Tinjau ${left.toLocaleString('id-ID')} lead ${pending}`,
                              target: [gap, 'current'],
                          },
            );
        });
    } else if (view === 'timing') {
        for (const key of milestones) {
            const now = data.timing.current.medians[key];
            const before = data.timing.previous.medians[key];

            if (now.median === null || before.median === null) {
                continue;
            }

            collect(
                durations[key],
                { value: now.median, count: now.count },
                { value: before.median, count: before.count },
                (improved) => ({
                    action: `${improved ? 'Pelajari' : 'Tinjau'} waktu ${now.count.toLocaleString('id-ID')} lead`,
                    target: [key, 'current', { durasi_pemulihan: '1' }],
                }),
            );
        }
    } else {
        const channel = view === 'channel';

        for (const group of channel ? data.channels : data.owners) {
            const { current, previous } = group;

            if (!current || !previous || (channel && !group.key)) {
                continue;
            }

            const selection = channel
                ? { channel: group.key }
                : { pj_pemulihan: group.name };
            collect(
                'Konversi · ' + group.name,
                rate(current.signed, current.count),
                rate(previous.signed, previous.count),
                (improved) =>
                    improved
                        ? {
                              action: `Pelajari ${current.signed.toLocaleString('id-ID')} konversi`,
                              target: ['berhasil', 'current', selection],
                          }
                        : {
                              action: `Tinjau ${current.count.toLocaleString('id-ID')} peluang`,
                              target: ['peluang', 'current', selection],
                          },
            );
        }
    }

    return insights
        .sort(
            (a, b) =>
                Number(a.improved) - Number(b.improved) ||
                Math.abs(b.change) - Math.abs(a.change) ||
                b.current.count - a.current.count,
        )
        .slice(0, 3);
}
