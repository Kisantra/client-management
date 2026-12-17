import { createInertiaApp, router } from '@inertiajs/react';
import { configureEcho } from '@laravel/echo-react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { listenForInstallOffer } from '@/lib/install';
import { refreshLeadList } from '@/lib/lead-refresh';

configureEcho({
    broadcaster: 'reverb',
});

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

// Back/Forward restores a snapshot without a visit ID. A lead may have been
// closed or reopened on its detail page since that snapshot was taken.
const stopRefreshingLeads = router.on('navigate', ({ detail }) => {
    if (
        !detail.visitId &&
        ['leads', 'lead-archive'].includes(detail.page.component)
    ) {
        refreshLeadList();
    }
});
import.meta.hot?.dispose(stopRefreshingLeads);

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on load...
initializeTheme();

// Chrome offers an install once, early; keep it for the Pasang di HP page.
listenForInstallOffer();
