import { useState } from 'react';
import { cn } from '@/lib/utils';

export type LeadMonth = { month: string; value: number };

/** Every column is a full-height target, including months with no leads. */
export function LeadChart({ months }: { months: LeadMonth[] }) {
    const [pinned, setPinned] = useState<number | null>(null);
    const [preview, setPreview] = useState<number | null>(null);
    const latest = months.length - 1;
    const index = preview ?? pinned ?? latest;
    const active = months[index];
    const before = months[index - 1];
    const peak = Math.max(...months.map((item) => item.value), 1);
    const average =
        months.reduce((sum, item) => sum + item.value, 0) / months.length;
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(peak / 2)));
    const step =
        [1, 2, 5, 10].map((n) => n * unit).find((n) => n * 2 >= peak) ?? peak;
    const ceiling = Math.ceil(peak / step) * step;
    const delta =
        before && before.value >= 5
            ? Math.round(((active.value - before.value) / before.value) * 100)
            : null;
    const number = (value: number) =>
        value.toLocaleString('id-ID', { maximumFractionDigits: 1 });

    return (
        <figure
            aria-label="Tren lead 12 bulan"
            className="mt-3 border-t border-border pt-3 @min-[59rem]:mt-0 @min-[59rem]:border-t-0 @min-[59rem]:border-l @min-[59rem]:pt-0 @min-[59rem]:pl-6"
        >
            <figcaption className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                <span className="text-[0.8438rem] font-bold text-secondary-foreground">
                    Tren lead 12 bulan
                </span>
                <span
                    className="inline-flex items-center gap-1.5 text-muted-foreground"
                    data-numeric
                >
                    <span
                        className="w-4 border-t border-dashed border-primary"
                        aria-hidden
                    />
                    Rata-rata {number(average)} / bulan
                </span>
            </figcaption>
            <div
                className="mt-1 flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-muted-foreground"
                data-numeric
            >
                <span className="font-bold text-primary-deep">
                    {active.month} · {number(active.value)} lead
                </span>
                {before && (
                    <span>
                        {delta === null
                            ? `${number(before.value)} pada ${before.month}`
                            : `${delta > 0 ? '+' : ''}${delta}% dari ${before.month}`}
                    </span>
                )}
                {pinned !== null && (
                    <button
                        type="button"
                        className="ml-auto rounded-sm font-bold text-primary-deep hover:underline"
                        onClick={() => {
                            setPinned(null);
                            setPreview(null);
                        }}
                    >
                        Bulan ini
                    </button>
                )}
            </div>
            <div className="mt-4 mb-6 flex h-24 gap-2 text-[0.6875rem] font-semibold text-muted-foreground">
                <div
                    className="flex shrink-0 flex-col justify-between text-right leading-none"
                    aria-hidden
                    data-numeric
                >
                    <span className="-translate-y-1/2">{number(ceiling)}</span>
                    {ceiling > step && <span>{number(step)}</span>}
                    <span className="translate-y-1/2">0</span>
                </div>
                <div className="relative flex min-w-0 flex-1 border-y border-border">
                    {ceiling > step && (
                        <span
                            className="absolute inset-x-0 top-1/2 border-t border-border"
                            aria-hidden
                        />
                    )}
                    <span
                        className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-primary/75"
                        style={{ bottom: `${(average / ceiling) * 100}%` }}
                        aria-hidden
                    />
                    {months.map((item, i) => (
                        <button
                            key={item.month}
                            type="button"
                            aria-label={`${item.month}, ${number(item.value)} lead${i === latest ? ', bulan berjalan' : ''}`}
                            aria-pressed={pinned === i}
                            onKeyDown={(event) => {
                                if (
                                    event.key === 'ArrowLeft' ||
                                    event.key === 'ArrowRight'
                                ) {
                                    event.preventDefault();
                                    const offset =
                                        event.key === 'ArrowLeft' ? -1 : 1;
                                    const bars =
                                        event.currentTarget.parentElement?.querySelectorAll(
                                            'button',
                                        );
                                    bars?.[i + offset]?.focus();
                                }
                            }}
                            onPointerEnter={(event) => {
                                if (event.pointerType === 'mouse') {
                                    setPreview(i);
                                }
                            }}
                            onPointerLeave={() => setPreview(null)}
                            onFocus={(event) => {
                                if (
                                    event.currentTarget.matches(
                                        ':focus-visible',
                                    )
                                ) {
                                    setPreview(i);
                                }
                            }}
                            onBlur={() => setPreview(null)}
                            onClick={() => {
                                setPinned(
                                    pinned === i || i === latest ? null : i,
                                );
                                setPreview(null);
                            }}
                            className={cn(
                                'relative flex min-w-0 flex-1 touch-pan-y items-end justify-center rounded-t-sm transition-colors',
                                index === i && 'text-primary-deep',
                            )}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'absolute inset-y-0 w-3/5 max-w-10 rounded-t-md transition-colors',
                                    index === i
                                        ? 'bg-primary-soft'
                                        : 'bg-neutral-soft/70',
                                )}
                            />
                            {item.value > 0 && (
                                <span
                                    aria-hidden
                                    className={cn(
                                        'absolute z-20 text-[0.6875rem] font-bold text-secondary-foreground',
                                        peak > 99 &&
                                            i !== index &&
                                            'hidden @min-[32rem]:block',
                                    )}
                                    style={{
                                        bottom: `${(item.value / ceiling) * 100}%`,
                                    }}
                                    data-numeric
                                >
                                    {number(item.value)}
                                </span>
                            )}
                            <span
                                className={cn(
                                    'z-10 block w-3/5 max-w-10 rounded-t-md transition-colors',
                                    index === i
                                        ? 'bg-primary'
                                        : 'bg-primary/75',
                                    i === latest &&
                                        item.value > 0 &&
                                        'border-t-2 border-dashed border-card/80',
                                )}
                                style={{
                                    height: `${(item.value / ceiling) * 100}%`,
                                }}
                            />
                            <span
                                className={cn(
                                    'absolute top-full mt-1.5',
                                    i % 2 === 0 && 'hidden @min-[24rem]:block',
                                    i === index && 'font-extrabold',
                                )}
                            >
                                {item.month}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </figure>
    );
}
