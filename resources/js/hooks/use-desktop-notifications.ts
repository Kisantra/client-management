import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import type { AppNotification } from '@/types/shared';

type Status = 'unsupported' | 'blocked' | 'off' | 'on';
const changeEvent = 'crm:desktop-notifications';

function subscribe(listener: () => void) {
    window.addEventListener('storage', listener);
    window.addEventListener('focus', listener);
    window.addEventListener(changeEvent, listener);

    return () => {
        window.removeEventListener('storage', listener);
        window.removeEventListener('focus', listener);
        window.removeEventListener(changeEvent, listener);
    };
}

function preference(key: string): Status {
    if (!window.isSecureContext || typeof window.Notification !== 'function') {
        return 'unsupported';
    }

    if (Notification.permission === 'denied') {
        return 'blocked';
    }

    try {
        return localStorage.getItem(key) === 'on' &&
            Notification.permission === 'granted'
            ? 'on'
            : 'off';
    } catch {
        return 'unsupported';
    }
}

// Browser permission belongs to the origin. Opt-in belongs to this user on this device.
export function useDesktopNotifications(userId: number) {
    const key = 'crm:desktop-notifications:' + userId;
    const status = useSyncExternalStore(
        subscribe,
        () => preference(key),
        () => 'off' as const,
    );
    const [requesting, setRequesting] = useState(false);
    const active = useRef(new Set<Notification>());

    useEffect(() => {
        const notices = active.current;

        return () => {
            notices.forEach((notice) => notice.close());
            notices.clear();
        };
    }, [key, status]);

    function setEnabled(enabled: boolean) {
        try {
            localStorage.setItem(key, enabled ? 'on' : 'off');
        } catch {
            toast.error('Browser tidak dapat menyimpan pilihan notifikasi.');
        }

        window.dispatchEvent(new Event(changeEvent));
    }

    async function toggle() {
        if (requesting || status === 'unsupported' || status === 'blocked') {
            return;
        }

        setRequesting(true);

        try {
            if (status === 'on') {
                setEnabled(false);

                return;
            }

            const permission =
                Notification.permission === 'granted'
                    ? 'granted'
                    : await Notification.requestPermission();
            setEnabled(permission === 'granted');

            if (permission === 'default') {
                toast.info('Notifikasi desktop belum diaktifkan.');
            }
        } catch {
            toast.error(
                'Notifikasi desktop tidak dapat diaktifkan di browser ini.',
            );
        } finally {
            setRequesting(false);
        }
    }

    function show(id: string, data: AppNotification['data'], open: () => void) {
        if (!document.hidden || preference(key) !== 'on') {
            return false;
        }

        try {
            const notice = new Notification(data.title, {
                body: data.body,
                tag: key + ':' + id,
                icon: '/icons/icon-192.png',
                lang: 'id',
            });

            active.current.add(notice);
            notice.onclose = () => active.current.delete(notice);
            notice.onclick = () => {
                notice.close();
                window.focus();
                open();
            };

            return true;
        } catch {
            // Some browsers expose the permission API without a desktop constructor.
            setEnabled(false);
            toast.error('Browser ini hanya mendukung notifikasi di dalam CRM.');

            return false;
        }
    }

    return { status, requesting, toggle, show };
}
