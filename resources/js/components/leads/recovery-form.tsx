import { router } from '@inertiajs/react';
import { CalendarDays, MessageCirclePlus } from 'lucide-react';
import { useState } from 'react';
import { RecoveryContact } from '@/components/leads/recovery-contact';
import { date } from '@/components/report/detail-ledger';
import type { Row } from '@/components/report/detail-ledger';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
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
import { usePermissions } from '@/hooks/use-permissions';
import { useFollowUpPlan } from '@/hooks/use-pipeline';
import { leadStatusChanged } from '@/lib/lead-refresh';
import { cn } from '@/lib/utils';
import { revisit } from '@/routes/leads/closure';
import { store as scheduleFollowUp } from '@/routes/leads/follow-ups';

export type RecoveryTarget = Pick<
    Row,
    'id' | 'name' | 'priority' | 'closed' | 'revisitOn' | 'eventId'
>;
export type RecoveryFormProps = {
    today: string;
    refreshed: (
        action: 'contacted' | 'scheduled' | 'reopened' | 'removed' | 'reload',
        affected?: number,
    ) => void;
};

export function RevisitForm({
    row,
    today,
    refreshed,
    cancel,
}: RecoveryFormProps & {
    row: RecoveryTarget;
    cancel: () => void;
}) {
    const { followUpVia } = useFollowUpPlan();
    const [saving, setSaving] = useState(false);
    const active = row.priority === 'aktif';
    const [via, setVia] = useState('');
    const [day, setDay] = useState(active ? today : '');
    const ready = (!active || !!via) && !!day && day !== row.revisitOn;
    const [error, setError] = useState('');
    const [stale, setStale] = useState(false);

    return (
        <form
            id={'jadwal-' + row.id}
            className="flex flex-wrap items-end gap-2 bg-neutral-soft px-4 py-3 sm:px-6"
            onSubmit={(event) => {
                event.preventDefault();

                if (!ready || stale || saving) {
                    return;
                }

                setError('');
                setSaving(true);
                router.visit(
                    active ? scheduleFollowUp.url(row.id) : revisit.url(row.id),
                    {
                        method: active ? 'post' : 'patch',
                        preserveState: true,
                        data: active
                            ? {
                                  recovery_event_id: row.eventId,
                                  scheduled_for: day,
                                  via,
                              }
                            : {
                                  event_id: row.eventId,
                                  closed_at: row.closed ?? null,
                                  previous: row.revisitOn ?? null,
                                  revisit_on: day,
                              },
                        preserveScroll: true,
                        onSuccess: () => {
                            leadStatusChanged(row.id);
                            refreshed('scheduled');
                        },
                        onError: (errors) => {
                            setStale(!!errors.previous);
                            setError(
                                errors.previous ||
                                    errors.via ||
                                    errors.revisit_on ||
                                    errors.scheduled_for ||
                                    errors.permission ||
                                    'Data gagal disimpan. Coba lagi.',
                            );
                        },
                        onNetworkError: () => {
                            setError(
                                'Koneksi terputus. Periksa data sebelum mencoba lagi.',
                            );

                            return false;
                        },
                        onFinish: () => setSaving(false),
                    },
                );
            }}
        >
            {active && (
                <div className="grid min-w-0 gap-1 text-xs font-semibold max-sm:basis-full">
                    <span>Cara follow-up</span>
                    <Select
                        value={via}
                        onValueChange={setVia}
                        disabled={saving || stale}
                    >
                        <SelectTrigger
                            aria-label="Cara follow-up"
                            className="w-full min-w-40 bg-card font-normal"
                        >
                            <SelectValue placeholder="Pilih cara kontak" />
                        </SelectTrigger>
                        <SelectContent>
                            {followUpVia.map((via) => (
                                <SelectItem key={via} value={via}>
                                    {via}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            <label className="grid min-w-0 gap-1 text-xs font-semibold max-sm:basis-full">
                {active ? (
                    'Tanggal follow-up'
                ) : row.priority === 'dihubungi' && row.revisitOn ? (
                    <span>
                        Jadwal baru{' '}
                        <span className="font-normal text-secondary-foreground">
                            · Sebelumnya {date(row.revisitOn)}
                        </span>
                    </span>
                ) : (
                    'Tanggal hubungi kembali'
                )}
                <Input
                    type="date"
                    required
                    disabled={saving || stale}
                    min={active ? today : dateAfter(today, 1)}
                    className="min-w-0 bg-card font-normal"
                    value={day}
                    onChange={(event) => setDay(event.target.value)}
                />
            </label>
            <Button type="submit" disabled={saving || stale || !ready}>
                {saving ? 'Menyimpan…' : 'Simpan jadwal'}
            </Button>
            <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={cancel}
            >
                Batal
            </Button>
            {error && (
                <p role="alert" className="basis-full text-xs text-destructive">
                    {error}
                    {stale && (
                        <button
                            type="button"
                            onClick={() => refreshed('reload')}
                            className="ml-2 font-bold text-primary-deep underline"
                        >
                            Muat ulang
                        </button>
                    )}
                </p>
            )}
        </form>
    );
}

/** Use the same guarded form as the report without requiring report access. */
export function RecoveryAction({
    row,
    today,
    compact = false,
    onResult,
}: {
    row: RecoveryTarget;
    today: string;
    compact?: boolean;
    onResult?: RecoveryFormProps['refreshed'];
}) {
    const can = usePermissions();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [reschedule, setReschedule] = useState(false);
    const due =
        row.priority === 'jatuh-tempo' &&
        !!row.revisitOn &&
        row.revisitOn <= today;
    const showTabs = !onResult && (due || row.priority === 'tanpa-jadwal');
    const contactNow = !!onResult || (showTabs && !reschedule);
    const label =
        onResult || due
            ? 'Catat kontak'
            : row.priority === 'aktif'
              ? 'Jadwalkan'
              : row.revisitOn
                ? 'Ubah jadwal'
                : 'Atur jadwal';
    const Icon = due ? MessageCirclePlus : CalendarDays;
    const refreshed: RecoveryFormProps['refreshed'] = (result) => {
        setOpen(false);

        if (onResult) {
            onResult(result);
        } else if (result === 'reload') {
            router.reload();
        }
    };

    if (!can('leads')) {
        return null;
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (saving) {
                    return;
                }

                setOpen(next);

                if (next) {
                    setReschedule(!due);
                }
            }}
        >
            <DialogTrigger asChild>
                <button
                    type="button"
                    aria-label={label + ' ' + row.name}
                    title={label}
                    className={cn(
                        'inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-md text-xs font-bold text-primary-deep hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary',
                        onResult
                            ? 'px-2 md:min-h-8'
                            : compact
                              ? 'size-9'
                              : 'px-1.5 @min-[26rem]:min-w-28 @min-[26rem]:justify-start',
                    )}
                >
                    {!onResult && <Icon className="size-4" aria-hidden />}
                    {!compact && label}
                </button>
            </DialogTrigger>
            <DialogContent
                showCloseButton={!saving}
                className={cn(
                    'min-w-0 overflow-y-auto bg-card',
                    contactNow
                        ? 'max-sm:max-h-[calc(100dvh-1rem)] max-sm:max-w-[calc(100%-1rem)] max-sm:gap-2.5 max-sm:p-4'
                        : 'sm:max-w-md',
                )}
            >
                <DialogHeader className="pr-6 text-left max-sm:gap-1">
                    <DialogTitle className="wrap-anywhere">
                        {row.name}
                    </DialogTitle>
                    <DialogDescription className="max-sm:text-xs">
                        {contactNow
                            ? 'Kontak ' + date(today) + ' · Tanpa kirim pesan'
                            : row.priority === 'aktif'
                              ? 'Kembali aktif tanpa follow-up'
                              : row.revisitOn
                                ? 'Jadwal hubungi kembali · ' +
                                  date(row.revisitOn)
                                : 'Belum ada jadwal hubungi kembali'}
                    </DialogDescription>
                </DialogHeader>
                {showTabs && (
                    <div className="flex gap-4 border-b text-sm">
                        {[
                            'Catat kontak',
                            row.revisitOn ? 'Ubah jadwal' : 'Atur jadwal',
                        ].map((text, index) => (
                            <button
                                type="button"
                                key={text}
                                disabled={saving}
                                aria-pressed={reschedule === !!index}
                                onClick={() => setReschedule(!!index)}
                                className="min-h-10 border-b-2 border-transparent font-semibold text-muted-foreground hover:text-primary-deep aria-pressed:border-primary aria-pressed:text-primary-deep"
                            >
                                {text}
                            </button>
                        ))}
                    </div>
                )}
                {(showTabs || contactNow) && (
                    <div hidden={!contactNow} className="min-w-0">
                        <RecoveryContact
                            row={row}
                            today={today}
                            saving={saving}
                            setSaving={setSaving}
                            cancel={() => setOpen(false)}
                            refreshed={refreshed}
                        />
                    </div>
                )}
                {!contactNow && (
                    <div className="[&>form]:gap-3 [&>form]:bg-transparent [&>form]:p-0 [&>form>div]:basis-full [&>form>label]:basis-full">
                        <RevisitForm
                            row={row}
                            today={today}
                            cancel={() => setOpen(false)}
                            refreshed={refreshed}
                        />
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
