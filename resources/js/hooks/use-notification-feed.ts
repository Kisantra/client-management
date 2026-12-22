import { useEffect, useState } from 'react';
import { feed } from '@/routes/notifications';
import type { NotificationPage } from '@/types/shared';

export type NoticeFilters = {
    kind: string;
    query: string;
    unreadOnly: boolean;
};

/** The caller remounts this feed for each filter and new arrival, cancelling any previous request. */
export function useNotificationFeed(
    latest: NotificationPage,
    { kind, query, unreadOnly }: NoticeFilters,
) {
    const remote = Boolean(kind || query || unreadOnly);
    const [loaded, setLoaded] = useState<NotificationPage | null>(null);
    // An empty cursor requests the first page. Only unfiltered results have a shared first page.
    const [cursor, setCursor] = useState<string | null>(remote ? '' : null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (cursor === null) {
            return;
        }

        const controller = new AbortController();
        const url = feed.url({
            query: {
                cursor: cursor || undefined,
                unread: unreadOnly ? 1 : 0,
                kind: kind || undefined,
                q: query || undefined,
            },
        });

        async function load() {
            try {
                const response = await fetch(url, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                });

                if (!response.ok) {
                    throw new Error('Failed to load notifications');
                }

                const page: NotificationPage = await response.json();

                if (!controller.signal.aborted) {
                    setLoaded((previous) => ({
                        next: page.next,
                        items: [...(previous?.items ?? []), ...page.items],
                    }));
                }
            } catch {
                if (!controller.signal.aborted) {
                    setFailed(true);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setCursor(null);
                }
            }
        }

        const timer = window.setTimeout(load, query && !cursor ? 250 : 0);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [cursor, unreadOnly, kind, query]);

    const items = [
        ...(remote ? [] : latest.items),
        ...(loaded?.items ?? []).filter((item) => !unreadOnly || !item.readAt),
    ];
    const next = loaded ? loaded.next : remote ? '' : latest.next;

    function loadMore() {
        setFailed(false);
        setCursor(next);
    }

    // Inertia refreshes shared props. Apply the same confirmed receipt to pages fetched separately.
    function updateLoaded(target: string | string[], read: boolean) {
        const selected = new Set(Array.isArray(target) ? target : [target]);
        const readAt = read ? new Date().toISOString() : null;
        setLoaded(
            (page) =>
                page && {
                    ...page,
                    items: page.items.map((item) =>
                        selected.has(item.id) ? { ...item, readAt } : item,
                    ),
                },
        );
    }

    return {
        items,
        loading: cursor !== null,
        failed,
        more: failed || Boolean(next),
        loadMore,
        updateLoaded,
    };
}
