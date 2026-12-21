import { router } from '@inertiajs/react';
import { CalendarPlus, Check, CircleSlash } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dateAfter, longDate } from '@/data/leads';
import { useFollowUpPlan } from '@/hooks/use-pipeline';
import { leadStatusChanged } from '@/lib/lead-refresh';
import { cn } from '@/lib/utils';
import { update } from '@/routes/leads/follow-ups';

type Props = {
    leadId: number;
    id: number;
    company: string;
    via: string;
    at: string;
    onClose: () => void;
};

const field = 'flex min-w-0 flex-col gap-1.5 text-[0.8438rem] font-bold';
const actions = [
    { value: 'schedule', label: 'Jadwalkan lagi', icon: CalendarPlus },
    { value: 'finish', label: 'Simpan hasil saja', icon: Check },
    { value: 'close', label: 'Tutup lead', icon: CircleSlash },
] as const;

export function FollowUpResultDialog({
    leadId,
    id,
    company,
    via,
    at,
    onClose,
}: Props) {
    const { outcomes, today, followUpVia } = useFollowUpPlan();
    const [outcome, setOutcome] = useState('');
    const [note, setNote] = useState('');
    const [action, setAction] = useState<'finish' | 'close' | 'schedule'>(
        'finish',
    );
    const [date, setDate] = useState('');
    const [channel, setChannel] = useState(
        followUpVia.includes(via) ? via : followUpVia[0],
    );
    const [nextNote, setNextNote] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const canClose = outcome === 'ditolak' || outcome === 'belum_butuh';
    const closing = action === 'close';
    const schedule = action === 'schedule';
    const revisit = closing && outcome === 'belum_butuh';

    function choose(key: string) {
        const option = outcomes[key];
        setOutcome(key);
        setAction(['ditolak', 'lainnya'].includes(key) ? 'finish' : 'schedule');
        setDate(option.days === null ? '' : dateAfter(today, option.days));
        setNextNote(key === 'ditolak' ? '' : option.action);
        setError('');
    }

    function save() {
        if (!outcome || saving) {
            return;
        }

        router.patch(
            update.url([leadId, id]),
            {
                done: true,
                outcome,
                result_note: note.trim(),
                action,
                ...(schedule
                    ? {
                          next_on: date,
                          next_via: channel,
                          next_note: nextNote.trim(),
                      }
                    : {}),
                ...(revisit ? { revisit_on: date } : {}),
            },
            {
                preserveScroll: true,
                onStart: () => {
                    setSaving(true);
                    setError('');
                },
                onFinish: () => setSaving(false),
                onSuccess: () => {
                    leadStatusChanged(leadId);
                    onClose();
                },
                onError: (errors) =>
                    setError(
                        Object.values(errors)[0] ||
                            'Hasil belum tersimpan. Coba lagi.',
                    ),
                onNetworkError: () => {
                    setError(
                        'Koneksi terputus. Periksa riwayat sebelum mencoba lagi.',
                    );

                    return false;
                },
            },
        );
    }

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !saving) {
                    onClose();
                }
            }}
        >
            <DialogContent
                className="bg-card sm:max-w-lg"
                showCloseButton={!saving}
            >
                <DialogHeader className="gap-1 pr-6">
                    <DialogTitle className="text-lg font-extrabold tracking-[-0.02em]">
                        Catat hasil follow-up
                    </DialogTitle>
                    <DialogDescription className="text-[0.8438rem] wrap-anywhere">
                        {company} · {via} · {longDate(at)}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid min-w-0 gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <div className={field}>
                        <label htmlFor="outcome">
                            Bagaimana respons client?
                        </label>
                        <Select value={outcome} onValueChange={choose}>
                            <SelectTrigger id="outcome" className="h-10 w-full">
                                <SelectValue placeholder="Pilih hasil follow-up" />
                            </SelectTrigger>
                            <SelectContent>
                                {Object.entries(outcomes).map(([key, item]) => (
                                    <SelectItem key={key} value={key}>
                                        {item.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {outcome === 'tidak_ada_jawaban' && (
                            <p className="text-xs font-normal text-muted-foreground">
                                Tanggal kontak terakhir tetap sama.
                            </p>
                        )}
                    </div>
                    <label className={field}>
                        <span>
                            Catatan hasil{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                                (opsional)
                            </span>
                        </span>
                        <Textarea
                            rows={2}
                            className="font-normal"
                            maxLength={500}
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Apa yang dibahas atau disepakati?"
                        />
                    </label>
                    {outcome && (
                        <fieldset className="grid min-w-0 gap-3 border-t pt-3">
                            <legend className="float-left text-[0.8438rem] font-bold">
                                Langkah berikutnya
                            </legend>
                            <div className="flex flex-wrap gap-2">
                                {actions
                                    .filter(
                                        (item) =>
                                            item.value !== 'close' || canClose,
                                    )
                                    .map(({ value, label, icon: Icon }) => (
                                        <label
                                            key={value}
                                            className={cn(
                                                'flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold transition-colors focus-within:ring-2 focus-within:ring-ring',
                                                action === value
                                                    ? 'border-primary bg-primary-soft text-primary-deep'
                                                    : 'text-secondary-foreground hover:bg-neutral-soft',
                                            )}
                                        >
                                            <input
                                                type="radio"
                                                name="action"
                                                value={value}
                                                className="sr-only"
                                                checked={value === action}
                                                onChange={() => {
                                                    setAction(value);
                                                    setError('');
                                                }}
                                            />
                                            <Icon
                                                aria-hidden
                                                className="size-3.5"
                                            />
                                            {label}
                                        </label>
                                    ))}
                            </div>
                            {schedule && (
                                <>
                                    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                                        <label className={field}>
                                            Tanggal follow-up
                                            <Input
                                                type="date"
                                                required
                                                min={today}
                                                value={date}
                                                onChange={(event) =>
                                                    setDate(event.target.value)
                                                }
                                                className="font-normal"
                                            />
                                        </label>
                                        <div className={field}>
                                            <label htmlFor="next-via">
                                                Lewat apa
                                            </label>
                                            <Select
                                                value={channel}
                                                onValueChange={setChannel}
                                            >
                                                <SelectTrigger
                                                    id="next-via"
                                                    className="w-full font-normal"
                                                >
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {followUpVia.map((item) => (
                                                        <SelectItem
                                                            key={item}
                                                            value={item}
                                                        >
                                                            {item}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <label className={field}>
                                        Tujuan follow-up
                                        <Input
                                            className="font-normal"
                                            value={nextNote}
                                            maxLength={500}
                                            onChange={(event) =>
                                                setNextNote(event.target.value)
                                            }
                                            required
                                        />
                                    </label>
                                </>
                            )}
                            {action === 'finish' && (
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    Lead tetap aktif. Jadwal lain yang sudah ada
                                    tetap berlaku.
                                </p>
                            )}
                            {closing && (
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    Lead akan masuk arsip. Follow-up yang
                                    tersisa berhenti selama lead ditutup. Jika
                                    sudah diserahkan ke Project Management,
                                    penyerahan akan dibatalkan.
                                </p>
                            )}
                            {revisit && (
                                <RevisitDate value={date} onChange={setDate} />
                            )}
                        </fieldset>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={saving}
                        >
                            Batal
                        </Button>
                        <Button type="submit" disabled={!outcome || saving}>
                            {saving
                                ? 'Menyimpan…'
                                : closing
                                  ? 'Simpan dan tutup lead'
                                  : schedule
                                    ? 'Simpan dan jadwalkan'
                                    : 'Simpan hasil'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function RevisitDate({
    value,
    onChange,
}: {
    value: string;
    onChange: (date: string) => void;
}) {
    const { today } = useFollowUpPlan();

    return (
        <label className={field}>
            <span>
                Hubungi kembali{' '}
                <span className="text-xs font-normal text-muted-foreground">
                    (opsional)
                </span>
            </span>
            <Input
                type="date"
                className="font-normal"
                min={dateAfter(today, 1)}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
            <span className="text-xs leading-relaxed font-normal text-muted-foreground">
                Pada tanggal ini, lead muncul di Dashboard dan tetap di arsip
                sampai dibuka lagi.
            </span>
        </label>
    );
}
