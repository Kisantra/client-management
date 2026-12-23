import { useForm } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Target, X } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { nf } from '@/components/report/report-section';
import type {
    MonthTargets,
    ReportTargets,
} from '@/components/report/target-progress';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { asDate } from '@/data/leads';
import { cn } from '@/lib/utils';
import { targets as updateTargets } from '@/routes/report';

const sections = [
    {
        label: 'Leads',
        fields: [
            ['leads', 'Lead masuk'],
            ['signed', 'Deal & Client Aktif'],
            ['conversion', 'Conversion Rate'],
            ['value', 'Estimasi nilai'],
        ],
    },
    {
        label: 'Konten',
        fields: [
            ['published', 'Konten tayang'],
            ['on_time', 'Ketepatan jadwal'],
        ],
    },
] as const;

const monthFormat = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
});

function values(month: string, goals?: MonthTargets) {
    return {
        month,
        revision: goals?.revision ?? 0,
        leads: goals?.leads?.toString() ?? '',
        signed: goals?.signed?.toString() ?? '',
        conversion: goals?.conversion?.toString().replace('.', ',') ?? '',
        value: goals?.value ? nf.format(goals.value) : '',
        published: goals?.published?.toString() ?? '',
        on_time: goals?.on_time?.toString().replace('.', ',') ?? '',
    };
}

function TargetField({
    metric,
    label,
    value,
    error,
    onChange,
}: {
    metric: Exclude<keyof MonthTargets, 'revision'>;
    label: string;
    value: string;
    error?: string;
    onChange: (value: string) => void;
}) {
    const rate = metric === 'conversion' || metric === 'on_time';
    const money = metric === 'value';
    const id = 'target-' + metric;

    return (
        <div
            className={cn(
                'grid min-w-0 grid-cols-[0.9fr_1.1fr] items-center gap-x-2 gap-y-1.5 sm:grid-cols-1',
                money && 'max-[370px]:grid-cols-1',
                money && value.length > 11 && 'max-sm:grid-cols-1',
            )}
        >
            <label
                htmlFor={id}
                className="text-[0.8438rem] leading-snug font-semibold text-secondary-foreground"
            >
                {label}
                {money && <span className="sr-only"> dalam rupiah</span>}
                {rate && <span className="sr-only"> dalam persen</span>}
            </label>
            <div className="relative">
                {money && (
                    <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                    >
                        Rp
                    </span>
                )}
                <Input
                    id={id}
                    type="text"
                    inputMode={rate ? 'decimal' : 'numeric'}
                    autoComplete="off"
                    placeholder="—"
                    className={cn(
                        'h-10 bg-card text-right font-semibold tabular-nums shadow-none',
                        money && 'pl-9',
                        rate && 'pr-8',
                    )}
                    value={value}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? id + '-error' : undefined}
                    onChange={(event) => onChange(event.target.value)}
                    onBlur={() => {
                        if (money && /^\d{1,15}$/.test(value)) {
                            onChange(nf.format(Number(value)));
                        }
                    }}
                />
                {rate && (
                    <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
                    >
                        %
                    </span>
                )}
            </div>
            <InputError
                id={id + '-error'}
                message={error}
                className="col-span-full text-xs text-destructive"
            />
        </div>
    );
}

