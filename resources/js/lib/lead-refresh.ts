import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import { leads } from '@/routes';
import { archive, show } from '@/routes/leads';
import { destroy as reopen } from '@/routes/leads/closure';

function openChannel() {
    return typeof BroadcastChannel === 'undefined'
        ? null
        : new BroadcastChannel('crm:lead-status');
}

export function leadStatusChanged(leadId: number | number[]) {
    // Drop prefetched lists and details before they can restore the old status.
    router.flush(leads.url());
    router.flush(archive.url());

    for (const id of Array.isArray(leadId) ? leadId : [leadId]) {
        router.flush(show.url(id));
    }

    const channel = openChannel();
    channel?.postMessage(leadId);
    channel?.close();
}

export function reopenLead(leadId: number, onFinish?: () => void) {
    toast.dismiss(`close-lead-${leadId}`);
    router.delete(reopen.url(leadId), {
        preserveScroll: true,
        onSuccess: () => leadStatusChanged(leadId),
        onFinish,
        onNetworkError: () => {
            toast.error('Koneksi terputus. Periksa status lead dan coba lagi.');

            return false;
        },
    });
}

export function refreshLeadList() {
    router.flush(window.location.href);
    router.reload();
}

export function watchLeadList() {
    const channel = openChannel();
    const refreshIfVisible = () => {
        if (document.visibilityState === 'visible') {
            refreshLeadList();
        }
    };

    // Other open windows update immediately. Hidden tabs refresh on return.
    channel?.addEventListener('message', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);

    return () => {
        channel?.close();
        document.removeEventListener('visibilitychange', refreshIfVisible);
    };
}
