import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { reopenLead } from '@/lib/lead-refresh';
import { show as leadShow } from '@/routes/leads';
import type { FlashToast } from '@/types/ui';

export function useFlashToast(): void {
    useEffect(() => {
        return router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash;
            const data = flash?.toast as FlashToast | undefined;

            if (!data) {
                return;
            }

            const undoId: number | undefined = flash.undoLeadClosure;
            const restoredId: number | undefined = flash.restoredLead;
            toast[data.type](data.message, {
                description: data.description,
                ...(undoId && {
                    id: `close-lead-${undoId}`,
                    duration: 10000,
                    action: {
                        label: 'Urungkan',
                        onClick: () => reopenLead(undoId),
                    },
                }),
                ...(restoredId &&
                    window.location.pathname !== leadShow.url(restoredId) && {
                        duration: 8000,
                        action: {
                            label: 'Lihat lead',
                            onClick: () =>
                                router.visit(leadShow.url(restoredId)),
                        },
                    }),
            });
        });
    }, []);
}
