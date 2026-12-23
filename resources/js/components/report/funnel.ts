export type FunnelStage = {
    key: string;
    label: string;
    count: number;
    share: number;
    dropped: number | null;
    active: number;
    closed: number;
    stalled: number;
    threshold: number | null;
};

// A gap is an arrival that hasn't crossed the next step. Only an explicit
// closure represents a loss. Keep every joint maximum instead of breaking ties.
export function funnelAnalysis(stages: FunnelStage[]) {
    const steps = stages.map((stage, i) => {
        const next = stages[i + 1];

        return {
            stage,
            next,
            gap: next?.dropped ?? null,
            rate: next && stage.count ? (100 * next.count) / stage.count : null,
        };
    });
    const largestGap = Math.max(0, ...steps.map((step) => step.gap ?? 0));
    const peaks = (field: 'closed' | 'stalled') => {
        const max = Math.max(0, ...stages.map((stage) => stage[field]));

        return stages.filter((stage) => max > 0 && stage[field] === max);
    };

    return {
        steps,
        largestGap,
        closed: peaks('closed'),
        stalled: peaks('stalled'),
    };
}

export type Funnel = ReturnType<typeof funnelAnalysis>;
