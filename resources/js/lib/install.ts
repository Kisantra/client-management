import { useSyncExternalStore } from 'react';

/**
 * Putting the app on a phone's home screen: what the browser offers, what the
 * reader is holding, and whether they are already in the installed app.
 *
 * Everything here reads from the browser, so each value is a store with a
 * server snapshot. The page is rendered on the server first, where there is
 * no phone to ask; the browser's answer arrives on the first client render
 * instead of mismatching the markup.
 */

/** The browser's offer to install, kept from the moment it is made. */
type InstallOffer = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type Device = 'android' | 'ios' | 'desktop';

let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
};

/**
 * Chrome and Edge make their offer once, early, usually before the page that
 * wants to show a button has rendered. Listening from the app's first line
 * keeps it until it is asked for. The browser's own prompt is left alone, so
 * a phone that shows its install bar still does.
 */
export function listenForInstallOffer(): void {
    if (typeof window === 'undefined') {
        return;
    }

    window.addEventListener('beforeinstallprompt', (event) => {
        offer = event as InstallOffer;
        notify();
    });

    window.addEventListener('appinstalled', () => {
        offer = null;
        notify();
    });
}

/** Whether this browser can install the app at a press, and the press. */
export function useInstallOffer() {
    const current = useSyncExternalStore(
        subscribe,
        () => offer,
        () => null,
    );

    const install = async (): Promise<boolean> => {
        if (!current) {
            return false;
        }

        await current.prompt();
        const { outcome } = await current.userChoice;

        /* An offer can be used once. */
        offer = null;
        notify();

        return outcome === 'accepted';
    };

    return { available: current !== null, install };
}

/**
 * What the reader is holding, as far as the browser says. iPadOS reports
 * itself as a Mac, so a Mac with a touch screen is an iPad.
 */
function detectDevice(): Device {
    const agent = navigator.userAgent;

    if (
        /iPhone|iPad|iPod/i.test(agent) ||
        (/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1)
    ) {
        return 'ios';
    }

    return /Android/i.test(agent) ? 'android' : 'desktop';
}

const never = () => () => {};

/** Null while rendering on the server, where nobody is holding anything. */
export function useDevice(): Device | null {
    return useSyncExternalStore(never, detectDevice, () => null);
}

const STANDALONE = '(display-mode: standalone)';

function standalone(): boolean {
    return (
        window.matchMedia(STANDALONE).matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
}

/** Running from the home screen rather than in a browser tab. */
export function useInstalled(): boolean {
    return useSyncExternalStore(
        (listener) => {
            const query = window.matchMedia(STANDALONE);
            query.addEventListener('change', listener);

            return () => query.removeEventListener('change', listener);
        },
        standalone,
        () => false,
    );
}

const HINT = 'kisantra:install-hint-dismissed';

/**
 * Whether the reader has put the dashboard's install hint away. Kept in the
 * browser rather than on the account, because it is about this phone: the
 * same person on a second phone has not installed it there either.
 */
export function useHintDismissed(): [boolean, () => void] {
    const dismissed = useSyncExternalStore(
        subscribe,
        () => window.localStorage.getItem(HINT) === '1',
        () => true,
    );

    return [
        dismissed,
        () => {
            window.localStorage.setItem(HINT, '1');
            notify();
        },
    ];
}

let guideOpen = false;

/**
 * Whether the install guide is open. One guide for the whole app, opened from
 * the row above the profile or from the dashboard's hint, so it is a store
 * rather than state held by either of them.
 */
export function useInstallGuide(): [boolean, (open: boolean) => void] {
    const open = useSyncExternalStore(
        subscribe,
        () => guideOpen,
        () => false,
    );

    return [open, setInstallGuideOpen];
}

export function setInstallGuideOpen(open: boolean): void {
    guideOpen = open;
    notify();
}
