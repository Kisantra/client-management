<?php

namespace App\Support;

use App\Models\ContentComment;
use App\Models\User;
use App\Notifications\ContentCommentAdded;
use App\Notifications\ContentStatusChanged;
use App\Notifications\FollowUpReminder;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Pagination\Cursor;

class NotificationFeed
{
    /** @return MorphMany<DatabaseNotification, User> */
    public static function visible(User $user): MorphMany
    {
        $types = RolePermissions::visible('content') ? [ContentCommentAdded::class, ContentStatusChanged::class] : [];
        if (RolePermissions::visible('leads')) {
            $types[] = FollowUpReminder::class;
        }

        return $user->notifications()->whereIn('type', $types);
    }

    /**
     * Only a thread's size and this reader's unread receipts belong in the calendar.
     * Comments can be deleted. Match their IDs before showing a badge, falling back
     * to the content URL for notifications created before IDs were recorded.
     *
     * @param  list<int>  $contentIds
     * @return array<int, array{total: int, unread: list<string>}>
     */
    public static function commentActivity(User $user, array $contentIds): array
    {
        $comments = ContentComment::whereIn('content_id', $contentIds)->pluck('content_id', 'id');
        if ($comments->isEmpty()) {
            return [];
        }

        $activity = [];
        $byUrl = [];
        foreach ($comments->countBy() as $id => $total) {
            $activity[$id] = ['total' => $total, 'unread' => []];
            $byUrl[route('content', ['konten' => $id], false)] = $id;
        }

        $unread = $user->unreadNotifications()
            ->where('type', ContentCommentAdded::class)
            ->whereIn('data->url', array_keys($byUrl))
            ->get(['id', 'data']);

        foreach ($unread as $notice) {
            $id = $byUrl[$notice->data['url']];
            $commentId = $notice->data['commentId'] ?? null;
            if ($commentId !== null && $comments->get($commentId) !== $id) {
                continue;
            }
            $activity[$id]['unread'][] = $notice->id;
        }

        return $activity;
    }

    /** Use the same ordering for the header and every subsequent page. */
    public static function page(User $user, ?Cursor $cursor = null, bool $unreadOnly = false): array
    {
        $page = self::visible($user)
            ->when($unreadOnly, fn ($query) => $query->whereNull('read_at'))
            ->reorder('created_at', 'desc')
            ->orderByDesc('id')
            // Only use the explicit feed cursor, never a query parameter on the host page.
            ->cursorPaginate(15, ['id', 'data', 'read_at', 'created_at'], 'notification_cursor', $cursor ?? '');

        return [
            'items' => $page->getCollection()->map(fn ($notification) => [
                'id' => $notification->id,
                'data' => $notification->data,
                'readAt' => $notification->read_at?->toIso8601String(),
                'at' => $notification->created_at->toIso8601String(),
            ])->all(),
            'next' => $page->nextCursor()?->encode(),
        ];
    }
}