export function TargetEditor({ targets }: { targets: ReportTargets }) {
    const [open, setOpen] = useState(false);
    const form = useForm(values(targets.month, targets.months[targets.month]));
    const { data, processing, isDirty, errors } = form;
    const monthDate = asDate(data.month + '-01');

    const choose = (month: string) => {
        const initial = values(month, targets.months[month]);
        form.setDefaults(initial);
        form.setData(initial);
        form.clearErrors();
    };
    const move = (step: number) => {
        const next = asDate(data.month + '-01');
        next.setMonth(next.getMonth() + step);
        choose(
            next.getFullYear() +
                '-' +
                String(next.getMonth() + 1).padStart(2, '0'),
        );
    };

    const submit = () => {
        form.transform((fields) => ({
            ...fields,
            // Only strip valid thousands separators, so 1.5 never becomes 15.
            value: /^\d{1,3}(\.\d{3})+$/.test(fields.value)
                ? fields.value.replaceAll('.', '')
                : fields.value,
            conversion: fields.conversion.replace(',', '.'),
            on_time: fields.on_time.replace(',', '.'),
        }));
        form.put(updateTargets.url(), {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
            onError: () =>
                requestAnimationFrame(() =>
                    document
                        .querySelector<HTMLInputElement>(
                            '[data-target-form] input[aria-invalid=true]',
                        )
                        ?.focus(),
                ),
        });
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (processing) {
                    return;
                }

                if (next) {
                    choose(targets.month);
                }

                setOpen(next);
            }}
        >
            <DialogTrigger asChild>
                <button
                    type="button"
                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-xs font-bold text-primary-deep outline-offset-2 hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary"
                    aria-label="Atur target bulanan"
                >
                    <Target className="size-4" aria-hidden />
                    <span>
                        Target<span className="max-sm:hidden"> bulanan</span>
                    </span>
                </button>
            </DialogTrigger>
            <DialogContent
                showCloseButton={false}
                className="flex max-h-[calc(100dvh-1.5rem)] flex-col gap-0 overflow-hidden rounded-[18px] bg-card p-0 sm:max-w-[34rem] sm:p-0"
            >
                <div className="flex items-start justify-between gap-3 px-4 pt-5 pb-4 sm:px-6">
                    <div>
                        <DialogTitle className="text-xl font-extrabold tracking-[-0.025em]">
                            Target bulanan
                        </DialogTitle>
                        <DialogDescription className="mt-1 text-xs sm:text-[0.8438rem]">
                            Kosongkan kolom jika metrik tidak memiliki target.
                        </DialogDescription>
                    </div>
                    <button
                        type="button"
                        aria-label="Tutup pengaturan target"
                        disabled={processing}
                        onClick={() => setOpen(false)}
                        className="grid size-9 shrink-0 place-items-center rounded-lg bg-neutral-soft text-secondary-foreground hover:bg-primary-soft"
                    >
                        <X aria-hidden className="size-4" />
                    </button>
                </div>
                <form
                    data-target-form
                    className="flex min-h-0 flex-col"
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (isDirty && !processing) {
                            submit();
                        }
                    }}
                >
                    <div className="space-y-4 overflow-y-auto overscroll-contain px-4 pb-5 sm:px-6">
                        <div className="flex items-center justify-between rounded-xl bg-primary-soft p-1 text-primary-deep">
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="hover:bg-card"
                                disabled={
                                    processing ||
                                    isDirty ||
                                    data.month === '1000-01'
                                }
                                aria-label="Target bulan sebelumnya"
                                onClick={() => move(-1)}
                            >
                                <ChevronLeft />
                            </Button>
                            <strong aria-live="polite" className="text-sm">
                                {monthFormat.format(monthDate)}
                            </strong>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="hover:bg-card"
                                disabled={
                                    processing ||
                                    isDirty ||
                                    data.month === '9999-12'
                                }
                                aria-label="Target bulan berikutnya"
                                onClick={() => move(1)}
                            >
                                <ChevronRight />
                            </Button>
                        </div>
                        {sections.map(({ label, fields }) => (
                            <fieldset
                                key={label}
                                className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-x-4"
                                disabled={processing}
                            >
                                <legend className="mb-2.5 text-base font-bold tracking-[-0.015em]">
                                    {label}
                                </legend>
                                {fields.map(([key, text]) => (
                                    <TargetField
                                        key={key}
                                        metric={key}
                                        label={text}
                                        value={data[key]}
                                        error={errors[key]}
                                        onChange={(input) => {
                                            form.setData(key, input);
                                            form.clearErrors(key);
                                        }}
                                    />
                                ))}
                            </fieldset>
                        ))}
                        <p className="text-xs leading-relaxed text-muted-foreground">
                            Konten tepat waktu jika tayang pada atau sebelum
                            tanggal terjadwal. Penilaian mencakup konten dengan
                            tanggal tayang tercatat dan konten yang lewat
                            tenggat tetapi belum tayang.
                        </p>
                        {!targets.eligible && (
                            <p className="text-xs text-secondary-foreground">
                                Progres tampil untuk rentang sejak tanggal 1
                                dalam satu bulan.
                            </p>
                        )}
                        {(errors.month || errors.revision) && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {errors.month || errors.revision}
                            </p>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-2 border-t px-4 py-3 sm:px-6 sm:py-4">
                        {isDirty && (
                            <button
                                type="button"
                                disabled={processing}
                                className="mr-auto text-xs font-semibold text-primary-deep hover:underline"
                                onClick={() => choose(data.month)}
                            >
                                Urungkan
                            </button>
                        )}
                        <Button
                            type="button"
                            disabled={processing}
                            variant="ghost"
                            onClick={() => setOpen(false)}
                        >
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            className="font-bold"
                            disabled={!isDirty || processing}
                        >
                            {processing ? 'Menyimpan…' : 'Simpan target'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
