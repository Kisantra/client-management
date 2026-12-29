export type ChannelSample = {
    leads: number;
    converted: number;
    conversion: number;
    median: number | null;
    value: number;
};

export type ChannelResult = {
    key: string;
    label: string;
    current: ChannelSample | null;
    previous: ChannelSample | null;
};

export type ChannelMetric = 'conversion' | 'median' | 'value';

export function compareChannels(rows: ChannelResult[], metric: ChannelMetric) {
    const longest =
        metric === 'conversion'
            ? 100
            : Math.max(
                  1,
                  ...rows.flatMap((row) => [
                      row.current?.[metric] ?? 0,
                      row.previous?.[metric] ?? 0,
                  ]),
              );
    const ranked = [...rows].sort((a, b) => {
        const left = a.current?.[metric];
        const right = b.current?.[metric];

        if (left != null && right != null && left !== right) {
            return metric === 'median' ? left - right : right - left;
        }

        if (left == null && right != null) {
            return 1;
        }

        if (left != null && right == null) {
            return -1;
        }

        return (
            (b.current?.converted ?? 0) - (a.current?.converted ?? 0) ||
            (b.current?.leads ?? 0) - (a.current?.leads ?? 0) ||
            a.key.localeCompare(b.key, 'id')
        );
    });

    return { ranked, longest };
}

export function channelChange(row: ChannelResult, metric: ChannelMetric) {
    const current = row.current?.[metric];
    const previous = row.previous?.[metric];

    if (current == null || previous == null) {
        return null;
    }

    const difference = Math.round((current - previous) * 100) / 100;
    const sample = metric === 'conversion' ? 'leads' : 'converted';
    const small =
        Math.min(row.current?.[sample] ?? 0, row.previous?.[sample] ?? 0) < 5;

    return {
        difference,
        small,
        improved: metric === 'median' ? difference < 0 : difference > 0,
    };
}
