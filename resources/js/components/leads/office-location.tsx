import { Check, ChevronDown, LoaderCircle, MapPin, Search } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Field, FormSection } from '@/components/leads/form-field';
import { formatOfficeCoordinates } from '@/components/leads/office-coordinates';
import { OfficeMap } from '@/components/leads/office-map';
import type { useOfficeLocation } from '@/components/leads/use-office-location';
import { Input } from '@/components/ui/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

type Location = ReturnType<typeof useOfficeLocation>;

function LocationResult({ location }: { location: Location }) {
    const { selected, matches, failed, locked, loading } = location;
    const [open, setOpen] = useState(false);

    if (loading) {
        return <span>Mencari lokasi…</span>;
    }

    if (failed) {
        return (
            <span>
                Pencarian belum tersedia. Coba lagi atau tandai langsung di
                peta.
            </span>
        );
    }

    if (!matches) {
        return null;
    }

    if (!matches.length) {
        return (
            <span>
                Lokasi belum ditemukan. Periksa alamat atau tandai di peta.
            </span>
        );
    }

    return (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex min-w-0 flex-1 basis-48 items-start gap-2">
                <MapPin
                    className="size-4 shrink-0 text-primary-deep"
                    aria-hidden
                />
                <div className="min-w-0">
                    <p className="font-bold text-foreground">
                        {locked
                            ? 'Pin sebelumnya dipertahankan'
                            : selected?.kind === 'place'
                              ? 'Lokasi ditemukan'
                              : 'Perkiraan lokasi'}
                    </p>
                    <p className="mt-0.5 wrap-anywhere">
                        {selected?.label ??
                            'Pilih hasil pencarian untuk memindahkan pin.'}
                    </p>
                </div>
            </div>
            {(locked || matches.length > 1) && (
                <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-bold text-primary-deep hover:bg-primary-soft"
                        >
                            {locked ? 'Pilih lokasi' : 'Lokasi lain'}
                            <ChevronDown className="size-4" aria-hidden />
                        </button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="end"
                        className="max-h-72 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto p-1.5"
                    >
                        {matches.map((match) => (
                            <button
                                type="button"
                                key={match.label}
                                aria-pressed={match === selected}
                                className={cn(
                                    'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left text-xs leading-relaxed hover:bg-neutral-soft',
                                    match === selected &&
                                        'bg-primary-soft font-semibold text-primary-deep',
                                )}
                                onClick={() => {
                                    location.select(match);
                                    setOpen(false);
                                }}
                            >
                                {match.label}
                                {match === selected && (
                                    <Check
                                        className="size-4 shrink-0"
                                        aria-hidden
                                    />
                                )}
                            </button>
                        ))}
                    </PopoverContent>
                </Popover>
            )}
        </div>
    );
}

export function OfficeLocation({
    location,
    error,
}: {
    location: Location;
    error?: string;
}) {
    const { address, city, text, point, setManualPoint } = location;
    function onEnter(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();

            if (location.searchable) {
                location.search();
            }
        }
    }

    return (
        <FormSection
            title="Lokasi kantor"
            description="Ketik alamat dan kota untuk mencari lokasi otomatis, atau tandai langsung di peta."
        >
            <Field
                id="address"
                label="Alamat kantor"
                optional
                className="sm:col-span-2"
            >
                <div className="relative">
                    <MapPin
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-primary-deep"
                    />
                    <Input
                        id="address"
                        className="h-11 pr-20 pl-9"
                        value={address}
                        autoComplete="off"
                        onChange={(e) =>
                            location.setField('address', e.target.value)
                        }
                        onKeyDown={onEnter}
                        placeholder="Jl. Ahmad Yani No. 12, Ruko Blok B"
                    />
                    <button
                        type="button"
                        onClick={location.search}
                        disabled={!location.searchable}
                        className="absolute top-1 right-1 inline-flex h-9 items-center gap-1.5 rounded-sm bg-primary-soft px-3 text-xs font-bold text-primary-deep hover:bg-primary/15 disabled:opacity-60"
                    >
                        {location.loading ? (
                            <LoaderCircle
                                aria-hidden
                                className="size-4 motion-safe:animate-spin"
                            />
                        ) : (
                            <Search aria-hidden className="size-4" />
                        )}
                        Cari
                    </button>
                </div>
            </Field>
            <Field id="city" label="Kota" optional>
                <Input
                    id="city"
                    value={city}
                    onChange={(e) => location.setField('city', e.target.value)}
                    onKeyDown={onEnter}
                    placeholder="Samarinda"
                />
            </Field>
            <Field
                id="office-coordinates"
                label="Koordinat kantor"
                optional
                error={error}
            >
                <Input
                    id="office-coordinates"
                    value={text}
                    onChange={(e) => setManualPoint(e.target.value, true)}
                    onBlur={() => location.setTouched(true)}
                    placeholder="-0.5022, 117.1536"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={!!error}
                    aria-describedby={
                        error ? 'office-coordinates-error' : undefined
                    }
                />
            </Field>
            <div className="min-w-0 space-y-3 sm:col-span-2">
                <div
                    role="status"
                    className="text-xs leading-relaxed text-muted-foreground empty:hidden"
                >
                    <LocationResult location={location} />
                </div>
                <OfficeMap
                    point={point}
                    recenter={location.recenter}
                    precision={location.precision}
                    onChange={(next) =>
                        setManualPoint(formatOfficeCoordinates(next), false)
                    }
                />
            </div>
        </FormSection>
    );
}
