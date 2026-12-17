import { useForm } from '@inertiajs/react';
import { UserRoundCheck, UserRoundX } from 'lucide-react';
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
import type { TeamMember } from '@/data/team';
import { status } from '@/routes/team';

export function AccountStatusDialog({
    member,
    onClose,
}: {
    member: TeamMember;
    onClose: () => void;
}) {
    const activate = member.isActive === false;
    const form = useForm({ is_active: activate });
    const Icon = activate ? UserRoundCheck : UserRoundX;

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !form.processing) {
                    onClose();
                }
            }}
        >
            <DialogContent className="bg-card sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="text-base font-extrabold tracking-[-0.02em] wrap-anywhere">
                        {activate ? 'Aktifkan kembali' : 'Nonaktifkan akun'}{' '}
                        {member.name}?
                    </DialogTitle>
                    <DialogDescription className="text-sm leading-relaxed">
                        {activate
                            ? 'Anggota bisa masuk kembali dan menerima pekerjaan baru dengan role yang tersimpan.'
                            : 'Semua sesi masuk akan diakhiri. Anggota tidak bisa masuk atau menerima pekerjaan baru sampai akunnya diaktifkan kembali.'}
                    </DialogDescription>
                </DialogHeader>
                <div className="rounded-lg bg-neutral-soft p-3.5 text-[0.8438rem] leading-relaxed text-secondary-foreground">
                    <p className="font-bold" data-numeric>
                        {member.leadCount} lead · {member.contentCount} konten
                    </p>
                    <p className="mt-1">
                        Penanggung jawab, tugas, dan riwayat tetap tersimpan.
                    </p>
                </div>
                <InputError message={form.errors.is_active} />
                <DialogFooter>
                    <Button
                        variant="outline"
                        disabled={form.processing}
                        onClick={onClose}
                    >
                        Batal
                    </Button>
                    <Button
                        variant={activate ? 'default' : 'destructive'}
                        disabled={form.processing}
                        onClick={() => {
                            if (member.userId) {
                                form.patch(status.url(member.userId), {
                                    preserveScroll: true,
                                    onSuccess: onClose,
                                });
                            }
                        }}
                    >
                        <Icon aria-hidden />
                        {activate ? 'Aktifkan kembali' : 'Nonaktifkan akun'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
