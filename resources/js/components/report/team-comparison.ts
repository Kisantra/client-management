type Sample = {
    total: number;
    done: number;
    overdue: number;
    rate: number;
};

export type TeamRow = {
    name: string;
    current: Sample | null;
    previous: Sample | null;
};

export type TeamData = {
    conversion: TeamRow[];
    followUps: TeamRow[];
};

function combine(rows: TeamRow[], side: 'current' | 'previous'): Sample | null {
    let total = 0;
    let done = 0;
    let overdue = 0;

    for (const row of rows) {
        const sample = row[side];

        if (sample) {
            total += sample.total;
            done += sample.done;
            overdue += sample.overdue;
        }
    }

    // Weight each lead or scheduled task equally, regardless of its owner's volume.
    return total
        ? {
              total,
              done,
              overdue,
              rate: Math.round((10000 * done) / total) / 100,
          }
        : null;
}

export function compareTeam(rows: TeamRow[]) {
    const ranked = [...rows].sort(
        (a, b) =>
            (b.current?.rate ?? -1) - (a.current?.rate ?? -1) ||
            (b.current?.total ?? 0) - (a.current?.total ?? 0) ||
            a.name.localeCompare(b.name, 'id'),
    );
    const overall = {
        name: 'Semua PJ',
        current: combine(rows, 'current'),
        previous: combine(rows, 'previous'),
    };

    return { ranked, overall };
}
