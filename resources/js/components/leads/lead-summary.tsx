import {
    Calculator,
    ChevronRight,
    Handshake,
    UsersRound,
    Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { rupiah } from '@/data/leads';
import { cn } from '@/lib/utils';

export type LeadTotals = {
    count: number;
    stalled: number;
    value: number;
    highest: number;
    estimated: number;
    average: number | null;
    deals: number;
    dealValue: number;
};

const compact = new Intl.NumberFormat('id-ID', {
    notation: 'compact',
    maximumFractionDigits: 2,
});

export function Money({ amount }: { amount: number }) {
    const full = rupiah.format(amount);

    if (amount < 1_000_000) {
        return <span data-numeric>{full}</span>;
    }

    return (
        <span title={full} data-numeric>
            <span aria-hidden>Rp {compact.format(amount)}</span>
            <span className="sr-only">{full}</span>
        </span>
    );
}

export function SummaryGrid({
    label,
    loading,
    children,
}: {
    label: string;
    loading: boolean;
    children: ReactNode;
}) {
    return (
        <section
            aria-label={label}
            aria-live="polite"
            aria-busy={loading}
            className={cn(
                'grid grid-cols-2 gap-2.5 transition-opacity sm:gap-3 @min-[44rem]:grid-cols-4',
                loading && 'opacity-60',
            )}
        >
            {children}
        </section>
    );
}

export function LeadSummary({
    totals,
    closed,
    loading,
}: {
    totals: LeadTotals;
    closed: boolean;
    loading: boolean;
}) {
    const {
        count,
        stalled,
        value,
        highest,
        estimated,
        average,
        deals,
        dealValue,
    } = totals;

    return (
        <SummaryGrid label="Ringkasan lead" loading={loading}>
            <Metric
                label="Jumlah lead"
                icon={UsersRound}
                anchor
                value={count.toLocaleString('id-ID')}
                caption={
                    closed
                        ? 'Tidak lanjut'
                        : count
                          ? `${stalled.toLocaleString('id-ID')} mandek`
                          : 'Lead aktif'
                }
            />
            <Metric
                label="Total estimasi"
                icon={Wallet}
                value={<Money amount={value} />}
                caption={
                    highest ? (
                        <>
                            Tertinggi <Money amount={highest} />
                        </>
                    ) : (
                        'Nilai seluruh lead'
                    )
                }
            />
            <Metric
                label="Rata-rata estimasi"
                icon={Calculator}
                value={average === null ? '—' : <Money amount={average} />}
                caption={
                    estimated
                        ? estimated === count
                            ? `Dari ${estimated.toLocaleString('id-ID')} lead`
                            : `${estimated.toLocaleString('id-ID')} dari ${count.toLocaleString('id-ID')} lead`
                        : 'Belum ada estimasi'
                }
            />
            <Metric
                label="Jumlah Deal"
                icon={Handshake}
                value={deals.toLocaleString('id-ID')}
                caption={
                    deals ? (
                        <>
                            Estimasi <Money amount={dealValue} />
                        </>
                    ) : (
                        'Masih di tahap Deal'
                    )
                }
            />
        </SummaryGrid>
    );
}

export function Metric({
    label,
    icon: Icon,
    anchor = false,
    value,
    caption,
    action,
}: {
    label: string;
    icon: LucideIcon;
    anchor?: boolean;
    value: ReactNode;
    caption: ReactNode;
    action?: { label: string; onClick: () => void };
}) {
    const Element = action ? 'button' : 'div';

    return (
        <Element
            type={action ? 'button' : undefined}
            onClick={action?.onClick}
            title={action?.label}
            className={cn(
                '@container flex min-w-0 flex-col rounded-xl border p-3 sm:p-4',
                action &&
                    'text-left transition-colors hover:border-primary/40 hover:bg-neutral-soft focus-visible:outline-2 focus-visible:outline-primary',
                anchor
                    ? 'border-transparent bg-[linear-gradient(150deg,var(--primary),var(--primary-deep))] text-primary-foreground shadow-teal'
                    : 'border-border bg-card text-card-foreground shadow-lift',
            )}
        >
            <span
                className={cn(
                    'flex items-center justify-between gap-1 text-xs font-semibold @min-[11rem]:text-[0.8438rem]',
                    !anchor && 'text-secondary-foreground',
                )}
            >
                <span
                    className={
                        action
                            ? 'inline-flex items-center gap-1 text-primary-deep'
                            : undefined
                    }
                >
                    {label}
                    {action && (
                        <ChevronRight
                            aria-hidden
                            className="size-3.5 shrink-0"
                        />
                    )}
                </span>
                <span
                    className={cn(
                        'hidden size-7 shrink-0 place-items-center rounded-sm @min-[10rem]:grid',
                        anchor
                            ? 'bg-white/20'
                            : 'bg-primary-soft text-primary-deep',
                    )}
                >
                    <Icon className="size-4" strokeWidth={1.75} aria-hidden />
                </span>
            </span>
            <span
                className="mt-2 text-xl leading-tight font-extrabold tracking-[-0.035em] @min-[9.5rem]:text-2xl @min-[12rem]:text-[1.875rem]"
                data-numeric
            >
                {value}
            </span>
            <span
                className={cn(
                    'mt-1 text-xs font-medium',
                    !anchor && 'text-muted-foreground',
                )}
                data-numeric
            >
                {caption}
            </span>
            {action && <span className="sr-only">{action.label}</span>}
        </Element>
    );
}
