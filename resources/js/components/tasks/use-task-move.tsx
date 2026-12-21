import { router } from '@inertiajs/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PublishDialog } from '@/components/content/publish-dialog';
import { FollowUpResultDialog } from '@/components/leads/followup-result-dialog';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { AgendaItem, Progress } from '@/data/agenda';
import { store as moveContent } from '@/routes/content/status';
import { update as updateFollowUp } from '@/routes/leads/follow-ups';
import { update as updateTask } from '@/routes/tasks';

type Move = { item: AgendaItem; to: Progress };

export function useTaskMove() {
    const [confirm, setConfirm] = useState<Move | null>(null);
    const [saving, setSaving] = useState(false);

    function save({ item, to }: Move) {
        const options = {
            preserveScroll: true,
            onStart: () => setSaving(true),
            onFinish: () => setSaving(false),
            onSuccess: () => setConfirm(null),
            onError: () => {
                toast.error(
                    'Tugas belum berpindah. Muat ulang papan dan coba lagi.',
                );
            },
            onNetworkError: () => {
                toast.error('Koneksi terputus. Coba pindahkan tugas lagi.');

                return false as const;
            },
        };

        if (item.kind === 'content') {
            router.post(
                moveContent.url(item.id),
                { status: to === 'todo' ? 'draft' : 'review' },
                options,
            );
        } else {
            const url = item.leadId
                ? updateFollowUp.url([item.leadId, item.id])
                : updateTask.url(item.id);
            router.patch(url, { progress: to }, options);
        }
    }

    function move(item: AgendaItem, to: Progress) {
        if (saving || !item.destinations.includes(to)) {
            return;
        }

        if (
            item.kind === 'content' ||
            (item.kind === 'followup' && to === 'done')
        ) {
            setConfirm({ item, to });
        } else {
            save({ item, to });
        }
    }

    const close = (open: boolean) => {
        if (!open && !saving) {
            setConfirm(null);
        }
    };
    const label = confirm?.to === 'todo' ? 'Draft' : 'Review';
    const dialog =
        confirm &&
        (confirm.item.leadId ? (
            <FollowUpResultDialog
                leadId={confirm.item.leadId}
                id={confirm.item.id}
                company={confirm.item.title}
                via={confirm.item.detail ?? ''}
                at={confirm.item.due}
                onClose={() => setConfirm(null)}
            />
        ) : confirm.to === 'done' ? (
            <PublishDialog
                open
                onOpenChange={close}
                contentId={confirm.item.id}
                title={confirm.item.title}
                channels={confirm.item.channels}
                links={confirm.item.links ?? {}}
            />
        ) : (
            <Dialog open onOpenChange={close}>
                <DialogContent className="bg-card">
                    <DialogHeader>
                        <DialogTitle>
                            Ubah status konten ke {label}?
                        </DialogTitle>
                        <DialogDescription className="wrap-anywhere">
                            “{confirm.item.title}” akan berpindah dari{' '}
                            {confirm.item.detail} ke {label} di kalender konten.{' '}
                            {confirm.item.done &&
                                'Tanggal tayang akan dihapus.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={saving}
                            onClick={() => setConfirm(null)}
                        >
                            Batal
                        </Button>
                        <Button disabled={saving} onClick={() => save(confirm)}>
                            Pindah ke {label}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        ));

    return { move, saving, dialog };
}
