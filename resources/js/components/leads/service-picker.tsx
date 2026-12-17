import {
    Calculator,
    Check,
    ChevronDown,
    PencilLine,
    Plus,
    Megaphone,
    MonitorCog,
    Scale,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId, useRef } from 'react';
import type {
    ServiceGroup,
    ServiceInput,
} from '@/components/leads/service-selection';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { ServiceChoices } from '@/data/leads';
import { cn } from '@/lib/utils';

const icons: Record<string, LucideIcon> = {
    Legal: Scale,
    'Digital Marketing': Megaphone,
    'Sistem Digital': MonitorCog,
    Pajak: Calculator,
};

type Props = {
    catalog: ServiceChoices;
    groups: ServiceGroup[];
    onChange: (main: string, input: ServiceInput | null) => void;
    legacy?: string;
    error?: string;
};

export function ServicePicker({
    catalog,
    groups,
    onChange,
    legacy,
    error,
}: Props) {
    const mains = Object.keys(catalog);
    const picked = groups.map(({ main }) => main);

    return (
        <div className="@container min-w-0 space-y-4 sm:col-span-2">
            <fieldset
                id="service"
                aria-invalid={!!error}
                aria-describedby={error ? 'service-error' : undefined}
            >
                <legend className="w-full text-[0.8438rem] font-bold text-secondary-foreground">
                    <span className="flex items-center justify-between gap-3">
                        Layanan utama
                        <span
                            className="text-xs font-medium text-muted-foreground"
                            aria-live="polite"
                        >
                            {picked.length} dari {mains.length} dipilih
                        </span>
                    </span>
                </legend>
                <div className="mt-2 grid gap-2 @min-[24rem]:grid-cols-2">
                    {mains.map((main) => {
                        const Icon = icons[main];
                        const checked = picked.includes(main);

                        return (
                            <label
                                key={main}
                                className={cn(
                                    'flex min-h-12 cursor-pointer items-center gap-2.5 rounded-md border px-3 text-[0.8438rem] font-semibold transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring',
                                    checked
                                        ? 'border-primary/60 bg-primary-soft text-primary-deep'
                                        : 'border-input hover:bg-neutral-soft',
                                    error && 'border-destructive',
                                )}
                            >
                                {Icon && (
                                    <Icon
                                        aria-hidden
                                        className={cn(
                                            'size-[1.125rem] shrink-0',
                                            !checked && 'text-muted-foreground',
                                        )}
                                        strokeWidth={1.75}
                                    />
                                )}
                                <span className="flex-1">{main}</span>
                                <Checkbox
                                    aria-label={main}
                                    checked={checked}
                                    onCheckedChange={() =>
                                        onChange(
                                            main,
                                            checked
                                                ? null
                                                : { items: [], text: '' },
                                        )
                                    }
                                />
                            </label>
                        );
                    })}
                </div>
                {error && (
                    <p
                        role="alert"
                        id="service-error"
                        className="mt-2 text-xs font-semibold text-destructive"
                    >
                        {error}
                    </p>
                )}
                {legacy && (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        Layanan lama <strong>{legacy}</strong>{' '}
                        {picked.length
                            ? 'akan diganti setelah disimpan.'
                            : 'tetap tersimpan sampai kamu memilih layanan baru.'}
                    </p>
                )}
            </fieldset>

            {groups.map((group) => (
                <SubservicePicker
                    key={group.main}
                    group={group}
                    options={catalog[group.main]}
                    onChange={(input) => onChange(group.main, input)}
                />
            ))}
        </div>
    );
}

