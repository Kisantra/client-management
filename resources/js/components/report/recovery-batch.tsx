import { router } from '@inertiajs/react';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import type { RecoveryFormProps } from '@/components/leads/recovery-form';
import { date } from '@/components/report/detail-ledger';
import type { Row } from '@/components/report/detail-ledger';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { dateAfter } from '@/data/leads';
import { useFollowUpPlan } from '@/hooks/use-pipeline';
import { leadStatusChanged } from '@/lib/lead-refresh';
import { scheduleRecovery } from '@/routes/report';

type Props = RecoveryFormProps & {
    rows: Row[];
    selected: number[];
    select: (ids: number[] | null) => void;
};

export function RecoveryBatch({
    rows,
    selected,
    select,
    today,
    refreshed,
}: Props) {
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const all = selected.length === rows.length;

    return (
        <div
            data-recovery-batch=""
            className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-neutral-soft px-4 py-2 text-xs font-semibold sm:px-6"
        >
            <label className="flex min-h-9 cursor-pointer items-center gap-2">
                <Checkbox
                    autoFocus
                    className="size-5"
                    checked={all || (selected.length > 0 && 'indeterminate')}
                    onCheckedChange={(checked) =>
                        select(checked ? rows.map((row) => row.id) : [])
                    }
                />
                Pilih halaman ini ({rows.length})
            </label>
            <span
                role="status"
                className="font-bold text-primary-deep tabular-nums sm:mr-auto sm:border-l sm:pl-3"
            >
                {selected.length} dipilih
            </span>
            <div className="flex items-center gap-2 max-sm:w-full">
                <Button
                    type="button"
                    variant="ghost"
                    onClick={() => select(null)}
                >
                    Batal
                </Button>
                <Dialog
                    open={open}
                    onOpenChange={(next) => {
                        if (!saving) {
                            setOpen(next);
                        }
                    }}
                >
                    <DialogTrigger asChild>
                        <Button
                            type="button"
                            disabled={!selected.length}
                            className="font-bold max-sm:flex-1"
                        >
                            <CalendarDays aria-hidden /> Jadwalkan
                        </Button>
                    </DialogTrigger>
                    <DialogContent
                        className="min-w-0 bg-card sm:max-w-md"
                        showCloseButton={!saving}
                    >
                        <ScheduleForm
                            rows={rows.filter((row) =>
                                selected.includes(row.id),
                            )}
                            today={today}
                            saving={saving}
                            setSaving={setSaving}
                            back={() => setOpen(false)}
                            refreshed={(action) => {
                                setOpen(false);
                                select(null);
                                refreshed(action, selected.length);
                            }}
                        />
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
}

function ScheduleForm({
    rows,
    today,
    saving,
    setSaving,
    back,
    refreshed,
}: RecoveryFormProps & {
    rows: Row[];
    saving: boolean;
    setSaving: (saving: boolean) => void;
    back: () => void;
}) {
    const { followUpVia } = useFollowUpPlan();
    const [day, setDay] = useState('');
    const [via, setVia] = useState('');
    const [error, setError] = useState('');
    const [stale, setStale] = useState(false);
    const active = rows.filter((row) => row.priority === 'aktif').length;
    const closed = rows.length - active;
    const min = closed ? dateAfter(today, 1) : today;
    const tooEarly = !!day && day < min;
    const ready =
        !!rows.length && day >= min && (!active || !!via) && !saving && !stale;

    const save = () => {
        if (!ready) {
            return;
        }

        setSaving(true);
        setError('');
        router.post(
            scheduleRecovery.url(),
            {
                leads: rows.map((row) => ({
                    id: row.id,
                    event_id: row.eventId,
                    previous: row.revisitOn ?? null,
                })),
                day,
                via: active ? via : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    leadStatusChanged(rows.map((row) => row.id));
                    refreshed('scheduled');
                },
                onError: (errors) => {
                    setStale(!!errors.previous);
                    setError(
                        errors.previous ||
                            errors.day ||
                            errors.via ||
                            errors.permission ||
                            'Periksa kembali lead yang dipilih.',
                    );
                },
                onNetworkError: () => {
                    setStale(true);
                    setError(
                        'Koneksi terputus. Muat ulang daftar untuk memeriksa jadwal sebelum mencoba lagi.',
                    );

                    return false;
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <form
            className="grid min-w-0 gap-4"
            onSubmit={(event) => {
                event.preventDefault();
                save();
            }}
        >
            <DialogHeader className="pr-4">
                <DialogTitle>Jadwalkan {rows.length} lead</DialogTitle>
                <DialogDescription className="text-balance">
                    {[
                        closed > 0 && `${closed} jadwal hubungi kembali`,
                        active > 0 && `${active} tugas follow-up`,
                    ]
                        .filter(Boolean)
                        .join(' dan ')}
                </DialogDescription>
            </DialogHeader>
            <ul
                aria-label="Lead pilihan"
                tabIndex={0}
                className="max-h-[min(26dvh,12rem)] divide-y overflow-y-auto overscroll-contain border-y text-xs outline-primary"
            >
                {rows.map((row) => (
                    <li
                        key={row.id}
                        className="flex items-center justify-between gap-3 py-2 pr-1"
                    >
                        <div className="min-w-0 wrap-anywhere">
                            <strong className="block text-[0.8438rem]">
                                {row.name}
                            </strong>
                            <span className="text-muted-foreground">
                                {row.owner || 'Belum ada PJ'}
                            </span>
                        </div>
                        <span className="max-w-[45%] shrink-0 text-right font-semibold text-secondary-foreground">
                            {row.priority === 'aktif'
                                ? 'Follow-up baru'
                                : row.revisitOn
                                  ? 'Dari ' + date(row.revisitOn)
                                  : 'Tanpa jadwal'}
                        </span>
                    </li>
                ))}
            </ul>
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
                Tanggal untuk semua lead
                <Input
                    type="date"
                    required
                    aria-invalid={tooEarly}
                    min={min}
                    value={day}
                    className="min-w-0 bg-card font-normal"
                    disabled={saving || stale}
                    onChange={(event) => {
                        setDay(event.target.value);
                        setError('');
                    }}
                />
                {tooEarly ? (
                    <span role="alert" className="text-xs text-destructive">
                        Pilih {date(min)} atau setelahnya.
                    </span>
                ) : (
                    closed > 0 && (
                        <span className="text-xs font-normal text-muted-foreground">
                            Paling awal {date(min)} untuk lead di arsip.
                        </span>
                    )
                )}
            </label>
            {active > 0 && (
                <div className="grid min-w-0 gap-1.5 text-sm font-semibold">
                    Cara follow-up untuk {active} lead aktif
                    <Select
                        value={via}
                        onValueChange={(value) => {
                            setVia(value);
                            setError('');
                        }}
                        disabled={saving || stale}
                    >
                        <SelectTrigger
                            aria-label="Cara follow-up"
                            className="w-full bg-card font-normal"
                        >
                            <SelectValue placeholder="Pilih cara kontak" />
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
            )}
            <p className="text-xs text-muted-foreground">
                Jadwal akan muncul di agenda. Tidak ada pesan yang dikirim ke
                lead.
            </p>
            {error && (
                <p
                    role="alert"
                    className="text-sm font-semibold wrap-anywhere text-destructive"
                >
                    {error}
                </p>
            )}
            <DialogFooter>
                <Button
                    type="button"
                    variant="ghost"
                    disabled={saving}
                    onClick={back}
                >
                    Ubah pilihan
                </Button>
                {stale ? (
                    <Button type="button" onClick={() => refreshed('reload')}>
                        Muat ulang daftar
                    </Button>
                ) : (
                    <Button type="submit" disabled={!ready}>
                        {saving ? 'Menyimpan…' : `Simpan ${rows.length} jadwal`}
                    </Button>
                )}
            </DialogFooter>
        </form>
    );
}
