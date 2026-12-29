import { router } from '@inertiajs/react';
import { useState } from 'react';
import type {
    RecoveryFormProps,
    RecoveryTarget,
} from '@/components/leads/recovery-form';
import { date } from '@/components/report/detail-ledger';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dateAfter } from '@/data/leads';
import { useFollowUpPlan } from '@/hooks/use-pipeline';
import { leadStatusChanged } from '@/lib/lead-refresh';
import { contact } from '@/routes/leads/closure';

const steps = [
    ['record', 'Simpan saja'],
    ['revisit', 'Hubungi lagi'],
    ['reopen', 'Buka kembali'],
] as const;

type Step = (typeof steps)[number][0] | 'decline';
const field = 'grid min-w-0 gap-1 text-[0.8438rem] font-bold sm:gap-1.5';
const pair =
    'grid min-w-0 items-end gap-2 sm:gap-3 min-[440px]:grid-cols-[1fr_1.25fr]';
const labels = {
    record: 'Simpan hasil',
    revisit: 'Simpan & jadwalkan',
    reopen: 'Simpan & buka kembali',
    followup: 'Buka & jadwalkan',
    decline: 'Akhiri recovery',
};

function Method({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (via: string) => void;
}) {
    const { followUpVia } = useFollowUpPlan();

    return (
        <div className={field}>
            {label}
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger
                    className="w-full min-w-0 bg-card font-normal"
                    aria-label={label}
                >
                    <SelectValue placeholder="Pilih cara" />
                </SelectTrigger>
                <SelectContent>
                    {followUpVia.map((method) => (
                        <SelectItem key={method} value={method}>
                            {method}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}

export function RecoveryContact({
    row,
    today,
    refreshed,
    cancel,
    saving,
    setSaving,
}: RecoveryFormProps & {
    row: RecoveryTarget;
    cancel: () => void;
    saving: boolean;
    setSaving: (value: boolean) => void;
}) {
    const { outcomes } = useFollowUpPlan();
    const [via, setVia] = useState('');
    const [outcome, setOutcome] = useState('');
    const [note, setNote] = useState('');
    const [step, setStep] = useState<Step>('record');
    const [followUp, setFollowUp] = useState(false);
    const [nextVia, setNextVia] = useState('');
    const [day, setDay] = useState('');
    const [error, setError] = useState('');
    const [stale, setStale] = useState(false);
    const action = step === 'reopen' && followUp ? 'followup' : step;
    const missed = outcome === 'tidak_ada_jawaban';
    const needsDate = action === 'revisit' || action === 'followup';
    const min = action === 'revisit' ? dateAfter(today, 1) : today;
    const dateError =
        !needsDate || !day
            ? ''
            : day < min
              ? 'Pilih ' + date(min) + ' atau setelahnya.'
              : action === 'revisit' && day === row.revisitOn
                ? 'Pilih tanggal yang berbeda dari jadwal sebelumnya.'
                : '';
    const ready =
        !!via &&
        !!outcome &&
        (!needsDate || (!!day && !dateError)) &&
        !saving &&
        !stale;

    function choose(result: string) {
        const days = outcomes[result].days;
        setOutcome(result);
        setError('');
        setFollowUp(false);
        setNextVia('');
        setDay(days === null ? '' : dateAfter(today, days));
        setStep(
            result === 'ditolak'
                ? 'decline'
                : ['tertarik', 'minta_penawaran'].includes(result)
                  ? 'reopen'
                  : result === 'lainnya'
                    ? 'record'
                    : 'revisit',
        );
    }

    function submit() {
        if (!ready) {
            return;
        }

        setSaving(true);
        setError('');
        router.post(
            contact.url(row.id),
            {
                event_id: row.eventId,
                via,
                outcome,
                result_note: note.trim(),
                action,
                ...(action === 'revisit' ? { revisit_on: day } : {}),
                ...(action === 'followup'
                    ? { next_on: day, next_via: nextVia || via }
                    : {}),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    leadStatusChanged(row.id);
                    refreshed(
                        action === 'record'
                            ? 'contacted'
                            : action === 'revisit'
                              ? 'scheduled'
                              : action === 'reopen'
                                ? 'reopened'
                                : 'removed',
                    );
                },
                onError: (errors) => {
                    setStale(!!errors.previous);
                    setError(
                        errors.previous ||
                            Object.values(errors)[0] ||
                            'Gagal menyimpan hasil. Periksa data dan coba lagi.',
                    );
                },
                onNetworkError: () => {
                    setStale(true);
                    setError(
                        'Koneksi terputus. Muat ulang untuk memeriksa hasil sebelum mencoba lagi.',
                    );

                    return false;
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <form
            className="grid min-w-0 gap-3 sm:gap-4"
            onSubmit={(event) => {
                event.preventDefault();
                submit();
            }}
        >
            <fieldset
                disabled={saving || stale}
                className="grid min-w-0 gap-2 sm:gap-3"
                onChange={() => {
                    if (!stale) {
                        setError('');
                    }
                }}
            >
                <div className={pair}>
                    <Method
                        label="Cara menghubungi"
                        value={via}
                        onChange={setVia}
                    />
                    <div className={field}>
                        Hasil kontak
                        <Select value={outcome} onValueChange={choose}>
                            <SelectTrigger
                                className="w-full min-w-0 bg-card font-normal"
                                aria-label="Hasil kontak"
                            >
                                <SelectValue placeholder="Pilih hasil" />
                            </SelectTrigger>
                            <SelectContent>
                                {Object.entries(outcomes).map(
                                    ([key, result]) => (
                                        <SelectItem key={key} value={key}>
                                            {result.label}
                                        </SelectItem>
                                    ),
                                )}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <label className={field}>
                    <span>
                        Catatan{' '}
                        <span className="font-normal text-muted-foreground">
                            (opsional)
                        </span>
                    </span>
                    <Textarea
                        aria-label="Catatan"
                        className="max-h-32 min-h-14 resize-y bg-card font-normal max-sm:text-sm sm:min-h-16"
                        maxLength={500}
                        rows={2}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        placeholder="Ringkasan untuk tim"
                    />
                </label>
                {outcome && (
                    <div className="grid min-w-0 gap-2 border-t pt-2 sm:gap-3 sm:pt-3">
                        {step === 'decline' ? (
                            <p className="text-sm text-secondary-foreground">
                                Lead tetap di arsip dengan alasan{' '}
                                <strong>Ditolak</strong>.
                                {row.revisitOn &&
                                    ' Jadwal dan pengingat recovery akan dihentikan.'}
                            </p>
                        ) : missed ? (
                            <p className="text-[0.8438rem] text-secondary-foreground">
                                Jadwalkan percobaan berikutnya. Kontak terakhir
                                tidak berubah.
                            </p>
                        ) : (
                            <fieldset className="grid min-w-0 gap-1.5">
                                <legend className="mb-1.5 text-[0.8438rem] font-bold">
                                    Langkah berikutnya
                                </legend>
                                <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-soft p-1">
                                    {steps.map(([key, label]) => (
                                        <label
                                            key={key}
                                            className="relative flex min-h-9 cursor-pointer items-center justify-center rounded-md px-1 text-center text-xs leading-tight font-semibold text-secondary-foreground has-checked:bg-card has-checked:font-bold has-checked:text-primary-deep has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-primary"
                                        >
                                            <input
                                                type="radio"
                                                name="recovery-step"
                                                checked={step === key}
                                                className="sr-only"
                                                onChange={() => setStep(key)}
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        )}
                        {step === 'record' && (
                            <p className="text-xs text-secondary-foreground">
                                {row.revisitOn
                                    ? 'Lead tetap di arsip. Pengingat untuk jadwal ini berhenti.'
                                    : 'Lead tetap di arsip tanpa jadwal baru.'}
                            </p>
                        )}
                        {step === 'reopen' && (
                            <div className="grid gap-1 sm:gap-2">
                                <p className="text-xs text-secondary-foreground">
                                    {row.revisitOn
                                        ? 'Lead kembali ke tahap terakhir dan jadwal arsip dihapus.'
                                        : 'Lead kembali ke tahap terakhir.'}
                                </p>
                                <label className="flex min-h-7 cursor-pointer items-center gap-2 text-[0.8438rem] font-semibold">
                                    <Checkbox
                                        checked={followUp}
                                        onCheckedChange={(value) => {
                                            setFollowUp(value === true);

                                            if (!day) {
                                                setDay(today);
                                            }
                                        }}
                                    />
                                    Jadwalkan follow-up
                                </label>
                            </div>
                        )}
                        {needsDate && (
                            <div
                                className={
                                    action === 'followup'
                                        ? 'grid min-w-0 items-end gap-2 min-[360px]:grid-cols-[minmax(0,1fr)_minmax(9rem,1.15fr)] sm:gap-3'
                                        : 'grid min-w-0'
                                }
                            >
                                {action === 'followup' && (
                                    <Method
                                        label="Cara follow-up"
                                        value={nextVia || via}
                                        onChange={setNextVia}
                                    />
                                )}
                                <label className={field}>
                                    {action === 'revisit'
                                        ? 'Tanggal hubungi kembali'
                                        : 'Tanggal follow-up'}
                                    <Input
                                        type="date"
                                        className="min-w-0 bg-card font-normal"
                                        required
                                        min={min}
                                        aria-invalid={!!dateError}
                                        value={day}
                                        onChange={(event) =>
                                            setDay(event.target.value)
                                        }
                                    />
                                </label>
                            </div>
                        )}
                    </div>
                )}
            </fieldset>
            {(error || dateError) && (
                <p role="alert" className="text-[0.8438rem] text-destructive">
                    {error || dateError}
                </p>
            )}
            <div className="sticky -bottom-4 -mb-4 flex flex-wrap justify-end gap-2 bg-card pb-4 sm:static sm:mb-0 sm:pb-0 max-sm:[&>button]:px-2.5">
                <Button
                    type="button"
                    variant="ghost"
                    disabled={saving}
                    onClick={cancel}
                >
                    Batal
                </Button>
                {stale ? (
                    <Button type="button" onClick={() => refreshed('reload')}>
                        Muat ulang
                    </Button>
                ) : (
                    <Button type="submit" disabled={!ready}>
                        {saving ? 'Menyimpan…' : labels[action]}
                    </Button>
                )}
            </div>
        </form>
    );
}
