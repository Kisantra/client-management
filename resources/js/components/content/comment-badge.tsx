import { MessageCircle } from 'lucide-react';
import type { CommentActivity } from '@/data/content';
import { cn } from '@/lib/utils';

export function CommentBadge({ discussion }: { discussion?: CommentActivity }) {
    if (!discussion?.total) {
        return null;
    }

    const unread = discussion.unread.length;
    const label = unread
        ? `${unread} komentar baru dari ${discussion.total} komentar`
        : `${discussion.total} komentar`;

    return (
        <span
            title={label}
            className={cn(
                'inline-flex w-fit max-w-full shrink-0 items-center gap-1 rounded-full text-[0.6875rem] leading-none font-extrabold tabular-nums',
                unread
                    ? 'bg-primary px-1.5 py-1 text-primary-foreground'
                    : 'text-current opacity-80',
            )}
        >
            <MessageCircle
                className="size-3 shrink-0"
                strokeWidth={2.25}
                aria-hidden
            />
            <span aria-hidden className="truncate">
                {unread || discussion.total}
                {!!unread && (
                    <>
                        <span className="hidden @min-[8rem]:inline">
                            {' '}
                            komentar
                        </span>{' '}
                        baru
                    </>
                )}
            </span>
            <span className="sr-only">{label}</span>
        </span>
    );
}
