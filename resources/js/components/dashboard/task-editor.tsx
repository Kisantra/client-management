import { useForm, usePage } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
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
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { Agenda, AgendaItem } from '@/data/agenda';
import { destroy, store, update } from '@/routes/tasks';

export function TaskEditor({
    item,
    agenda,
    onCreated,
    onClose,
}: {
    item: AgendaItem | null;
    agenda: Agenda;
    onCreated: (due: string, assignedToMe: boolean) => void;
    onClose: () => void;
}) {
    const { auth } = usePage().props;
    const [deleting, setDeleting] = useState(false);
    const form = useForm({
        title: item?.title ?? '',
        due_on: item?.due ?? agenda.today,
        due_time: item?.time ?? '',
        assigned_to: String(item?.assignee ?? auth.user.id),
    });

    const submit = () => {
        const options = { preserveScroll: true, onSuccess: onClose };

        if (!item) {
            form.post(store.url(), {
                ...options,
                onSuccess: () => {
                    onClose();
                    onCreated(
                        form.data.due_on,
                        Number(form.data.assigned_to) === auth.user.id,
                    );
                },
            });
        } else if (deleting) {
            form.delete(destroy.url(item.id), options);
        } else {
            form.patch(update.url(item.id), options);
        }
    };

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !form.processing) {
                    onClose();
                }
            }}
        >
            <DialogContent className="bg-card">
                <DialogHeader>
                    <DialogTitle>
                        {deleting
                            ? 'Hapus tugas?'
                            : item
                              ? 'Edit tugas'
                              : 'Tambah tugas'}
                    </DialogTitle>
                    <DialogDescription>
                        {deleting
                            ? `“${item?.title}” akan dihapus dari agenda tim.`
                            : 'Tugas akan muncul di agenda sesuai tanggal tenggat.'}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        submit();
                    }}
                >
                    {!deleting && (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="task-title">Nama tugas</Label>
                                <Input
                                    id="task-title"
                                    autoFocus
                                    required
                                    maxLength={180}
                                    value={form.data.title}
                                    onChange={(e) =>
                                        form.setData('title', e.target.value)
                                    }
                                    placeholder="Contoh, siapkan materi konsultasi"
                                />
                                <InputError message={form.errors.title} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="task-owner">
                                    Penanggung jawab
                                </Label>
                                <Select
                                    value={form.data.assigned_to}
                                    onValueChange={(id) =>
                                        form.setData('assigned_to', id)
                                    }
                                >
                                    <SelectTrigger
                                        id="task-owner"
                                        className="w-full"
                                    >
                                        <SelectValue placeholder="Pilih anggota tim" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {item?.assignee &&
                                            !agenda.members.some(
                                                (member) =>
                                                    member.id === item.assignee,
                                            ) && (
                                                <SelectItem
                                                    value={String(
                                                        item.assignee,
                                                    )}
                                                    disabled
                                                >
                                                    {item.owner} (tidak
                                                    tersedia)
                                                </SelectItem>
                                            )}
                                        {agenda.members.map((member) => (
                                            <SelectItem
                                                key={member.id}
                                                value={String(member.id)}
                                            >
                                                {member.name}
                                                {member.id === auth.user.id
                                                    ? ' (saya)'
                                                    : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={form.errors.assigned_to} />
                            </div>
                            <div className="grid grid-cols-[1.15fr_1fr] gap-3">
                                <div className="grid min-w-0 gap-2">
                                    <Label htmlFor="task-date">Tenggat</Label>
                                    <Input
                                        id="task-date"
                                        type="date"
                                        required
                                        value={form.data.due_on}
                                        onChange={(e) =>
                                            form.setData(
                                                'due_on',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputError message={form.errors.due_on} />
                                </div>
                                <div className="grid min-w-0 gap-2">
                                    <Label htmlFor="task-time">
                                        Jam (WITA)
                                    </Label>
                                    <Input
                                        id="task-time"
                                        type="time"
                                        value={form.data.due_time}
                                        onChange={(e) =>
                                            form.setData(
                                                'due_time',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={form.errors.due_time}
                                    />
                                </div>
                            </div>
                        </>
                    )}
                    <DialogFooter className="mt-1">
                        {item?.deletable && !deleting && (
                            <Button
                                type="button"
                                className="text-muted-foreground sm:mr-auto"
                                variant="ghost"
                                onClick={() => setDeleting(true)}
                            >
                                <Trash2 aria-hidden /> Hapus
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="outline"
                            onClick={
                                deleting ? () => setDeleting(false) : onClose
                            }
                        >
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            className={
                                deleting
                                    ? 'bg-foreground text-background hover:bg-foreground/90'
                                    : undefined
                            }
                            disabled={
                                form.processing ||
                                (!deleting && !form.data.title.trim())
                            }
                        >
                            {deleting
                                ? 'Hapus tugas'
                                : item
                                  ? 'Simpan perubahan'
                                  : 'Tambah tugas'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
