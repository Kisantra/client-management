import type {
    RecoveryGroupRow,
    Side,
} from '@/components/report/recovery-comparison';

export type ActivityTotals = {
    due: number;
    onTime: number;
    pending: number;
    rate: number | null;
    attempts: number;
    answered: number;
    responseRate: number | null;
};

export type ActivityOwner = { name: string } & Record<
    Side,
    ActivityTotals | null
>;
export type OwnerOrder = 'pending' | 'compliance' | 'response' | 'conversion';

function sample(count: number, total: number, rate: number | null) {
    return total ? { count, total, rate } : null;
}

function measures(
    activity: ActivityTotals | null,
    closures: RecoveryGroupRow[Side],
) {
    return {
        pending: activity?.due ? activity.pending : null,
        compliance:
            activity && sample(activity.onTime, activity.due, activity.rate),
        response:
            activity &&
            sample(activity.answered, activity.attempts, activity.responseRate),
        conversion:
            closures && sample(closures.signed, closures.count, closures.rate),
    };
}

export type OwnerComparison = { name: string } & Record<
    Side,
    ReturnType<typeof measures>
>;

// Closures, appointments and attempts can each belong to different people.
// Join by the recorded name, never by the position in either ranked list.
export function rankRecoveryOwners(
    activities: ActivityOwner[],
    closures: RecoveryGroupRow[],
    order: OwnerOrder,
): OwnerComparison[] {
    const work = new Map(activities.map((row) => [row.name, row]));
    const leads = new Map(closures.map((row) => [row.name, row]));
    const names = new Set([...work.keys(), ...leads.keys()]);
    const rows = Array.from(names, (name) => ({
        name,
        current: measures(
            work.get(name)?.current ?? null,
            leads.get(name)?.current ?? null,
        ),
        previous: measures(
            work.get(name)?.previous ?? null,
            leads.get(name)?.previous ?? null,
        ),
    }));
    const score = ({ current }: OwnerComparison) =>
        order === 'pending'
            ? (current.pending ?? -1)
            : (current[order]?.rate ?? -1);
    const volume = ({ current }: OwnerComparison) =>
        current[order === 'pending' ? 'compliance' : order]?.total ?? 0;
    const active = ({ current }: OwnerComparison) =>
        Number(
            !!(current.compliance || current.response || current.conversion),
        );

    return rows.sort(
        (a, b) =>
            score(b) - score(a) ||
            volume(b) - volume(a) ||
            active(b) - active(a) ||
            a.name.localeCompare(b.name, 'id'),
    );
}
