<?php

namespace App\Support;

use App\Models\ContentComment;
use App\Models\Lead;
use App\Models\User;
use App\Notifications\ContentCommentAdded;
use App\Notifications\ContentStatusChanged;
use App\Notifications\FollowUpReminder;
use App\Notifications\LeadAssigned;
use App\Notifications\LeadStalled;
use App\Notifications\TaskAssigned;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Pagination\Cursor;
use Illuminate\Support\Facades\DB;

class NotificationFeed
{
    /** One allowlist for the bell, search results, pagination and read receipts. */
    private const SOURCES = [
        'followup' => ['leads', FollowUpReminder::class, 'Follow-up'],
        'stalled' => ['leads', LeadStalled::class, 'Lead mandek'],
        'lead' => ['leads', LeadAssigned::class, 'Penugasan lead'],
        'task' => ['tasks', TaskAssigned::class, 'Tugas'],
        'komentar' => ['content', ContentCommentAdded::class, 'Komentar'],
        'status' => ['content', ContentStatusChanged::class, 'Status konten'],
    ];

    /** @return array<string, string> */
    public static function categories(User $user): array
    {
        $access = RolePermissions::forUser($user);
        $categories = [];
        foreach (self::SOURCES as $key => [$module, , $label]) {
            if (($access[$module] ?? 'off') !== 'off') {
                $categories[$key] = $label;
            }
        }

        return $categories;
    }

    /** @return MorphMany<DatabaseNotification, User> */
    public static function visible(User $user, ?string $kind = null, ?string $search = null): MorphMany
    {
        $types = [];
        foreach (array_keys(self::categories($user)) as $key) {
            if ($kind === null || $key === $kind) {
                $types[] = self::SOURCES[$key][1];
            }
        }
        $query = $user->notifications()->whereIn('type', $types);
        // Keep receipts and stable reminder IDs. Restore the links with their client.
        if (array_intersect($types, [FollowUpReminder::class, LeadStalled::class, LeadAssigned::class])) {
            $url = DB::getDriverName() === 'sqlite' ? '? || id' : 'concat(?, id)';
            $hidden = Lead::onlyTrashed()->selectRaw($url, [route('leads', absolute: false).'/']);
            $query->whereNotIn('data->url', $hidden);
        }

        if (filled($search)) {
            // Literal substring search. A percent sign in a campaign name must not match every notice.
            $term = '%'.strtr(mb_strtolower(trim((string) $search)), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $match = match (DB::getDriverName()) {
                'pgsql' => "lower(data::json->>'title') like ? escape '!' or lower(data::json->>'body') like ? escape '!'",
                'sqlsrv' => "lower(json_value(data, '$.title')) like ? escape '!' or lower(json_value(data, '$.body')) like ? escape '!'",
                'sqlite' => "lower(json_extract(data, '$.title')) like ? escape '!' or lower(json_extract(data, '$.body')) like ? escape '!'",
                default => "lower(json_unquote(json_extract(data, '$.title'))) like ? escape '!' or lower(json_unquote(json_extract(data, '$.body'))) like ? escape '!'",
            };
            $query->whereRaw("($match)", [$term, $term]);
        }

        return $query;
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
            $activity[(int) $id] = ['total' => (int) $total, 'unread' => []];
            $byUrl[route('content', ['konten' => $id], false)] = (int) $id;
        }

        $unread = $user->unreadNotifications()
            ->where('type', ContentCommentAdded::class)
            ->whereIn('data->url', array_keys($byUrl))
            ->get(['id', 'data']);

        foreach ($unread as $notice) {
            $id = $byUrl[$notice->data['url']] ?? null;
            if ($id === null || ! isset($activity[$id])) {
                continue;
            }
            $commentId = $notice->data['commentId'] ?? null;
            if ($commentId !== null && $comments->get($commentId) !== $id) {
                continue;
            }
            $activity[$id]['unread'][] = $notice->id;
        }

        return $activity;
    }

    /**
     * Use the same ordering for the header and every subsequent page.
     *
     * @return array{items: array<int, array<string, mixed>>, next: ?string}
     */
    public static function page(User $user, ?Cursor $cursor = null, bool $unreadOnly = false, ?string $kind = null, ?string $search = null): array
    {
        $page = self::visible($user, $kind, $search)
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
