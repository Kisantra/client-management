type Totals = { count: number; value: number };
type Summary = Totals & { leads: number; rate: number | null };
export const dimensions = {
    tahap: 'Tahap',
    channel: 'Channel',
    pj: 'PJ',
    layanan: 'Layanan',
};
export const recoveryLabels = {
    'jatuh-tempo': 'Sudah waktunya',
    terjadwal: 'Terjadwal',
    'tanpa-jadwal': 'Tanpa jadwal',
};
export type RecoveryGroup = keyof typeof recoveryLabels;

export function revisitTiming(date: string | null, today: string) {
    if (!date) {
        return recoveryLabels['tanpa-jadwal'];
    }

    // Both inputs are WITA calendar dates, independent of the browser timezone.
    const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;

    if (days < 0) {
        return 'Lewat ' + -days + ' hari';
    }

    if (days > 0) {
        return days === 1 ? 'Besok' : days + ' hari lagi';
    }

    return 'Hari ini';
}

export type LossDimension = keyof typeof dimensions;
export type LossOrder = 'count' | 'rate';
export type LossGroup = {
    key: string;
    label: string;
    current: (Totals & { leads: number; rate: number }) | null;
    previous: (Totals & { leads: number; rate: number }) | null;
};

export type LossMetric = keyof Totals;
export type Losses = {
    current: Summary;
    previous: Summary;
    recovery: Record<RecoveryGroup, Totals>;
    groups: Record<LossDimension, LossGroup[]>;
    reasons: {
        key: string;
        label: string;
        current: Totals;
        previous: Totals;
    }[];
};

function share(part: number, total: number) {
    return total ? (100 * part) / total : null;
}

/** The rate uses arrivals. Each bar uses the losses in its own period. */
export function rankLosses(data: Losses, metric: LossMetric) {
    return data.reasons
        .map((row) => ({
            ...row,
            currentShare: share(row.current[metric], data.current[metric]),
            previousShare: share(row.previous[metric], data.previous[metric]),
        }))
        .sort(
            (a, b) =>
                b.current[metric] - a.current[metric] ||
                b.previous[metric] - a.previous[metric] ||
                a.label.localeCompare(b.label, 'id'),
        );
}

export function rankLossGroups(groups: LossGroup[], order: LossOrder) {
    const ranked = [...groups].sort(
        (a, b) =>
            (b.current?.[order] ?? -1) - (a.current?.[order] ?? -1) ||
            (b.current?.count ?? 0) - (a.current?.count ?? 0) ||
            (b.current?.leads ?? 0) - (a.current?.leads ?? 0) ||
            (b.previous?.[order] ?? -1) - (a.previous?.[order] ?? -1) ||
            a.label.localeCompare(b.label, 'id'),
    );
    // Counts share one scale across both windows. Rates always use 0–100%.
    const scale =
        order === 'rate'
            ? 100
            : ranked.reduce(
                  (max, row) =>
                      Math.max(
                          max,
                          row.current?.count ?? 0,
                          row.previous?.count ?? 0,
                      ),
                  1,
              );

    return { ranked, scale };
}
