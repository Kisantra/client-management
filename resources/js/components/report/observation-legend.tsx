import { asDate } from '@/data/leads';
const date = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

type Period = { label: string; end: string };
function observation(period: Period, until: string, basis: string) {
    const cutoff =
        until === period.end
            ? ''
            : ' · diamati hingga ' + date.format(asDate(until));

    return basis + ' ' + period.label + cutoff;
}

export type Observation = {
    period: Period;
    previous: Period;
    today: string;
    previousUntil: string;
};

export function ObservationLegend({
    period,
    previous,
    today,
    previousUntil,
    basis = 'Masuk',
}: Observation & { basis?: 'Masuk' | 'Ditutup' | 'Periode' }) {
    return (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
                <span
                    className="h-1.5 w-4 shrink-0 rounded-full bg-primary"
                    aria-hidden
                />
                {observation(period, today, basis)}
            </span>
            <span className="inline-flex items-center gap-1.5">
                <span
                    className="h-3 w-0.5 shrink-0 bg-secondary-foreground"
                    aria-hidden
                />
                {observation(previous, previousUntil, basis)}
            </span>
            <span className="ml-auto hidden @min-[55rem]:block print:invisible">
                Pilih angka untuk melihat lead
            </span>
        </div>
    );
}
