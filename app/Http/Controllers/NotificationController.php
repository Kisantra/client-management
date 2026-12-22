<?php

namespace App\Http\Controllers;

use App\Models\Content;
use App\Notifications\ContentCommentAdded;
use App\Support\NotificationFeed;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\Cursor;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class NotificationController extends Controller
{
    public function feed(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'cursor' => ['nullable', 'string', 'max:512'],
            'unread' => ['boolean'],
            'kind' => ['nullable', 'string', Rule::in(array_keys(NotificationFeed::categories($request->user())))],
            'q' => ['nullable', 'string', 'max:120'],
        ]);
        $cursor = Cursor::fromEncoded($validated['cursor'] ?? null);
        $params = $cursor?->toArray();
        if (isset($validated['cursor']) && (
            ! is_string($params['id'] ?? null) ||
            ! is_string($params['created_at'] ?? null) ||
            ($params['_pointsToNextItems'] ?? null) !== true
        )) {
            throw ValidationException::withMessages(['cursor' => 'Posisi riwayat notifikasi tidak valid.']);
        }

        return response()->json(NotificationFeed::page(
            $request->user(), $cursor, $request->boolean('unread'), $validated['kind'] ?? null, $validated['q'] ?? null,
        ))->header('Cache-Control', 'private, no-store');
    }

    public function read(Request $request, string $id): RedirectResponse
    {
        NotificationFeed::visible($request->user())
            ->whereKey($id)
            ->firstOrFail()
            ->markAsRead();

        return back();
    }

    public function unread(Request $request, string $id): RedirectResponse
    {
        NotificationFeed::visible($request->user())
            ->whereKey($id)
            ->firstOrFail()
            ->markAsUnread();

        return back();
    }

    public function readComments(Request $request, Content $content): RedirectResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'max:100'],
            'ids.*' => ['uuid'],
        ]);

        // A reply that arrived after the thread was rendered must stay unread.
        $request->user()->unreadNotifications()
            ->where('type', ContentCommentAdded::class)
            ->where('data->url', route('content', ['konten' => $content->id], false))
            ->whereIn('id', $validated['ids'])
            ->update(['read_at' => now()]);

        return back();
    }

    public function readAll(Request $request): RedirectResponse
    {
        // A filtered list only acknowledges the records that the user has actually seen.
        $validated = $request->validate([
            'ids' => ['sometimes', 'required', 'array', 'list', 'min:1', 'max:100'],
            'ids.*' => ['uuid', 'distinct'],
        ]);
        $query = NotificationFeed::visible($request->user())->whereNull('read_at');
        if (isset($validated['ids'])) {
            $query->whereIn('id', $validated['ids']);
        }
        $count = $query->update(['read_at' => now()]);

        $this->toast(isset($validated['ids']) ? "$count notifikasi ditandai sudah dibaca" : 'Semua notifikasi sudah dibaca');

        return back();
    }
}