function SubservicePicker({
    group,
    options,
    onChange,
}: {
    group: ServiceGroup;
    options: string[];
    onChange: (input: ServiceInput) => void;
}) {
    const { main, items, text, subservices, canAdd, duplicate, error } = group;
    const field = useRef<HTMLInputElement>(null);
    const hintId = useId();
    const labels = [...new Set([...options, ...items])];

    function toggle(label: string) {
        const checked = items.includes(label);
        onChange({
            items: checked
                ? items.filter((item) => item !== label)
                : [...items, label],
            text: label === group.matchingLabel ? '' : text,
        });
    }

    function add() {
        if (!canAdd) {
            return;
        }

        onChange({ items: subservices, text: '' });
        field.current?.focus();
    }

    return (
        <details className="group/service min-w-0 border-t border-border" open>
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 py-2 text-[0.8438rem] font-bold text-foreground hover:text-primary-deep focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                    Sublayanan {main}
                    {subservices.length > 0 && (
                        <span className="mt-0.5 block truncate text-xs font-medium text-muted-foreground group-open/service:hidden">
                            {subservices.join(', ')}
                        </span>
                    )}
                </span>
                <span
                    aria-live="polite"
                    className={cn(
                        'shrink-0 text-xs font-medium text-muted-foreground',
                        subservices.length > 0 &&
                            'font-semibold text-primary-deep',
                        error && 'text-destructive',
                    )}
                >
                    {error
                        ? 'Periksa isian'
                        : subservices.length
                          ? `${subservices.length} dipilih`
                          : 'Opsional'}
                </span>
                <ChevronDown
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open/service:rotate-180 motion-reduce:transition-none"
                />
            </summary>
            <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={`Pilihan sublayanan ${main}`}
            >
                {labels.map((label) => {
                    const checked = items.includes(label);
                    const Mark = checked ? Check : Plus;

                    return (
                        <button
                            key={label}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => toggle(label)}
                            className={cn(
                                'inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-[0.8125rem] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card md:min-h-9',
                                checked
                                    ? 'border-primary/45 bg-primary-soft text-primary-deep hover:border-primary'
                                    : 'border-input text-secondary-foreground hover:border-primary/50 hover:bg-neutral-soft',
                            )}
                        >
                            <Mark
                                aria-hidden
                                className={cn(
                                    'size-3.5 shrink-0',
                                    !checked && 'text-muted-foreground',
                                )}
                                strokeWidth={checked ? 2.5 : 1.75}
                            />
                            <span className="min-w-0 wrap-anywhere">
                                {label}
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="mt-3 flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                    <PencilLine
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3 hidden size-4 -translate-y-1/2 text-muted-foreground @min-[19rem]:block"
                        strokeWidth={1.75}
                    />
                    <Input
                        ref={field}
                        data-subservice
                        aria-label={`Sublayanan lain untuk ${main}`}
                        value={text}
                        placeholder="Ketik sublayanan lain"
                        autoComplete="off"
                        enterKeyHint="done"
                        aria-invalid={!!error}
                        aria-describedby={
                            error || duplicate ? hintId : undefined
                        }
                        onChange={(event) =>
                            onChange({ items, text: event.target.value })
                        }
                        onKeyDown={(event) => {
                            if (event.nativeEvent.isComposing) {
                                return;
                            }

                            if (event.key === 'Enter') {
                                event.preventDefault();
                                add();
                            } else if (event.key === 'Escape') {
                                onChange({ items, text: '' });
                            }
                        }}
                        className="h-10 scroll-mb-24 bg-neutral-soft/50 shadow-none placeholder:text-sm md:h-9 @min-[19rem]:pl-9"
                    />
                </div>
                <Button
                    type="button"
                    variant="secondary"
                    disabled={!canAdd}
                    aria-label={`Tambah sublayanan ${main}`}
                    className="h-10 gap-1 bg-primary-soft px-3 text-[0.8125rem] font-bold text-primary-deep hover:bg-primary hover:text-primary-foreground disabled:bg-neutral-soft disabled:text-muted-foreground disabled:opacity-100 md:h-9"
                    onClick={add}
                >
                    <Plus aria-hidden className="size-4" />
                    Tambah
                </Button>
            </div>
            {(error || duplicate) && (
                <p
                    id={hintId}
                    role="status"
                    className={cn(
                        'mt-1.5 text-xs font-medium',
                        error ? 'text-destructive' : 'text-muted-foreground',
                    )}
                >
                    {error || 'Sublayanan ini sudah dipilih.'}
                </p>
            )}
        </details>
    );
}
